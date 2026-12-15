import client from './client';

export const fetchMessageSummary = () => client.get('/messages/summary').then((res) => res.data);

export const fetchConversations = () => client.get('/messages/conversations').then((res) => res.data);

export const fetchThread = (peerId) => client.get(`/messages/thread/${peerId}`).then((res) => res.data);

export const sendMessage = (data) => client.post('/messages', data).then((res) => res.data);

export const markThreadRead = (peerId) => client.post(`/messages/thread/${peerId}/read`).then((res) => res.data);

export const fetchNotifications = (params) =>
  client.get('/messages/notifications', { params }).then((res) => res.data);

export const markNotificationsRead = () =>
  client.post('/messages/notifications/read').then((res) => res.data);