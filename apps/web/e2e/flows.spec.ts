import { expect, test, type Browser, type Page } from '@playwright/test';

// Demo data from apps/api `npm run seed:demo`; every account uses this password.
const PASSWORD = 'Demo@1234';

async function signIn(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/dang-nhap');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/dang-nhap'));
  return page;
}

test('public pages render the catalogue', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tiêm chủng cho cả nhà');
  await page.getByLabel('Tìm vaccine').first().fill('cúm');
  await page.getByRole('button', { name: 'Tìm vaccine' }).click();
  await expect(page).toHaveURL(/\/vaccine\?search=/);
  await page.getByRole('link', { name: 'Cúm mùa tứ giá' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cúm mùa tứ giá');
});

test('booking, mock payment, desk check-in and injection, chat both ways', async ({ browser }) => {
  const customer = await signIn(browser, 'lan@vaxms.local');

  await customer.goto('/dat-lich');
  await customer.getByRole('button', { name: /Nguyễn Văn Ba/ }).click();
  await customer.getByRole('button', { name: 'Tiếp tục' }).click();
  await customer.getByRole('button', { name: /Cúm mùa/ }).click();
  await customer.getByRole('button', { name: 'Tiếp tục' }).click();
  await customer.locator('button[aria-pressed]').filter({ hasText: /Còn \d/ }).first().click();
  await customer.getByRole('button', { name: 'Tiếp tục' }).click();
  await customer.getByRole('button', { name: /^VNPay/ }).click();
  await customer.getByRole('button', { name: 'Thanh toán VNPay' }).click();
  await customer.waitForURL(/mock\/checkout/);
  await customer.getByRole('button', { name: 'Thanh toán thành công' }).click();
  await customer.waitForURL(/\/lich-hen\//);
  await expect(customer.getByText('Đã thanh toán').first()).toBeVisible();
  const code = (await customer.locator('img[alt^="Mã QR lịch hẹn"]').getAttribute('alt'))!.split(' ').pop()!;

  // Staff opens it by code; check-in is only allowed on the booking's own day, so it shows the date.
  const staff = await signIn(browser, 'staff@vaxms.local');
  await staff.getByLabel('Mã lịch hẹn').fill(code);
  await staff.getByRole('button', { name: 'Mở lịch hẹn' }).click();
  await expect(staff.getByText(code).first()).toBeVisible();

  // A walk-in booked for today at the desk: check in (collecting cash), then record the injection.
  await staff.goto('/staff');
  await staff.getByRole('button', { name: 'Chờ đến' }).click();
  const row = staff.locator('tbody tr').filter({ hasText: 'Chưa thanh toán' }).first();
  const name = (await row.locator('td').nth(1).locator('button').innerText()).trim();
  await row.click();
  await staff.getByRole('button', { name: 'Check-in', exact: true }).click();
  await expect(staff.getByRole('button', { name: 'Xác nhận đã tiêm' })).toBeVisible();
  await staff.getByRole('button', { name: 'Xác nhận đã tiêm' }).click();
  await expect(staff.getByText('Đã tiêm, đã vào sổ tiêm')).toBeVisible();
  await staff.getByRole('button', { name: 'Đã tiêm' }).first().click();
  await expect(staff.locator('tbody')).toContainText(name);

  // Chat: the customer's message reaches the inbox, the reply is pushed back over the socket.
  await customer.getByRole('button', { name: 'Chat với nhân viên' }).click();
  await customer.getByLabel('Tin nhắn').fill('Cho hỏi lịch nhắc mũi tiếp theo');
  await customer.keyboard.press('Enter');
  await staff.goto('/staff/chat');
  await staff.getByRole('button', { name: /Nguyễn Thị Lan/ }).click();
  await expect(staff.locator('[aria-live="polite"]').getByText('Cho hỏi lịch nhắc mũi tiếp theo')).toBeVisible();
  await staff.getByLabel('Trả lời').fill('Hệ thống sẽ email nhắc trước ngày tiêm');
  await staff.keyboard.press('Enter');
  await expect(customer.locator('[aria-live="polite"]').getByText('Hệ thống sẽ email nhắc trước ngày tiêm')).toBeVisible({ timeout: 10_000 });
});

test('admin dashboard, first-run setup and role guard', async ({ browser }) => {
  const admin = await signIn(browser, 'admin@vaxms.local');
  await admin.goto('/staff/dashboard');
  await expect(admin.getByText('Doanh thu theo ngày')).toBeVisible();
  await admin.goto('/staff/co-so');
  await admin.getByRole('button', { name: 'Thêm cơ sở' }).click();
  const name = `VaxMS Test ${Date.now()}`;
  await admin.getByLabel('Tên cơ sở').fill(name);
  await admin.getByLabel('Địa chỉ').fill('1 Bạch Đằng, Hải Châu, Đà Nẵng');
  await admin.getByRole('button', { name: 'Lưu' }).click();
  await expect(admin.getByText(name)).toBeVisible();

  const doctor = await signIn(browser, 'doctor@vaxms.local');
  await doctor.goto('/staff/tai-khoan');
  await expect(doctor).toHaveURL(/\/staff$/);
});
