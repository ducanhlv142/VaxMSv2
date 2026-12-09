import { AuditLog } from './audit-log.entity.js';
import { AuthSession } from './auth-session.entity.js';
import {
  Appointment,
  PaymentTransaction,
  Slot,
  VaccinationRecord,
} from './booking.entity.js';
import {
  Center,
  InventoryLot,
  Vaccine,
  VaccineCategory,
  VaccineDose,
} from './catalog.entity.js';
import { ChatMessage, Conversation } from './chat.entity.js';
import { EmailToken } from './email-token.entity.js';
import { NotificationLog } from './notification-log.entity.js';
import { Patient } from './patient.entity.js';
import { User } from './user.entity.js';

export * from './enums.js';
export {
  Appointment,
  AuditLog,
  AuthSession,
  Center,
  ChatMessage,
  Conversation,
  EmailToken,
  InventoryLot,
  NotificationLog,
  Patient,
  PaymentTransaction,
  Slot,
  User,
  VaccinationRecord,
  Vaccine,
  VaccineCategory,
  VaccineDose,
};
export { toPublicUser, type PublicUser } from './user.entity.js';

export const ENTITIES = [
  User,
  AuthSession,
  EmailToken,
  Patient,
  AuditLog,
  VaccineCategory,
  Vaccine,
  VaccineDose,
  Center,
  InventoryLot,
  Slot,
  Appointment,
  PaymentTransaction,
  VaccinationRecord,
  Conversation,
  ChatMessage,
  NotificationLog,
];
