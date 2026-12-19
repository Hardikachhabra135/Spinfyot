const multer = require('multer');
const path = require('path');
const fs = require('fs');

const BACKEND_ROOT = path.resolve(__dirname, '..');
const PUBLIC_UPLOADS_DIR = path.join(BACKEND_ROOT, 'uploads');
const PRIVATE_STUDENTS_DIR = path.join(BACKEND_ROOT, 'private_uploads', 'students');
const PRIVATE_SHARED_DIR = path.join(BACKEND_ROOT, 'private_uploads', 'shared');

for (const dir of [PUBLIC_UPLOADS_DIR, PRIVATE_STUDENTS_DIR, PRIVATE_SHARED_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const STUDENT_ALLOWED_EXTS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx']);
const STUDENT_ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const SHARED_ALLOWED_EXTS = new Set([
  '.pdf', '.jpg', '.jpeg', '.png', '.webp',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv'
]);
const SHARED_ALLOWED_MIMES = new Set([
  ...STUDENT_ALLOWED_MIMES,
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/csv'
]);

const MIME_BY_EXT = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8'
};

function createDiskUpload({ destinationDir, allowedExts, allowedMimes, maxFileSize = 15 * 1024 * 1024 }) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      if (!fs.existsSync(destinationDir)) {
        fs.mkdirSync(destinationDir, { recursive: true });
      }
      cb(null, destinationDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
    }
  });

  return multer({
    storage,
    limits: { fileSize: maxFileSize },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mime = (file.mimetype || '').toLowerCase();
      if (!allowedExts.has(ext) || (mime && mime !== 'application/octet-stream' && !allowedMimes.has(mime))) {
        return cb(new Error(`Unsupported file type (${ext || mime}).`));
      }
      cb(null, true);
    }
  });
}

const uploadStudentDocs = createDiskUpload({
  destinationDir: PRIVATE_STUDENTS_DIR,
  allowedExts: STUDENT_ALLOWED_EXTS,
  allowedMimes: STUDENT_ALLOWED_MIMES
});

const uploadSharedDoc = createDiskUpload({
  destinationDir: PRIVATE_SHARED_DIR,
  allowedExts: SHARED_ALLOWED_EXTS,
  allowedMimes: SHARED_ALLOWED_MIMES
});

/**
 * Resolve a stored document path safely inside allowed upload directories,
 * preventing path traversal while maintaining compatibility with legacy `/uploads/...` paths.
 */
function resolveStoredFilePath(storedPath) {
  if (!storedPath || typeof storedPath !== 'string') return null;
  const cleaned = storedPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const candidate = path.resolve(BACKEND_ROOT, cleaned);

  const allowedRoots = [
    path.resolve(BACKEND_ROOT, 'private_uploads'),
    path.resolve(BACKEND_ROOT, 'uploads')
  ];

  const isInsideAllowed = allowedRoots.some((root) => {
    const rel = path.relative(root, candidate);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  });

  if (!isInsideAllowed) return null;
  return candidate;
}

function sendProtectedFile(res, { filePath, originalName, mimeType, download = false }) {
  const resolved = resolveStoredFilePath(filePath);
  if (!resolved || !fs.existsSync(resolved)) {
    return res.status(404).json({ success: false, error: 'Document file not found on server' });
  }

  const ext = path.extname(originalName || resolved).toLowerCase();
  const contentType = mimeType || MIME_BY_EXT[ext] || 'application/octet-stream';
  const safeName = (originalName || path.basename(resolved)).replace(/["\r\n]/g, '_');
  const disposition = download ? 'attachment' : 'inline';

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');

  return res.sendFile(resolved);
}

module.exports = {
  BACKEND_ROOT,
  PUBLIC_UPLOADS_DIR,
  PRIVATE_STUDENTS_DIR,
  PRIVATE_SHARED_DIR,
  MIME_BY_EXT,
  uploadStudentDocs,
  uploadSharedDoc,
  resolveStoredFilePath,
  sendProtectedFile
};
