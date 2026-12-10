<div align="center">

# VaxMS

**Đặt lịch tiêm chủng online · Sổ tiêm điện tử cho cả gia đình · Nhắc mũi tiếp theo**

[![CI](https://github.com/ducanhlv142/VaxMSv2/actions/workflows/ci.yml/badge.svg)](https://github.com/ducanhlv142/VaxMSv2/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![MySQL](https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<img src="docs/screenshots/home.jpg" alt="Trang chủ VaxMS" width="900" />

</div>

VaxMS là hệ thống quản lý tiêm chủng cho phòng tiêm: khách đặt lịch và thanh toán online, theo dõi sổ tiêm của từng người trong nhà; nhân viên check-in bằng mã QR, ghi mũi tiêm theo lô vaccine, chat với khách; quản lý xem doanh thu, tồn kho và lô sắp hết hạn.

Đây là bản viết lại hoàn toàn từ đồ án [VaxMS_FA24.SE34](https://github.com/ducanhlv142/VaxMS_FA24.SE34), làm để **chạy thật**: bảo mật đúng chuẩn, logic đặt lịch và thanh toán chặt, có test tự động, có hướng dẫn deploy.

## Mục lục

- [Tính năng](#tính-năng)
- [Ảnh màn hình](#ảnh-màn-hình)
- [Chạy thử trên máy](#chạy-thử-trên-máy)
- [Deploy lên server](#deploy-lên-server)
- [Thanh toán: test trước, chạy thật sau](#thanh-toán-test-trước-chạy-thật-sau)
- [Test](#test)
- [Bảo mật: khác gì bản đồ án](#bảo-mật-khác-gì-bản-đồ-án)
- [Cấu trúc dự án](#cấu-trúc-dự-án)

## Tính năng

**Khách hàng**
- Đăng ký bằng email (có xác thực) hoặc Google, quên/đổi mật khẩu
- **Sổ tiêm gia đình**: mỗi tài khoản quản lý hồ sơ của mình, con, bố mẹ…; xem mũi đã tiêm, mũi đến hạn, quá hạn; thêm mũi đã tiêm ở nơi khác; tải sổ tiêm PDF
- **Đặt lịch 4 bước**: người tiêm → vaccine (lọc theo tuổi, tự biết mũi tiếp theo) → cơ sở & giờ (chỉ hiện ca còn chỗ, đúng khoảng cách giữa các mũi) → thanh toán
- Thanh toán **VNPay, MoMo hoặc tại quầy**; giữ chỗ 30 phút khi thanh toán online
- Vé lịch hẹn có **mã QR**, đổi giờ (tối đa 3 lần), huỷ lịch (đã trả tiền thì chuyển chờ hoàn tiền)
- **Email nhắc** lịch hẹn ngày mai, mũi sắp tới, mũi quá hạn
- **Chat realtime** với nhân viên ngay trên web

**Nhân viên & bác sĩ**
- **Màn quầy**: quét/nhập mã QR, check-in (thu tiền tại quầy), xác nhận đã tiêm và tự trừ kho theo lô hết hạn sớm nhất
- Hộp thư chat với khách, tin mới hiện ngay
- Kho vaccine theo lô và hạn dùng, nhập lô, điều chỉnh có ghi lý do

**Quản trị**
- Dashboard: doanh thu theo ngày, số mũi tiêm, tỉ lệ huỷ/vắng, vaccine tiêm nhiều, tồn kho thấp, lô sắp hết hạn
- Quản lý vaccine & phác đồ nhiều mũi, cơ sở tiêm, nhóm vaccine, ca tiêm (tạo hàng loạt theo tuần)
- Quản lý tài khoản và phân quyền: quản trị, nhân viên, bác sĩ, khách hàng
- Nhật ký thao tác cho mọi thay đổi quan trọng

**Vận hành**
- Docker Compose một lệnh: database, API, web, HTTPS tự động (Let's Encrypt), sao lưu database định kỳ
- Giám sát qua `/api/health`, log tự giới hạn dung lượng, tuỳ chọn bảng theo dõi Uptime Kuma

## Ảnh màn hình

| | |
|---|---|
| <img src="docs/screenshots/booking.jpg" alt="Đặt lịch: chọn cơ sở và giờ" /> | <img src="docs/screenshots/ticket.jpg" alt="Vé lịch hẹn có mã QR" /> |
| Đặt lịch: chọn cơ sở, ngày, giờ; tóm tắt cập nhật bên phải | Vé lịch hẹn đã thanh toán, mã QR để check-in |
| <img src="docs/screenshots/family-book.jpg" alt="Sổ tiêm gia đình" /> | <img src="docs/screenshots/desk.jpg" alt="Màn quầy của nhân viên" /> |
| Sổ tiêm gia đình: tiến độ từng vaccine, mũi đến hạn và quá hạn | Màn quầy: mở lịch theo mã, check-in, thu tiền, ghi mũi tiêm |
| <img src="docs/screenshots/dashboard.jpg" alt="Dashboard quản trị" /> | <img src="docs/screenshots/staff-chat.jpg" alt="Chat với khách" /> |
| Dashboard doanh thu, trạng thái lịch hẹn, tồn kho | Chat realtime giữa nhân viên và khách |

<p align="center"><img src="docs/screenshots/mobile.jpg" alt="Giao diện điện thoại" width="260" /><br/><sub>Giao diện trên điện thoại</sub></p>

## Công nghệ

| Phần | Dùng gì |
|---|---|
| API | NestJS 12 (TypeScript, ESM), TypeORM + MySQL 8.4, session cookie (`@nestjs/authentication`), phân quyền (`@nestjs/authorization`), socket.io, zod, pdfkit |
| Web | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Router 7, Motion |
| Thanh toán | VNPay 2.1.0, MoMo v2, cổng giả lập cho dev |
| Hạ tầng | Docker Compose, nginx, Caddy (HTTPS), GitHub Actions |
| Test | Vitest (unit + E2E trên MySQL thật), Playwright (E2E giao diện) |

## Chạy thử trên máy

Cần: **Node.js 22+**, **Git**, **Docker Desktop** (chỉ để chạy MySQL; có sẵn MySQL 8 thì bỏ qua bước 2).

**1. Tải code**

```bash
git clone https://github.com/ducanhlv142/VaxMSv2.git
cd VaxMSv2
```

**2. Bật MySQL**

```bash
docker run -d --name vaxms-db -p 3306:3306 -e MYSQL_DATABASE=vaxms -e MYSQL_USER=vaxms -e MYSQL_PASSWORD=devpass -e MYSQL_ROOT_PASSWORD=root mysql:8.4 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
```

**3. Tạo file `apps/api/.env`**

```dotenv
NODE_ENV=development
APP_URL=http://localhost:5173
COOKIE_SECURE=false
DB_HOST=127.0.0.1
DB_USER=vaxms
DB_PASSWORD=devpass
DB_NAME=vaxms
DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true
PAYMENT_MODE=mock
```

Muốn gửi email thật thì thêm `SMTP_URL` và `MAIL_FROM` (xem [docs/DEPLOY.md](docs/DEPLOY.md#3-cấu-hình)). Không có thì email được in ra cửa sổ API kèm link, đủ để test.

**4. Chạy API** (để nguyên cửa sổ này)

```bash
cd apps/api
npm ci
npm run build
npm run seed:demo      # dữ liệu mẫu, chỉ chạy được trên database trống
npm run start:dev
```

**5. Chạy web** (mở cửa sổ terminal thứ hai)

```bash
cd apps/web
npm ci
npm run dev
```

Mở **http://localhost:5173**. Tài khoản mẫu, mật khẩu đều là `Demo@1234`:

| Tài khoản | Vai trò |
|---|---|
| `lan@vaxms.local` | Khách hàng: có sẵn gia đình 3 người, lịch hẹn, sổ tiêm |
| `staff@vaxms.local` | Nhân viên: màn quầy, chat |
| `doctor@vaxms.local` | Bác sĩ |
| `admin@vaxms.local` | Quản trị: toàn quyền |

`PAYMENT_MODE=mock` dùng cổng thanh toán giả lập có sẵn: chọn VNPay hoặc MoMo khi đặt lịch, rồi bấm "Thanh toán thành công" là xong.

<details>
<summary><b>Gặp lỗi khi chạy trên Windows?</b></summary>

| Lỗi | Cách sửa |
|---|---|
| Docker Desktop: *"Virtual Machine Platform" is not enabled* | Mở PowerShell bằng quyền admin, chạy `wsl --install`, khởi động lại máy rồi cài lại Docker |
| `npm.ps1 cannot be loaded because running scripts is disabled` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `port is already allocated` (3306) | Máy có sẵn MySQL: đổi thành `-p 3307:3306` và thêm `DB_PORT=3307` vào `.env` |
| `ECONNREFUSED 127.0.0.1:3306` | MySQL chưa khởi động xong, chờ 20–30 giây |
| `npm ci` lỗi `edgesOut` | Dùng `npx npm@11 ci` |

Lần sau mở lại: `docker start vaxms-db`, rồi `npm run start:dev` trong `apps/api` và `npm run dev` trong `apps/web`.

</details>

## Deploy lên server

Hướng dẫn từng bước, từ thuê VPS, trỏ tên miền, điền cấu hình, thanh toán thật, sao lưu, giám sát đến cập nhật phiên bản: **[docs/DEPLOY.md](docs/DEPLOY.md)**.

Tóm tắt:

```bash
cp .env.example .env                           # điền DOMAIN, APP_URL, mật khẩu DB, SMTP…
docker compose --profile https up -d --build   # db + api + web + backup + HTTPS
docker compose exec api node dist/cli/create-admin.js ban@email.com "Tên của bạn"
```

```
Internet ──HTTPS──▶ Caddy ──▶ web (nginx: giao diện + /api, websocket) ──▶ api (NestJS) ──▶ MySQL
                                                                                      ▲
                                                               backup (dump mỗi ngày) ─┘
```

Ảnh minh hoạ trên trang chủ: đặt ảnh có giấy phép dùng tự do vào `apps/web/public/images/` (xem README trong thư mục đó). Thiếu ảnh thì trang tự vẽ hình thay thế.

## Thanh toán: test trước, chạy thật sau

Một biến `PAYMENT_MODE` quyết định tiền đi đâu, **không phải sửa code**:

| `PAYMENT_MODE` | Dùng khi | Tiền |
|---|---|---|
| `mock` | Dev trên máy, chưa có tài khoản cổng | Không có. Cổng giả lập với nút thành công/thất bại. Bị chặn khi chạy production |
| `sandbox` | Chạy thử trên server | Không có. VNPay sandbox (thẻ test NCB), MoMo môi trường test |
| `production` | Mở bán | **Thật**. Thiếu khoá hoặc địa chỉ không phải HTTPS thì app không khởi động |

Địa chỉ cần khai báo với cổng (thay domain của bạn):

| | VNPay | MoMo |
|---|---|---|
| IPN (server gọi server) | `https://<domain>/api/payments/vnpay/ipn` | gửi kèm mỗi giao dịch: `/api/payments/momo/ipn` |
| Return (trình duyệt quay về) | `/api/payments/vnpay/return` | `/api/payments/momo/return` |

<details>
<summary><b>Cách xử lý để không mất tiền, không ghi nhận nhầm</b></summary>

- Chỉ đánh dấu đã thanh toán khi có **IPN có chữ ký hợp lệ** hoặc **kết quả truy vấn trực tiếp cổng** (`querydr` / `query`). Trang return không bao giờ tự xác nhận.
- Thứ tự kiểm tra IPN theo đúng tài liệu VNPay: checksum → mã đơn → số tiền → trạng thái, trả `RspCode` 97/01/04/02/00 tương ứng.
- Mỗi lần bấm "Thanh toán" tạo một mã giao dịch mới. Một giao dịch chỉ được ghi nhận một lần (khoá dòng + kiểm trạng thái). Số tiền phải khớp giá lúc đặt.
- Chạy sandbox trên máy local, cổng không gọi IPN vào được: khi khách quay về, server tự truy vấn cổng để xác nhận.
- Đơn online giữ chỗ `PAYMENT_TIMEOUT_MINUTES` phút (mặc định 30), quá hạn thì tự huỷ và trả chỗ. Tiền về sau khi đơn đã huỷ: còn chỗ thì xác nhận lại, hết chỗ thì chuyển "chờ hoàn tiền".
- Khách huỷ đơn đã trả tiền → "chờ hoàn tiền". Admin hoàn tiền trên trang quản lý của cổng rồi bấm "Đã hoàn tiền".

Lấy khoá: VNPay sandbox đăng ký tại sandbox.vnpayment.vn/devreg; MoMo test tại developers.momo.vn. Khoá thật cần hợp đồng merchant.

</details>

## Test

```bash
# API: unit test
cd apps/api && npm test

# API: E2E trên MySQL thật (database vaxms_test, tự xoá và tạo lại mỗi lần chạy)
docker exec vaxms-db mysql -uroot -proot -e "CREATE DATABASE IF NOT EXISTS vaxms_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON vaxms_test.* TO 'vaxms'@'%';"
npm run test:e2e

# Web: E2E Playwright (API chạy với dữ liệu mẫu và APP_URL=http://localhost:4173)
cd apps/web && npm run build && npx playwright install chromium && npm run test:e2e
```

- **API**: đăng ký/đăng nhập/phân quyền, đặt lịch tranh chỗ đồng thời (8 người tranh 3 chỗ), chữ ký và IPN của VNPay/MoMo, chat, sổ tiêm và nhắc lịch, kèm bộ contract test cho session store.
- **Web**: tìm vaccine → đặt lịch → thanh toán cổng giả lập → vé đã thanh toán; quầy check-in thu tiền và ghi mũi tiêm; chat hai chiều realtime; dashboard, cài đặt cơ sở và chặn quyền.

GitHub Actions chạy toàn bộ ở mỗi lần push.

## Bảo mật: khác gì bản đồ án

| Bản cũ | Bản mới |
|---|---|
| Key Cloudinary, Gmail, VNPay, JWT nằm trong code | Mọi bí mật lấy từ biến môi trường, thiếu là app không khởi động |
| `antMatchers("**").permitAll()` mở toàn bộ API | Mọi route mặc định phải đăng nhập; route nào không khai báo quyền thì bị chặn |
| JWT secret `"abcdefgh"`, token lưu localStorage | Session cookie `HttpOnly`, lưu hash trong DB, chống CSRF; đổi mật khẩu/khoá tài khoản là đăng xuất mọi thiết bị |
| Mã reset 6 chữ số, không hết hạn, dùng lại được | Link 256-bit, dùng một lần, hết hạn sau 1 giờ |
| Đổi mật khẩu so plaintext với hash (luôn sai) | scrypt (chuẩn OWASP), tự nâng cấp hash cũ |
| Đăng ký email không tạo hồ sơ → không đặt lịch được | Đăng ký tạo luôn hồ sơ chính chủ trong cùng transaction |
| Form đăng ký/quên mật khẩu lộ email nào đã có tài khoản | Trả lời giống nhau cho mọi email |
| Chat lấy danh tính từ header client tự gửi | Socket xác thực bằng session cookie, chặn site lạ, kiểm tra lại mỗi phút |
| Thanh toán không so số tiền; một mã giao dịch dùng được cho nhiều lịch | So số tiền, mã giao dịch duy nhất, ghi nhận đúng một lần |
| Ca tiêm đếm cả lịch đã huỷ, huỷ không trả chỗ, đặt đồng thời bị vượt chỗ | Giữ/trả chỗ bằng UPDATE có điều kiện, có test tranh chỗ đồng thời |
| Đổi lịch không kiểm tra chủ sở hữu, không kiểm tra chỗ trống | Chỉ chủ lịch được đổi, tối đa 3 lần, kiểm tra chỗ và khoảng cách mũi |
| Không tự huỷ đơn chưa thanh toán (code bị comment) | Job chạy mỗi phút, an toàn khi chạy nhiều instance |

## Cấu trúc dự án

```
VaxMSv2
├── apps/api/src
│   ├── config/          biến môi trường (validate bằng zod)
│   ├── database/        DataSource, migrations
│   ├── entities/        bảng TypeORM
│   ├── modules/
│   │   ├── auth/        đăng ký, đăng nhập, session, phân quyền
│   │   ├── users/       quản lý tài khoản
│   │   ├── patients/    hồ sơ tiêm (bản thân + gia đình)
│   │   ├── catalog/     vaccine, phác đồ, cơ sở, kho theo lô
│   │   ├── booking/     ca tiêm, đặt/đổi/huỷ lịch, quầy check-in & tiêm
│   │   ├── payments/    VNPay, MoMo, cổng giả lập; IPN, return, truy vấn
│   │   ├── chat/        chat khách ↔ nhân viên (REST + socket.io)
│   │   ├── records/     sổ tiêm, lịch mũi kế tiếp, PDF, QR, nhắc lịch, dashboard
│   │   ├── mail/        gửi email + mẫu thư
│   │   ├── audit/       nhật ký thao tác
│   │   └── health/      kiểm tra sống/chết
│   └── cli/             create-admin, seed-demo
├── apps/web/src
│   ├── lib/             gọi API, đăng nhập/phân quyền, socket, định dạng
│   ├── components/      UI kit, chat nổi, form hồ sơ, nút Google
│   ├── layouts/         khung trang khách, khung khu nhân viên
│   └── pages/
│       ├── public/      trang chủ, vaccine, đăng nhập/đăng ký
│       ├── customer/    đặt lịch, lịch hẹn, sổ tiêm, tài khoản
│       └── staff/       quầy, chat, ca tiêm, kho, vaccine, cơ sở, dashboard, tài khoản
├── deploy/              Caddyfile, script sao lưu
├── scripts/             khôi phục sao lưu
├── docs/                hướng dẫn deploy, ảnh màn hình
└── docker-compose.yml
```

## Ghi công

- Phát triển từ đồ án nhóm VaxMS FA24 SE34.
- Font PDF sổ tiêm: Be Vietnam Pro (SIL Open Font License 1.1, `apps/api/assets/fonts/OFL.txt`).

## License

[MIT](LICENSE)
