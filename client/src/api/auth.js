import client from './client';

export const login = (data) => client.post('/auth/login', data).then((res) => res.data);

export const register = (data) => client.post('/auth/register', data).then((res) => res.data);

export const updateProfile = (data) => client.put('/auth/me', data).then((res) => res.data);