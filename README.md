# Hồi Đó Nhớ - Nền Tảng Đọc Truyện Tranh AI

Hệ thống website đọc truyện tranh AI, hỗ trợ chuyển khoản VietQR, đối soát tự động qua email Sacombank, gói VIP 39k/tháng, vòng quay may mắn, điểm danh và phân phối ảnh qua Cloudflare CDN.

---

## 1. Kiến Trúc Mã Nguồn (Frontend / Backend / Shared)

Toàn bộ mã nguồn được phân tầng rõ ràng trong thư mục `src/`:

```text
carrot-story-web/
├── database/
│   ├── sqlserver/                 # Schema & script đồng bộ sang Microsoft SQL Server (CarrotStoryDB)
│   │   ├── schema.sql
│   │   └── sync-from-json.mjs
│   └── supabase/                  # Schema & cấu hình bảo mật RLS cho Supabase PostgreSQL
│       ├── schema.sql
│       └── security-lockdown.sql
├── public/
│   └── uploads/                   # Thư mục fallback ảnh nội bộ
├── src/
│   ├── app/                       # Next.js App Router (Định tuyến trang & API endpoints mỏng)
│   │   ├── admin/                 # Giao diện trang Quản trị Admin (/admin)
│   │   ├── api/                   # Lớp Route Handler mỏng, điều hướng sang src/backend/controllers
│   │   ├── maintenance/           # Trang bảo trì
│   │   ├── truyen/[slug]/         # Trang chi tiết bộ truyện & đọc tập truyện
│   │   ├── layout.tsx             # Root layout
│   │   └── page.tsx               # Trang chủ
│   │
│   ├── frontend/                  # TẦNG FRONTEND (Chỉ chạy trên trình duyệt / giao diện)
│   │   ├── components/            # Toàn bộ React UI Components (Navbar, Modals, ComicSlideViewer...)
│   │   │   └── admin/             # Components dành riêng cho trang Admin (AdminSidebar, AdminChatCRM)
│   │   ├── contexts/              # React Contexts (auth-context, theme-context)
│   │   └── lib/                   # Tiện ích phía trình duyệt (supabase anon client, reading-history, analytics...)
│   │
│   ├── backend/                   # TẦNG BACKEND (Chỉ chạy trên Server Node.js, bảo mật khóa bí mật)
│   │   ├── auth/                  # Xác thực Admin session & User token (admin-auth, user-auth)
│   │   ├── controllers/           # Toàn bộ logic xử lý nghiệp vụ của các API endpoints
│   │   ├── lib/                   # Supabase Admin client (Service Role Key)
│   │   ├── repositories/          # Tầng truy xuất dữ liệu (db.ts -> data.json)
│   │   └── services/              # VietQR, đối soát email Sacombank, VIP và Chat CRM
│   │
│   ├── shared/                    # TẦNG DÙNG CHUNG (Types, hằng số, hàm thuần túy cho cả FE & BE)
│   │   ├── cdn.ts                 # Chuyển đổi URL ảnh sang Cloudflare CDN Worker
│   │   ├── types.ts               # Định nghĩa TypeScript interfaces (Story, Chapter, User, Order...)
│   │   └── vip-utils.ts           # Hàm kiểm tra hạn VIP
│   └── middleware.ts              # Next.js Middleware
├── .env.example                   # Mẫu cấu hình biến môi trường
├── data.json                      # Cơ sở dữ liệu chính tại chỗ
├── next.config.mjs                # Cấu hình Next.js & Cache headers
├── package.json                   # Danh sách thư viện & scripts
├── tailwind.config.ts             # Cấu hình giao diện Tailwind CSS
└── tsconfig.json                  # Cấu hình TypeScript & Path Aliases
```

---

## 2. Nguyên Tắc Phân Luồng Bảo Mật

1. **`src/frontend/*`**:
   - Chỉ sử dụng `NEXT_PUBLIC_*` và `@/frontend/lib/supabase` (Anon Key).
   - **Cấm tuyệt đối** import bất kỳ file nào từ `@/backend/*`.
2. **`src/backend/*`**:
   - Đọc các biến bí mật như `ADMIN_PASSWORD` và `GMAIL_APP_PASSWORD`.
   - Không import các React component hay hook từ `@/frontend/*`.
3. **`src/app/api/**/route.ts`**:
   - Chỉ giữ cấu hình route (`dynamic`, `revalidate`, `maxDuration`) và re-export handler từ `@/backend/controllers/*`.

---

## 3. Các Lệnh Vận Hành

```bash
# 1. Chạy môi trường phát triển (Development)
npm run dev

# 2. Kiểm tra kiểu TypeScript toàn dự án
npm run typecheck

# 3. Build bản Production
npm run build

# 4. Khởi chạy máy chủ Production tại http://localhost:3000
npm run start

# 5. Đồng bộ toàn bộ dữ liệu từ data.json sang Microsoft SQL Server (CarrotStoryDB)
npm run db:sync-sqlserver
```

## Xác minh Gmail cho khách đã thanh toán

Đặt `ADMIN_PASSWORD` và `ADMIN_SECRET_KEY` trên máy chạy ứng dụng. Giữ nguyên khóa phiên qua các lần deploy để các phiên đăng nhập đang hoạt động tiếp tục được nhận diện.

1. Chạy `database/sqlserver/paid-guest-gmail.sql` trên database cấu hình bởi `MSSQL_DATABASE`. Script chỉ tạo bảng đối soát khi bảng chưa tồn tại.
2. Cấu hình `GMAIL_USER`, `GMAIL_APP_PASSWORD` và `ADMIN_SECRET_KEY` cho ứng dụng. Đặt `PAID_GUEST_GMAIL_ENABLED=true` sau khi đã chuẩn bị xong SQL Server và Gmail SMTP, rồi khởi động lại ứng dụng.
3. Khách mở `/xac-minh-gmail`, xác minh qua mã gửi đến Gmail và điền thông tin chuyển khoản. Quản trị viên đối chiếu sao kê trong **Độc giả & Khách → Đối soát Gmail của khách đã thanh toán** trước khi duyệt.
4. Sau khi duyệt, khách chọn **Đăng nhập Gmail**. Hệ thống dùng lại mã khách cũ để truy cập đơn hàng, điểm, VIP và truyện đã mở.

## Cập nhật lưu giao dịch và quyền đọc

Trước khi chạy phiên bản này, áp dụng `database/sqlserver/durable-reader-state.sql` trên database hiện có. Tệp bổ sung schema cho đối soát email và quyền đọc, đồng thời sửa các mã truyện cũ đã đối chiếu. Dùng migration này cho database đang có người dùng.

Đặt `GMAIL_RECONCILIATION_ENABLED=true` trên máy chạy Next.js thường trực để quét Gmail Sacombank mỗi phút. Cần cấu hình `GMAIL_USER` và `GMAIL_APP_PASSWORD` cho hộp thư nhận thông báo ngân hàng. Luồng quét đọc email trong 7 ngày gần nhất và ghép theo mã đơn, tài khoản nhận tiền và số tiền báo có. Đơn đã ghi nhận giữ mã email trong SQL Server để ngăn cộng trùng khi quét lại.

## Đăng ký độc giả bằng email

Áp dụng `database/sqlserver/reader-contact-auth.sql` sau hai migration đối soát và quyền đọc. Ứng dụng dùng `GMAIL_USER`, `GMAIL_APP_PASSWORD` và `ADMIN_SECRET_KEY` để gửi mã email. Tài khoản cũ đăng nhập từ mục **Đăng nhập bằng tài khoản cũ**.

Để bật **Tiếp tục với Google**, tạo OAuth Client kiểu Web application trong Google Cloud và cấu hình `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`. URI phải trùng đường dẫn callback đã đăng ký, ví dụ `http://127.0.0.1:3000/api/auth/google/callback` ở local.

Nếu chuyển dữ liệu Google cũ sang máy khác, cấu hình `LEGACY_GOOGLE_ACCOUNTS` trên máy đích dưới dạng JSON `{"id-doc-gia":"email@example.com"}`. Dùng các cặp ID và Gmail đã đối chiếu từ môi trường hiện tại.
