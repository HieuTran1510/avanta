# ADC eWork trong máy chủ AVANTA (`/ework/`)

ADC eWork (app làm việc phòng kinh doanh: Tổng quan, Khách hàng + Kế hoạch 2027, Báo giá / TSKT, Hợp đồng,
UQ thầu, Báo cáo, Sản phẩm…) được phục vụ bởi chính `app.py`, dưới đường dẫn **`/ework/`**, dùng chung đăng nhập AVANTA.

## Thay đổi trong mã nguồn

| File | Thay đổi |
|---|---|
| `modules/ework/` | **Mới.** Bản đóng gói eWork (HTML/JS tĩnh + dữ liệu). Không sửa tay, cập nhật bằng lệnh ở mục "Cập nhật eWork". |
| `ework_service.py` | **Mới.** Chọn file tĩnh an toàn, chèn người đăng nhập vào trang, đọc Google Sheet/Drive theo link, gọi Gemini cho nút AI. |
| `http_app.py` | Thêm `_ework_user()`, `_ework_send()`, `serve_ework()`. Thêm 1 nhánh trong `do_GET` và 1 nhánh trong `do_POST` cho `/ework`, `/ework/*`, `/api/ework/*`. Không đổi route nào khác. |
| `contract.json` | Thêm tab `ework` (để Quản trị cấp quyền). |
| `middleware.js` | Thêm `"ework": ["/ework", "/api/ework"]` (bản Vercel). |
| `pages/quan-tri/quan_tri.html` | Thêm nhãn module "ADC eWork" trong phần phân quyền. |
| `pages/ban-hang/dashboard_kinh_doanh.html` | Thêm mục "ADC eWork" vào menu trái (sau "Khách hàng"). |
| `tests/test_ework.py` | **Mới.** 8 test: chưa đăng nhập, cookie giả, chưa duyệt, không có quyền, đọc file ngoài thư mục, kiểm tra đầu vào API, AI. |

## Quyền truy cập

- Chưa đăng nhập → chuyển về `/dang-nhap`; API trả 401.
- Vào được: mọi tài khoản AVANTA đã đăng nhập, đã duyệt và đang hoạt động (eWork là trang mặc định) — không cần tick module ADC eWork để vào eWork.
- Vai trò trong eWork: admin → Admin; quan_ly → Trưởng phòng; nhan_vien → Nhân viên (chỉ thấy khách của mình).
- Quản trị tài khoản chỉ còn ở Quản trị hệ thống trong eWork (`#tai-khoan`, nối dữ liệu thật qua `/api/auth`; chỉ Admin/quan_tri thao tác được). `/quan-tri` cũ chuyển hướng sang đó.
- Tên dùng trong eWork = `kq_nv` (hoặc `cv_nv`) của người dùng, tức **tên NV bán hàng trong sheet BÁN HÀNG**, để lọc "khách của tôi"
  đúng. Hãy điền ô này trong Quản trị hệ thống của eWork cho từng nhân viên kinh doanh.
- Đăng xuất trong eWork = đăng xuất AVANTA.

## Cấu hình

- `GEMINI_API_KEY` (đã có trong `.env`) cho 2 nút AI: "AI lọc thông tin" (Hợp đồng) và "AI đọc giấy tờ" (Sản phẩm),
  cùng trang Trợ lý AI (chat gọi `/api/ework/ai`, kèm ngữ cảnh dữ liệu bán hàng trong trang).
  Không có khoá thì 2 nút kia tự dùng bộ tách theo nhãn / điền tay, còn Trợ lý AI báo rõ chưa cấu hình khoá. `GEMINI_MODEL` tùy chọn.
- Dữ liệu bán hàng (Tổng quan/Báo cáo/Khách hàng): máy chủ tự tải sheet BÁN HÀNG (link `BH_SHEET` đóng gói, hoặc `ework_bh_link` trong `.local_config.json`) mỗi `EWORK_BH_INTERVAL` phút (mặc định 30, luồng nền `bh_updater` khởi động ở `app.py`) vào cache `data/ework_bh.csv` (đã gitignore), phục vụ qua `GET /api/ework/bh`; eWork tự áp dụng khi mở trang nên ngày/tháng hiển thị luôn là bản đồng bộ mới nhất. Nút "↻ Lấy lại từ Sheet" vẫn lấy trực tiếp tại chỗ như dự phòng.
- Nút "↻ Lấy lại từ Sheet" (danh mục SP, KH↔NV, Kế hoạch, BÁN HÀNG) và "lấy mẫu hợp đồng từ link Drive" đọc qua
  `/api/ework/drive`: **chỉ đọc được file chia sẻ "Bất kỳ ai có đường liên kết"** (giống `read_google_tab` đang dùng).
- Không cần thêm container, cổng hay thư viện. Dockerfile `COPY . /app` đã gồm `modules/ework/`.

## Cập nhật eWork

Mã eWork nằm ở kho `chieu90/TRA-C-U-TTBYT`, nhánh `claude/stoic-davinci-7un5e6`. Mỗi lần có bản mới:

```bash
git -C /duong-dan/TRA-C-U-TTBYT pull
bash /duong-dan/TRA-C-U-TTBYT/ework-vps/build.sh /duong-dan/avanta/modules/ework
# rồi build lại image / khởi động lại container app
```

`build.sh` thay thư mục một lần (không để nửa cũ nửa mới) và kiểm tra đủ file.

## Chưa làm (giai đoạn 2)

1. **Lưu dữ liệu chung**: báo giá, TSKT, hợp đồng, gói UQ thầu, bảng tin trong eWork vẫn lưu ở localStorage của từng trình duyệt.
   Đề xuất: bảng PostgreSQL + API `/api/ework/du-lieu/<loai>` (GET/PUT JSON, có lịch sử); điểm ghi tập trung trong app là
   `luuDL()`, `uqLuu()`, `tqTinLuu()`.
2. **Tạo file Google Drive cho TSKT** (`create_file`, `share_file`, `update_spreadsheet`) cần service account Google, hiện báo
   "liên hệ IT để bật".
3. Trang Quản lý KH nhúng trong eWork (`lam-viec-apps/khach-hang.html`) dùng dữ liệu thật từ Apps Script
   (`khTai`); SSO AVANTA được máy chủ chèn thẳng vào tài liệu khung để lọc khách theo NV và ẩn bộ lọc nhân viên.
4. Bộ dữ liệu doanh số / KH / kế hoạch nằm trong file JS tĩnh (cập nhật khi build lại). Nếu muốn số liệu tự động, cho API đọc sheet.

## Lưu ý bảo mật phát hiện khi đọc mã (không thuộc eWork, cần xử lý trước khi mở public)

1. **Cookie phiên `mc_local` = id người dùng** (`http_app.py`, `local_auth` dang-nhap: `Set-Cookie: mc_local={found['id']}`).
   Ai biết/đoán được id (8 ký tự hex, hoặc `1`) có thể tự đặt cookie và đăng nhập thay người đó. `/ework/` dùng chung cơ chế này
   nên cũng bị ảnh hưởng. Đề xuất: phiên ngẫu nhiên (`secrets.token_urlsafe(32)`) lưu phía máy chủ có hạn dùng, hoặc ký HMAC
   như `mc_phien` của bản Vercel, thêm cờ `Secure` khi có HTTPS.
2. **`_contract_identity()` tin cookie `mc_phien` mà không kiểm chữ ký**: chỉ giải base64 phần đầu rồi lấy id. Ai cũng tự tạo được
   cookie này để vào Quản lý hợp đồng. Cần kiểm HMAC như `middleware.js` (`readSession`).
3. Khi có HTTPS: thêm `Secure` cho cookie, `Strict-Transport-Security` ở nginx.
