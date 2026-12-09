import PDFDocument from 'pdfkit';
import type { Patient } from '../../entities/index.js';

// Be Vietnam Pro (SIL OFL 1.1, see assets/fonts/OFL.txt): the PDF standard fonts have no Vietnamese diacritics.
// Same relative path from src/modules/records and dist/modules/records.
const FONT = new URL(
  '../../../assets/fonts/BeVietnamPro_400Regular.ttf',
  import.meta.url,
).pathname;
const FONT_BOLD = new URL(
  '../../../assets/fonts/BeVietnamPro_700Bold.ttf',
  import.meta.url,
).pathname;

const TEAL = '#0b7a75';
const GREY = '#52606d';
const STATE_LABEL: Record<string, string> = {
  booked: 'Đã đặt lịch',
  upcoming: 'Sắp tới',
  due: 'Đến hạn',
  overdue: 'Quá hạn',
};
const GENDER: Record<string, string> = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác',
};

const vnDate = (d: string | null) =>
  d ? d.split('-').reverse().join('/') : '';

export interface BookPdfInput {
  patient: Patient;
  records: {
    date: string;
    vaccine: string;
    dose: number;
    place: string;
    lot: string;
    external: boolean;
  }[];
  next: { vaccine: string; dose: number; state: string; date: string | null }[];
}

/** The electronic vaccination book as an A4 PDF. */
export function renderBookPdf(input: BookPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: {
      Title: `Sổ tiêm chủng - ${input.patient.fullName}`,
      Author: 'VaxMS',
    },
  });
  doc.registerFont('r', FONT);
  doc.registerFont('b', FONT_BOLD);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;

  doc.font('b').fontSize(10).fillColor(TEAL).text('VaxMS', left, 48);
  doc
    .font('b')
    .fontSize(20)
    .fillColor('#1f2933')
    .text('Sổ tiêm chủng điện tử', left, 66);
  doc.moveDown(0.6);

  const p = input.patient;
  const info: [string, string][] = [
    ['Họ tên', p.fullName],
    ['Ngày sinh', vnDate(p.dateOfBirth)],
    ['Giới tính', p.gender ? GENDER[p.gender] : ''],
  ];
  for (const [k, v] of info) {
    doc
      .font('r')
      .fontSize(10)
      .fillColor(GREY)
      .text(`${k}: `, { continued: true })
      .font('b')
      .fillColor('#1f2933')
      .text(v || '—');
  }
  doc.moveDown(1);

  // Records table.
  const cols = [
    { title: 'Ngày tiêm', w: 0.14 },
    { title: 'Vaccine', w: 0.32 },
    { title: 'Mũi', w: 0.07 },
    { title: 'Nơi tiêm', w: 0.32 },
    { title: 'Số lô', w: 0.15 },
  ];
  const row = (cells: string[], bold = false, shade = false) => {
    const y = doc.y;
    const heights = cells.map((c, i) =>
      doc
        .font(bold ? 'b' : 'r')
        .fontSize(9.5)
        .heightOfString(c, { width: cols[i].w * width - 8 }),
    );
    const h = Math.max(...heights) + 8;
    if (y + h > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      return row(cells, bold, shade);
    }
    if (shade) doc.rect(left, y, width, h).fill('#eef6f5');
    let x = left;
    cells.forEach((c, i) => {
      doc
        .font(bold ? 'b' : 'r')
        .fontSize(9.5)
        .fillColor('#1f2933')
        .text(c, x + 4, y + 4, { width: cols[i].w * width - 8 });
      x += cols[i].w * width;
    });
    doc
      .moveTo(left, y + h)
      .lineTo(left + width, y + h)
      .lineWidth(0.5)
      .strokeColor('#d9e2ec')
      .stroke();
    doc.x = left;
    doc.y = y + h;
  };

  doc.font('b').fontSize(13).fillColor(TEAL).text('Các mũi đã tiêm', left);
  doc.moveDown(0.4);
  row(
    cols.map((c) => c.title),
    true,
    true,
  );
  if (!input.records.length) row(['', 'Chưa có mũi tiêm nào', '', '', '']);
  for (const r of input.records)
    row([
      vnDate(r.date),
      r.vaccine,
      String(r.dose),
      r.external ? `${r.place} (tự khai)` : r.place,
      r.lot,
    ]);

  if (input.next.length) {
    doc.moveDown(1.2);
    doc.font('b').fontSize(13).fillColor(TEAL).text('Mũi tiếp theo', left);
    doc.moveDown(0.3);
    for (const n of input.next) {
      doc
        .font('r')
        .fontSize(10)
        .fillColor('#1f2933')
        .text(
          `• ${n.vaccine}, mũi ${n.dose}: ${STATE_LABEL[n.state] ?? n.state}${n.date ? ` (${vnDate(n.date)})` : ''}`,
          left,
        );
    }
  }

  doc.moveDown(1.5);
  doc
    .font('r')
    .fontSize(8.5)
    .fillColor(GREY)
    .text(
      `Xuất từ VaxMS lúc ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}. Các mũi ghi "tự khai" do gia đình nhập, chưa được cơ sở xác nhận. Lịch mũi tiếp theo chỉ để tham khảo, hãy hỏi ý kiến bác sĩ.`,
      left,
      undefined,
      { width },
    );
  doc.end();
  return done;
}
