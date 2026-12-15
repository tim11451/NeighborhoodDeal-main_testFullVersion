export function formatPrice(value) {
  return `$${Number(value).toFixed(2)}`;
}

export function formatDate(value) {
  return value ? String(value).replace('T', ' ').slice(0, 16) : '';
}

export const GROUP_STATUS_LABELS = {
  OPEN: 'Open',
  CLOSED: 'Closed',
  ENDED: 'Ended',
};

export const ORDER_STATUS_LABELS = {
  PENDING_PAYMENT: 'Pending payment',
  PAID: 'Paid',
  READY: 'Ready for pickup',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

export const ITEM_RESULT_LABELS = {
  PENDING: 'Pending',
  SUCCESS: 'Reached',
  FAILED: 'Failed',
};

export const GROUP_RESULT_LABELS = {
  PENDING: 'Pending',
  SUCCESS: 'Formed',
  FAILED: 'Not formed',
};

export const ORDER_STATUS_TONES = {
  PENDING_PAYMENT: 'pending',
  PAID: 'paid',
  READY: 'ready',
  COMPLETED: 'completed',
  CANCELLED: 'muted',
  REFUNDED: 'refunded',
};

const GROUP_TONES = ['peach', 'mint', 'sand', 'sky'];

export function groupTone(seed) {
  return GROUP_TONES[Number(seed) % GROUP_TONES.length];
}
