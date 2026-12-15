import client from './client';

export const fetchGroups = (params) => client.get('/groups', { params }).then((res) => res.data);

export const fetchCategories = () => client.get('/groups/categories').then((res) => res.data);

export const fetchGroup = (id) => client.get(`/groups/${id}`).then((res) => res.data);

export const fetchGroupItems = (id) => client.get(`/groups/${id}/items`).then((res) => res.data);

export const fetchItemDetail = (id) => client.get(`/groups/items/${id}`).then((res) => res.data);