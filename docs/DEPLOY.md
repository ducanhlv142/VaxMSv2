# Đưa VaxMS lên chạy thật

Hướng dẫn cho một máy chủ Linux (VPS) chạy Docker. Làm lần lượt từ trên xuống.

## 0. Cần chuẩn bị

| Thứ | Ghi chú |
| --- | --- |
| VPS Ubuntu 24.04 | Tối thiểu 2 vCPU, 2 GB RAM (4 GB thì thoải mái), 30 GB ổ đĩa |
| Tên miền | Ví dụ `vaxms.vn`, trỏ được bản ghi DNS |
| Email gửi đi (SMTP) | Gmail + App Password (ít thư), hoặc Brevo / Amazon SES / Mailgun (nhiều thư) |
| Tài khoản thanh toán | Sandbox VNPay / MoMo để chạy thử; hợp đồng merchant để thu tiền thật |
| Google OAuth Client ID | Không bắt buộc, chỉ cần nếu muốn "Đăng nhập bằng Google" |

## 1. Chuẩn bị máy chủ

```bash
# Đăng nhập bằng SSH key, không dùng mật khẩu
sudo apt update && sudo apt -y upgrade
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # đăng xuất rồi vào lại

# Tường lửa: chỉ mở SSH và web
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw allow 443/udp
sudo ufw enable
```

Nên tắt đăng nhập SSH bằng mật khẩu (`PasswordAuthentication no` trong `/etc/ssh/sshd_config`) và bật cập nhật bảo mật tự động (`sudo apt install unattended-upgrades`).

## 2. Trỏ tên miền

Tạo bản ghi DNS `A` (và `AAAA` nếu VPS có IPv6) cho `vaxms.vn` và `www.vaxms.vn` về IP của VPS. Chờ đến khi `ping vaxms.vn` ra đúng IP rồi mới làm bước 4, vì Caddy cần tên miền trỏ đúng thì mới xin được chứng chỉ HTTPS.

## 3. Cấu hình

```bash
git clone https://github.com/ducanhlv142/VaxMSv2.git vaxms && cd vaxms
cp .env.example .env
chmod 600 .env
openssl rand -base64 24   # chạy 2 lần: DB_PASSWORD và MYSQL_ROOT_PASSWORD
nano .env
```

Các biến bắt buộc:

| Biến | Giá trị |
| --- | --- |
| `DOMAIN` | `vaxms.vn` |
| `APP_URL` | `https://vaxms.vn` (đúng địa chỉ khách gõ, có `https://`, không có `/` cuối) |
| `ACME_EMAIL` | Email nhận cảnh báo khi chứng chỉ HTTPS sắp hết hạn |
| `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD` | Hai chuỗi ngẫu nhiên vừa tạo |
| `SMTP_URL` | Ví dụ `smtps://ban@gmail.com:app-password@smtp.gmail.com:465` |
| `MAIL_FROM` | `VaxMS <no-reply@vaxms.vn>` |
| `PAYMENT_MODE` | `sandbox` để chạy thử, `production` khi thu tiền thật (xem mục 6) |
| `HOTLINE` | Số hiện ở chân trang, ví dụ `0236 123 4567`; để trống thì ẩn |

Mật khẩu và khoá bí mật chỉ nằm trong `.env` trên máy chủ, không bao giờ commit lên git.

## 4. Chạy

```bash
docker compose --profile https up -d --build
docker compose ps                 # db, api, web, backup, caddy đều "running"/"healthy"
docker compose logs -f api        # Ctrl+C để thoát
```

Lần chạy đầu, API tự tạo bảng (migration). Tạo tài khoản quản trị đầu tiên:

```bash
docker compose exec api node dist/cli/create-admin.js ban@email.com "Tên của bạn"
```

Email đặt mật khẩu sẽ được gửi tới địa chỉ đó.

Đã có HTTPS proxy riêng (Nginx trên máy, Cloudflare Tunnel, load balancer…)? Bỏ `--profile https`, cho proxy đó trỏ vào `127.0.0.1:8080` (cổng `WEB_PORT`), giữ `TRUST_PROXY=2`.

## 5. Nhập dữ liệu ban đầu

Đăng nhập bằng tài khoản admin → **Khu vực nhân viên**, làm theo thứ tự:

1. **Cơ sở & nhóm**: thêm các cơ sở tiêm (tên, địa chỉ, SĐT) và các nhóm vaccine (Trẻ em, Người lớn…).
2. **Vaccine & phác đồ**: thêm từng vaccine với giá, độ tuổi, các mũi và khoảng cách tối thiểu giữa các mũi.
3. **Kho vaccine**: nhập lô (số lô, hạn dùng, số liều) cho từng cơ sở.
4. **Ca tiêm**: tạo ca hàng loạt cho vài tuần tới.
5. **Tài khoản**: tạo tài khoản nhân viên, bác sĩ. Mỗi người nhận email đặt mật khẩu.

Không chạy `seed:demo` trên máy chủ thật: lệnh này tự từ chối khi `NODE_ENV=production`.

Thử một vòng: đăng ký một tài khoản khách bằng email thật, đặt lịch, thanh toán sandbox, rồi check-in ở quầy.

## 6. Thanh toán

| `PAYMENT_MODE` | Dùng khi | Tiền |
| --- | --- | --- |
| `mock` | Máy dev | Cổng giả lập trong app; bị từ chối khi chạy production |
| `sandbox` | Chạy thử trên máy chủ | Thẻ test của VNPay/MoMo, không trừ tiền thật |
| `production` | Mở bán | Tiền thật, cần hợp đồng merchant |

**VNPay**: điền `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET`. Trong trang quản trị merchant của VNPay, khai báo **IPN URL**:

```
https://vaxms.vn/api/payments/vnpay/ipn
```

**MoMo**: điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`. Địa chỉ IPN (`/api/payments/momo/ipn`) được gửi kèm mỗi giao dịch, không cần khai báo riêng.

Chuyển từ sandbox sang production: thay khoá trong `.env` bằng khoá thật, đổi `PAYMENT_MODE=production`, rồi `docker compose up -d api`. API không chịu khởi động nếu thiếu khoá hoặc `APP_URL` không phải `https://`.

Lịch hẹn đã thanh toán mà khách huỷ sẽ chuyển sang **Chờ hoàn tiền**. Hoàn tiền trên trang quản trị của cổng thanh toán, rồi bấm **Xác nhận đã hoàn tiền** ở màn quầy (chỉ admin).

## 7. Đăng nhập Google (tuỳ chọn)

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → *Create credentials* → *OAuth client ID* → loại **Web application**.
2. **Authorized JavaScript origins**: `https://vaxms.vn`
3. Chép Client ID vào `GOOGLE_CLIENT_ID` trong `.env`, chạy `docker compose up -d api`.

Nút "Tiếp tục với Google" tự hiện ở trang đăng nhập và đăng ký.

## 8. Sao lưu và khôi phục

Container `backup` dump toàn bộ database mỗi `BACKUP_INTERVAL_HOURS` giờ (mặc định 24) vào thư mục `backups/` cạnh `docker-compose.yml`. Mỗi bản đều được kiểm tra gzip và kiểm tra dump đã chạy hết. Bản cũ hơn `BACKUP_KEEP_DAYS` ngày (mặc định 14) tự bị xoá.

```bash
ls -lh backups/                                        # các bản đã có
docker compose logs backup                             # nhật ký sao lưu
docker compose exec backup /usr/local/bin/backup.sh    # sao lưu ngay
```

**Bản sao lưu phải nằm ở nơi khác ngoài VPS**, vì VPS hỏng thì `backups/` cũng mất theo. Ví dụ dùng [rclone](https://rclone.org) đẩy lên Google Drive hoặc S3 mỗi đêm:

```bash
sudo apt install rclone && rclone config        # tạo remote tên "drive"
crontab -e
# 30 3 * * * rclone copy /home/<user>/vaxms/backups drive:vaxms-backups --max-age 48h
```

**Khôi phục** (thay toàn bộ dữ liệu hiện tại; script tự sao lưu bản hiện tại trước khi ghi đè):

```bash
./scripts/restore.sh backups/vaxms-20261210T010000Z.sql.gz
```

Mỗi tháng nên thử khôi phục một bản vào máy khác. Bản sao lưu chưa từng khôi phục thử thì chưa thể tin được.

## 9. Giám sát

**Kiểm tra sống/chết**: `https://vaxms.vn/api/health` trả `{"status":"ok","db":"up"}` khi API và database đều chạy, trả lỗi 503 khi mất kết nối database.

Chọn một trong hai cách:

- **UptimeRobot / Better Stack** (miễn phí, chạy ngoài VPS nên báo được cả khi VPS sập): tạo monitor HTTP(s) cho địa chỉ trên, kiểu *keyword* `"ok"`, chu kỳ 1–5 phút, gửi cảnh báo qua email hoặc Telegram.
- **Uptime Kuma** trên chính VPS: `docker compose --profile https --profile monitoring up -d`, rồi mở qua đường hầm SSH: `ssh -L 3001:127.0.0.1:3001 user@vps` → mở `http://localhost:3001` trên máy mình.

Những thứ cần để ý:

| Ở đâu | Dấu hiệu |
| --- | --- |
| `docker compose ps` | Container nào không ở trạng thái `healthy` / `running` |
| `docker compose logs backup` | Dòng `backup: FAILED` |
| `docker compose logs api` | Lỗi chữ ký hoặc số tiền ở IPN thanh toán, lỗi gửi email |
| `df -h` | Ổ đĩa trên 80% |
| Dashboard trong app | Tồn kho thấp, lô sắp hết hạn, lịch chờ hoàn tiền |

Log của mọi container được giới hạn 5 × 10 MB nên không thể làm đầy ổ đĩa.

## 10. Cập nhật phiên bản mới

```bash
cd vaxms
docker compose exec backup /usr/local/bin/backup.sh   # sao lưu trước
git pull
docker compose --profile https up -d --build
docker compose logs -f api                            # xem migration chạy xong, không lỗi
```

Tab nào mở từ trước khi cập nhật sẽ tự tải lại sang bản mới khi cần tới file của bản mới.

**Quay lại bản cũ** nếu bản mới lỗi: `git checkout <commit-cũ>` rồi chạy lại lệnh `up`. Nếu bản mới đã đổi cấu trúc database, khôi phục luôn bản sao lưu vừa tạo.

## 11. Bảo mật: việc cần làm một lần

- [ ] **Đổi các khoá đã lộ trong repo đồ án cũ** (`VaxMS_FA24.SE34` công khai): API key Cloudinary và App Password Gmail trong đó ai cũng đọc được. Thu hồi/tạo lại ở Cloudinary và Google Account, không dùng lại cho bản mới.
- [ ] `.env` có quyền `600`, không nằm trong git.
- [ ] Đăng nhập SSH chỉ bằng key; tường lửa chỉ mở 22, 80, 443.
- [ ] Database không mở cổng ra ngoài (mặc định đã vậy: cổng 3306 chỉ nằm trong mạng Docker).
- [ ] Tài khoản admin dùng mật khẩu dài, riêng.
- [ ] Đã thử khôi phục một bản sao lưu ít nhất một lần.
