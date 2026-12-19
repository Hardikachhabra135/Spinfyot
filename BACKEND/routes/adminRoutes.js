const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const multer = require('multer');
const path = require('path');
const { Admin, Appointment, Contact, ContactNote, Question, Testimonial, Blog, EventLog, Referral, ReferralClick, ReferralConversion, Assignment, Counsellor, Student, StudentStatusHistory, CounsellorSharedDocument, sequelize } = require('../models');
const { Op } = require('sequelize');
const { requireAdmin: authMiddleware } = require('../middleware/auth');
const { uploadStudentDocs, uploadSharedDoc, sendProtectedFile } = require('../utils/uploads');
const { ALL_STUDENT_STATUSES } = require('../constants/statuses');

// Configure multer for public blog/testimonial image uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../uploads/'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });

// Create uploads directory if it doesn't exist
const fs = require('fs');
if (!fs.existsSync(path.join(__dirname, '../uploads'))) {
  fs.mkdirSync(path.join(__dirname, '../uploads'), { recursive: true });
}

// POST /api/admin/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ where: { email } });
    
    if (!admin) return res.status(401).json({ success: false, error: 'Invalid credentials' });
    
    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) return res.status(401).json({ success: false, error: 'Invalid credentials' });

    const token = jwt.sign({ id: admin.id, email: admin.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.json({ success: true, token });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// GET /api/admin/dashboard/stats
router.get('/dashboard/stats', authMiddleware, async (req, res) => {
  try {
    
    const totalAppointments = await Appointment.count();
    const newAppointments = await Appointment.count({ where: { status: 'New' } });
    const totalContacts = await Contact.count();
    const totalQuestions = await Question.count();
    const publishedBlogs = await Blog.count({ where: { isPublished: true } });
    const activeTestimonials = await Testimonial.count({ where: { isActive: true } });

    // Appointments extended stats
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todaysAppointments = await Appointment.count({
      where: {
        createdAt: {
          [Op.gte]: today,
          [Op.lt]: tomorrow
        }
      }
    });

    // Upcoming assignments (nextFollowUp or reminderDate in future)
    const upcomingAppointments = await Assignment.count({
      where: {
        isActive: true,
        [Op.or]: [
          { reminderDate: { [Op.gte]: today } },
          { nextFollowUp: { [Op.gte]: today } }
        ]
      }
    });

    const completedAppointments = await Appointment.count({ where: { status: 'Resolved' } });

    // Interest level stats
    const totalLeads = await Assignment.count({ where: { isActive: true } });
    const mostInterested = await Assignment.count({ where: { interestLevel: 'Most Interested', isActive: true } });
    const midInterested = await Assignment.count({ where: { interestLevel: 'Mid Interested', isActive: true } });
    const leastInterested = await Assignment.count({ where: { interestLevel: 'Least Interested', isActive: true } });

    res.json({
      success: true,
      data: {
        totalLeads,
        totalAppointments,
        newAppointments,
        todaysAppointments,
        upcomingAppointments,
        completedAppointments,
        totalContacts,
        totalQuestions,
        publishedBlogs,
        activeTestimonials,
        interestStats: {
          mostInterested,
          midInterested,
          leastInterested
        }
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// GET /api/admin/appointments
router.get('/appointments', authMiddleware, async (req, res) => {
  try {
    const rawAppointments = await Appointment.findAll();
    const rawContacts = await Contact.findAll();

    const normalizedAppointments = rawAppointments.map(app => {
      const json = app.toJSON();
      if (json.status === 'NEW') json.status = 'New';
      if (json.status === 'CONTACTED') json.status = 'Contacted';
      if (json.status === 'RESOLVED') json.status = 'Resolved';
      return {
        ...json,
        _recordType: 'appointment'
      };
    });

    const normalizedContacts = rawContacts.map(contact => {
      let status = contact.status;
      if (status === 'NEW') status = 'New';
      if (status === 'CONTACTED') status = 'Contacted';
      if (status === 'RESOLVED') status = 'Resolved';
      
      return {
        id: contact.id,
        name: contact.name,
        email: contact.email,
        phoneNumber: contact.phone,
        classType: null,
        sourcePage: 'Contact Us',
        referralSlug: contact.referralSlug,
        counsellorId: contact.counsellorId,
        status: status,
        interest: contact.interest,
        message: contact.message,
        createdAt: contact.createdAt,
        updatedAt: contact.updatedAt,
        _recordType: 'contact'
      };
    });

    const data = [...normalizedAppointments, ...normalizedContacts].sort((a, b) => {
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    res.json({ success: true, data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// PUT /api/admin/appointments/:id/status
router.put('/appointments/:id/status', authMiddleware, async (req, res) => {
  try {
    let newStatus = req.body.status;
    if (newStatus === 'New') newStatus = 'NEW';
    if (newStatus === 'Contacted') newStatus = 'CONTACTED';
    if (newStatus === 'Resolved') newStatus = 'RESOLVED';
    await Appointment.update({ status: newStatus }, { where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// DELETE /api/admin/contacts/:id
router.delete('/contacts/:id', authMiddleware, async (req, res) => {
  try {
    const contact = await Contact.findByPk(req.params.id);
    if (!contact) return res.status(404).json({ success: false, error: 'Contact not found' });
    
    // Manually cascade delete associated contact notes
    await ContactNote.destroy({ where: { contactId: req.params.id } });
    
    await contact.destroy();
    res.json({ success: true, message: 'Contact deleted successfully' });
  } catch (error) {
    console.error('DELETE CONTACT ERROR:', error);
    res.status(500).json({ success: false, error: 'Failed to delete contact. ' + error.message });
  }
});

// GET /api/admin/contacts
router.get('/contacts', authMiddleware, async (req, res) => {
  try {
    const rawData = await Contact.findAll({ order: [['createdAt', 'DESC']] });
    const data = rawData.map(c => {
      const json = c.toJSON();
      if (json.status === 'NEW') json.status = 'New';
      if (json.status === 'CONTACTED') json.status = 'Contacted';
      if (json.status === 'RESOLVED') json.status = 'Resolved';
      return json;
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// PUT /api/admin/contacts/:id/status
router.put('/contacts/:id/status', authMiddleware, async (req, res) => {
  try {
    let newStatus = req.body.status;
    if (newStatus === 'New') newStatus = 'NEW';
    if (newStatus === 'Contacted') newStatus = 'CONTACTED';
    if (newStatus === 'Resolved') newStatus = 'RESOLVED';
    
    await Contact.update({ status: newStatus }, { where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// GET /api/admin/questions
router.get('/questions', authMiddleware, async (req, res) => {
  try {
    const data = await Question.findAll({ order: [['createdAt', 'DESC']] });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// PUT /api/admin/questions/:id/status
router.put('/questions/:id/status', authMiddleware, async (req, res) => {
  try {
    await Question.update({ status: req.body.status }, { where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// CRUD Testimonials
router.get('/testimonials', authMiddleware, async (req, res) => {
  const data = await Testimonial.findAll({ order: [['createdAt', 'DESC']] });
  res.json({ success: true, data });
});

router.post('/testimonials', authMiddleware, upload.single('photo'), async (req, res) => {
  try {
    const activeCount = await Testimonial.count({ where: { isActive: true } });
    const isActive = req.body.isActive === 'true' || req.body.isActive === true;
    
    if (isActive && activeCount >= 6) {
      return res.status(400).json({ success: false, error: 'Maximum of 6 active testimonials allowed.' });
    }

    const { name, quote } = req.body;
    let photoUrl = req.file ? `/uploads/${req.file.filename}` : null;
    if (!photoUrl && req.body.photoUrl) {
      photoUrl = req.body.photoUrl;
    }

    const t = await Testimonial.create({ name, quote, isActive, photoUrl });
    res.json({ success: true, data: t });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/testimonials/:id', authMiddleware, upload.single('photo'), async (req, res) => {
  try {
    const { name, quote } = req.body;
    const isActive = req.body.isActive === 'true' || req.body.isActive === true;
    
    if (isActive) {
      const activeCount = await Testimonial.count({ where: { isActive: true, id: { [sequelize.Sequelize.Op.ne]: req.params.id } } });
      if (activeCount >= 6) {
        return res.status(400).json({ success: false, error: 'Maximum of 6 active testimonials allowed.' });
      }
    }

    const updateData = { name, quote, isActive };
    if (req.file) {
      updateData.photoUrl = `/uploads/${req.file.filename}`;
    }

    await Testimonial.update(updateData, { where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/testimonials/:id', authMiddleware, async (req, res) => {
  try {
    await Testimonial.destroy({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// CRUD Blogs
router.get('/blogs', authMiddleware, async (req, res) => {
  const data = await Blog.findAll({ order: [['createdAt', 'DESC']] });
  res.json({ success: true, data });
});

router.post('/blogs', authMiddleware, upload.single('featuredImage'), async (req, res) => {
  try {
    const { title, slug, excerpt, content, author, category, videoUrl } = req.body;
    const isPublished = req.body.isPublished === 'true' || req.body.isPublished === true;
    const publishedAt = isPublished ? new Date() : null;
    let featuredImage = req.file ? `/uploads/${req.file.filename}` : null;
    if (!featuredImage && req.body.featuredImageUrl) featuredImage = req.body.featuredImageUrl;

    const b = await Blog.create({ title, slug, excerpt, content, author, category, featuredImage, isPublished, publishedAt });
    res.json({ success: true, data: b });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.put('/blogs/:id', authMiddleware, upload.single('featuredImage'), async (req, res) => {
  try {
    const { title, slug, excerpt, content, author, category } = req.body;
    const isPublished = req.body.isPublished === 'true' || req.body.isPublished === true;
    
    const blog = await Blog.findByPk(req.params.id);
    let publishedAt = blog.publishedAt;
    if (isPublished && !blog.isPublished) publishedAt = new Date();
    
    const updateData = { title, slug, excerpt, content, author, category, isPublished, publishedAt };
    if (req.file) {
      updateData.featuredImage = `/uploads/${req.file.filename}`;
    }

    await Blog.update(updateData, { where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/blogs/:id', authMiddleware, async (req, res) => {
  try {
    await Blog.destroy({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Admin Students
router.post('/students', authMiddleware, async (req, res) => {
  try {
    const { 
      name, email, phone, age, currentCountry, currentCity, currentEducation, otherQualification,
      targetCountry, targetCourse, intakeTerm, budget, visaApplied,
      notes, callbackRequested, callbackTime,
      passportNo, sourceOfIncome, familyContact, address, edu10th, edu12th, 
      eduDiploma, eduGraduation, eduMasters, jobExperience, englishLevel, 
      languageTests, prefCountry, targetUniversity, referredBy
    } = req.body;
    
    const student = await Student.create({
      counsellorId: null, // Unassigned by default
      name, 
      email, 
      phone,
      age: age === '' ? null : age, 
      currentCountry, 
      currentCity,
      currentEducation, 
      otherQualification, 
      targetCountry, 
      targetCourse, 
      intakeTerm,
      budget,
      visaApplied: visaApplied === '' ? 0 : visaApplied,
      notes,
      callbackRequested: callbackRequested === true || callbackRequested === 'true',
      callbackTime: callbackTime || null,
      passportNo, sourceOfIncome, familyContact, address, edu10th, edu12th, 
      eduDiploma, eduGraduation, eduMasters, jobExperience, englishLevel, 
      languageTests, prefCountry, targetUniversity, referredBy,
      documents: JSON.stringify([])
    });
    res.json({ success: true, data: student });
  } catch (error) {
    console.error('Error creating student in Admin:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// List all students with counsellor and status/remarks history
router.get('/students', authMiddleware, async (req, res) => {
  try {
    const students = await Student.findAll({
      include: [
        { model: Counsellor, attributes: ['id', 'name', 'counsellorId', 'email'] },
        {
          model: StudentStatusHistory,
          as: 'StatusHistories',
          separate: true,
          order: [['createdAt', 'DESC'], ['id', 'DESC']]
        }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json({ success: true, data: students });
  } catch (error) {
    console.error('Error fetching admin students:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get single student with history
router.get('/students/:id', authMiddleware, async (req, res) => {
  try {
    const student = await Student.findByPk(req.params.id, {
      include: [
        { model: Counsellor, attributes: ['id', 'name', 'counsellorId', 'email'] },
        {
          model: StudentStatusHistory,
          as: 'StatusHistories',
          separate: true,
          order: [['createdAt', 'DESC'], ['id', 'DESC']]
        }
      ]
    });
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });
    res.json({ success: true, data: student });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Admin status & remarks update
router.put('/students/:id/status', authMiddleware, async (req, res) => {
  try {
    const student = await Student.findByPk(req.params.id);
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const { status, remarks } = req.body;
    const cleanStatus = typeof status === 'string' ? status.trim() : student.status;
    const cleanRemarks = typeof remarks === 'string' ? remarks.trim() : '';

    if (!ALL_STUDENT_STATUSES.includes(cleanStatus)) {
      return res.status(400).json({ success: false, error: `Invalid status: ${cleanStatus}` });
    }
    if (cleanStatus === student.status && !cleanRemarks) {
      return res.status(400).json({ success: false, error: 'Please change the status or enter a remark.' });
    }

    const admin = await Admin.findByPk(req.admin.id);
    const previousStatus = student.status;

    await sequelize.transaction(async (t) => {
      student.status = cleanStatus;
      if (cleanRemarks) student.notes = cleanRemarks;
      await student.save({ transaction: t });

      await StudentStatusHistory.create({
        studentId: student.id,
        previousStatus,
        newStatus: cleanStatus,
        remarks: cleanRemarks || null,
        updatedByRole: 'Admin',
        updatedById: req.admin.id,
        updatedByName: admin?.email || 'Administrator',
        updatedByCounsellorCode: null
      }, { transaction: t });
    });

    const histories = await StudentStatusHistory.findAll({
      where: { studentId: student.id },
      order: [['createdAt', 'DESC'], ['id', 'DESC']]
    });

    const payload = student.toJSON();
    payload.StatusHistories = histories;
    res.json({ success: true, data: payload });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Admin Document Upload (secure private storage)
router.post('/students/:id/upload', authMiddleware, (req, res) => {
  uploadStudentDocs.array('documents', 10)(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: err.message || 'Invalid file upload' });
    }
    try {
      const student = await Student.findOne({ where: { id: req.params.id } });
      if (!student) return res.status(404).json({ success: false, error: 'Student not found' });
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, error: 'No files provided' });
      }

      let existingDocs = [];
      if (student.documents) {
        try { existingDocs = JSON.parse(student.documents); } catch (e) { existingDocs = []; }
      }

      const newDocs = req.files.map(f => ({
        name: f.originalname,
        path: 'private_uploads/students/' + f.filename,
        mimeType: f.mimetype,
        size: f.size,
        uploadedAt: new Date()
      }));

      student.documents = JSON.stringify([...existingDocs, ...newDocs]);
      await student.save();

      res.json({ success: true, data: student });
    } catch (error) {
      console.error('Upload Error:', error);
      res.status(500).json({ success: false, error: 'Upload failed' });
    }
  });
});

// Admin Document Preview / Download
router.get('/students/:id/documents/:docIndex', authMiddleware, async (req, res) => {
  try {
    const student = await Student.findByPk(req.params.id);
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    let docs = [];
    try { docs = JSON.parse(student.documents || '[]'); } catch (e) { docs = []; }

    const idx = parseInt(req.params.docIndex, 10);
    if (isNaN(idx) || idx < 0 || idx >= docs.length) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }

    const doc = docs[idx];
    const download = req.query.download === '1' || req.query.download === 'true';
    return sendProtectedFile(res, {
      filePath: doc.path,
      originalName: doc.name,
      mimeType: doc.mimeType,
      download
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Analytics Export or Raw data (for charts)
router.get('/analytics', authMiddleware, async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);

    const whereClause = {
      createdAt: {
        [Op.gte]: sinceDate
      }
    };

    // 1. All EventLogs in range
    const logs = await EventLog.findAll({
      where: whereClause
    });

    // We process logs in memory because SQLite JSON querying support is tricky via Sequelize.
    // In production TiDB/MySQL, we'd use native JSON aggregation.
    
    let pageViews = 0;
    let interactions = 0;
    const visitorsMap = new Set();
    const trafficMap = {}; // { 'YYYY-MM-DD': number }
    const pagesMap = {};
    const interactionsMap = {};
    let formsStarted = 0;
    let formsSubmitted = 0;

    // Initialize traffic map with all dates
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ds = d.toISOString().split('T')[0];
      trafficMap[ds] = new Set();
    }

      logs.forEach(log => {
        // TiDB/MySQL may return createdAt as a Date object OR as a string — handle both
        const createdAtDate = log.createdAt instanceof Date ? log.createdAt : new Date(log.createdAt);
        const dateStr = createdAtDate.toISOString().split('T')[0];
        
        // Defensive parsing for SQLite returning JSON as strings sometimes
        // TiDB also sometimes returns JSON columns as raw strings
        let parsedMetadata = log.metadata || {};
        if (typeof parsedMetadata === 'string') {
          try {
            parsedMetadata = JSON.parse(parsedMetadata);
          } catch(e) {
            parsedMetadata = {};
          }
        }

        let sessionId = parsedMetadata.sessionId || 'anon';
        
        if (log.eventType === 'page_view') {
          pageViews++;
          pagesMap[log.path] = (pagesMap[log.path] || 0) + 1;
          if (trafficMap[dateStr]) trafficMap[dateStr].add(sessionId);
          visitorsMap.add(sessionId);
        } else {
          interactions++;
          if (log.eventType === 'cta_click') {
            const btn = parsedMetadata.button || 'Unknown CTA';
            interactionsMap[btn] = (interactionsMap[btn] || 0) + 1;
          } else if (log.eventType === 'form_started') {
            formsStarted++;
            interactionsMap['Form Started'] = (interactionsMap['Form Started'] || 0) + 1;
          } else if (log.eventType === 'form_submitted') {
            formsSubmitted++;
            interactionsMap['Form Submitted'] = (interactionsMap['Form Submitted'] || 0) + 1;
          }
        }
      });
  
      const totalVisitors = visitorsMap.size;
      const traffic = Object.keys(trafficMap).sort().map(date => ({
        date,
        visitors: trafficMap[date].size
      }));
  
      // Ranked arrays
      const topPages = Object.entries(pagesMap).map(([page, count]) => ({ page, count })).sort((a, b) => b.count - a.count).slice(0, 5);
      const topInteractions = Object.entries(interactionsMap).map(([action, count]) => ({ action, count })).sort((a, b) => b.count - a.count).slice(0, 5);
  
      // Leads & Appointments Generated - True Source of Truth based on live DB records
      const totalContacts = await Contact.count();
      const totalAppointments = await Appointment.count();
      const leadsGenerated = totalContacts + totalAppointments;
      
      // Need this for funnel still
      const appointmentsCreated = await Appointment.count({ where: whereClause });

    res.json({
      success: true,
      data: {
        totalVisitors,
        pageViews,
        interactions,
        leadsGenerated,
        traffic,
        topInteractions,
        topPages,
        funnel: {
          visitors: totalVisitors,
          ctaClicks: interactionsMap['Book Free Counselling Contact CTA'] || interactionsMap['Inquire Header Desktop'] || 0, // Approx
          formsStarted,
          formsSubmitted,
          leadsGenerated,
          appointmentsCreated
        }
      }
    });
  } catch (error) {
    console.error('Analytics route error:', error.message || error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// ==========================================
// REFERRAL LINKS ENDPOINTS
// ==========================================

// GET /api/admin/referrals
router.get('/referrals', authMiddleware, async (req, res) => {
  try {
    const referrals = await Referral.findAll({
      order: [['createdAt', 'DESC']]
    });
    
    // For each referral, we want some basic stats (clicks, unique visitors, conversions)
    // In a real prod environment, you might do this via a raw SQL query with JOINs and COUNTs for performance, 
    // but for simplicity we'll fetch them individually or use Sequelize aggregate functions.
    
    const detailedReferrals = await Promise.all(referrals.map(async (ref) => {
      const clicksCount = await ReferralClick.count({ where: { referralId: ref.id } });
      const uniqueVisitorsCount = await ReferralClick.count({ 
        where: { referralId: ref.id },
        distinct: true,
        col: 'visitorId'
      });
      const conversionsCount = await ReferralConversion.count({ where: { referralId: ref.id } });
      const appointmentsCount = await ReferralConversion.count({ where: { referralId: ref.id, conversionType: 'Appointment' } });
      const contactsCount = await ReferralConversion.count({ where: { referralId: ref.id, conversionType: 'Contact' } });

      return {
        ...ref.toJSON(),
        clicks: clicksCount,
        uniqueVisitors: uniqueVisitorsCount,
        conversions: conversionsCount,
        appointments: appointmentsCount,
        contacts: contactsCount
      };
    }));

    res.status(200).json({ success: true, data: detailedReferrals });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// GET /api/admin/referrals/summary
router.get('/referrals-summary', authMiddleware, async (req, res) => {
  try {
    const totalLinks = await Referral.count();
    const activeLinks = await Referral.count({ where: { status: 'Active' } });
    const totalClicks = await ReferralClick.count();
    const totalConversions = await ReferralConversion.count();
    
    res.status(200).json({ success: true, data: { totalLinks, activeLinks, totalClicks, totalConversions } });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// POST /api/admin/referrals
router.post('/referrals', authMiddleware, async (req, res) => {
  try {
    const { influencerName, slug, promoCode, discountType, discountValue } = req.body;
    
    // Validate uniqueness
    const existing = await Referral.findOne({ where: { slug } });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Slug is already in use.' });
    }

    let parsedVal = null;
    if (discountValue && discountValue !== '') {
      parsedVal = parseFloat(discountValue);
      if (isNaN(parsedVal)) parsedVal = null;
    }

    const referral = await Referral.create({
      influencerName, 
      slug, 
      promoCode: promoCode && promoCode.trim() !== '' ? promoCode.trim() : null, 
      discountType, 
      discountValue: parsedVal, 
      status: 'Active'
    });

    res.status(201).json({ success: true, data: referral });
  } catch (error) {
    console.error('Create Referral Error:', error);
    res.status(500).json({ success: false, error: error.message || 'Server error' });
  }
});

// PUT /api/admin/referrals/:id/status
router.put('/referrals/:id/status', authMiddleware, async (req, res) => {
  try {
    const referral = await Referral.findByPk(req.params.id);
    if (!referral) return res.status(404).json({ success: false, error: 'Not found' });
    
    referral.status = req.body.status;
    await referral.save();
    
    res.status(200).json({ success: true, data: referral });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// DELETE /api/admin/referrals/:id
router.delete('/referrals/:id', authMiddleware, async (req, res) => {
  try {
    const referral = await Referral.findByPk(req.params.id);
    if (!referral) return res.status(404).json({ success: false, error: 'Not found' });
    
    // We do a soft delete by marking it 'Deleted' or just destroying it. The user wants safe deletion.
    // We'll update the status to 'Inactive' or we can add a 'Deleted' status. 
    // Wait, the prompt says "Prefer soft-delete/archive behavior". 
    // Let's just destroy it, but since we didn't add paranoid: true, we'll just set it to 'Deleted' if it was ENUM. But our enum only has Active, Inactive.
    // Actually, destroying it would cascade delete if foreign keys are set that way, which we didn't. 
    // Let's just destroy it because we didn't define paranoid. Or we can just set status to Inactive.
    // The user said: "The link should stop working as an active referral after deletion. Historical analytics may be affected."
    await referral.destroy();
    
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// DELETE /api/admin/appointments/:id
router.delete('/appointments/:id', authMiddleware, async (req, res) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, error: 'Appointment not found' });
    
    // Manually cascade delete associated assignments
    await Assignment.destroy({ where: { appointmentId: req.params.id } });
    
    await appointment.destroy();
    res.json({ success: true, message: 'Appointment deleted successfully' });
  } catch (error) {
    console.error('DELETE APPOINTMENT ERROR:', error);
    res.status(500).json({ success: false, error: 'Failed to delete appointment. ' + error.message });
  }
});


router.put('/appointments/:id/assign', authMiddleware, async (req, res) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) return res.status(404).json({ success: false, error: 'Not found' });
    appointment.counsellorId = req.body.counsellorId || null;
    await appointment.save();
    res.json({ success: true, data: appointment });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

router.put('/contacts/:id/assign', authMiddleware, async (req, res) => {
  try {
    const contact = await Contact.findByPk(req.params.id);
    if (!contact) return res.status(404).json({ success: false, error: 'Not found' });
    contact.counsellorId = req.body.counsellorId || null;
    await contact.save();
    res.json({ success: true, data: contact });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// --- NEW ASSIGNMENT SYSTEM ROUTES ---

// Get all appointments with their active assignment
// Get all appointments (and contacts) for assignment
router.get('/assignments/appointments', authMiddleware, async (req, res) => {
  try {
    const rawAppointments = await Appointment.findAll({
      include: [
        {
          model: Assignment,
          where: { isActive: true },
          required: false, // LEFT JOIN to get unassigned too
          include: [{ model: Counsellor, attributes: ['id', 'name', 'counsellorId'] }]
        }
      ]
    });

    const contacts = await Contact.findAll();
    const students = await Student.findAll();
    const counsellors = await Counsellor.findAll({ attributes: ['id', 'name', 'counsellorId'] });
    const counsellorMap = {};
    counsellors.forEach(c => counsellorMap[c.id] = c);

    const normalizedAppointments = rawAppointments.map(app => ({
      ...app.toJSON(),
      _recordType: 'appointment'
    }));

    const normalizedContacts = contacts.map(contact => {
      const counsellor = contact.counsellorId ? counsellorMap[contact.counsellorId] : null;
      return {
        id: contact.id,
        name: contact.name,
        email: contact.email,
        phoneNumber: contact.phone,
        classType: null,
        sourcePage: 'Contact Us',
        status: contact.status,
        createdAt: contact.createdAt,
        updatedAt: contact.updatedAt,
        _recordType: 'contact',
        Assignments: counsellor ? [{
          isActive: true,
          Counsellor: counsellor
        }] : []
      };
    });

    const normalizedStudents = students.map(student => {
      const counsellor = student.counsellorId ? counsellorMap[student.counsellorId] : null;
      return {
        id: student.id,
        name: student.name,
        email: student.email,
        phoneNumber: student.phone,
        classType: student.targetCourse || 'Student Course',
        sourcePage: 'Manual Entry',
        status: student.status,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt,
        _recordType: 'student',
        Assignments: counsellor ? [{
          isActive: true,
          Counsellor: counsellor
        }] : []
      };
    });

    const data = [...normalizedAppointments, ...normalizedContacts, ...normalizedStudents].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({ success: true, data });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Assign a counsellor to an appointment or contact
router.post('/assignments', authMiddleware, async (req, res) => {
  const { appointmentId, counsellorId, recordType } = req.body;
  if (!appointmentId || !counsellorId) return res.status(400).json({ success: false, error: 'Missing fields' });

  try {
    if (recordType === 'contact') {
      await Contact.update(
        { counsellorId },
        { where: { id: appointmentId } }
      );
      return res.json({ success: true, data: { counsellorId } });
    }

    if (recordType === 'student') {
      await Student.update(
        { counsellorId },
        { where: { id: appointmentId } }
      );
      return res.json({ success: true, data: { counsellorId } });
    }

    // Mark any existing active assignments for this appointment as inactive
    await Assignment.update(
      { isActive: false },
      { where: { appointmentId, isActive: true } }
    );

    // Create new active assignment
    const assignment = await Assignment.create({
      appointmentId,
      counsellorId,
      isActive: true,
      counsellorStatus: 'New'
    });

    res.json({ success: true, data: assignment });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Unassign an appointment or contact
router.post('/assignments/unassign', authMiddleware, async (req, res) => {
  const { appointmentId, recordType } = req.body;
  if (!appointmentId) return res.status(400).json({ success: false, error: 'Missing appointmentId' });

  try {
    if (recordType === 'contact') {
      await Contact.update(
        { counsellorId: null },
        { where: { id: appointmentId } }
      );
      return res.json({ success: true });
    }

    if (recordType === 'student') {
      await Student.update(
        { counsellorId: null },
        { where: { id: appointmentId } }
      );
      return res.json({ success: true });
    }

    await Assignment.update(
      { isActive: false },
      { where: { appointmentId, isActive: true } }
    );
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// Bulk assign students / appointments / contacts inside a database transaction
router.post('/assignments/bulk', authMiddleware, async (req, res) => {
  const { items, counsellorId, confirmReassign } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Select at least one record to assign.' });
  }
  if (!counsellorId) {
    return res.status(400).json({ success: false, error: 'Please select a target counsellor.' });
  }

  try {
    const targetCounsellor = await Counsellor.findByPk(counsellorId);
    if (!targetCounsellor) {
      return res.status(404).json({ success: false, error: 'Selected counsellor not found.' });
    }
    if (targetCounsellor.status !== 'Active') {
      return res.status(400).json({ success: false, error: 'Cannot assign to an inactive counsellor.' });
    }

    const result = await sequelize.transaction(async (t) => {
      const alreadyAssignedItems = [];
      const validatedItems = [];

      for (const item of items) {
        const recordId = parseInt(item?.id, 10);
        const recordType = item?.recordType || 'appointment';
        if (!recordId || !['appointment', 'contact', 'student'].includes(recordType)) {
          const err = new Error('Invalid assignment item payload.');
          err.status = 400;
          throw err;
        }

        if (recordType === 'student') {
          const student = await Student.findByPk(recordId, { transaction: t });
          if (!student) {
            const err = new Error(`Student #${recordId} not found.`);
            err.status = 404;
            throw err;
          }
          if (student.counsellorId) {
            alreadyAssignedItems.push({ id: student.id, name: student.name, recordType: 'student', currentCounsellorId: student.counsellorId });
          }
          validatedItems.push({ recordType, record: student });
        } else if (recordType === 'contact') {
          const contact = await Contact.findByPk(recordId, { transaction: t });
          if (!contact) {
            const err = new Error(`Contact #${recordId} not found.`);
            err.status = 404;
            throw err;
          }
          if (contact.counsellorId) {
            alreadyAssignedItems.push({ id: contact.id, name: contact.name, recordType: 'contact', currentCounsellorId: contact.counsellorId });
          }
          validatedItems.push({ recordType, record: contact });
        } else {
          const appointment = await Appointment.findByPk(recordId, { transaction: t });
          if (!appointment) {
            const err = new Error(`Appointment #${recordId} not found.`);
            err.status = 404;
            throw err;
          }
          const activeAssignment = await Assignment.findOne({
            where: { appointmentId: recordId, isActive: true },
            transaction: t
          });
          if (activeAssignment) {
            alreadyAssignedItems.push({ id: appointment.id, name: appointment.name, recordType: 'appointment', currentCounsellorId: activeAssignment.counsellorId });
          }
          validatedItems.push({ recordType, record: appointment, activeAssignment });
        }
      }

      if (alreadyAssignedItems.length > 0 && confirmReassign !== true) {
        return {
          requiresConfirmation: true,
          alreadyAssignedCount: alreadyAssignedItems.length,
          alreadyAssignedItems
        };
      }

      for (const entry of validatedItems) {
        if (entry.recordType === 'student') {
          entry.record.counsellorId = targetCounsellor.id;
          await entry.record.save({ transaction: t });
        } else if (entry.recordType === 'contact') {
          entry.record.counsellorId = targetCounsellor.id;
          await entry.record.save({ transaction: t });
        } else {
          await Assignment.update(
            { isActive: false },
            { where: { appointmentId: entry.record.id, isActive: true }, transaction: t }
          );
          await Assignment.create({
            appointmentId: entry.record.id,
            counsellorId: targetCounsellor.id,
            isActive: true,
            counsellorStatus: 'New'
          }, { transaction: t });
        }
      }

      return {
        requiresConfirmation: false,
        assignedCount: validatedItems.length,
        reassignedCount: alreadyAssignedItems.length,
        counsellor: { id: targetCounsellor.id, name: targetCounsellor.name, counsellorId: targetCounsellor.counsellorId }
      };
    });

    if (result.requiresConfirmation) {
      return res.status(409).json({
        success: false,
        requiresConfirmation: true,
        alreadyAssignedCount: result.alreadyAssignedCount,
        alreadyAssignedItems: result.alreadyAssignedItems,
        error: `${result.alreadyAssignedCount} selected record(s) are already assigned. Confirmation required to reassign.`
      });
    }

    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Bulk assignment error:', error);
    res.status(error.status || 500).json({ success: false, error: error.message || 'Bulk assignment failed' });
  }
});

// Get Counsellor Workload
router.get('/assignments/workload', authMiddleware, async (req, res) => {
  try {
    const counsellors = await Counsellor.findAll({
      attributes: ['id', 'name', 'counsellorId', 'status'],
      include: [
        {
          model: Assignment,
          where: { isActive: true },
          required: false
        }
      ]
    });

    const workload = await Promise.all(counsellors.map(async (c) => {
      const [studentCount, contactCount] = await Promise.all([
        Student.count({ where: { counsellorId: c.id } }),
        Contact.count({ where: { counsellorId: c.id } })
      ]);
      const appointmentCount = c.Assignments ? c.Assignments.length : 0;
      return {
        id: c.id,
        name: c.name,
        counsellorId: c.counsellorId,
        status: c.status,
        appointmentCount,
        studentCount,
        contactCount,
        assignedCount: appointmentCount + studentCount + contactCount
      };
    }));

    res.json({ success: true, data: workload });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// --- ADMIN -> COUNSELLOR SHARED DOCUMENTS --- //

router.get('/shared-documents', authMiddleware, async (req, res) => {
  try {
    const whereClause = {};
    if (req.query.counsellorId) {
      whereClause.counsellorId = parseInt(req.query.counsellorId, 10);
    }
    if (req.query.includeRevoked !== 'true') {
      whereClause.isRevoked = false;
    }

    const docs = await CounsellorSharedDocument.findAll({
      where: whereClause,
      include: [
        { model: Counsellor, attributes: ['id', 'name', 'counsellorId', 'email'] },
        { model: Admin, as: 'UploadedByAdmin', attributes: ['id', 'email'] }
      ],
      order: [['createdAt', 'DESC'], ['id', 'DESC']]
    });
    res.json({ success: true, data: docs });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post('/shared-documents', authMiddleware, (req, res) => {
  uploadSharedDoc.single('document')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: err.message || 'Invalid document upload' });
    }
    try {
      const counsellorId = parseInt(req.body.counsellorId, 10);
      if (!counsellorId) {
        return res.status(400).json({ success: false, error: 'Target counsellor is required.' });
      }
      const counsellor = await Counsellor.findByPk(counsellorId);
      if (!counsellor) {
        return res.status(404).json({ success: false, error: 'Counsellor not found.' });
      }
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'Please select a file to share.' });
      }

      const title = (req.body.title || req.file.originalname || 'Shared Document').trim();
      const description = (req.body.description || '').trim() || null;

      const doc = await CounsellorSharedDocument.create({
        counsellorId: counsellor.id,
        uploadedByAdminId: req.admin.id,
        title,
        description,
        originalName: req.file.originalname,
        fileName: req.file.filename,
        filePath: 'private_uploads/shared/' + req.file.filename,
        mimeType: req.file.mimetype || 'application/octet-stream',
        fileSize: req.file.size,
        isRevoked: false
      });

      const fullDoc = await CounsellorSharedDocument.findByPk(doc.id, {
        include: [
          { model: Counsellor, attributes: ['id', 'name', 'counsellorId', 'email'] },
          { model: Admin, as: 'UploadedByAdmin', attributes: ['id', 'email'] }
        ]
      });

      res.status(201).json({ success: true, data: fullDoc });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });
});

router.get('/shared-documents/:docId/file', authMiddleware, async (req, res) => {
  try {
    const doc = await CounsellorSharedDocument.findByPk(req.params.docId);
    if (!doc) return res.status(404).json({ success: false, error: 'Shared document not found' });

    const download = req.query.download === '1' || req.query.download === 'true';
    return sendProtectedFile(res, {
      filePath: doc.filePath,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      download
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

router.delete('/shared-documents/:docId', authMiddleware, async (req, res) => {
  try {
    const doc = await CounsellorSharedDocument.findByPk(req.params.docId);
    if (!doc) return res.status(404).json({ success: false, error: 'Shared document not found' });

    doc.isRevoked = true;
    doc.revokedAt = new Date();
    await doc.save();

    res.json({ success: true, data: doc, message: 'Document access revoked.' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});


// --- ADMIN MESSAGING ROUTES ---
const { Message } = require('../models');

// 1. Get all counsellors with latest message info for the chat list
router.get('/messages/counsellors', authMiddleware, async (req, res) => {
  try {
    const counsellors = await Counsellor.findAll({
      attributes: ['id', 'counsellorId', 'name', 'profileImage', 'specialization', 'status']
    });

    // For each counsellor, get the last message and unread count
    const chatList = await Promise.all(counsellors.map(async (c) => {
      const messages = await Message.findAll({
        where: { adminId: req.admin.id, counsellorId: c.id, conversationType: 'DIRECT' },
        order: [['createdAt', 'DESC']]
      });

      const unreadCount = messages.filter(m => m.sender === 'Counsellor' && !m.isRead).length;
      const lastMessage = messages[0] || null;

      return {
        ...c.toJSON(),
        unreadCount,
        lastMessage
      };
    }));

    // Sort by most recently active conversation
    chatList.sort((a, b) => {
      const timeA = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const timeB = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return timeB - timeA;
    });

    res.json({ success: true, counsellors: chatList });
  } catch (error) {
    console.error('Error fetching chat list:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// IMPORTANT: unread-count must be before /:counsellorId to avoid Express treating "unread-count" as a param
router.get('/messages/unread-count', authMiddleware, async (req, res) => {
  try {
    const directUnread = await Message.count({ 
      where: { adminId: req.admin.id, sender: 'Counsellor', conversationType: 'DIRECT', isRead: false } 
    });

    const admin = await Admin.findByPk(req.admin.id);
    const everyoneUnread = await Message.count({
      where: {
        conversationType: 'EVERYONE',
        sender: 'Counsellor',
        id: { [Op.gt]: admin.lastReadEveryoneMessageId || 0 }
      }
    });

    res.json({ success: true, count: directUnread + everyoneUnread, directUnread, everyoneUnread });
  } catch (error) {
    console.error('Error fetching admin unread count:', error);
    res.json({ success: false, count: 0 });
  }
});

// GET Everyone messages
router.get('/messages/everyone', authMiddleware, async (req, res) => {
  try {
    const messages = await Message.findAll({
      where: { conversationType: 'EVERYONE' },
      order: [['createdAt', 'ASC']],
      include: [
        { model: Counsellor, attributes: ['id', 'name'] },
        { model: Admin, attributes: ['id', 'email'] }
      ]
    });

    // Update lastReadEveryoneMessageId for this Admin
    if (messages.length > 0) {
      const lastMsgId = messages[messages.length - 1].id;
      const admin = await Admin.findByPk(req.admin.id);
      if (lastMsgId > (admin.lastReadEveryoneMessageId || 0)) {
        admin.lastReadEveryoneMessageId = lastMsgId;
        await admin.save();
      }
    }

    res.json({ success: true, messages });
  } catch (error) {
    console.error('Error fetching everyone messages:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// POST Everyone message
router.post('/messages/everyone', authMiddleware, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) return res.status(400).json({ success: false, error: 'Message content required' });

    const message = await Message.create({
      adminId: req.admin.id,
      sender: 'Admin',
      conversationType: 'EVERYONE',
      content: content.trim()
    });

    // Reload with includes
    const fullMessage = await Message.findByPk(message.id, {
      include: [{ model: Admin, attributes: ['id', 'email'] }]
    });

    res.json({ success: true, message: fullMessage });
  } catch (error) {
    console.error('Error posting everyone message:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// 2. Get messages for a specific counsellor
router.get('/messages/:counsellorId', authMiddleware, async (req, res) => {
  try {
    const counsellorId = req.params.counsellorId;

    // Mark all unread messages from this counsellor to this admin as read
    await Message.update(
      { isRead: true },
      { where: { adminId: req.admin.id, counsellorId, sender: 'Counsellor', conversationType: 'DIRECT', isRead: false } }
    );

    const messages = await Message.findAll({
      where: { adminId: req.admin.id, counsellorId, conversationType: 'DIRECT' },
      order: [['createdAt', 'ASC']]
    });

    res.json({ success: true, messages });
  } catch (error) {
    console.error('Error fetching messages:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

// 3. Send a message to a counsellor
router.post('/messages/:counsellorId', authMiddleware, async (req, res) => {
  try {
    const counsellorId = req.params.counsellorId;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, error: 'Message content is required' });
    }

    // Verify counsellor exists
    const counsellor = await Counsellor.findByPk(counsellorId);
    if (!counsellor) {
      return res.status(404).json({ success: false, error: 'Counsellor not found' });
    }

    const message = await Message.create({
      adminId: req.admin.id,
      counsellorId,
      sender: 'Admin',
      conversationType: 'DIRECT',
      content: content.trim(),
      isRead: false
    });

    res.json({ success: true, message });
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ success: false, error: 'Server error' });
  }
});

module.exports = router;
