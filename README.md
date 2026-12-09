# VaxMS v2 — Hệ thống quản lý tiêm chủng

Viết lại từ đồ án [VaxMS_FA24.SE34](https://github.com/ducanhlv142/VaxMS_FA24.SE34) để chạy thật: bảo mật đúng chuẩn, logic đặt lịch/thanh toán chặt, thêm hồ sơ gia đình, phác đồ nhiều mũi, sổ tiêm điện tử.

| Phần | Công nghệ |
|---|---|
| API | NestJS 12 (ESM, TypeScript), TypeORM 1 + MySQL 8, `@nestjs/authentication` (session cookie), `@nestjs/authorization` |
| Web | React + Vite + TypeScript *(giai đoạn 4)* |
| Hạ tầng | Docker Compose, GitHub Actions |

## Tiến độ

- [x] **Giai đoạn 1 — Nền móng:** tài khoản, xác thực email, đăng nhập email/Google, quên/đổi mật khẩu, phân quyền (admin/staff/doctor/customer), quản lý user, hồ sơ tiêm cho gia đình, audit log, Docker, CI
- [ ] **Giai đoạn 2 — Nghiệp vụ:** vaccine, kho theo lô/hạn dùng, lịch tiêm & slot, đặt lịch, thanh toán VNPay/MoMo (IPN), đổi/hủy lịch, tự hủy đơn chưa thanh toán, chat realtime
- [ ] **Giai đoạn 3 — Tính năng mới:** phác đồ nhiều mũi + nhắc lịch, sổ tiêm điện tử + PDF + QR check-in, dashboard
- [ ] **Giai đoạn 4 — Giao diện mới**
- [ ] **Giai đoạn 5 — Hướng dẫn deploy, backup, giám sát**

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

## Deploy (Docker Compose)

```bash
cp .env.example .env        # điền mật khẩu DB, SMTP, APP_URL
docker compose up -d --build
docker compose exec api node dist/cli/create-admin.js you@example.com "Tên bạn"
```

API lắng nghe ở `127.0.0.1:3000`. Đặt reverse proxy có HTTPS (Caddy, Nginx) phía trước. Session cookie mặc định chỉ gửi qua HTTPS.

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
| Chat lấy danh tính từ header client tự gửi | *(giai đoạn 2)* xác thực bằng session |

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
│   ├── mail/        gửi email + template
│   ├── audit/       nhật ký thao tác
│   └── health/
└── cli/create-admin.ts
```

## License

MIT
