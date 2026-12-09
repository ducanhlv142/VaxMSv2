// Shapes the API returns (see apps/api/src/entities).
export type Role = 'admin' | 'staff' | 'doctor' | 'customer';

export interface Me {
  id: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  phone: string | null;
  role: Role;
  status: 'active' | 'locked';
  createdAt: string;
  googleLinked: boolean;
  hasPassword?: boolean;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Category { id: number; name: string; slug: string; description: string | null }
export interface Dose { id: number; doseNumber: number; label: string | null; minDaysAfterPrevious: number; recommendedDaysAfterPrevious: number | null }
export interface Vaccine {
  id: string;
  name: string;
  slug: string;
  categoryId: number | null;
  category?: Category | null;
  manufacturer: string | null;
  origin: string | null;
  prevents: string | null;
  description: string | null;
  imageUrl: string | null;
  price: number;
  minAgeMonths: number | null;
  maxAgeMonths: number | null;
  status: 'active' | 'inactive';
  doses?: Dose[];
  doseCount?: number;
  inStock?: boolean;
}

export interface Center { id: string; name: string; address: string; phone: string | null; active: boolean }

export interface Slot {
  id: string;
  centerId: string;
  center?: Center;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
  bookedCount: number;
  status: 'open' | 'closed';
  available: number;
}

export type Gender = 'male' | 'female' | 'other';
export type Relationship = 'self' | 'child' | 'spouse' | 'parent' | 'sibling' | 'grandparent' | 'other';
export interface Patient {
  id: string;
  ownerId: string;
  relationship: Relationship;
  fullName: string;
  dateOfBirth: string | null;
  gender: Gender | null;
  phone: string | null;
  address: string | null;
  medicalNotes: string | null;
}

export type AppointmentStatus = 'pending_payment' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled' | 'expired' | 'no_show';
export type PaymentMethod = 'at_center' | 'vnpay' | 'momo';
export type PaymentStatus = 'unpaid' | 'paid' | 'refund_pending' | 'refunded';
export interface Appointment {
  id: string;
  code: string;
  patientId: string;
  patient?: Patient;
  vaccineId: string;
  vaccine?: Vaccine;
  doseNumber: number;
  slotId: string;
  slot?: Slot & { center?: Center };
  status: AppointmentStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  price: number;
  paymentDeadline: string | null;
  rescheduleCount: number;
  cancelReason: string | null;
  createdAt: string;
}

export type DoseState = 'done' | 'booked' | 'upcoming' | 'due' | 'overdue' | 'later';
export interface DoseLine {
  doseNumber: number;
  label: string | null;
  state: DoseState;
  date: string | null;
  earliestDate?: string;
  recommendedDate?: string;
  source?: 'center' | 'external';
  appointmentId?: string;
}
export interface VaccineSchedule { vaccine: { id: string; name: string; slug: string }; doses: DoseLine[]; complete: boolean }

export interface VaccinationRecord {
  id: string;
  patientId: string;
  vaccineId: string;
  vaccine?: Vaccine;
  doseNumber: number;
  administeredAt: string;
  source: 'center' | 'external';
  place: string | null;
  lot?: { lotNumber: string } | null;
  centerId: string | null;
}

export interface Lot {
  id: string;
  vaccineId: string;
  vaccine?: Vaccine;
  centerId: string;
  center?: Center;
  lotNumber: string;
  expiryDate: string;
  receivedQuantity: number;
  quantity: number;
  expired: boolean;
  expiringSoon: boolean;
}

export interface ChatMessage { id: string; conversationId: string; senderSide: 'customer' | 'staff'; senderName: string; body: string; createdAt: string }
export interface Conversation {
  id: string;
  customerId: string;
  customer?: Me;
  assignedStaffId: string | null;
  assignedStaff?: Me | null;
  status: 'open' | 'closed';
  lastMessageAt: string | null;
  unread?: boolean;
  lastMessage?: string | null;
}

export interface Dashboard {
  range: { from: string; to: string; centerId: string | null };
  revenue: { total: number; byDay: { day: string; revenue: number; count: number }[] };
  injections: { total: number; byDay: { day: string; count: number }[] };
  appointments: { total: number; byStatus: Partial<Record<AppointmentStatus, number>>; cancellationRate: number; noShowRate: number };
  today: { booked: number; arrived: number };
  topVaccines: { id: string; name: string; injections: number }[];
  lowStock: { vaccineId: string; vaccineName: string; centerId: string; centerName: string; available: number }[];
  expiringLots: { id: string; lotNumber: string; expiryDate: string; quantity: number; vaccineName: string; centerName: string }[];
  pendingRefunds: number;
  unreadChats: number;
}
