import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Center, InventoryLot, Vaccine } from './catalog.entity.js';
import type {
  AppointmentStatus,
  OnlineProvider,
  PaymentMethod,
  PaymentStatus,
  SlotStatus,
  TransactionStatus,
} from './enums.js';
import { Patient } from './patient.entity.js';
import { User } from './user.entity.js';

/** A time window at a center with a number of seats. `bookedCount` only changes by conditional UPDATEs. */
@Entity('slots')
@Index(['centerId', 'date', 'startTime'], { unique: true })
export class Slot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'center_id', type: 'varchar', length: 36 })
  centerId: string;

  @ManyToOne(() => Center, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'center_id' })
  center?: Center;

  /** Local date in Vietnam (UTC+7), YYYY-MM-DD. */
  @Index()
  @Column({ type: 'date' })
  date: string;

  /** Local time HH:MM:SS. */
  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @Column({ name: 'end_time', type: 'time' })
  endTime: string;

  @Column({ type: 'int', unsigned: true })
  capacity: number;

  @Column({ name: 'booked_count', type: 'int', unsigned: true, default: 0 })
  bookedCount: number;

  @Column({ type: 'varchar', length: 10, default: 'open' })
  status: SlotStatus;
}

@Entity('appointments')
@Index(['patientId', 'vaccineId', 'doseNumber'])
@Index(['status', 'paymentDeadline'])
export class Appointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Short code printed on the ticket and in the QR code. */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 16 })
  code: string;

  @Column({ name: 'patient_id', type: 'varchar', length: 36 })
  patientId: string;

  @ManyToOne(() => Patient, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_id' })
  patient?: Patient;

  @Index()
  @Column({ name: 'booked_by_id', type: 'varchar', length: 36 })
  bookedById: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'booked_by_id' })
  bookedBy?: User;

  @Column({ name: 'vaccine_id', type: 'varchar', length: 36 })
  vaccineId: string;

  @ManyToOne(() => Vaccine, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vaccine_id' })
  vaccine?: Vaccine;

  @Column({ name: 'dose_number', type: 'tinyint', unsigned: true, default: 1 })
  doseNumber: number;

  @Index()
  @Column({ name: 'slot_id', type: 'varchar', length: 36 })
  slotId: string;

  @ManyToOne(() => Slot, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'slot_id' })
  slot?: Slot;

  @Column({ type: 'varchar', length: 20 })
  status: AppointmentStatus;

  @Column({ name: 'payment_method', type: 'varchar', length: 20 })
  paymentMethod: PaymentMethod;

  @Column({
    name: 'payment_status',
    type: 'varchar',
    length: 20,
    default: 'unpaid',
  })
  paymentStatus: PaymentStatus;

  /** Price of the dose when booked, in VND. */
  @Column({ type: 'int', unsigned: true })
  price: number;

  /** Online payments: the slot is released if not paid by then. */
  @Column({
    name: 'payment_deadline',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  paymentDeadline: Date | null;

  @Column({
    name: 'reschedule_count',
    type: 'tinyint',
    unsigned: true,
    default: 0,
  })
  rescheduleCount: number;

  @Column({
    name: 'cancel_reason',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  cancelReason: string | null;

  @Column({
    name: 'cancelled_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  cancelledAt: Date | null;

  @Column({
    name: 'checked_in_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  checkedInAt: Date | null;

  /** When the money came in (gateway confirmation or cash at the desk): revenue is counted on this date. */
  @Index()
  @Column({ name: 'paid_at', type: 'datetime', precision: 3, nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

/**
 * One attempt to pay an appointment online. Every "Pay" click is a new row
 * with a new `txnRef` (the order id sent to the gateway), so a paid
 * transaction can never be presented again for another appointment.
 */
@Entity('payment_transactions')
export class PaymentTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'txn_ref', type: 'varchar', length: 64 })
  txnRef: string;

  @Index()
  @Column({ name: 'appointment_id', type: 'varchar', length: 36 })
  appointmentId: string;

  @ManyToOne(() => Appointment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'appointment_id' })
  appointment?: Appointment;

  /** `mock` in development. */
  @Column({ type: 'varchar', length: 10 })
  provider: OnlineProvider | 'mock';

  /** `sandbox`, `production` or `mock`: which money this was. */
  @Column({ type: 'varchar', length: 12 })
  mode: string;

  @Column({ type: 'int', unsigned: true })
  amount: number;

  @Column({ type: 'varchar', length: 12, default: 'pending' })
  status: TransactionStatus;

  @Column({
    name: 'provider_transaction_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  providerTransactionId: string | null;

  /** Gateway result code of the last callback or query. */
  @Column({ name: 'result_code', type: 'varchar', length: 16, nullable: true })
  resultCode: string | null;

  @Column({ name: 'raw_result', type: 'json', nullable: true })
  rawResult: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({
    name: 'completed_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  completedAt: Date | null;
}

/** A dose someone received: the electronic vaccination book. */
@Entity('vaccination_records')
@Index(['patientId', 'vaccineId', 'doseNumber'])
export class VaccinationRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'varchar', length: 36 })
  patientId: string;

  @ManyToOne(() => Patient, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_id' })
  patient?: Patient;

  @Column({ name: 'vaccine_id', type: 'varchar', length: 36 })
  vaccineId: string;

  @ManyToOne(() => Vaccine, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vaccine_id' })
  vaccine?: Vaccine;

  @Column({ name: 'dose_number', type: 'tinyint', unsigned: true })
  doseNumber: number;

  /** `center`: given here, from an appointment. `external`: entered by the family, given elsewhere (not verified). */
  @Column({ type: 'varchar', length: 10, default: 'center' })
  source: 'center' | 'external';

  /** Where an external dose was given. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  place: string | null;

  @Column({ name: 'administered_at', type: 'datetime', precision: 3 })
  administeredAt: Date;

  @Index({ unique: true })
  @Column({
    name: 'appointment_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  appointmentId: string | null;

  @Column({ name: 'lot_id', type: 'varchar', length: 36, nullable: true })
  lotId: string | null;

  @ManyToOne(() => InventoryLot, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lot_id' })
  lot?: InventoryLot | null;

  @Column({ name: 'center_id', type: 'varchar', length: 36, nullable: true })
  centerId: string | null;

  @Column({
    name: 'administered_by_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  administeredById: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
