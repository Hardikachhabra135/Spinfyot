require('dotenv').config();
const bcrypt = require('bcrypt');
const fs = require('fs');
const path = require('path');
const {
  syncDatabase,
  sequelize,
  Admin,
  Counsellor,
  Appointment,
  Assignment,
  Contact,
  Student,
  StudentStatusHistory,
  CounsellorSharedDocument,
  CounsellorNote,
  Question
} = require('../models');
const { PRIVATE_STUDENTS_DIR, PRIVATE_SHARED_DIR } = require('../utils/uploads');

// Minimal valid 1-page PDF buffer for synthetic local testing
function createSamplePdfBuffer(titleText) {
  const safeText = titleText.replace(/[()\\]/g, '');
  const stream = `BT /F1 16 Tf 50 740 Td (${safeText}) Tj 0 -28 Td /F1 11 Tf (Spinfyot Local Development Sample Document) Tj ET`;
  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

// Minimal valid 1x1 PNG buffer (blue pixel)
const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAADElEQVR42u3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAAAAAAAAAAIBrA4AAAQFhO80AAAAASUVORK5CYII=';

async function seed() {
  await syncDatabase();

  // 1. Dev Admin
  const adminEmail = process.env.DEV_ADMIN_EMAIL || 'admin.dev@spinfyot.local';
  const adminPass = process.env.DEV_ADMIN_PASSWORD || 'DevAdmin@2026!';
  const hashedAdminPass = await bcrypt.hash(adminPass, 10);

  const [admin] = await Admin.findOrCreate({
    where: { email: adminEmail },
    defaults: { password: hashedAdminPass }
  });

  // 2. Dev Counsellors
  const c1Pass = await bcrypt.hash(process.env.DEV_COUNSELLOR_PASSWORD || 'Counsellor@2026!', 10);
  const [counsellor1] = await Counsellor.findOrCreate({
    where: { counsellorId: 'COUN-DEV-01' },
    defaults: {
      name: 'Aarav Mehta (Dev)',
      email: 'aarav.dev@spinfyot.local',
      phone: '9800000001',
      passwordHash: c1Pass,
      slug: 'aarav-mehta-dev',
      specialization: 'UK & Canada Admissions, IELTS Coaching',
      bio: 'Development test counsellor for UK, Canada, and IELTS workflows.',
      status: 'Active'
    }
  });

  const [counsellor2] = await Counsellor.findOrCreate({
    where: { counsellorId: 'COUN-DEV-02' },
    defaults: {
      name: 'Priya Nair (Dev)',
      email: 'priya.dev@spinfyot.local',
      phone: '9800000002',
      passwordHash: c1Pass,
      slug: 'priya-nair-dev',
      specialization: 'Tourist Visa & European Admissions',
      bio: 'Development test counsellor for Tourist Visa and European university applications.',
      status: 'Active'
    }
  });

  // 3. Ensure sample files exist on disk
  if (!fs.existsSync(PRIVATE_STUDENTS_DIR)) fs.mkdirSync(PRIVATE_STUDENTS_DIR, { recursive: true });
  if (!fs.existsSync(PRIVATE_SHARED_DIR)) fs.mkdirSync(PRIVATE_SHARED_DIR, { recursive: true });

  const sampleTranscriptPath = path.join(PRIVATE_STUDENTS_DIR, 'sample-transcript.pdf');
  const samplePassportPath = path.join(PRIVATE_STUDENTS_DIR, 'sample-passport-photo.png');
  const sampleSharedGuidePath = path.join(PRIVATE_SHARED_DIR, 'sample-counsellor-sop-checklist.pdf');

  if (!fs.existsSync(sampleTranscriptPath)) {
    fs.writeFileSync(sampleTranscriptPath, createSamplePdfBuffer('Sample Academic Transcript'));
  }
  if (!fs.existsSync(samplePassportPath)) {
    fs.writeFileSync(samplePassportPath, Buffer.from(SAMPLE_PNG_BASE64, 'base64'));
  }
  if (!fs.existsSync(sampleSharedGuidePath)) {
    fs.writeFileSync(sampleSharedGuidePath, createSamplePdfBuffer('Spinfyot Counsellor SOP Checklist'));
  }

  // 4. Synthetic Students (assigned & unassigned, enrolled & pre-enrolled)
  const existingStudentsCount = await Student.count();
  if (existingStudentsCount === 0) {
    const enrolledStudent = await Student.create({
      counsellorId: counsellor1.id,
      name: 'Rohan Sharma (Test)',
      email: 'rohan.test@example.com',
      phone: '9811111101',
      age: 22,
      passportNo: 'Z9001101',
      targetCountry: 'United Kingdom',
      prefCountry: 'Ireland',
      targetCourse: 'MSc Data Science',
      targetUniversity: 'University of Leeds',
      intakeTerm: 'Fall (Sep/Oct)',
      englishLevel: 'Good',
      languageTests: JSON.stringify({ test: 'IELTS', otherName: '', score: '7.0' }),
      status: 'Documents Pending',
      notes: 'Waiting for attested bachelor degree transcript.',
      documents: JSON.stringify([
        {
          name: 'Academic_Transcript_Sample.pdf',
          path: 'private_uploads/students/sample-transcript.pdf',
          mimeType: 'application/pdf',
          size: fs.statSync(sampleTranscriptPath).size,
          uploadedAt: new Date()
        },
        {
          name: 'Passport_Scan_Sample.png',
          path: 'private_uploads/students/sample-passport-photo.png',
          mimeType: 'image/png',
          size: fs.statSync(samplePassportPath).size,
          uploadedAt: new Date()
        }
      ])
    });

    await StudentStatusHistory.create({
      studentId: enrolledStudent.id,
      previousStatus: 'Enrolled',
      newStatus: 'Documents Pending',
      remarks: 'Waiting for attested bachelor degree transcript.',
      updatedByRole: 'Counsellor',
      updatedById: counsellor1.id,
      updatedByName: counsellor1.name,
      updatedByCounsellorCode: counsellor1.counsellorId
    });

    await Student.create({
      counsellorId: counsellor1.id,
      name: 'Ananya Verma (Test)',
      email: 'ananya.test@example.com',
      phone: '9811111102',
      age: 20,
      passportNo: 'Z9001102',
      targetCountry: 'Canada',
      targetCourse: 'BSc Computer Science',
      intakeTerm: 'Spring (Jan/Feb)',
      englishLevel: 'Excellent',
      status: 'New',
      notes: 'Initial counselling completed.',
      documents: JSON.stringify([])
    });

    // Unassigned students for testing bulk assignment in Admin Portal
    await Student.create({
      counsellorId: null,
      name: 'Kabir Malhotra (Unassigned)',
      email: 'kabir.test@example.com',
      phone: '9811111103',
      age: 24,
      targetCountry: 'Australia',
      targetCourse: 'MBA',
      intakeTerm: 'Fall (Sep/Oct)',
      status: 'New',
      notes: 'Created from admin for assignment testing.',
      documents: JSON.stringify([])
    });

    await Student.create({
      counsellorId: null,
      name: 'Meera Iyer (Unassigned)',
      email: 'meera.test@example.com',
      phone: '9811111104',
      age: 27,
      targetCountry: 'Germany',
      targetCourse: 'MS Mechanical Engineering',
      intakeTerm: 'Fall (Sep/Oct)',
      status: 'In Progress',
      notes: 'Interested in public universities.',
      documents: JSON.stringify([])
    });
  }

  // 5. Synthetic Appointments & Contacts (including IELTS Coaching & Tourist Visa)
  const existingAppointments = await Appointment.count();
  if (existingAppointments === 0) {
    const appt1 = await Appointment.create({
      name: 'Simran Kaur (Test)',
      email: 'simran.test@example.com',
      phoneNumber: '9822222201',
      classType: 'Qual: B.Com | State: Punjab | Country: Canada | Course: IELTS Prep | Service: IELTS Coaching',
      sourcePage: '/services/ielts-coaching',
      status: 'New'
    });

    await Appointment.create({
      name: 'Vikram Joshi (Test)',
      email: 'vikram.test@example.com',
      phoneNumber: '9822222202',
      classType: 'Qual: Graduate | State: Maharashtra | Country: France | Course: N/A | Service: Tourist Visa',
      sourcePage: '/services/tourist-visa',
      status: 'New'
    });

    await Assignment.create({
      appointmentId: appt1.id,
      counsellorId: counsellor1.id,
      counsellorStatus: 'Follow-up',
      interestLevel: 'Most Interested',
      counsellorNote: 'Interested in weekend IELTS Coaching batch.',
      isActive: true
    });
  }

  const existingContacts = await Contact.count();
  if (existingContacts === 0) {
    await Contact.create({
      submission_id: 'CF-2026-00001',
      name: 'Neha Gupta (Test)',
      email: 'neha.test@example.com',
      phone: '9833333301',
      state: 'Delhi',
      country: 'United Kingdom',
      qualification: 'B.Tech',
      course: 'IELTS Academic',
      service: 'IELTS Coaching',
      source: 'Direct Website',
      interest: 'IELTS Coaching',
      message: 'State: Delhi | Country: United Kingdom | Qualification: B.Tech | Course: IELTS Academic',
      status: 'New'
    });

    await Contact.create({
      submission_id: 'CF-2026-00002',
      name: 'Arjun Kapoor (Test)',
      email: 'arjun.test@example.com',
      phone: '9833333302',
      state: 'Karnataka',
      country: 'Switzerland',
      qualification: 'MBA',
      course: 'Family Holiday',
      service: 'Tourist Visa',
      source: 'Direct Website',
      interest: 'Tourist Visa',
      message: 'State: Karnataka | Country: Switzerland | Qualification: MBA | Course: Family Holiday',
      status: 'New'
    });
  }

  // 6. Synthetic Shared Document (Admin -> Counsellor 1 only)
  const existingShared = await CounsellorSharedDocument.count();
  if (existingShared === 0) {
    await CounsellorSharedDocument.create({
      counsellorId: counsellor1.id,
      uploadedByAdminId: admin.id,
      title: '2026 Intake SOP & Visa Checklist',
      description: 'Updated internal guideline for UK and Canada student visa file review.',
      originalName: 'Counsellor_SOP_Checklist_2026.pdf',
      fileName: 'sample-counsellor-sop-checklist.pdf',
      filePath: 'private_uploads/shared/sample-counsellor-sop-checklist.pdf',
      mimeType: 'application/pdf',
      fileSize: fs.statSync(sampleSharedGuidePath).size,
      isRevoked: false
    });
  }

  // 7. Synthetic Personal Notes (Counsellor 1)
  const existingNotes = await CounsellorNote.count();
  if (existingNotes === 0) {
    await CounsellorNote.create({
      counsellorId: counsellor1.id,
      title: 'UK Fall Intake Priority Checklist',
      content: 'Verify CAS deposit deadlines and IELTS validity dates for all UK applicants this week.'
    });
  }

  // 8. Sample Question
  const existingQuestions = await Question.count();
  if (existingQuestions === 0) {
    await Question.create({
      name: 'Dev Visitor',
      email: 'visitor.test@example.com',
      question: 'Do you cover both IELTS Academic and General Training modules?',
      serviceSlug: 'ielts-coaching',
      status: 'New'
    });
  }

  console.log('Synthetic local dev data seeded successfully.');
  console.log(`Dev Admin: ${adminEmail} / ${adminPass}`);
  console.log(`Dev Counsellor 1: ${counsellor1.counsellorId} (${counsellor1.email}) / ${process.env.DEV_COUNSELLOR_PASSWORD || 'Counsellor@2026!'} | slug: ${counsellor1.slug}`);
  console.log(`Dev Counsellor 2: ${counsellor2.counsellorId} (${counsellor2.email}) / ${process.env.DEV_COUNSELLOR_PASSWORD || 'Counsellor@2026!'} | slug: ${counsellor2.slug}`);
  await sequelize.close();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  try { await sequelize.close(); } catch (e) {}
  process.exit(1);
});
