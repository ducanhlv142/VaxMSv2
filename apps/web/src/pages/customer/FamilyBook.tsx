import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { CalendarPlus, Download, FilePlus2, NotebookTabs, Pencil, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { PatientForm } from '../../components/PatientForm';
import { Avatar, Button, ButtonLink, Card, Empty, Field, Input, Modal, Select, Skeleton } from '../../components/ui';
import { api, ApiError, del, post, qs } from '../../lib/api';
import { age, dmy, DOSE_STATE, RELATIONSHIP, todayVN } from '../../lib/format';
import type { Paginated, Patient, VaccinationRecord, Vaccine, VaccineSchedule } from '../../lib/types';

const err = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi xảy ra');
const toneOf = (p: Patient): 'primary' | 'ok' | 'warn' => (p.relationship === 'self' ? 'primary' : p.relationship === 'child' ? 'ok' : 'warn');

export default function FamilyBook() {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const patients = useQuery({ queryKey: ['patients'], queryFn: () => api<Patient[]>('/patients') });
  const id = sp.get('nguoi') ?? patients.data?.[0]?.id ?? '';
  const p = patients.data?.find((x) => x.id === id);
  const [tab, setTab] = useState<'schedule' | 'records' | 'profile'>('schedule');
  const [modal, setModal] = useState<'add' | 'edit' | 'external' | 'delete' | null>(null);
  const schedule = useQuery({ queryKey: ['schedule', id], queryFn: () => api<VaccineSchedule[]>(`/patients/${id}/schedule`), enabled: !!id });
  const records = useQuery({ queryKey: ['records', id], queryFn: () => api<VaccinationRecord[]>(`/patients/${id}/records`), enabled: !!id });
  const pick = (pid: string) => setSp({ nguoi: pid }, { replace: true });
  const remove = useMutation({ mutationFn: () => del(`/patients/${id}`), onSuccess: () => { toast.success('Đã xoá khỏi sổ tiêm'); setModal(null); setSp({}); void qc.invalidateQueries({ queryKey: ['patients'] }); }, onError: (e) => toast.error(err(e)) });
  const delRecord = useMutation({ mutationFn: (rid: string) => del(`/patients/${id}/records/${rid}`), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['records', id] }); void qc.invalidateQueries({ queryKey: ['schedule', id] }); toast.success('Đã xoá mũi tiêm'); }, onError: (e) => toast.error(err(e)) });

  const allDoses = schedule.data?.flatMap((s) => s.doses) ?? [];
  const done = allDoses.filter((d) => d.state === 'done').length;
  const attention = allDoses.filter((d) => d.state === 'due' || d.state === 'overdue').length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-extrabold tracking-tight">Sổ tiêm gia đình</h1><p className="mt-1 text-muted">Lịch sử và lịch tiêm tiếp theo của từng thành viên.</p></div>
        <Button variant="secondary" onClick={() => setModal('add')}><UserPlus className="size-4" />Thêm thành viên</Button>
      </div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[300px_1fr]">
        <nav aria-label="Thành viên" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {patients.isLoading && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20 w-60 flex-none lg:w-auto" />)}
          {patients.data?.map((m) => (
            <button key={m.id} type="button" aria-current={m.id === id ? 'true' : undefined} onClick={() => pick(m.id)} className={clsx('relative flex min-w-60 items-center gap-3 rounded-2xl p-3 text-left transition', m.id === id ? 'text-white' : 'bg-white ring-1 ring-line hover:ring-primary/40')}>
              {m.id === id && <motion.span layoutId="member" className="absolute inset-0 rounded-2xl bg-navy shadow-float" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span className="relative"><Avatar name={m.fullName} tone={toneOf(m)} /></span>
              <span className="relative min-w-0"><span className="block truncate font-bold">{m.fullName}</span><span className={clsx('text-sm', m.id === id ? 'text-[#9FB3DC]' : 'text-muted')}>{RELATIONSHIP[m.relationship]}{m.dateOfBirth ? ` · ${age(m.dateOfBirth)}` : ''}</span></span>
            </button>
          ))}
        </nav>

        {p ? (
          <div className="flex min-w-0 flex-col gap-5">
            <div className="relative overflow-hidden rounded-[1.75rem] bg-navy p-6 text-white sm:p-7">
              <div aria-hidden className="absolute -top-24 -right-20 size-80 rounded-full border border-white/10" />
              <div aria-hidden className="absolute -right-16 -bottom-40 size-80 animate-drift rounded-full bg-primary/35" />
              <div className="relative flex flex-wrap items-center gap-4">
                <Avatar name={p.fullName} size="lg" tone={toneOf(p)} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-2xl font-extrabold">{p.fullName}</h2>
                  <div className="text-[#9FB3DC]">{RELATIONSHIP[p.relationship]}{p.dateOfBirth ? ` · sinh ${dmy(p.dateOfBirth)} · ${age(p.dateOfBirth)}` : ''}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`/api/patients/${p.id}/records.pdf`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/10 px-3.5 text-sm font-semibold hover:bg-white/20"><Download className="size-4" />Tải sổ PDF</a>
                  <ButtonLink to={`/dat-lich?patient=${p.id}`} size="sm" variant="white" className="h-10"><CalendarPlus className="size-4" />Đặt lịch</ButtonLink>
                </div>
              </div>
              <div className="relative mt-6 grid grid-cols-3 gap-3">
                {[{ k: 'Mũi đã tiêm', v: done }, { k: 'Cần tiêm', v: attention }, { k: 'Vaccine theo dõi', v: schedule.data?.length ?? 0 }].map((s) => (
                  <div key={s.k} className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/10"><div className="text-2xl font-extrabold">{s.v}</div><div className="text-xs text-[#9FB3DC]">{s.k}</div></div>
                ))}
              </div>
            </div>

            <div role="tablist" className="inline-flex w-fit rounded-2xl bg-white p-1 ring-1 ring-line">
              {([['schedule', 'Lịch tiêm'], ['records', 'Đã tiêm'], ['profile', 'Hồ sơ']] as const).map(([k, l]) => (
                <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx('relative rounded-xl px-4 py-2 text-sm font-semibold', tab === k ? 'text-white' : 'text-muted')}>
                  {tab === k && <motion.span layoutId="booktab" className="absolute inset-0 rounded-xl bg-primary" />}<span className="relative">{l}</span>
                </button>
              ))}
            </div>

            {tab === 'schedule' && (
              <div className="grid gap-3 md:grid-cols-2">
                {schedule.isLoading && <><Skeleton className="h-36" /><Skeleton className="h-36" /></>}
                {schedule.data?.map((s, i) => {
                  const nd = s.doses.find((d) => d.state !== 'done');
                  return (
                    <motion.div key={s.vaccine.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                      <Card className="flex h-full flex-col gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <div><div className="font-bold">{s.vaccine.name}</div><div className="text-sm text-muted">{s.doses.filter((d) => d.state === 'done').length}/{s.doses.length} mũi</div></div>
                          {s.complete ? <span className="flex items-center gap-1 rounded-full bg-ok-bg px-2.5 py-1 text-xs font-bold text-ok"><ShieldCheck className="size-3.5" />Đủ mũi</span> : nd && <span className={clsx('rounded-full px-2.5 py-1 text-xs font-bold', nd.state === 'overdue' ? 'bg-bad-bg text-bad' : nd.state === 'due' ? 'bg-warn-bg text-warn' : 'bg-tint text-primary-dark')}>{DOSE_STATE[nd.state].label}</span>}
                        </div>
                        <div className="flex gap-1.5" aria-hidden>
                          {s.doses.map((d, j) => <motion.span key={d.doseNumber} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.1 + j * 0.08 }} style={{ originX: 0 }} className={clsx('h-2 flex-1 rounded-full', DOSE_STATE[d.state].bar)} />)}
                        </div>
                        <ul className="flex flex-col gap-1 text-sm">
                          {s.doses.map((d) => (
                            <li key={d.doseNumber} className="flex justify-between gap-2">
                              <span>{d.label ?? `Mũi ${d.doseNumber}`}</span>
                              <span className={clsx('font-semibold', DOSE_STATE[d.state].text)}>{DOSE_STATE[d.state].label}{d.date ? ` · ${dmy(d.date)}` : ''}</span>
                            </li>
                          ))}
                        </ul>
                        {nd && (nd.state === 'due' || nd.state === 'overdue' || nd.state === 'upcoming') && <ButtonLink to={`/dat-lich?patient=${p.id}&vaccine=${s.vaccine.id}`} size="sm" variant={nd.state === 'overdue' ? 'primary' : 'secondary'} className="mt-auto">Đặt mũi {nd.doseNumber}</ButtonLink>}
                      </Card>
                    </motion.div>
                  );
                })}
                {schedule.data?.length === 0 && <div className="md:col-span-2"><Empty icon={<NotebookTabs className="size-6" />} title="Chưa có vaccine nào trong sổ" text="Đặt lịch tiêm hoặc thêm mũi đã tiêm ở nơi khác để bắt đầu theo dõi." action={<Button variant="secondary" onClick={() => setModal('external')}><FilePlus2 className="size-4" />Thêm mũi đã tiêm</Button>} /></div>}
              </div>
            )}

            {tab === 'records' && (
              <Card className="p-6">
                <div className="mb-5 flex items-center justify-between"><h3 className="font-bold">Lịch sử tiêm</h3><Button size="sm" variant="secondary" onClick={() => setModal('external')}><Plus className="size-4" />Mũi tiêm ở nơi khác</Button></div>
                {records.data?.length ? (
                  <ol className="relative flex flex-col gap-5 border-l-2 border-line pl-6">
                    {records.data.map((r, i) => (
                      <motion.li key={r.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
                        <span className={clsx('absolute top-1 -left-[31px] size-3.5 rounded-full ring-4 ring-white', r.source === 'center' ? 'bg-ok-bright' : 'bg-primary-soft')} />
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-sm text-muted">{dmy(r.administeredAt)}</div>
                            <div className="font-bold">{r.vaccine?.name} · mũi {r.doseNumber}</div>
                            <div className="text-sm text-muted">{r.source === 'center' ? `Tại VaxMS${r.lot ? ` · lô ${r.lot.lotNumber}` : ''}` : `Tự khai · ${r.place ?? 'nơi khác'}`}</div>
                          </div>
                          {r.source === 'external' && <Button size="sm" variant="ghost" aria-label="Xoá mũi tự khai" onClick={() => delRecord.mutate(r.id)}><Trash2 className="size-4 text-bad" /></Button>}
                        </div>
                      </motion.li>
                    ))}
                  </ol>
                ) : records.isLoading ? <Skeleton className="h-32" /> : <p className="text-sm text-muted">Chưa có mũi tiêm nào.</p>}
              </Card>
            )}

            {tab === 'profile' && (
              <Card className="p-6">
                <dl className="grid gap-4 sm:grid-cols-2">
                  {[['Họ tên', p.fullName], ['Ngày sinh', dmy(p.dateOfBirth) || '—'], ['Giới tính', p.gender === 'female' ? 'Nữ' : p.gender === 'male' ? 'Nam' : p.gender ? 'Khác' : '—'], ['Điện thoại', p.phone ?? '—'], ['Lưu ý y tế', p.medicalNotes ?? '—']].map(([k, v]) => (
                    <div key={k} className={k === 'Lưu ý y tế' ? 'sm:col-span-2' : ''}><dt className="text-xs text-muted">{k}</dt><dd className="font-semibold whitespace-pre-line">{v}</dd></div>
                  ))}
                </dl>
                <div className="mt-6 flex gap-2 border-t border-line pt-5">
                  <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="size-4" />Sửa hồ sơ</Button>
                  {p.relationship !== 'self' && <Button variant="danger" onClick={() => setModal('delete')}><Trash2 className="size-4" />Xoá khỏi sổ</Button>}
                </div>
              </Card>
            )}
          </div>
        ) : !patients.isLoading && <Empty title="Chưa có thành viên" />}
      </div>

      <Modal open={modal === 'add'} onClose={() => setModal(null)} title="Thêm thành viên" wide><PatientForm onDone={(np) => { setModal(null); pick(np.id); }} /></Modal>
      {p && <Modal open={modal === 'edit'} onClose={() => setModal(null)} title="Sửa hồ sơ" wide><PatientForm patient={p} onDone={() => setModal(null)} /></Modal>}
      {p && <Modal open={modal === 'external'} onClose={() => setModal(null)} title="Thêm mũi đã tiêm ở nơi khác"><ExternalForm patientId={p.id} onDone={() => { setModal(null); setTab('records'); }} /></Modal>}
      <Modal open={modal === 'delete'} onClose={() => setModal(null)} title="Xoá khỏi sổ tiêm?">
        <p className="text-sm text-muted">Hồ sơ của {p?.fullName} sẽ bị ẩn khỏi sổ. Lịch hẹn đang chờ phải được huỷ trước.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setModal(null)}>Thôi</Button><Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>Xoá</Button></div>
      </Modal>
    </div>
  );
}

function ExternalForm({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const qc = useQueryClient();
  const vaccines = useQuery({ queryKey: ['vaccines', 'all'], queryFn: () => api<Paginated<Vaccine>>(`/vaccines${qs({ pageSize: 100 })}`) });
  const [f, setF] = useState({ vaccineId: '', doseNumber: '1', date: '', place: '' });
  useEffect(() => { if (!f.vaccineId && vaccines.data?.items[0]) setF((x) => ({ ...x, vaccineId: vaccines.data!.items[0].id })); }, [vaccines.data, f.vaccineId]);
  const v = vaccines.data?.items.find((x) => x.id === f.vaccineId);
  const m = useMutation({
    mutationFn: () => post(`/patients/${patientId}/records`, { vaccineId: f.vaccineId, doseNumber: Number(f.doseNumber), date: f.date, place: f.place.trim() || null }),
    onSuccess: () => { toast.success('Đã thêm vào sổ tiêm'); void qc.invalidateQueries({ queryKey: ['records', patientId] }); void qc.invalidateQueries({ queryKey: ['schedule', patientId] }); onDone(); },
  });
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Field label="Vaccine">{(id) => <Select id={id} value={f.vaccineId} onChange={(e) => setF({ ...f, vaccineId: e.target.value, doseNumber: '1' })}>{vaccines.data?.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mũi số">{(id) => <Select id={id} value={f.doseNumber} onChange={(e) => setF({ ...f, doseNumber: e.target.value })}>{Array.from({ length: v?.doseCount ?? 1 }, (_, i) => <option key={i} value={i + 1}>Mũi {i + 1}</option>)}</Select>}</Field>
        <Field label="Ngày tiêm">{(id) => <Input id={id} type="date" required max={todayVN()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />}</Field>
      </div>
      <Field label="Nơi tiêm" hint="Ví dụ: Trạm y tế phường">{(id, d) => <Input id={id} aria-describedby={d} value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />}</Field>
      {m.error && <p role="alert" className="text-sm text-bad">{err(m.error)}</p>}
      <Button type="submit" loading={m.isPending}>Lưu vào sổ</Button>
    </form>
  );
}
