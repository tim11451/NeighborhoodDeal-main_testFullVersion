import client from './client';

export const fetchOrganizerGroups = (params) => client.get('/organizer/groups', { params }).then((res) => res.data);

export const createGroup = (data) => client.post('/organizer/groups', data).then((res) => res.data);

export const updateGroup = (id, data) => client.put(`/organizer/groups/${id}`, data).then((res) => res.data);

export const createGroupItem = (groupId, data) =>
  client.post(`/organizer/groups/${groupId}/items`, data).then((res) => res.data);

export const updateGroupItem = (id, data) => client.put(`/organizer/items/${id}`, data).then((res) => res.data);

export const removeGroupItem = (id) => client.delete(`/organizer/items/${id}`).then((res) => res.data);

export const fetchOrganizerOrders = (params) => client.get('/organizer/orders', { params }).then((res) => res.data);

export const fetchOrganizerOrder = (id) => client.get(`/organizer/orders/${id}`).then((res) => res.data);

export const updateOrganizerOrderStatus = (id, status) =>
  client.put(`/organizer/orders/${id}/status`, { status }).then((res) => res.data);