import client from './client';

// Multipart upload: axios sets the boundary header itself, so no Content-Type is passed
export const uploadImage = (file) => {
  const body = new FormData();
  body.append('file', file);
  return client.post('/uploads/images', body).then((res) => res.data);
};