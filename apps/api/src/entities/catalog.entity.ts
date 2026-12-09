import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { VaccineStatus } from './enums.js';

@Entity('vaccine_categories')
export class VaccineCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 140 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}

@Entity('vaccines')
export class Vaccine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'category_id', type: 'int', nullable: true })
  categoryId: number | null;

  @ManyToOne(() => VaccineCategory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'category_id' })
  category?: VaccineCategory | null;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 180 })
  slug: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  manufacturer: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  origin: string | null;

  /** What it prevents, in a few words ("Cúm mùa", "Sởi - Quai bị - Rubella"). */
  @Column({ type: 'varchar', length: 255, nullable: true })
  prevents: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'image_url', type: 'varchar', length: 500, nullable: true })
  imageUrl: string | null;

  /** Price of one dose, in VND. */
  @Column({ type: 'int', unsigned: true })
  price: number;

  @Column({
    name: 'min_age_months',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  minAgeMonths: number | null;

  @Column({
    name: 'max_age_months',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  maxAgeMonths: number | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: VaccineStatus;

  @OneToMany(() => VaccineDose, (d) => d.vaccine)
  doses?: VaccineDose[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

/** One step of a vaccine's schedule (phác đồ): dose N, given at least `minDaysAfterPrevious` after dose N-1. */
@Entity('vaccine_doses')
@Index(['vaccineId', 'doseNumber'], { unique: true })
export class VaccineDose {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'vaccine_id', type: 'varchar', length: 36 })
  vaccineId: string;

  @ManyToOne(() => Vaccine, (v) => v.doses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'vaccine_id' })
  vaccine?: Vaccine;

  @Column({ name: 'dose_number', type: 'tinyint', unsigned: true })
  doseNumber: number;

  @Column({ type: 'varchar', length: 120, nullable: true })
  label: string | null;

  /** Minimum days after the previous dose (0 for dose 1). */
  @Column({
    name: 'min_days_after_previous',
    type: 'int',
    unsigned: true,
    default: 0,
  })
  minDaysAfterPrevious: number;

  /** Recommended days after the previous dose, for reminders. */
  @Column({
    name: 'recommended_days_after_previous',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  recommendedDaysAfterPrevious: number | null;
}

@Entity('centers')
export class Center {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  address: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

/** Doses received for one vaccine at one center, from one manufacturing lot. */
@Entity('inventory_lots')
@Index(['vaccineId', 'centerId', 'lotNumber'], { unique: true })
export class InventoryLot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'vaccine_id', type: 'varchar', length: 36 })
  vaccineId: string;

  @ManyToOne(() => Vaccine, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vaccine_id' })
  vaccine?: Vaccine;

  @Index()
  @Column({ name: 'center_id', type: 'varchar', length: 36 })
  centerId: string;

  @ManyToOne(() => Center, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'center_id' })
  center?: Center;

  @Column({ name: 'lot_number', type: 'varchar', length: 60 })
  lotNumber: string;

  @Index()
  @Column({ name: 'expiry_date', type: 'date' })
  expiryDate: string;

  @Column({ name: 'received_quantity', type: 'int', unsigned: true })
  receivedQuantity: number;

  /** Doses left. */
  @Column({ type: 'int', unsigned: true })
  quantity: number;

  @CreateDateColumn({ name: 'received_at' })
  receivedAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
