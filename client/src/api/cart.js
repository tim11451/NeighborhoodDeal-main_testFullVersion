import client from './client';

export const fetchCart = () => client.get('/cart').then((res) => res.data);

export const addCartItem = (data) => client.post('/cart/items', data).then((res) => res.data);

export const updateCartItem = (id, data) => client.put(`/cart/items/${id}`, data).then((res) => res.data);

export const removeCartItem = (id) => client.delete(`/cart/items/${id}`).then((res) => res.data);