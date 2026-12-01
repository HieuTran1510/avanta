# Docker Compose trên VPS (bản nền tảng, chưa bật public)

Cấu hình này dựng bốn container: ứng dụng Python, Phòng CSS chạy Node ở production, PostgreSQL 16 và Nginx. Các cổng Python, CSS và PostgreSQL chỉ nằm trong mạng Docker; Nginx chỉ bind vào `127.0.0.1:8080` theo mặc định. Dữ liệu CSS, trạng thái ứng dụng và PostgreSQL dùng named volume.

## Trạng thái bảo mật — chưa đưa ra Internet

Không đổi `NGINX_BIND` thành `0.0.0.0`, không mở cổng 8080/80/443 trên firewall và không trỏ DNS tới máy chủ ở giai đoạn này. `api/auth.js` hiện còn gọi Neon HTTP SQL, còn `middleware.js` chỉ hoạt động trong Vercel. PostgreSQL trong Compose hiện đã được tạo riêng nhưng chưa được auth API hoặc middleware VPS sử dụng. Vì vậy cấu hình này là nền tảng nội bộ để build/kiểm thử, chưa bảo toàn đăng nhập, phân quyền và phiên hiện có trên Vercel.

Trước khi public, cần hoàn tất adapter PostgreSQL TCP cho auth, migration có kiểm chứng từ Neon (bao gồm tài khoản, quyền và session policy), port middleware sang gateway VPS, kiểm tra quyền ở mọi route/API và cấu hình TLS cho Nginx. Không xóa hoặc ngừng Neon cho đến khi đối chiếu số lượng bản ghi, kiểm thử đăng nhập/role và có bản sao lưu phục hồi được. Việc đổi database URL hiện có thể làm token phiên cũ mất hiệu lực; người dùng có thể cần đăng nhập lại.

## Build và chạy kiểm tra nội bộ

1. Tạo `.env` từ `.env.example`, đặt mật khẩu PostgreSQL mạnh, duy nhất. Không commit `.env`.
2. Chạy `docker compose config` để kiểm tra biến cấu hình, sau đó `docker compose build` và `docker compose up -d`.
3. Xem trạng thái bằng `docker compose ps` và log bằng `docker compose logs --tail=100 app css db nginx`.
4. Chỉ từ VPS hoặc tunnel SSH cục bộ, mở `http://127.0.0.1:8080`. Đây không phải đường truy cập công khai.

## Dữ liệu và backup

Các volume `app_state`, `css_data`, `postgres_data` tồn tại độc lập với vòng đời container. Không chạy `docker compose down -v` nếu cần giữ dữ liệu. Trước khi cập nhật image hoặc migration, sao lưu volume/PostgreSQL và kiểm tra khả năng restore.

Các file dữ liệu nguồn trong `data/` được đóng gói cùng image; các store local mutable và database máy phát triển bị loại khỏi Docker build context. Dữ liệu nguồn được coi là dữ liệu triển khai: không đẩy image lên registry công khai. Store mutable mới được ghi dưới `app_state`; các bản `.local_auth.json`, `.local_config.json`, CRM, công việc, phiếu hỗ trợ và SQLite cũ chưa tự động được nhập vào volume. Cần lập kế hoạch chuyển riêng nếu cần giữ dữ liệu đó; không sao chép dữ liệu máy cá nhân lên VPS theo mặc định.

## Giới hạn còn lại

Compose chưa gắn PostgreSQL vào module hợp đồng; module đó hiện được cấu hình dùng SQLite bền vững qua `HD_DB`. Auth và phân quyền theo phiên Vercel chưa được port. Chưa cấu hình HTTPS/chứng chỉ, firewall VPS, backup tự động hoặc nâng cấp không downtime. Chỉ sau khi hoàn tất các mục này mới nên bật public access.
