import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ApiError, patch, post } from '../lib/api';
import { RELATIONSHIP, todayVN } from '../lib/format';
import type { Patient, Relationship } from '../lib/types';
import { Button, Field, Input, Select, Textarea } from './ui';

const REL_OPTIONS = (Object.keys(RELATIONSHIP) as Relationship[]).filter((r) => r !== 'self');

/** Create (no `patient`) or edit a family member. The account holder's own profile keeps relationship "self". */
export function PatientForm({ patient, onDone }: { patient?: Patient; onDone: (p: Patient) => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    fullName: patient?.fullName ?? '',
    relationship: patient?.relationship ?? 'child',
    dateOfBirth: patient?.dateOfBirth ?? '',
    gender: patient?.gender ?? '',
    phone: patient?.phone ?? '',
    medicalNotes: patient?.medicalNotes ?? '',
  });
  const m = useMutation({
    mutationFn: () => {
      const body = {
        fullName: f.fullName,
        dateOfBirth: f.dateOfBirth || null,
        gender: f.gender || null,
        phone: f.phone.trim() || null,
        medicalNotes: f.medicalNotes.trim() || null,
        ...(patient?.relationship === 'self' ? {} : { relationship: f.relationship }),
      };
      return patient ? patch<Patient>(`/patients/${patient.id}`, body) : post<Patient>('/patients', body);
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['patients'] });
      toast.success(patient ? 'Đã lưu hồ sơ' : 'Đã thêm người vào sổ tiêm');
      onDone(p);
    },
  });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Họ và tên" className="sm:col-span-2">{(id) => <Input id={id} required minLength={2} value={f.fullName} onChange={on('fullName')} />}</Field>
      {patient?.relationship !== 'self' && (
        <Field label="Quan hệ với bạn">{(id) => <Select id={id} value={f.relationship} onChange={on('relationship')}>{REL_OPTIONS.map((r) => <option key={r} value={r}>{RELATIONSHIP[r]}</option>)}</Select>}</Field>
      )}
      <Field label="Ngày sinh">{(id) => <Input id={id} type="date" max={todayVN()} value={f.dateOfBirth} onChange={on('dateOfBirth')} />}</Field>
      <Field label="Giới tính">{(id) => <Select id={id} value={f.gender} onChange={on('gender')}><option value="">—</option><option value="female">Nữ</option><option value="male">Nam</option><option value="other">Khác</option></Select>}</Field>
      <Field label="Số điện thoại" hint="Không bắt buộc">{(id, d) => <Input id={id} aria-describedby={d} type="tel" value={f.phone} onChange={on('phone')} />}</Field>
      <Field label="Lưu ý y tế" hint="Dị ứng, bệnh nền… nhân viên sẽ thấy khi bạn đến tiêm" className="sm:col-span-2">{(id, d) => <Textarea id={id} aria-describedby={d} rows={3} value={f.medicalNotes} onChange={on('medicalNotes')} />}</Field>
      {m.error && <div role="alert" className="rounded-xl bg-bad-bg px-4 py-3 text-sm text-bad sm:col-span-2">{m.error instanceof ApiError ? m.error.message : 'Có lỗi xảy ra'}</div>}
      <Button type="submit" loading={m.isPending} className="sm:col-span-2">{patient ? 'Lưu thay đổi' : 'Thêm vào sổ tiêm'}</Button>
    </form>
  );
}
