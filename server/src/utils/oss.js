const OSS = require('ali-oss');

const MAX_IMAGE_SIZE = Number(process.env.OSS_MAX_IMAGE_SIZE) || 5 * 1024 * 1024;

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

// Content is sniffed from magic bytes; the browser supplied file type is not trusted
function detectImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }
  const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { contentType: 'image/png', extension: 'png' };
  }
  return null;
}

// Object key mirrors the old service: images/<date>/<userId>/<uuid>.<ext>
async function uploadImage({ buffer, contentType, extension, userId }) {
  const client = new OSS({
    endpoint: required('OSS_ENDPOINT'),
    accessKeyId: required('OSS_ACCESS_KEY_ID'),
    accessKeySecret: required('OSS_ACCESS_KEY_SECRET'),
    bucket: required('OSS_BUCKET'),
  });
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const objectName = `images/${date}/${userId}/${crypto.randomUUID()}.${extension}`;
  await client.put(objectName, buffer, { mime: contentType });
  const baseUrl = required('OSS_PUBLIC_BASE_URL').replace(/\/+$/, '');
  return `${baseUrl}/${objectName}`;
}

module.exports = { MAX_IMAGE_SIZE, detectImageType, uploadImage };