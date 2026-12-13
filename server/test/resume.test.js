const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const mongoose = require('mongoose');
const { Resume } = require('../src/models');
const {
  getMaxResumeFileSize,
  getResumeStorageDirectory,
  isValidResumePdf,
  resolveStoragePath,
  sanitizeOriginalFileName,
} = require('../src/config/resume-storage');

test('resume storage accepts only bounded PDF uploads and safe storage keys', () => {
  const validPdf = Buffer.from('%PDF-1.7\nResume test document\n%%EOF');
  assert.equal(isValidResumePdf(validPdf), true);
  assert.equal(isValidResumePdf(Buffer.from('not a PDF')), false);
  assert.equal(isValidResumePdf(Buffer.from('%PDF-1.7 incomplete')), false);
  assert.throws(() => resolveStoragePath('../private.pdf'), /Invalid private resume storage key/);
  assert.equal(sanitizeOriginalFileName('..\\resume.pdf'), 'resume.pdf');
  assert.throws(() => sanitizeOriginalFileName('resume.docx'), /PDF file/);
});

test('resume storage configuration rejects public directories and invalid file-size settings', () => {
  const previousStorageDir = process.env.RESUME_STORAGE_DIR;
  const previousMaxFileSize = process.env.RESUME_MAX_FILE_SIZE_BYTES;
  try {
    process.env.RESUME_STORAGE_DIR = path.resolve(__dirname, '../../client/public/uploads');
    assert.throws(() => getResumeStorageDirectory(), /must not point inside a public web directory/);

    delete process.env.RESUME_STORAGE_DIR;
    process.env.RESUME_MAX_FILE_SIZE_BYTES = 'not-a-number';
    assert.throws(() => getMaxResumeFileSize(), /must be an integer/);
    process.env.RESUME_MAX_FILE_SIZE_BYTES = String(10 * 1024 * 1024 + 1);
    assert.throws(() => getMaxResumeFileSize(), /must be an integer/);
    process.env.RESUME_MAX_FILE_SIZE_BYTES = '1048576';
    assert.equal(getMaxResumeFileSize(), 1048576);
  } finally {
    if (previousStorageDir === undefined) delete process.env.RESUME_STORAGE_DIR;
    else process.env.RESUME_STORAGE_DIR = previousStorageDir;
    if (previousMaxFileSize === undefined) delete process.env.RESUME_MAX_FILE_SIZE_BYTES;
    else process.env.RESUME_MAX_FILE_SIZE_BYTES = previousMaxFileSize;
  }
});

test('resume serialization never exposes external URLs or private storage keys', async () => {
  const resume = new Resume({
    studentProfile: new mongoose.Types.ObjectId(),
    title: 'Private resume',
    fileName: 'resume.pdf',
    fileUrl: 'https://files.example.invalid/resume.pdf',
    storageKey: '38f9474b-4458-4d67-8fb4-87060ad7c647.pdf',
    pendingCleanupKeys: ['8a6acaf9-b272-4288-b12e-8ff3b0f383b4.pdf'],
    contentType: 'application/pdf',
    sizeBytes: 1200,
    isPrimary: true,
  });
  await resume.validate();

  const json = JSON.stringify(resume);
  assert.equal(json.includes('files.example.invalid'), false);
  assert.equal(json.includes('storageKey'), false);
  assert.equal(json.includes('38f9474b-4458-4d67-8fb4-87060ad7c647.pdf'), false);
  assert.equal(json.includes('pendingCleanupKeys'), false);
});
