#!/bin/sh
# Dựng các trang TRA tĩnh cho Vercel; CSS không được đóng gói vào bản triển khai.
# Giao diện TRA tra cứu gọi các API VIMDA qua Vercel, proxy tới app.py đang chạy trên Render.
set -e
rm -rf public && mkdir -p public/static
cp data/goi_thau.json public/goi_thau.json
cp data/bao_gia.json public/bao_gia.json
cp data/co_so_y_te.json public/co_so_y_te.json
cp data/trung_thau.json public/trung_thau.json
cp data/duong_huyet.json public/duong_huyet.json
# KQ các năm trước (trung_thau_2025.json, duong_huyet_2025.json...)
cp data/trung_thau_20*.json data/duong_huyet_20*.json public/ 2>/dev/null || true
cp static/*.png static/*.json public/static/
cp pwa/manifest.webmanifest pwa/sw.js public/
# CSV báo giá cho Google Sheet (=IMPORTDATA) tự cập nhật theo web
node assets/js/vercel_csv.js
# bản Vercel không có trang Tra cứu TBYT -> bỏ nút đó khỏi thanh điều hướng
sed 's#<a href="/">Tra cứu TBYT</a>##' pages/ban-hang/goi_thau.html > public/goi-thau.html
sed 's#<a href="/">Tra cứu TBYT</a>##' pages/ban-hang/bao_gia.html > public/bao-gia.html
sed 's#<a href="/">Tra cứu TBYT</a>##' pages/ban-hang/co_so_y_te.html > public/co-so-y-te.html
sed 's#<a href="/">Tra cứu TBYT</a>##' pages/ban-hang/trung_thau.html > public/trung-thau.html
# đăng nhập / phân quyền (middleware.js + api/auth.js): trang đăng nhập, quản trị, nút tài khoản trên mọi trang
cp pages/auth/dang_nhap.html public/dang-nhap.html
cp pages/quan-tri/quan_tri.html public/quan-tri.html
cp assets/js/tai_khoan.js public/tai-khoan.js
cp assets/js/tro_ly.js public/tro-ly.js
# tab Quản lý công việc (gói thầu phân cho nhân viên theo sheet phân công cơ sở y tế; dữ liệu ở api/_cong_viec.js)
cp pages/ban-hang/cong_viec.html public/cong-viec.html
cp pages/ban-hang/nhat_ky.html public/nhat-ky.html
# CRM khách hàng / nhật ký đi gặp / mục tiêu / kế hoạch chăm sóc
cp pages/quan-tri/crm.html public/crm.html
# Trang tra cứu VIMDA: phục vụ giao diện tĩnh, API được proxy qua Vercel tới Render.
sed 's#href="/index.html"#href="/tra-cuu"#g' pages/ban-hang/index.html > public/tra-cuu.html
# Trang chủ chỉ hiển thị phòng bán hàng; bỏ các phòng CSS/kỹ thuật khỏi bản Vercel.
cp trang_chu.html public/trang-chu.html
node - <<'JS'
const fs = require('fs');
const source = fs.readFileSync('public/trang-chu.html', 'utf8');
const marker = "{ id: 'ban-hang',";
const start = source.indexOf(marker);
if (start < 0) throw new Error('Không tìm thấy cấu hình phòng bán hàng trong trang chủ.');
const departmentStart = source.lastIndexOf('const DEPARTMENTS = [', start);
const departmentEnd = source.indexOf('];', start);
if (departmentStart < 0 || departmentEnd < 0) throw new Error('Không tìm thấy danh sách phòng ban trong trang chủ.');
const departments = source.slice(departmentStart, departmentEnd + 2);
const filtered = departments.replace(/\n\s*\{ id: '(?:css|ky-thuat)'[\s\S]*?\},?/g, '');
const output = source.slice(0, departmentStart) + filtered + source.slice(departmentEnd + 2);
fs.writeFileSync('public/index.html', output);
fs.writeFileSync('public/trang-chu.html', output);
JS
cp pages/ban-hang/tong_quan.html public/tong-quan.html
for f in goi-thau bao-gia co-so-y-te trung-thau; do
  sed -i.bak 's#</body>#<script src="/tai-khoan.js" defer></script>\n</body>#' public/$f.html && rm public/$f.html.bak
done
# KQ Đường Huyết dùng chung giao diện với KQ Test (trang tự nhận theo đường dẫn)
cp public/trung-thau.html public/duong-huyet.html
# trang So sánh 2025–2026 (nút So sánh trên KQ Test / KQ Đường Huyết)
cp public/trung-thau.html public/so-sanh.html
cp public/trung-thau.html public/so-sanh-duong-huyet.html
# Build CSS frontend under /css. Backend/API integration remains separate.
# CI/checkout không có node_modules thì cài; máy đã cài thì bỏ qua để tránh khoá file trên Windows.
if [ ! -d modules/css/node_modules ]; then
  npm --prefix modules/css ci
fi
npm --prefix modules/css run build -- --base=/css/
rm -rf modules/css/dist/assets/aistudio
cp -R modules/css/dist/. public/css/
echo "Xong: $(ls public | tr '\n' ' ')"
