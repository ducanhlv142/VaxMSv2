export const ROLES = ['admin', 'staff', 'doctor', 'customer'] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['active', 'locked'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const GENDERS = ['male', 'female', 'other'] as const;
export type Gender = (typeof GENDERS)[number];

export const RELATIONSHIPS = [
  'self',
  'child',
  'spouse',
  'parent',
  'sibling',
  'grandparent',
  'other',
] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

export const VACCINE_STATUSES = ['active', 'inactive'] as const;
export type VaccineStatus = (typeof VACCINE_STATUSES)[number];

export const SLOT_STATUSES = ['open', 'closed'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export const APPOINTMENT_STATUSES = [
  'pending_payment', // online payment chosen, slot held until paymentDeadline
  'confirmed',
  'checked_in',
  'completed',
  'cancelled',
  'expired', // not paid in time
  'no_show',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];
/** Statuses that hold a seat in their slot. */
export const SEAT_HOLDING: readonly AppointmentStatus[] = [
  'pending_payment',
  'confirmed',
  'checked_in',
  'completed',
];

export const PAYMENT_METHODS = ['at_center', 'vnpay', 'momo'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type OnlineProvider = Exclude<PaymentMethod, 'at_center'>;

export const PAYMENT_STATUSES = [
  'unpaid',
  'paid',
  'refund_pending',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const TRANSACTION_STATUSES = ['pending', 'succeeded', 'failed'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
