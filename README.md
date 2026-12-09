# VaxMS v2 — Hệ thống quản lý tiêm chủng

Viết lại từ đồ án [VaxMS_FA24.SE34](https://github.com/ducanhlv142/VaxMS_FA24.SE34) để chạy thật: bảo mật đúng chuẩn, logic đặt lịch/thanh toán chặt, thêm hồ sơ gia đình, phác đồ nhiều mũi, sổ tiêm điện tử.

| Phần | Công nghệ |
|---|---|
| API | NestJS 12 (ESM, TypeScript), TypeORM 1 + MySQL 8, `@nestjs/authentication` (session cookie), `@nestjs/authorization` |
| Web | React + Vite + TypeScript *(giai đoạn 4)* |
| Hạ tầng | Docker Compose, GitHub Actions |

## Tiến độ

- [x] **Giai đoạn 1 — Nền móng:** tài khoản, xác thực email, đăng nhập email/Google, quên/đổi mật khẩu, phân quyền (admin/staff/doctor/customer), quản lý user, hồ sơ tiêm cho gia đình, audit log, Docker, CI
- [x] **Giai đoạn 2 — Nghiệp vụ:** vaccine + phác đồ mũi, cơ sở, kho theo lô/hạn dùng (FEFO), ca tiêm, đặt lịch, thanh toán VNPay/MoMo (sandbox ↔ production), đổi/hủy lịch, hoàn tiền, tự hủy đơn chưa thanh toán, check-in/tiêm tại quầy, sổ tiêm
- [x] **Giai đoạn 2b:** chat realtime khách ↔ nhân viên (socket.io, xác thực bằng session)
- [x] **Giai đoạn 3 — Tính năng mới:** lịch mũi kế tiếp theo phác đồ + email nhắc (mũi sắp tới, quá hạn, lịch hẹn ngày mai), sổ tiêm điện tử (kể cả mũi tiêm nơi khác) + xuất PDF, mã QR lịch hẹn để check-in, dashboard (doanh thu, lượt tiêm, tỉ lệ hủy/vắng, tồn kho thấp, lô sắp hết hạn)
- [x] **Giai đoạn 4 — Giao diện mới:** React + Vite + TypeScript, Tailwind v4, tông xanh dương, hiệu ứng chuyển động (motion). Trang chủ, danh mục/chi tiết vaccine, đặt lịch 4 bước, vé lịch hẹn có QR + đếm ngược thanh toán + đổi giờ/hủy, sổ tiêm gia đình, tài khoản, chat nổi; khu nhân viên: quầy (quét mã, check-in thu tiền, chọn lô khi tiêm), chat, ca tiêm, kho, vaccine & phác đồ, dashboard, tài khoản. E2E Playwright chạy trong CI
- [x] **Giai đoạn 5 — Chạy thật:** HTTPS tự động (Caddy + Let's Encrypt), sao lưu database định kỳ có kiểm tra + script khôi phục, giám sát (health check, Uptime Kuma tuỳ chọn), giới hạn log, đăng nhập Google trên giao diện, trang cài đặt cơ sở & nhóm vaccine, hướng dẫn deploy từng bước: [docs/DEPLOY.md](docs/DEPLOY.md)

## Chạy local (dev)

Cần Node 22+ và MySQL 8.

```bash
# 1. Tạo database
mysql -uroot -e "CREATE DATABASE vaxms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'vaxms'@'localhost' IDENTIFIED BY 'devpass'; GRANT ALL ON vaxms.* TO 'vaxms'@'localhost';"

# 2. Cấu hình
cd apps/api
cat > .env <<'EOF'
APP_URL=http://localhost:5173
COOKIE_SECURE=false
DB_HOST=127.0.0.1
DB_PASSWORD=devpass
DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true
EOF

# 3. Cài và chạy (migration tự chạy khi khởi động)
npm ci
npm run start:dev

# 4. Tạo admin đầu tiên: link đặt mật khẩu in ra log (khi chưa cấu hình SMTP)
npm run build && npm run create-admin -- admin@vaxms.local "Quản trị viên"
#    …hoặc đổ dữ liệu demo vào database trống (mật khẩu mọi tài khoản: Demo@1234):
#    admin@vaxms.local, staff@vaxms.local, doctor@vaxms.local, lan@vaxms.local
npm run build && npm run seed:demo

# 5. Web (terminal khác): http://localhost:5173, tự proxy /api sang :3000
cd ../web && npm ci && npm run dev
```

Chưa có `SMTP_URL` thì email không gửi đi mà in ra log, kèm link, để test local.

## Test

E2E chạy trên MySQL thật (database `vaxms_test`, tự xóa và tạo lại mỗi lần chạy):

```bash
mysql -uroot -e "CREATE DATABASE vaxms_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  GRANT ALL ON vaxms_test.* TO 'vaxms'@'localhost';"
npm run test:e2e
```

Gồm cả bộ contract test của `@nestjs/authentication` cho store session và token email (có test chạy đồng thời).

E2E giao diện (Playwright) chạy trên database có dữ liệu demo, API khởi động với `APP_URL=http://localhost:4173`:

```bash
cd apps/web && npm run build && npx playwright install chromium && npm run test:e2e
```

Gồm: tìm vaccine, đặt lịch → thanh toán cổng giả lập → vé đã thanh toán, quầy check-in thu tiền và ghi mũi tiêm, chat hai chiều realtime, dashboard và chặn quyền.

## Deploy (Docker Compose)

Xem hướng dẫn đầy đủ (máy chủ, tên miền, thanh toán thật, sao lưu, giám sát, cập nhật): **[docs/DEPLOY.md](docs/DEPLOY.md)**. Tóm tắt:

```bash
cp .env.example .env        # điền DOMAIN, APP_URL, mật khẩu DB, SMTP…
docker compose --profile https up -d --build
docker compose exec api node dist/cli/create-admin.js you@example.com "Tên bạn"
```

Container `web` (nginx) phục vụ giao diện và chuyển `/api` (kể cả websocket chat) sang API, nên trình duyệt chỉ thấy một origin. Nó lắng nghe ở `127.0.0.1:8080` (đổi bằng `WEB_BIND`, `WEB_PORT`). Đặt reverse proxy có HTTPS (Caddy, Nginx) phía trước cổng này và để `APP_URL` là địa chỉ https công khai. Session cookie mặc định chỉ gửi qua HTTPS.

Ảnh minh hoạ trên trang: xem `apps/web/public/images/README.md`. Thiếu ảnh thì trang tự vẽ hình thay thế.

## Thanh toán: test trước, chạy thật sau

Một biến `PAYMENT_MODE` quyết định tiền đi đâu, **không phải sửa code**:

| `PAYMENT_MODE` | Dùng khi | Tiền |
|---|---|---|
| `mock` | Dev trên máy, chưa có tài khoản cổng | Không có. API tự hiện trang "cổng giả lập" với nút thành công/thất bại. Bị chặn khi `NODE_ENV=production` |
| `sandbox` | Chạy thử trên server (staging, demo) | Không có. VNPay sandbox (thẻ test NCB) và MoMo test (app MoMo Test) |
| `production` | Đưa vào hoạt động | **Thật**. Thiếu key hoặc callback không phải HTTPS thì app không khởi động |

Lấy key:
- **VNPay sandbox:** đăng ký tại sandbox.vnpayment.vn/devreg, nhận `vnp_TmnCode` + `vnp_HashSecret` qua email. **Production:** ký hợp đồng với VNPay. URL production mặc định là `pay.vnpay.vn` / `merchant.vnpay.vn`; xác nhận lại với VNPay khi ký, sai thì ghi đè bằng `VNPAY_PAY_URL` / `VNPAY_API_URL`.
- **MoMo test:** tài khoản test trên developers.momo.vn. **Production:** MoMo Business.

Đăng ký với cổng các URL sau (thay domain của bạn):

| | VNPay | MoMo |
|---|---|---|
| IPN (server gọi server) | `https://<domain>/api/payments/vnpay/ipn` | tự gửi trong mỗi giao dịch: `/api/payments/momo/ipn` |
| Return (trình duyệt quay về) | `/api/payments/vnpay/return` | `/api/payments/momo/return` |

Cách xử lý để an toàn:
- Chỉ đánh dấu đã thanh toán khi có **IPN có chữ ký hợp lệ** hoặc **kết quả truy vấn trực tiếp cổng** (`querydr` / `query`). Trang return không bao giờ tự xác nhận.
- Thứ tự kiểm tra IPN theo đúng tài liệu VNPay: checksum → mã đơn → số tiền → trạng thái. Trả `RspCode` 97/01/04/02/00 tương ứng.
- Mỗi lần bấm "Thanh toán" tạo một mã giao dịch mới. Một giao dịch chỉ được ghi nhận một lần (khóa dòng + kiểm trạng thái). Số tiền phải khớp giá lúc đặt.
- Chạy sandbox trên máy local, cổng không gọi IPN vào được: khi khách quay về trang return, server tự truy vấn cổng để xác nhận.
- Đơn online giữ chỗ `PAYMENT_TIMEOUT_MINUTES` phút (mặc định 30). Quá hạn thì tự hủy và trả chỗ. Tiền về sau khi đơn đã hủy: còn chỗ thì xác nhận lại, hết chỗ thì chuyển "chờ hoàn tiền".
- Khách hủy đơn đã trả tiền → "chờ hoàn tiền". Admin hoàn tiền trên trang quản lý của cổng rồi bấm "Đã hoàn tiền".

## Bảo mật: khác gì bản đồ án

| Bản cũ | Bản mới |
|---|---|
| Key Cloudinary, Gmail, VNPay, JWT nằm trong code | Mọi bí mật lấy từ biến môi trường, thiếu là app không khởi động |
| `antMatchers("**").permitAll()` mở toàn bộ API | Mọi route mặc định phải đăng nhập; route nào không khai báo quyền thì bị chặn |
| JWT secret `"abcdefgh"`, token lưu localStorage | Session cookie `HttpOnly`, lưu hash trong DB, chống CSRF, đổi mật khẩu/khóa tài khoản là đăng xuất mọi thiết bị |
| Mã reset 6 chữ số, không hết hạn, dùng lại được | Link 256-bit, dùng một lần, hết hạn sau 1 giờ, gắn với mật khẩu hiện tại |
| Đổi mật khẩu so plaintext với hash (luôn sai) | scrypt (chuẩn OWASP), tự nâng cấp hash cũ |
| Đăng ký email không tạo hồ sơ → không đặt lịch được | Đăng ký tạo luôn hồ sơ chính chủ trong cùng transaction |
| Form đăng ký/quên mật khẩu lộ email nào đã có tài khoản | Trả lời giống nhau cho mọi email |
| Chat lấy danh tính từ header client tự gửi | Socket xác thực bằng session cookie, chặn site lạ, kiểm tra lại mỗi phút (đăng xuất/khóa là bị ngắt) |
| Thanh toán không so số tiền; một mã giao dịch dùng lại được cho nhiều lịch | So số tiền, mã giao dịch duy nhất, ghi nhận đúng một lần |
| Ca tiêm đếm cả lịch đã hủy, hủy không trả chỗ, đặt đồng thời bị vượt chỗ | Giữ/trả chỗ bằng UPDATE có điều kiện; test 8 người tranh 3 chỗ |
| Đổi lịch không kiểm tra chủ sở hữu, không kiểm tra chỗ trống | Chỉ chủ lịch được đổi, tối đa 3 lần, kiểm tra chỗ, khoảng cách mũi |
| Không tự hủy đơn chưa thanh toán (code bị comment) | Job chạy mỗi phút, an toàn khi chạy nhiều instance |

## Cấu trúc

```
apps/api/src
├── config/          env (validate bằng zod)
├── database/        DataSource, migrations
├── entities/        bảng TypeORM
├── modules/
│   ├── auth/        đăng ký, đăng nhập, session store, policy phân quyền
│   ├── users/       quản lý tài khoản (admin)
│   ├── patients/    hồ sơ tiêm (bản thân + gia đình)
│   ├── catalog/     vaccine, phác đồ, cơ sở, kho theo lô
│   ├── booking/     ca tiêm, đặt/đổi/hủy lịch, quầy check-in & tiêm
│   ├── payments/    VNPay, MoMo, cổng giả lập; IPN, return, truy vấn
│   ├── chat/        chat khách ↔ nhân viên (REST + socket.io)
│   └── records/     sổ tiêm, lịch mũi kế tiếp, PDF, QR, nhắc lịch, dashboard
│   ├── mail/        gửi email + template
│   ├── audit/       nhật ký thao tác
│   └── health/
└── cli/              create-admin, seed-demo

apps/web/src
├── lib/             gọi API, đăng nhập/phân quyền, socket, định dạng ngày giờ tiền
├── components/      UI kit, chat nổi, form hồ sơ, thẻ vaccine
├── layouts/         khung trang khách và khung khu nhân viên
└── pages/
    ├── public/      trang chủ, vaccine, đăng nhập/đăng ký/quên mật khẩu
    ├── customer/    đặt lịch, lịch hẹn, sổ tiêm, tài khoản
    └── staff/       quầy, chat, ca tiêm, kho, vaccine, dashboard, tài khoản
```

## Font

PDF sổ tiêm dùng font Be Vietnam Pro (SIL Open Font License 1.1, `apps/api/assets/fonts/OFL.txt`).

## License

MIT
