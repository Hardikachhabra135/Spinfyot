const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const bcrypt = require('bcrypt');

// Configure isolated temporary SQLite DB before loading models/app
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spinfyot-test-'));
process.env.NODE_ENV = 'test';
process.env.DB_STORAGE = path.join(tmpDir, 'test.sqlite');
process.env.JWT_SECRET = 'spinfyot_test_secret_1234567890';

const app = require('../server');
const {
  syncDatabase,
  sequelize,
  Admin,
  Counsellor,
  Student,
  Appointment
} = require('../models');

let server;
let baseUrl;
let adminToken;
let counsellor1Token;
let counsellor2Token;
let adminRecord;
let c1Record;
let c2Record;
let student1Id;
let student2Id;
let sharedDocId;
let noteId;

test.before(async () => {
  await syncDatabase();

  const hashedPass = await bcrypt.hash('TestPass@123', 10);
  adminRecord = await Admin.create({
    email: 'admin.test@spinfyot.local',
    password: hashedPass
  });

  c1Record = await Counsellor.create({
    counsellorId: 'COUN-TEST-01',
    name: 'Test Counsellor One',
    email: 'c1.test@spinfyot.local',
    passwordHash: hashedPass,
    slug: 'test-counsellor-1',
    status: 'Active'
  });

  c2Record = await Counsellor.create({
    counsellorId: 'COUN-TEST-02',
    name: 'Test Counsellor Two',
    email: 'c2.test@spinfyot.local',
    passwordHash: hashedPass,
    slug: 'test-counsellor-2',
    status: 'Active'
  });

  const s1 = await Student.create({
    counsellorId: c1Record.id,
    name: 'Student Alpha',
    email: 'alpha@test.local',
    phone: '9000000001',
    status: 'Enrolled',
    documents: JSON.stringify([])
  });
  student1Id = s1.id;

  const s2 = await Student.create({
    counsellorId: null,
    name: 'Student Beta',
    email: 'beta@test.local',
    phone: '9000000002',
    status: 'New',
    documents: JSON.stringify([])
  });
  student2Id = s2.id;

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Login Admin
  let res = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin.test@spinfyot.local', password: 'TestPass@123' })
  });
  let data = await res.json();
  assert.equal(res.status, 200);
  adminToken = data.token;

  // Login Counsellor 1
  res = await fetch(`${baseUrl}/api/counsellor/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ counsellorId: 'COUN-TEST-01', password: 'TestPass@123' })
  });
  data = await res.json();
  assert.equal(res.status, 200);
  counsellor1Token = data.token;

  // Login Counsellor 2
  res = await fetch(`${baseUrl}/api/counsellor/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ counsellorId: 'COUN-TEST-02', password: 'TestPass@123' })
  });
  data = await res.json();
  assert.equal(res.status, 200);
  counsellor2Token = data.token;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await sequelize.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('1 & 11. Counsellor uploads & previews student doc; unauthenticated & cross-counsellor access denied', async () => {
  const form = new FormData();
  const pdfBlob = new Blob(['%PDF-1.4\n%test\n%%EOF'], { type: 'application/pdf' });
  form.append('documents', pdfBlob, 'transcript.pdf');

  const uploadRes = await fetch(`${baseUrl}/api/counsellor/students/${student1Id}/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${counsellor1Token}` },
    body: form
  });
  const uploadJson = await uploadRes.json();
  assert.equal(uploadRes.status, 200);
  assert.equal(uploadJson.success, true);

  // Counsellor 1 can preview inline
  const previewRes = await fetch(`${baseUrl}/api/counsellor/students/${student1Id}/documents/0`, {
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  assert.equal(previewRes.status, 200);
  assert.match(previewRes.headers.get('content-type'), /application\/pdf/);
  assert.match(previewRes.headers.get('content-disposition'), /^inline/);

  // Unauthenticated access blocked
  const unauthRes = await fetch(`${baseUrl}/api/counsellor/students/${student1Id}/documents/0`);
  assert.equal(unauthRes.status, 401);

  // Public /uploads/students blocked
  const staticBlock = await fetch(`${baseUrl}/uploads/students/anything.pdf`);
  assert.equal(staticBlock.status, 403);

  // Counsellor 2 cannot preview Counsellor 1's student doc
  const crossRes = await fetch(`${baseUrl}/api/counsellor/students/${student1Id}/documents/0`, {
    headers: { Authorization: `Bearer ${counsellor2Token}` }
  });
  assert.equal(crossRes.status, 403);
});

test('2 & 3. Counsellor updates status & remarks; history persists and is visible in Admin Portal', async () => {
  const updateRes = await fetch(`${baseUrl}/api/counsellor/students/${student1Id}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${counsellor1Token}`
    },
    body: JSON.stringify({
      status: 'Documents Verified',
      remarks: 'All academic transcripts verified against originals.'
    })
  });
  const updateJson = await updateRes.json();
  assert.equal(updateRes.status, 200);
  assert.equal(updateJson.data.status, 'Documents Verified');
  assert.equal(updateJson.data.StatusHistories.length, 1);
  assert.equal(updateJson.data.StatusHistories[0].updatedByName, 'Test Counsellor One');

  // Counsellor 2 cannot update Counsellor 1's student
  const forbiddenRes = await fetch(`${baseUrl}/api/counsellor/students/${student1Id}/status`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${counsellor2Token}`
    },
    body: JSON.stringify({ status: 'Approved', remarks: 'Unauthorized attempt' })
  });
  assert.equal(forbiddenRes.status, 403);

  // Admin can view updated status & remarks history
  const adminRes = await fetch(`${baseUrl}/api/admin/students/${student1Id}`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const adminJson = await adminRes.json();
  assert.equal(adminRes.status, 200);
  assert.equal(adminJson.data.status, 'Documents Verified');
  assert.equal(adminJson.data.StatusHistories[0].remarks, 'All academic transcripts verified against originals.');
});

test('4 & 5 & 11. Admin shares document with Counsellor 1; Counsellor 2 blocked; Admin can revoke', async () => {
  const form = new FormData();
  form.append('counsellorId', String(c1Record.id));
  form.append('title', 'Visa SOP Guidelines');
  form.append('description', 'Internal SOP check');
  form.append('document', new Blob(['SOP Guide Content'], { type: 'text/plain' }), 'sop.txt');

  const shareRes = await fetch(`${baseUrl}/api/admin/shared-documents`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: form
  });
  const shareJson = await shareRes.json();
  assert.equal(shareRes.status, 201);
  sharedDocId = shareJson.data.id;

  // Counsellor 1 lists and accesses
  const listRes1 = await fetch(`${baseUrl}/api/counsellor/shared-documents`, {
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  const listJson1 = await listRes1.json();
  assert.equal(listJson1.data.length, 1);

  const fileRes1 = await fetch(`${baseUrl}/api/counsellor/shared-documents/${sharedDocId}/file`, {
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  assert.equal(fileRes1.status, 200);

  // Counsellor 2 cannot see or download it
  const listRes2 = await fetch(`${baseUrl}/api/counsellor/shared-documents`, {
    headers: { Authorization: `Bearer ${counsellor2Token}` }
  });
  const listJson2 = await listRes2.json();
  assert.equal(listJson2.data.length, 0);

  const fileRes2 = await fetch(`${baseUrl}/api/counsellor/shared-documents/${sharedDocId}/file`, {
    headers: { Authorization: `Bearer ${counsellor2Token}` }
  });
  assert.equal(fileRes2.status, 403);

  // Admin revokes access
  const revokeRes = await fetch(`${baseUrl}/api/admin/shared-documents/${sharedDocId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assert.equal(revokeRes.status, 200);

  const afterRevokeFile = await fetch(`${baseUrl}/api/counsellor/shared-documents/${sharedDocId}/file`, {
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  assert.equal(afterRevokeFile.status, 403);
});

test('6 & 11. Personal notes CRUD, search, persistence, and privacy isolation', async () => {
  const createRes = await fetch(`${baseUrl}/api/counsellor/notes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${counsellor1Token}`
    },
    body: JSON.stringify({ title: 'CAS Checklist', content: 'Verify bank statements' })
  });
  const createJson = await createRes.json();
  assert.equal(createRes.status, 201);
  noteId = createJson.data.id;

  // Edit note
  const editRes = await fetch(`${baseUrl}/api/counsellor/notes/${noteId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${counsellor1Token}`
    },
    body: JSON.stringify({ title: 'CAS Checklist Updated', content: 'Verify bank statements + TB test' })
  });
  assert.equal(editRes.status, 200);

  // Search note
  const searchRes = await fetch(`${baseUrl}/api/counsellor/notes?search=TB%20test`, {
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  const searchJson = await searchRes.json();
  assert.equal(searchJson.data.length, 1);

  // Counsellor 2 cannot see or modify Counsellor 1's notes
  const c2List = await fetch(`${baseUrl}/api/counsellor/notes`, {
    headers: { Authorization: `Bearer ${counsellor2Token}` }
  });
  const c2Json = await c2List.json();
  assert.equal(c2Json.data.length, 0);

  const c2Delete = await fetch(`${baseUrl}/api/counsellor/notes/${noteId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${counsellor2Token}` }
  });
  assert.equal(c2Delete.status, 403);

  // Counsellor 1 deletes note
  const delRes = await fetch(`${baseUrl}/api/counsellor/notes/${noteId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  assert.equal(delRes.status, 200);
});

test('7 & 8. Bulk assignment transaction assigns multiple students & requires confirmation for reassignment', async () => {
  // Bulk assign Student 1 (already assigned to c1) and Student 2 (unassigned) to c2 without confirmReassign -> 409
  const conflictRes = await fetch(`${baseUrl}/api/admin/assignments/bulk`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`
    },
    body: JSON.stringify({
      items: [
        { id: student1Id, recordType: 'student' },
        { id: student2Id, recordType: 'student' }
      ],
      counsellorId: c2Record.id,
      confirmReassign: false
    })
  });
  assert.equal(conflictRes.status, 409);

  // Confirm reassignment -> 200 and both students appear in Counsellor 2's portal
  const bulkRes = await fetch(`${baseUrl}/api/admin/assignments/bulk`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`
    },
    body: JSON.stringify({
      items: [
        { id: student1Id, recordType: 'student' },
        { id: student2Id, recordType: 'student' }
      ],
      counsellorId: c2Record.id,
      confirmReassign: true
    })
  });
  const bulkJson = await bulkRes.json();
  assert.equal(bulkRes.status, 200);
  assert.equal(bulkJson.data.assignedCount, 2);

  const c2StudentsRes = await fetch(`${baseUrl}/api/counsellor/students`, {
    headers: { Authorization: `Bearer ${counsellor2Token}` }
  });
  const c2StudentsJson = await c2StudentsRes.json();
  assert.equal(c2StudentsJson.data.length, 2);
});

test('9 & 10 & 11. IELTS Coaching & Tourist Visa enquiries + CRM route auth enforcement', async () => {
  // Public IELTS Coaching & Tourist Visa contact submissions
  const ieltsRes = await fetch(`${baseUrl}/api/public/contacts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'IELTS Lead',
      email: 'ielts@test.local',
      phone: '9876543210',
      state: 'Delhi',
      country: 'UK',
      qualification: 'B.Tech',
      service: 'IELTS Coaching',
      interest: 'IELTS Coaching',
      message: 'State: Delhi | Country: UK | Qualification: B.Tech | Course: Academic'
    })
  });
  assert.equal(ieltsRes.status, 201);

  const touristRes = await fetch(`${baseUrl}/api/public/appointments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Tourist Lead',
      email: 'tourist@test.local',
      phoneNumber: '9876543211',
      classType: 'Qual: MBA | State: Mumbai | Country: France | Course: N/A | Service: Tourist Visa',
      sourcePage: '/services/tourist-visa'
    })
  });
  assert.equal(touristRes.status, 201);

  // Unauthenticated access to admin contact-forms is now blocked
  const unauthCrm = await fetch(`${baseUrl}/api/admin/contact-forms`);
  assert.equal(unauthCrm.status, 401);

  // Counsellor token cannot access admin endpoints
  const counsellorOnAdmin = await fetch(`${baseUrl}/api/admin/contact-forms`, {
    headers: { Authorization: `Bearer ${counsellor1Token}` }
  });
  assert.equal(counsellorOnAdmin.status, 403);

  // Admin can retrieve IELTS Coaching & Tourist Visa enquiries
  const adminAppts = await fetch(`${baseUrl}/api/admin/appointments`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  const adminApptsJson = await adminAppts.json();
  assert.equal(adminAppts.status, 200);
  assert.ok(adminApptsJson.data.some((r) => r.interest === 'IELTS Coaching'));
  assert.ok(adminApptsJson.data.some((r) => r.sourcePage === '/services/tourist-visa'));
});
