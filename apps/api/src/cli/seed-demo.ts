// Fills an EMPTY development database with demo data: node dist/cli/seed-demo.js
// Refused when NODE_ENV=production or when the database already has vaccines.
import { NestFactory } from '@nestjs/core';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { slugify } from '../common/utils/slug.js';
import { addDays, isoWeekday, vnToday } from '../common/utils/vn-time.js';
import {
  Appointment,
  Center,
  InventoryLot,
  Patient,
  Slot,
  User,
  VaccinationRecord,
  Vaccine,
  VaccineCategory,
  VaccineDose,
  type Role,
} from '../entities/index.js';

if (process.env.NODE_ENV === 'production') {
  console.error('seed-demo is for development only');
  process.exit(1);
}

const PASSWORD = 'Demo@1234';
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
await app.init();
const db = app.get(DataSource);
const hasher = app.get(PasswordHasher);

if ((await db.getRepository(Vaccine).count()) > 0) {
  console.error('The database already has vaccines: seed-demo only fills an empty one.');
  await app.close();
  process.exit(1);
}

const today = vnToday();
const hash = await hasher.hash(PASSWORD);
const users: Record<string, User> = {};
for (const [email, fullName, role] of [
  ['admin@vaxms.local', 'Quản Trị Viên', 'admin'],
  ['staff@vaxms.local', 'Tú Vân', 'staff'],
  ['doctor@vaxms.local', 'BS. Minh Châu', 'doctor'],
  ['lan@vaxms.local', 'Nguyễn Thị Lan', 'customer'],
] as [string, string, Role][]) {
  const repo = db.getRepository(User);
  users[role] = await repo.save(repo.create({ email, fullName, role, status: 'active', emailVerified: true, passwordHash: hash, phone: role === 'customer' ? '0905123456' : null }));
}

const pRepo = db.getRepository(Patient);
const lan = await pRepo.save(pRepo.create({ ownerId: users.customer.id, relationship: 'self', fullName: 'Nguyễn Thị Lan', dateOfBirth: '1994-03-12', gender: 'female', phone: '0905123456' }));
const na = await pRepo.save(pRepo.create({ ownerId: users.customer.id, relationship: 'child', fullName: 'Bé Na', dateOfBirth: addDays(today, -125), gender: 'female' }));
const ba = await pRepo.save(pRepo.create({ ownerId: users.customer.id, relationship: 'parent', fullName: 'Nguyễn Văn Ba', dateOfBirth: '1965-11-20', gender: 'male', medicalNotes: 'Tăng huyết áp, đang dùng thuốc' }));

const centers = await db.getRepository(Center).save([
  { name: 'VaxMS Hải Châu', address: '12 Bạch Đằng, Hải Châu, Đà Nẵng', phone: '02363123456' },
  { name: 'VaxMS Sơn Trà', address: '88 Ngô Quyền, Sơn Trà, Đà Nẵng', phone: '02363654321' },
]);

const cats = await db.getRepository(VaccineCategory).save(
  ['Trẻ em', 'Người lớn', 'Phụ nữ', 'Người cao tuổi'].map((name) => ({ name, slug: slugify(name), description: null })),
);
const cat = (n: string) => cats.find((c) => c.name === n)!.id;

type Def = { name: string; prevents: string; manufacturer: string; origin: string; price: number; cat: string; min?: number; max?: number; doses: [number, number | null][] };
const defs: Def[] = [
  { name: '6 trong 1', prevents: 'Bạch hầu, ho gà, uốn ván, bại liệt, viêm gan B, Hib', manufacturer: 'Sanofi Pasteur', origin: 'Pháp', price: 1_015_000, cat: 'Trẻ em', min: 2, max: 72, doses: [[0, null], [28, 30], [28, 30], [180, 365]] },
  { name: 'Rota virus', prevents: 'Tiêu chảy cấp do Rota virus', manufacturer: 'GSK', origin: 'Bỉ', price: 825_000, cat: 'Trẻ em', min: 2, max: 8, doses: [[0, null], [28, 30]] },
  { name: 'Phế cầu 13', prevents: 'Viêm phổi, viêm màng não, viêm tai giữa do phế cầu', manufacturer: 'Pfizer', origin: 'Bỉ', price: 1_190_000, cat: 'Trẻ em', min: 2, doses: [[0, null], [28, 56], [56, 180]] },
  { name: 'Sởi – Quai bị – Rubella', prevents: 'Sởi, quai bị, rubella', manufacturer: 'MSD', origin: 'Mỹ', price: 445_000, cat: 'Trẻ em', min: 9, doses: [[0, null], [28, 1095]] },
  { name: 'Cúm mùa tứ giá', prevents: 'Cúm mùa, nên tiêm nhắc mỗi năm', manufacturer: 'Sanofi Pasteur', origin: 'Pháp', price: 356_000, cat: 'Người lớn', min: 6, doses: [[0, null]] },
  { name: 'Viêm gan B người lớn', prevents: 'Viêm gan B và biến chứng gan', manufacturer: 'GSK', origin: 'Bỉ', price: 245_000, cat: 'Người lớn', min: 216, doses: [[0, null], [28, 30], [56, 150]] },
  { name: 'HPV 9 chủng', prevents: 'Ung thư cổ tử cung và các bệnh do HPV', manufacturer: 'MSD', origin: 'Mỹ', price: 2_950_000, cat: 'Phụ nữ', min: 108, max: 540, doses: [[0, null], [28, 60], [84, 120]] },
  { name: 'Zona thần kinh', prevents: 'Zona và đau dây thần kinh sau zona', manufacturer: 'GSK', origin: 'Bỉ', price: 3_890_000, cat: 'Người cao tuổi', min: 600, doses: [[0, null], [56, 60]] },
];
const vaccines: Vaccine[] = [];
for (const d of defs) {
  const vRepo = db.getRepository(Vaccine);
  const v = await vRepo.save(vRepo.create({ name: d.name, slug: slugify(d.name), prevents: d.prevents, manufacturer: d.manufacturer, origin: d.origin, price: d.price, categoryId: cat(d.cat), minAgeMonths: d.min ?? null, maxAgeMonths: d.max ?? null, status: 'active', description: `${d.name} giúp phòng ${d.prevents.toLowerCase()}. Tư vấn và khám sàng lọc trước khi tiêm tại tất cả cơ sở VaxMS.` }));
  await db.getRepository(VaccineDose).insert(d.doses.map(([min, rec], i) => ({ vaccineId: v.id, doseNumber: i + 1, label: `Mũi ${i + 1}`, minDaysAfterPrevious: min, recommendedDaysAfterPrevious: rec })));
  vaccines.push(v);
  for (const c of centers) {
    const low = d.name.startsWith('Zona') && c.name.endsWith('Sơn Trà');
    await db.getRepository(InventoryLot).insert([
      { vaccineId: v.id, centerId: c.id, lotNumber: `${slugify(d.name).slice(0, 3).toUpperCase()}-${c.name.slice(-3).toUpperCase()}-A`, expiryDate: addDays(today, 25 + vaccines.length * 3), receivedQuantity: low ? 6 : 40, quantity: low ? 6 : 40 },
      { vaccineId: v.id, centerId: c.id, lotNumber: `${slugify(d.name).slice(0, 3).toUpperCase()}-${c.name.slice(-3).toUpperCase()}-B`, expiryDate: addDays(today, 400), receivedQuantity: low ? 0 : 60, quantity: low ? 0 : 60 },
    ]);
  }
}
const V = (n: string) => vaccines.find((v) => v.name === n)!;

const windows = [['08:00', '08:30'], ['08:30', '09:00'], ['09:00', '09:30'], ['09:30', '10:00'], ['10:00', '10:30'], ['14:00', '14:30'], ['14:30', '15:00'], ['15:00', '15:30'], ['15:30', '16:00']];
const slotRows: Partial<Slot>[] = [];
for (const c of centers) {
  for (let i = -2; i <= 28; i++) {
    const date = addDays(today, i);
    if (isoWeekday(date) === 7) continue;
    for (const [s, e] of windows) slotRows.push({ centerId: c.id, date, startTime: `${s}:00`, endTime: `${e}:00`, capacity: 8, bookedCount: 0, status: 'open' });
  }
}
await db.createQueryBuilder().insert().into(Slot).values(slotRows).execute();
const slotAt = (center: Center, date: string, start: string) =>
  db.getRepository(Slot).findOneByOrFail({ centerId: center.id, date, startTime: `${start}:00` });

// History: doses given here and elsewhere.
const rec = (patientId: string, v: Vaccine, dose: number, daysAgo: number, external = false) =>
  db.getRepository(VaccinationRecord).insert({
    patientId, vaccineId: v.id, doseNumber: dose, administeredAt: new Date(Date.now() - daysAgo * 86_400_000),
    source: external ? 'external' : 'center', place: external ? 'Bệnh viện nơi sinh' : null, centerId: external ? null : centers[0].id, administeredById: external ? null : users.doctor.id,
  });
await rec(na.id, V('6 trong 1'), 1, 62);
await rec(na.id, V('Rota virus'), 1, 62);
await rec(na.id, V('Phế cầu 13'), 1, 100);
await rec(lan.id, V('Cúm mùa tứ giá'), 1, 300);
await rec(ba.id, V('Viêm gan B người lớn'), 1, 210);
await rec(ba.id, V('Viêm gan B người lớn'), 2, 180);

// Bookings: one paid online for Na, a queue at the desk today.
const book = async (p: Patient, v: Vaccine, dose: number, slot: Slot, paid: boolean, method: 'at_center' | 'vnpay' = 'at_center') => {
  await db.getRepository(Slot).update({ id: slot.id }, { bookedCount: slot.bookedCount + 1 });
  slot.bookedCount++;
  const aRepo = db.getRepository(Appointment);
  return aRepo.save(aRepo.create({
    code: `VX${Math.random().toString(36).slice(2, 10).toUpperCase().replace(/[01IO]/g, '7')}`,
    patientId: p.id, bookedById: p.ownerId, vaccineId: v.id, doseNumber: dose, slotId: slot.id, status: 'confirmed',
    paymentMethod: method, paymentStatus: paid ? 'paid' : 'unpaid', price: v.price, paidAt: paid ? new Date() : null,
  }));
};
let nextDay = addDays(today, 3);
if (isoWeekday(nextDay) === 7) nextDay = addDays(nextDay, 1);
await book(na, V('Rota virus'), 2, await slotAt(centers[0], nextDay, '09:00'), true, 'vnpay');

const walkIns: [string, string, number, string, boolean][] = [
  ['Trần Minh Khang', 'Cúm mùa tứ giá', 1, '08:00', true],
  ['Lê Bảo An', '6 trong 1', 1, '08:30', true],
  ['Phạm Thu Hà', 'Viêm gan B người lớn', 1, '09:00', false],
  ['Đỗ Mai Anh', 'HPV 9 chủng', 1, '09:30', false],
  ['Hoàng Gia Huy', 'Sởi – Quai bị – Rubella', 1, '10:00', true],
];
if (isoWeekday(today) !== 7) {
  for (const [i, [name, vname, dose, time, paid]] of walkIns.entries()) {
    const uRepo = db.getRepository(User);
    const u = await uRepo.save(uRepo.create({ email: `khach${i + 1}@vaxms.local`, fullName: name, role: 'customer', status: 'active', emailVerified: true, passwordHash: hash }));
    const p = await pRepo.save(pRepo.create({ ownerId: u.id, relationship: 'self', fullName: name, dateOfBirth: i === 1 ? addDays(today, -150) : i === 4 ? addDays(today, -400) : '1990-05-04' }));
    await book(p, V(vname), dose, await slotAt(centers[0], today, time), paid);
  }
}

console.log(`Demo data ready. Accounts (password ${PASSWORD}):`);
for (const r of ['admin', 'staff', 'doctor', 'customer']) console.log(`  ${r.padEnd(8)} ${users[r].email}`);
await app.close();
