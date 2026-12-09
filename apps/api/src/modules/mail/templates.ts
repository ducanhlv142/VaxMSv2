const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

function layout(title: string, body: string): string {
  return `<!doctype html><html lang="vi"><body style="margin:0;background:#f4f7fa;font-family:Arial,Helvetica,sans-serif;color:#1f2933">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;color:#0b7a75;padding-bottom:16px">VaxMS</td></tr>
<tr><td style="font-size:18px;font-weight:bold;padding-bottom:12px">${esc(title)}</td></tr>
<tr><td style="font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="font-size:12px;color:#7b8794;padding-top:24px">Email tự động từ hệ thống VaxMS, vui lòng không trả lời.</td></tr>
</table></td></tr></table></body></html>`;
}

function button(url: string, label: string): string {
  return `<p style="padding:16px 0"><a href="${esc(url)}" style="background:#0b7a75;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>
<p style="font-size:13px;color:#52606d">Nếu nút không hoạt động, mở liên kết này: <br>${esc(url)}</p>`;
}

const hhmm = (d: Date) =>
  d.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

export const templates = {
  verifyEmail(name: string, url: string, expiresAt: Date) {
    const subject = 'Xác thực email tài khoản VaxMS';
    return {
      subject,
      html: layout(
        subject,
        `<p>Chào ${esc(name)},</p><p>Bấm nút bên dưới để xác thực email và kích hoạt tài khoản.</p>${button(url, 'Xác thực email')}<p>Liên kết hết hạn lúc ${hhmm(expiresAt)}.</p>`,
      ),
      text: `Chào ${name},\nMở liên kết sau để xác thực email: ${url}\nHết hạn lúc ${hhmm(expiresAt)}.`,
    };
  },
  alreadyRegistered(url: string) {
    const subject = 'Có người vừa đăng ký VaxMS bằng email của bạn';
    return {
      subject,
      html: layout(
        subject,
        `<p>Email này đã có tài khoản VaxMS. Nếu bạn vừa đăng ký, hãy đăng nhập. Quên mật khẩu thì đặt lại tại đây:</p>${button(url, 'Đặt lại mật khẩu')}<p>Nếu không phải bạn, cứ bỏ qua email này.</p>`,
      ),
      text: `Email này đã có tài khoản VaxMS. Quên mật khẩu: ${url}. Nếu không phải bạn, bỏ qua email này.`,
    };
  },
  resetPassword(url: string, expiresAt: Date) {
    const subject = 'Đặt mật khẩu VaxMS';
    return {
      subject,
      html: layout(
        subject,
        `<p>Bấm nút bên dưới để đặt mật khẩu mới.</p>${button(url, 'Đặt mật khẩu')}<p>Liên kết dùng được một lần, hết hạn lúc ${hhmm(expiresAt)}. Nếu bạn không yêu cầu, cứ bỏ qua email này.</p>`,
      ),
      text: `Đặt mật khẩu mới: ${url}\nDùng một lần, hết hạn lúc ${hhmm(expiresAt)}.`,
    };
  },
  passwordChanged() {
    const subject = 'Mật khẩu VaxMS vừa được thay đổi';
    return {
      subject,
      html: layout(
        subject,
        `<p>Mật khẩu tài khoản của bạn vừa được thay đổi và mọi thiết bị khác đã bị đăng xuất. Nếu không phải bạn, hãy dùng chức năng quên mật khẩu ngay.</p>`,
      ),
      text: 'Mật khẩu tài khoản VaxMS vừa được thay đổi. Nếu không phải bạn, hãy đặt lại mật khẩu ngay.',
    };
  },
};

export function appointmentMail(
  kind: 'booked' | 'paid' | 'cancelled' | 'rescheduled' | 'expired' | 'refund',
  a: {
    code: string;
    patientName: string;
    vaccineName: string;
    doseNumber: number;
    centerName: string;
    centerAddress: string;
    date: string;
    startTime: string;
    price: number;
    url: string;
  },
) {
  const when = `${a.startTime.slice(0, 5)} ngày ${a.date.split('-').reverse().join('/')}`;
  const money = `${a.price.toLocaleString('vi-VN')} đ`;
  const subjects = {
    booked: `Đã đặt lịch tiêm ${a.code}`,
    paid: `Thanh toán thành công lịch tiêm ${a.code}`,
    cancelled: `Đã hủy lịch tiêm ${a.code}`,
    rescheduled: `Đã đổi lịch tiêm ${a.code}`,
    expired: `Lịch tiêm ${a.code} đã hết hạn thanh toán`,
    refund: `Lịch tiêm ${a.code}: chờ hoàn tiền`,
  } as const;
  const notes = {
    booked:
      'Vui lòng đến đúng giờ và mang theo giấy tờ tùy thân. Thanh toán tại quầy.',
    paid: 'Lịch tiêm đã được xác nhận. Vui lòng đến đúng giờ và mang theo giấy tờ tùy thân.',
    cancelled: 'Lịch tiêm đã được hủy theo yêu cầu.',
    rescheduled: 'Lịch tiêm đã được chuyển sang thời gian mới bên dưới.',
    expired:
      'Lịch tiêm chưa được thanh toán đúng hạn nên đã tự hủy. Bạn có thể đặt lại bất cứ lúc nào.',
    refund:
      'Khoản thanh toán sẽ được hoàn lại. Nhân viên sẽ liên hệ nếu cần thêm thông tin.',
  } as const;
  const subject = subjects[kind];
  const rows: [string, string][] = [
    ['Mã lịch hẹn', a.code],
    ['Người tiêm', a.patientName],
    ['Vaccine', `${a.vaccineName} (mũi ${a.doseNumber})`],
    ['Thời gian', when],
    ['Địa điểm', `${a.centerName}, ${a.centerAddress}`],
    ['Chi phí', money],
  ];
  const table = `<table cellpadding="6" style="border-collapse:collapse;margin:12px 0">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="color:#52606d">${esc(k)}</td><td style="font-weight:bold">${esc(v)}</td></tr>`,
    )
    .join('')}</table>`;
  return {
    subject,
    html: layout(
      subject,
      `<p>${esc(notes[kind])}</p>${table}${button(a.url, 'Xem lịch hẹn')}`,
    ),
    text: `${subject}\n${notes[kind]}\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n${a.url}`,
  };
}

export { button, esc, layout };
