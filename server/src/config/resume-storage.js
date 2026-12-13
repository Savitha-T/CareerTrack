const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');

const DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_ALLOWED_FILE_SIZE = 10 * 1024 * 1024;
const STORAGE_KEY_PATTERN = /^[0-9a-f-]{36}\.pdf$/i;

function isWithinDirectory(target, directory) {
  const relative = path.relative(directory, target);
  return relative === '' ||
    (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function getResumeStorageDirectory() {
  const configured = process.env.RESUME_STORAGE_DIR || path.resolve(__dirname, '../../private-storage/resumes');
  const directory = path.resolve(path.isAbsolute(configured) ? configured : path.resolve(__dirname, '../..', configured));
  const publicDirectories = [
    path.resolve(__dirname, '../../public'),
    path.resolve(__dirname, '../../../client/public'),
  ];

  if (publicDirectories.some((publicDirectory) => isWithinDirectory(directory, publicDirectory))) {
    throw new Error('RESUME_STORAGE_DIR must not point inside a public web directory.');
  }

  return directory;
}

function getMaxResumeFileSize() {
  const configured = process.env.RESUME_MAX_FILE_SIZE_BYTES;
  const maxFileSize = configured === undefined ? DEFAULT_MAX_FILE_SIZE : Number(configured);

  if (!Number.isSafeInteger(maxFileSize) || maxFileSize < 1024 || maxFileSize > MAX_ALLOWED_FILE_SIZE) {
    throw new Error(`RESUME_MAX_FILE_SIZE_BYTES must be an integer between 1024 and ${MAX_ALLOWED_FILE_SIZE}.`);
  }

  return maxFileSize;
}

function resolveStoragePath(storageKey) {
  if (typeof storageKey !== 'string' || !STORAGE_KEY_PATTERN.test(storageKey)) {
    throw new Error('Invalid private resume storage key.');
  }

  const directory = getResumeStorageDirectory();
  const filePath = path.resolve(directory, storageKey);
  if (!isWithinDirectory(filePath, directory) || filePath === directory) {
    throw new Error('Invalid private resume storage path.');
  }
  return filePath;
}

async function ensureResumeStorageDirectory() {
  const directory = getResumeStorageDirectory();
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  return directory;
}

async function storeResumeFile(buffer) {
  if (!isValidResumePdf(buffer)) {
    const error = new Error('The uploaded file is not a valid PDF document.');
    error.status = 400;
    throw error;
  }

  const maxFileSize = getMaxResumeFileSize();
  if (buffer.length > maxFileSize) {
    const error = new Error(`The PDF exceeds the ${maxFileSize} byte upload limit.`);
    error.status = 413;
    throw error;
  }

  const storageKey = `${randomUUID()}.pdf`;
  const filePath = resolveStoragePath(storageKey);
  await ensureResumeStorageDirectory();
  await fs.writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 });
  return { storageKey, filePath };
}

async function removeResumeFile(storageKey) {
  const filePath = resolveStoragePath(storageKey);
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

function sanitizeOriginalFileName(originalName) {
  const fileName = path.basename(String(originalName || 'resume.pdf'))
    .replace(/[^\w .()-]/g, '_')
    .replace(/^\.+/, '')
    .trim();

  if (!fileName || !/\.pdf$/i.test(fileName)) {
    const error = new Error('Upload a PDF file with a .pdf extension.');
    error.status = 400;
    throw error;
  }

  return fileName.slice(0, 255);
}

function isValidResumePdf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    return false;
  }
  return buffer.subarray(Math.max(0, buffer.length - 1024)).toString('latin1').includes('%%EOF');
}

module.exports = {
  getMaxResumeFileSize,
  getResumeStorageDirectory,
  isValidResumePdf,
  removeResumeFile,
  resolveStoragePath,
  sanitizeOriginalFileName,
  storeResumeFile,
};
