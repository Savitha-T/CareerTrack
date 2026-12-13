const multer = require('multer');
const { getMaxResumeFileSize } = require('../config/resume-storage');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fileSize: getMaxResumeFileSize(),
  },
  fileFilter(_request, file, callback) {
    if (file.mimetype !== 'application/pdf' || !/\.pdf$/i.test(file.originalname)) {
      const error = new Error('Upload a PDF file with a .pdf extension.');
      error.status = 400;
      callback(error);
      return;
    }
    callback(null, true);
  },
});

function parseResumeUpload(request, response, next) {
  upload.single('file')(request, response, (error) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      response.status(status).json({
        success: false,
        message: status === 413 ? 'The uploaded file exceeds the configured size limit.' : 'Invalid resume upload.',
      });
      return;
    }

    if (error.status === 400) {
      response.status(400).json({ success: false, message: error.message });
      return;
    }

    next(error);
  });
}

module.exports = parseResumeUpload;
