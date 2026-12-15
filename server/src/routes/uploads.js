const express = require('express');
const multer = require('multer');
const { authRequired } = require('../middleware/auth');
const { MAX_IMAGE_SIZE, detectImageType, uploadImage } = require('../utils/oss');

const router = express.Router();

const MAX_LABEL = `${Math.round(MAX_IMAGE_SIZE / 1024 / 1024)}MB`;

// Images are small and forwarded straight to OSS, so they never touch disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
});

function singleFile(field) {
  const middleware = upload.single(field);
  return (req, res, next) =>
    middleware(req, res, (err) => {
      if (!err) {
        return next();
      }
      const message = err.code === 'LIMIT_FILE_SIZE' ? `Image must be ${MAX_LABEL} or smaller` : 'Image upload failed';
      return res.status(400).json({ message });
    });
}

// Shared by item photos and avatars; the returned URL is what the forms store
router.post('/images', authRequired, singleFile('file'), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ message: 'Please choose an image to upload' });
  }
  const type = detectImageType(file.buffer);
  if (!type) {
    return res.status(400).json({ message: 'Only JPG and PNG images are supported' });
  }
  if (file.mimetype !== type.contentType) {
    return res.status(400).json({ message: 'Image content does not match its file type' });
  }
  try {
    const url = await uploadImage({ buffer: file.buffer, ...type, userId: req.user.id });
    res.status(201).json({ url });
  } catch (err) {
    console.error('OSS upload failed:', err.message);
    res.status(500).json({ message: 'Image upload failed, please try again' });
  }
});

module.exports = router;