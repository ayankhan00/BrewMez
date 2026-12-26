export const STAFF_ROLES = ['owner', 'manager', 'floor', 'bar', 'kitchen'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ORDER_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'cancelled',
  'expired',
  'completed',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const TICKET_STATUSES = ['new', 'preparing', 'ready', 'served', 'cancelled'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const STATIONS = ['bar', 'kitchen'] as const;
export type Station = (typeof STATIONS)[number];

export const PAYMENT_PREFS = ['table', 'counter'] as const;
export type PaymentPref = (typeof PAYMENT_PREFS)[number];

export const PAYMENT_METHODS = ['cash', 'card', 'wallet', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const REJECT_REASONS = {
  table_empty: 'Table is empty',
  item_unavailable: 'Item unavailable',
  duplicate_order: 'Duplicate order',
  other: 'Other',
} as const;
export type RejectReason = keyof typeof REJECT_REASONS;

export const ERROR_CODES = [
  'validation_failed',
  'unauthorized',
  'session_expired',
  'forbidden',
  'password_change_required',
  'device_blocked',
  'bill_not_available',
  'table_not_found',
  'not_found',
  'ordering_closed',
  'item_unavailable',
  'option_unavailable',
  'order_not_pending',
  'order_expired',
  'pending_orders_exist',
  'invalid_transition',
  'amount_mismatch',
  'table_has_open_session',
  'reopen_window_passed',
  'idempotency_conflict',
  'item_invalid',
  'size_invalid',
  'option_invalid',
  'option_rules_violated',
  'order_cap_exceeded',
  'pending_limit',
  'rate_limited',
  'internal_error',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** HTTP status for each stable error code (spec section 8.4). */
export const ERROR_HTTP: Record<ErrorCode, number> = {
  validation_failed: 400,
  unauthorized: 401,
  session_expired: 401,
  forbidden: 403,
  password_change_required: 403,
  device_blocked: 403,
  bill_not_available: 403,
  table_not_found: 404,
  not_found: 404,
  ordering_closed: 409,
  item_unavailable: 409,
  option_unavailable: 409,
  order_not_pending: 409,
  order_expired: 409,
  pending_orders_exist: 409,
  invalid_transition: 409,
  amount_mismatch: 409,
  table_has_open_session: 409,
  reopen_window_passed: 409,
  idempotency_conflict: 409,
  item_invalid: 422,
  size_invalid: 422,
  option_invalid: 422,
  option_rules_violated: 422,
  order_cap_exceeded: 422,
  pending_limit: 429,
  rate_limited: 429,
  internal_error: 500,
};
