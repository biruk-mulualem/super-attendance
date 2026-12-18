// middleware/uploadMiddleware.js
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ============================================================================
// DIRECTORY HELPERS
// ============================================================================
const ensureDirectoryExists = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

const createDirectories = () => {
  const dirs = [
    'uploads/profiles',   // employee profile photos
    'uploads/selfies',    // check-in selfies
  ];
  dirs.forEach((dir) => ensureDirectoryExists(dir));
};
createDirectories();

// ============================================================================
// SHARED FILENAME HELPER
// ============================================================================
const makeFilename = (prefix, req, file, extFallback = '.jpg') => {
  const ext = path.extname(file.originalname) || extFallback;
  const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
  const userId = req.user?.id || req.params?.id || 'unknown';
  return `${prefix}-${userId}-${unique}${ext}`;
};

// ============================================================================
// FILE FILTERS
// ============================================================================
const imageFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|webp/;
  const extname = allowedTypes.test(
    path.extname(file.originalname).toLowerCase()
  );
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) return cb(null, true);
  cb(new Error('Only image files are allowed (jpeg, jpg, png, webp)'));
};

// ============================================================================
// PROFILE PICTURE STORAGE
// ============================================================================
const profileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/profiles/';
    ensureDirectoryExists(dir);
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, makeFilename('profile', req, file));
  },
});

const uploadProfile = multer({
  storage: profileStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: imageFilter,
});

// ============================================================================
// SELFIE STORAGE (check-in)
// ============================================================================
const selfieStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/selfies/';
    ensureDirectoryExists(dir);
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, makeFilename('selfie', req, file));
  },
});

const uploadSelfie = multer({
  storage: selfieStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: imageFilter,
});

// ============================================================================
// MIDDLEWARE WRAPPERS
// These wrap the multer instances so error handling is consistent.
// ============================================================================

// Profile photo: form field name = "profilePicture"
const uploadSingleProfile = (req, res, next) => {
  uploadProfile.single('profilePicture')(req, res, (err) => {
    if (err) {
      console.error('Multer profile error:', err.message);
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });
};

// Selfie: form field name = "selfie"
const uploadSingleSelfie = (req, res, next) => {
  uploadSelfie.single('selfie')(req, res, (err) => {
    if (err) {
      console.error('Multer selfie error:', err.message);
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });
};

// Optional selfie — doesn't error if the file is missing
const uploadOptionalSelfie = (req, res, next) => {
  uploadSelfie.single('selfie')(req, res, (err) => {
    if (err) {
      console.error('Multer selfie error:', err.message);
      return res.status(400).json({ success: false, error: err.message });
    }
    next(); // continue even if no file attached
  });
};

// ============================================================================
// EXPORTS
// ============================================================================
module.exports = {
  // Middleware wrappers (use these in routes)
  uploadSingleProfile,
  uploadSingleSelfie,
  uploadOptionalSelfie,

  // Raw multer instances (advanced use)
  uploadProfile,
  uploadSelfie,

  // Utilities
  ensureDirectoryExists,
};