// Tài khoản đăng nhập trang muasamcongadc: đăng ký (chờ admin duyệt), đăng nhập, phân quyền theo vai trò.
// Lưu ở Neon Postgres (bảng mc_tai_khoan, dùng chung database với app hợp đồng) qua HTTP, không cần thư viện.
// Người đăng ký đầu tiên tự thành admin. Mật khẩu băm scrypt. Không in dữ liệu tài khoản ra log.
//   GET  /api/auth?action=toi              -> thông tin người đang đăng nhập (làm mới phiên)
//   POST /api/auth?action=dang-ky          {ten, email, sdt, mat_khau}
//   POST /api/auth?action=dang-nhap        {email, mat_khau}
//   POST /api/auth?action=dang-xuat
//   POST /api/auth?action=doi-mat-khau     {cu, moi}
//   POST /api/auth?action=hoi-kq           {messages:[{role,content}]} -> trợ lý AI trả lời về KQ trúng thầu (api/_kq_ai.js)
//   GET  /api/auth?action=khach-nv         -> khách hàng theo nhân viên (người đã đăng nhập)
//   GET  /api/auth?action=cong-viec        -> tab Quản lý công việc (gói thầu phân cho nhân viên, api/_cong_viec.js)
//   POST /api/auth?action=cong-viec-luu    {ma, nv, khach, tham_gia, san_pham:[{ten,chao}], ket_qua, ghi_chu}
//   GET bang-gia -> bảng giá đại lý ETC (quyền KQ Test) | Admin: POST link-bang-gia {link}
//   Admin: POST link-phan-cong {link} (sheet phân công CSYT) | POST link-khach-nv {link} (Google Sheet, tự đọc lại mỗi 15 phút) | POST luu-khach-nv {ds:[{ten,nv}]} | GET ds | POST sua {id, vai_tro, trang_thai, tabs: ["goi-thau",...]} | POST xoa {id} | POST dat-mat-khau {id, mat_khau}
const crypto = require("crypto");
const HOP_DONG = require("../contract.json");
const ND = HOP_DONG.nguoi_dung;

const ROLES = {
  admin: { ten: "Admin", tabs: [...HOP_DONG.tabs] },
  quan_ly: { ten: "Quản lý", tabs: [...HOP_DONG.tabs] },
  nhan_vien: { ten: "Nhân viên", tabs: ["goi-thau", "bao-gia", "co-so-y-te"] },
};
const ALL_TABS = ROLES.admin.tabs;
const STATUS = ["cho_duyet", "hoat_dong", "khoa"];
const kqOf = u => u.vai_tro === "admin" || ["trung-thau", "duong-huyet", "so-sanh"].some(t => moduleRolesOf(u)[t] === "admin") ? "" : String(u.kq_nv || "");
// kq_nv có thể gồm nhiều nhân viên, cách nhau dấu phẩy ("A, B"): xem khách của bất kỳ ai trong số đó
const kqList = u => kqOf(u).split(/\s*[,;]\s*/).filter(Boolean);
async function customerNames(u) {
  if (["admin", "quan_ly"].includes(u.vai_tro) || canManageUsers(u)) return null;
  const rows = await sql("SELECT ten, nv FROM mc_khach_nv");
  const ids = new Set(kqList(u).map(kfold).filter(Boolean));
  return new Set(rows.filter(x => ids.size && fixNv(x.nv).split(", ").some(n => ids.has(kfold(n)))).map(x => x.ten));
}
const moduleRolesOf = u => {
  let roles = u.module_roles || {};
  if (typeof roles === "string") { try { roles = JSON.parse(roles); } catch { roles = {}; } }
  if (roles && Object.keys(roles).length) return Object.fromEntries(ALL_TABS.filter(t => ["user", "admin"].includes(roles[t])).map(t => [t, roles[t]]));
  const tabs = u.vai_tro === "admin" ? ALL_TABS : (u.tabs != null ? String(u.tabs).split(",").filter(t => ALL_TABS.includes(t)) : (ROLES[u.vai_tro] || {}).tabs || []);
  return Object.fromEntries(tabs.map(t => [t, u.vai_tro === "admin" ? "admin" : "user"]));
};
const tabsOf = u => Object.entries(moduleRolesOf(u)).filter(([, r]) => r !== "none").map(([t]) => t);
const moduleLevel = (u, tab) => moduleRolesOf(u)[tab] || (tabsOf(u).includes(tab) ? "user" : "none");
const canManageUsers = u => u.vai_tro === "admin" || u.quan_tri === true || u.quan_tri === "true" || moduleRolesOf(u)["quan-tri"] === "user";
const SESSION_DAYS = 7;

const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL || "";

async function sql(query, params = []) {
  const u = new URL(dbUrl().replace(/^postgres(ql)?:/, "https:"));
  const r = await fetch(`https://${u.hostname}/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": dbUrl() },
    body: JSON.stringify({ query, params }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("db " + r.status + " " + (j.message || ""));
  return j.rows || [];
}

let ready = false;
async function ensure() {
  if (ready) return;
  await sql(`CREATE TABLE IF NOT EXISTS mc_tai_khoan (
    id SERIAL PRIMARY KEY, ten TEXT NOT NULL, email TEXT UNIQUE NOT NULL, sdt TEXT DEFAULT '',
    mat_khau TEXT NOT NULL, vai_tro TEXT NOT NULL DEFAULT 'nhan_vien', trang_thai TEXT NOT NULL DEFAULT 'cho_duyet',
    tao_luc TIMESTAMPTZ DEFAULT now(), duyet_luc TIMESTAMPTZ, dang_nhap_cuoi TIMESTAMPTZ)`);
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS tabs TEXT");
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS module_roles JSONB NOT NULL DEFAULT '{}'::jsonb");
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS quan_tri BOOLEAN NOT NULL DEFAULT false");
  // khách hàng (nhà thầu) theo nhân viên bán hàng: bộ lọc "Nhân viên" trên KQ Test / KQ Đường huyết
  await sql("CREATE TABLE IF NOT EXISTS mc_khach_nv (ten TEXT NOT NULL, nv TEXT NOT NULL)");
  await sql("CREATE TABLE IF NOT EXISTS mc_cau_hinh (k TEXT PRIMARY KEY, v TEXT)");
  // KQ Test / KQ Đường huyết: chỉ xem kết quả của khách do nhân viên này phụ trách ('' = xem tất cả)
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS kq_nv TEXT DEFAULT ''");
  // tab Quản lý công việc: tài khoản này là nhân viên nào trong sheet phân công ('' = tự nhận theo email / nhân viên KQ)
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS cv_nv TEXT DEFAULT ''");
  // hồ sơ người dùng kiểu Odoo: ngôn ngữ và token đặt lại mật khẩu
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS ngon_ngu TEXT DEFAULT 'vi'");
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS reset_token TEXT DEFAULT ''");
  await sql("ALTER TABLE mc_tai_khoan ADD COLUMN IF NOT EXISTS reset_exp TEXT DEFAULT ''");
  await sql(`CREATE TABLE IF NOT EXISTS mc_cong_viec (ma TEXT PRIMARY KEY, nv TEXT DEFAULT '', khach TEXT DEFAULT '',
    tham_gia TEXT DEFAULT '', san_pham TEXT DEFAULT '[]', ket_qua TEXT DEFAULT '', ghi_chu TEXT DEFAULT '', goi TEXT,
    sua_boi TEXT DEFAULT '', sua_luc TIMESTAMPTZ DEFAULT now())`);
  // CRM: khách hàng, nhật ký đi gặp, mục tiêu theo mã hàng, kế hoạch chăm sóc
  await sql(`CREATE TABLE IF NOT EXISTS mc_crm_khach (id TEXT PRIMARY KEY, ten TEXT NOT NULL DEFAULT '', loai TEXT DEFAULT '',
    nv TEXT DEFAULT '', dia_chi TEXT DEFAULT '', lien_he TEXT DEFAULT '', phone TEXT DEFAULT '', ghi_chu TEXT DEFAULT '',
    tao_luc TIMESTAMPTZ DEFAULT now(), cap_nhat TIMESTAMPTZ DEFAULT now())`);
  await sql(`CREATE TABLE IF NOT EXISTS mc_crm_nhat_ky (id TEXT PRIMARY KEY, ngay TEXT DEFAULT '', khach TEXT DEFAULT '',
    nv TEXT DEFAULT '', loai TEXT DEFAULT '', muc_dich TEXT DEFAULT '', ket_qua TEXT DEFAULT '', hanh_dong_tiep TEXT DEFAULT '',
    han_tiep TEXT DEFAULT '', trang_thai TEXT DEFAULT '', ghi_chu TEXT DEFAULT '',
    tao_luc TIMESTAMPTZ DEFAULT now(), cap_nhat TIMESTAMPTZ DEFAULT now())`);
  for (const [col, type, def] of [["lien_he","TEXT","''"],["chuc_vu","TEXT","''"],["phan_loai","TEXT","''"],["hang_muc","TEXT","''"],["noi_dung","TEXT","''"],["san_pham","JSONB","'[]'::jsonb"],["ket_luan","TEXT","''"],["link","TEXT","''"]])
    await sql(`ALTER TABLE mc_crm_nhat_ky ADD COLUMN IF NOT EXISTS ${col} ${type} NOT NULL DEFAULT ${def}`);
  await sql(`CREATE TABLE IF NOT EXISTS mc_bh_nhat_ky (
    id TEXT PRIMARY KEY, nv_id TEXT NOT NULL, nv_ten TEXT NOT NULL DEFAULT '', ngay TEXT NOT NULL,
    khach TEXT NOT NULL DEFAULT '', lien_he TEXT NOT NULL DEFAULT '', chuc_vu TEXT NOT NULL DEFAULT '',
    phan_loai TEXT NOT NULL DEFAULT '', hinh_thuc TEXT NOT NULL DEFAULT '', hang_muc TEXT NOT NULL DEFAULT '',
    noi_dung TEXT NOT NULL DEFAULT '', ket_luan TEXT NOT NULL DEFAULT '', san_pham JSONB NOT NULL DEFAULT '[]'::jsonb,
    link TEXT NOT NULL DEFAULT '', tao_luc TIMESTAMPTZ DEFAULT now(), cap_nhat TIMESTAMPTZ DEFAULT now())`);
  await sql(`CREATE TABLE IF NOT EXISTS mc_bh_thong_bao (
    id BIGSERIAL PRIMARY KEY, nhat_ky_id TEXT NOT NULL, nv_ten TEXT NOT NULL, khach TEXT NOT NULL,
    tao_luc TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await sql(`INSERT INTO mc_crm_nhat_ky (id,ngay,khach,nv,lien_he,chuc_vu,loai,phan_loai,hang_muc,muc_dich,noi_dung,ket_qua,ket_luan,san_pham,hanh_dong_tiep,han_tiep,trang_thai,ghi_chu,link)
    SELECT id,ngay,khach,nv_ten,lien_he,chuc_vu,hinh_thuc,phan_loai,hang_muc,noi_dung,noi_dung,ket_luan,ket_luan,san_pham,'','','','',link
    FROM mc_bh_nhat_ky WHERE NOT EXISTS (SELECT 1 FROM mc_crm_nhat_ky c WHERE c.id=mc_bh_nhat_ky.id)`);
  await sql(`CREATE TABLE IF NOT EXISTS mc_crm_muc_tieu (id TEXT PRIMARY KEY, nam TEXT DEFAULT '', ma_hang TEXT DEFAULT '',
    khach TEXT DEFAULT '', co_so TEXT DEFAULT '', sl_muc_tieu TEXT DEFAULT '', ghi_chu TEXT DEFAULT '',
    tao_luc TIMESTAMPTZ DEFAULT now(), cap_nhat TIMESTAMPTZ DEFAULT now())`);
  await sql(`CREATE TABLE IF NOT EXISTS mc_crm_ke_hoach (id TEXT PRIMARY KEY, khach TEXT DEFAULT '', nam TEXT DEFAULT '',
    phuong_an TEXT DEFAULT '', hanh_dong TEXT DEFAULT '', dinh_ky TEXT DEFAULT '', ghi_chu TEXT DEFAULT '',
    tao_luc TIMESTAMPTZ DEFAULT now(), cap_nhat TIMESTAMPTZ DEFAULT now())`);
  await sql(`CREATE TABLE IF NOT EXISTS mc_phieu_ho_tro (
    id TEXT PRIMARY KEY, ticket_code TEXT UNIQUE NOT NULL, hospital_clinic TEXT NOT NULL, department TEXT DEFAULT '',
    contact_person TEXT DEFAULT '', phone TEXT DEFAULT '', equipment_model TEXT NOT NULL, serial_number TEXT DEFAULT '',
    issue_description TEXT NOT NULL, error_code TEXT DEFAULT '', priority TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
    assigned_engineer_name TEXT DEFAULT '', notes TEXT DEFAULT '', source TEXT DEFAULT 'internal_sales',
    customer_type TEXT DEFAULT 'B?nh vi?n', created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now())`);
  ready = true;
}

const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sessionKey = () => crypto.createHash("sha256").update("muasamcong-auth|" + dbUrl()).digest();
function makeToken(u) {
  const body = b64u(JSON.stringify({ i: u.id, r: u.vai_tro, q: canManageUsers(u), t: tabsOf(u), m: moduleRolesOf(u), k: kqOf(u), exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 }));
  return body + "." + b64u(crypto.createHmac("sha256", sessionKey()).update(body).digest());
}
function readToken(req) {
  const m = (req.headers.cookie || "").match(/(?:^|;\s*)mc_phien=([^;]+)/);
  if (!m) return null;
  const [body, sig] = m[1].split(".");
  if (!body || !sig || b64u(crypto.createHmac("sha256", sessionKey()).update(body).digest()) !== sig) return null;
  try {
    const s = JSON.parse(Buffer.from(body.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());
    return s.exp > Date.now() / 1000 ? s : null;
  } catch (e) { return null; }
}
const setCookie = (res, v, maxAge) => res.setHeader("Set-Cookie",
  `mc_phien=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);

function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  return "s1$" + salt.toString("hex") + "$" + crypto.scryptSync(pw, salt, 32).toString("hex");
}
function checkPw(pw, stored) {
  const [v, salt, hash] = String(stored).split("$");
  if (v !== "s1") return false;
  const h = crypto.scryptSync(pw, Buffer.from(salt, "hex"), 32);
  return crypto.timingSafeEqual(h, Buffer.from(hash, "hex"));
}

const pub = u => ({ id: u.id, ten: u.ten, email: u.email, sdt: u.sdt, vai_tro: u.vai_tro, quan_tri: canManageUsers(u),
  ten_vai_tro: (ROLES[u.vai_tro] || {}).ten || u.vai_tro, trang_thai: u.trang_thai, tabs: tabsOf(u), module_roles: moduleRolesOf(u), kq_nv: kqOf(u), cv_nv: u.cv_nv || "",
  ngon_ngu: u.ngon_ngu || "vi",
  tao_luc: u.tao_luc, duyet_luc: u.duyet_luc, dang_nhap_cuoi: u.dang_nhap_cuoi });
module.exports.customerNames = customerNames;

function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch (e) { return {}; }
}
const send = (res, code, data) => { res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(data)); };
const cleanEmail = e => String(e || "").trim().toLowerCase();

// ---- danh sách khách hàng theo nhân viên đọc từ Google Sheet (link Drive, chia sẻ "ai có link đều xem được") ----
const SYNC_MIN = 15;
// khách ghi chung "CSS" và "Nguyễn Đình Chiểu" -> tính hết cho Nguyễn Đình Chiểu (yêu cầu 19/11/2026)
const fixNv = nv => {
  const ds = String(nv).split(/[,;/]+/).map(x => x.trim()).filter(Boolean);
  return ds.includes("CSS") && ds.includes("Nguyễn Đình Chiểu") ? ds.filter(x => x !== "CSS").join(", ") : ds.join(", ");
};  // phút: tự đọc lại sheet khi danh sách cũ hơn mức này
const cfg = async k => ((await sql("SELECT v FROM mc_cau_hinh WHERE k=$1", [k]))[0] || {}).v || "";
const setCfg = (k, v) => sql("INSERT INTO mc_cau_hinh (k, v) VALUES ($1,$2) ON CONFLICT (k) DO UPDATE SET v=EXCLUDED.v", [k, v]);
async function dashboardSheet(link, type) {
  const id = (String(link).match(/\/d\/([a-zA-Z0-9_-]{20,})/) || [])[1], gid = (String(link).match(/[?#&]gid=(\d+)/) || [])[1];
  if (!id) throw new Error("Link không phải Google Sheet hợp lệ.");
  const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? "&gid=" + gid : ""}`), text = await r.text();
  if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("Không đọc được Sheet. Bật quyền xem bằng đường liên kết.");
  const rows = parseCsv(text), fold = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
  const header = rows.slice(0, 30).findIndex(row => type === "muc-tieu"
    ? row.some(x => /ma hang|ma sp|sku/.test(fold(x))) && row.some(x => /muc tieu|chi tieu/.test(fold(x)))
    : type === "doanh-so-khach-hang" ? row.some(x => /khach hang|ten khach/.test(fold(x))) && row.some(x => /doanh so|gia tri|thanh tien/.test(fold(x))) && row.some(x => /muc tieu/.test(fold(x)))
    : row.some(x => /thuong hieu|brand/.test(fold(x))) && row.some(x => /ma hang|ma sp|sku/.test(fold(x))) && row.some(x => /gia tri|doanh so|thanh tien/.test(fold(x))));
  if (header < 0) throw new Error(type === "muc-tieu" ? 'Sheet cần cột "Mã hàng" và "Mục tiêu".' : type === "doanh-so-khach-hang" ? 'Sheet cần cột "Khách hàng", "Doanh số", "Mục tiêu".' : 'Sheet cần cột "Thương hiệu", "Mã hàng", "Giá trị".');
  const heads = rows[header], col = re => heads.findIndex(x => re.test(fold(x))), clean = x => String(x || "").replace(/[^\d,.-]/g, "").trim();
  const indexes = type === "muc-tieu" ? { ma: col(/ma hang|ma sp|sku/), muc_tieu: col(/muc tieu|chi tieu/) }
    : type === "doanh-so-khach-hang" ? { khach: col(/khach hang|ten khach/), doanh_so: col(/doanh so|gia tri|thanh tien/), muc_tieu: col(/muc tieu/) }
    : { thuong_hieu: col(/thuong hieu|brand/), ma_hang: col(/ma hang|ma sp|sku/), gia_tri: col(/gia tri|doanh so|thanh tien/) };
  const data = rows.slice(header + 1).map(row => Object.fromEntries(Object.entries(indexes).map(([k, i]) => [k, k === "ma" || k === "ma_hang" || k === "thuong_hieu" ? String(row[i] || "").trim() : clean(row[i])]))).filter(x => Object.values(x).some(Boolean));
  if (!data.length) throw new Error("Sheet chưa có dòng dữ liệu hợp lệ.");
  return data;
}
function parseCsv(t) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function sheetUrl(link) {
  const id = (String(link).match(/\/d\/([a-zA-Z0-9_-]{20,})/) || String(link).match(/[?&]id=([a-zA-Z0-9_-]{20,})/) || [])[1];
  const gid = (String(link).match(/[#&?]gid=(\d+)/) || [])[1];
  return id ? `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? "&gid=" + gid : ""}` : "";
}
async function syncKhach(link) {
  const url = sheetUrl(link);
  if (!url) throw new Error("Link không phải Google Sheet.");
  const r = await fetch(url, { redirect: "follow" });
  const t = await r.text();
  if (!r.ok || /^\s*<(!doctype|html)/i.test(t))
    throw new Error("Không đọc được sheet. Mở chia sẻ \"Bất kỳ ai có đường liên kết – Người xem\" rồi thử lại.");
  const rows = parseCsv(t), low = v => String(v).toLowerCase();
  const h = rows.findIndex(r => r.some(c => /tên khách|khách hàng/.test(low(c))) && r.some(c => /nhân viên|nvbh/.test(low(c))));
  if (h < 0) throw new Error("Sheet thiếu dòng tiêu đề có cột \"Tên khách hàng\" và \"Nhân viên\".");
  const ci = rows[h].findIndex(c => /tên khách|khách hàng/.test(low(c))), ni = rows[h].findIndex(c => /nhân viên|nvbh/.test(low(c)));
  const ds = rows.slice(h + 1).map(r => ({ ten: String(r[ci] || "").trim(), nv: String(r[ni] || "").trim() }))
    .filter(x => x.ten && x.nv && !/^tổng/i.test(x.ten));
  if (!ds.length) throw new Error("Sheet chưa có khách hàng nào có nhân viên.");
  await saveKhach(ds);
  await setCfg("khach_nv_luc", new Date().toISOString());
  return ds.length;
}
// so khớp tên nhà thầu với tên khách hàng (bỏ dấu, bỏ "công ty", "TNHH"...), giống bộ lọc trên trang
const kfold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase()
  .replace(/\b(cong ty|cty|tnhh|co phan|cp|mtv|mot thanh vien|trach nhiem huu han|thuong mai|va|dich vu|xuat nhap khau|tm|dv|xnk|chi nhanh)\b/g, " ")
  .replace(/[^a-z0-9]+/g, " ").trim();
// tên đầy đủ đã bỏ dấu (không bỏ chữ chung): ưu tiên khớp đúng tên, tránh 2 khách gần trùng tên
// (vd "THIẾT BỊ ANH PHÁT" và "THIẾT BỊ VÀ DỊCH VỤ ANH PHÁT" cùng rút gọn thành "thiet bi anh phat")
const efold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim();
// khóa nội bộ để hàm này đọc file KQ gốc qua middleware (không cần cookie)
const internalKey = () => crypto.createHash("sha256").update("muasamcong-noibo|" + dbUrl()).digest("hex");
async function saveKhach(ds) {
  await sql("DELETE FROM mc_khach_nv");
  for (let i = 0; i < ds.length; i += 500)
    await sql("INSERT INTO mc_khach_nv (ten, nv) SELECT ten, nv FROM json_to_recordset($1::json) AS x(ten text, nv text)",
      [JSON.stringify(ds.slice(i, i + 500))]);
}

module.exports = async (req, res) => {
  if (!dbUrl()) return send(res, 503, { loi: "Chưa nối database cho trang này (thiếu DATABASE_URL trên Vercel)." });
  const action = new URL(req.url, "http://x").searchParams.get("action") || "";
  try {
    await ensure();
    const b = body(req);

    if (action === "vai-tro") return send(res, 200, { vai_tro: ROLES });

    if (action === "dang-ky" && req.method === "POST") {
      const ten = String(b.ten || "").trim(), email = cleanEmail(b.email), pw = String(b.mat_khau || "");
      if (!ten || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { loi: "Nhập họ tên và email hợp lệ." });
      if (pw.length < 8) return send(res, 400, { loi: "Mật khẩu tối thiểu 8 ký tự." });
      if ((await sql("SELECT 1 FROM mc_tai_khoan WHERE email=$1", [email])).length)
        return send(res, 409, { loi: "Email này đã đăng ký. Nếu chưa vào được, chờ admin duyệt." });
      const first = !(await sql("SELECT 1 FROM mc_tai_khoan LIMIT 1")).length;
      const ngon = ND.gia_tri_hop_le.ngon_ngu.includes(String(b.ngon_ngu || "")) ? b.ngon_ngu : "vi";
      const vaiTro = first ? "admin" : (ROLES[b.vai_tro] && b.vai_tro !== "admin" ? b.vai_tro : "nhan_vien");
      const session = readToken(req);
      const [me] = session ? await sql("SELECT * FROM mc_tai_khoan WHERE id=$1", [session.i]) : [];
      if (!first && me?.vai_tro !== "admin") return send(res, 403, { loi: "Chỉ admin mới được tạo nhân viên trong trang quản trị." });
      const rolesIn = b.module_roles && typeof b.module_roles === "object" && !Array.isArray(b.module_roles)
        ? Object.fromEntries(ALL_TABS.filter(t => ["user", "admin"].includes(b.module_roles[t])).map(t => [t, b.module_roles[t]])) : null;
      const quanTri = Boolean(b.quan_tri || b.module_roles?.["quan-tri"] === "user");
      if (rolesIn && Array.isArray(b.kq_nv) && ["trung-thau", "duong-huyet", "so-sanh"].some(t => rolesIn[t] === "user")) {
        const assigned = [...new Set(b.kq_nv.map(x => String(x).trim().slice(0,100)).filter(Boolean))].join(", ").slice(0,1000);
        b.kq_nv = assigned;
      }
      const tabs = rolesIn ? Object.keys(rolesIn).join(",") : Array.isArray(b.tabs) ? [...new Set(b.tabs.filter(t => ALL_TABS.includes(t)))].join(",") : null;
      if (!first && (!ten || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return send(res, 400, { loi: "Nhập họ tên và email hợp lệ." });
      await sql(`INSERT INTO mc_tai_khoan (ten, email, sdt, mat_khau, vai_tro, trang_thai, duyet_luc, ngon_ngu, tabs, cv_nv, module_roles, kq_nv, quan_tri)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13)`,
        [ten, email, String(b.sdt || "").trim(), hashPw(pw), vaiTro,
          first || me ? "hoat_dong" : "cho_duyet", first || me ? new Date().toISOString() : null, ngon,
          first ? null : tabs === null ? "" : tabs, String(b.cv_nv || "").trim().slice(0,100), JSON.stringify(rolesIn || {}), typeof b.kq_nv === "string" ? b.kq_nv : Array.isArray(b.kq_nv) ? b.kq_nv.join(", ") : "", quanTri]);
      return send(res, 200, { ok: true, admin: first,
        thong_bao: first ? "Tài khoản admin đầu tiên đã tạo, mời đăng nhập." : me ? "Đã tạo nhân viên, chờ admin duyệt." : "Đã gửi đăng ký. Admin duyệt xong thì đăng nhập được." });
    }

    if (action === "dang-nhap" && req.method === "POST") {
      const [u] = await sql("SELECT * FROM mc_tai_khoan WHERE email=$1", [cleanEmail(b.email)]);
      if (!u || !checkPw(String(b.mat_khau || ""), u.mat_khau)) {
        await new Promise(r => setTimeout(r, 600));
        return send(res, 401, { loi: "Sai email hoặc mật khẩu." });
      }
      if (u.trang_thai === "cho_duyet") return send(res, 403, { loi: "Tài khoản đang chờ admin duyệt." });
      if (u.trang_thai !== "hoat_dong") return send(res, 403, { loi: "Tài khoản đã bị khóa. Liên hệ admin." });
      await sql("UPDATE mc_tai_khoan SET dang_nhap_cuoi=now() WHERE id=$1", [u.id]);
      setCookie(res, makeToken(u), SESSION_DAYS * 86400);
      return send(res, 200, { ok: true, tai_khoan: pub(u) });
    }

    if (action === "dang-xuat") { setCookie(res, "", 0); return send(res, 200, { ok: true }); }

    // đặt lại mật khẩu bằng token: không cần đăng nhập, token có hạn 24 giờ
    if (action === "dat-lai-mat-khau" && req.method === "POST") {
      const token = String(b.token || "").slice(0, 80), pw = String(b.mat_khau || "");
      if (pw.length < 8) return send(res, 400, { loi: "Mật khẩu tối thiểu 8 ký tự." });
      const [found] = token ? await sql("SELECT id FROM mc_tai_khoan WHERE reset_token=$1 AND reset_exp > now()", [token]) : [];
      if (!found) return send(res, 400, { loi: "Link đặt lại không hợp lệ hoặc đã hết hạn." });
      await sql("UPDATE mc_tai_khoan SET mat_khau=$1, reset_token='', reset_exp=NULL WHERE id=$2", [hashPw(pw), found.id]);
      return send(res, 200, { ok: true });
    }

    // các thao tác dưới đây cần đăng nhập; luôn đọc lại tài khoản từ database
    const s = readToken(req);
    const [me] = s ? await sql("SELECT * FROM mc_tai_khoan WHERE id=$1", [s.i]) : [];
    if (!me || me.trang_thai !== "hoat_dong") { if (s) setCookie(res, "", 0); return send(res, 401, { loi: "Chưa đăng nhập." }); }
      if (me.vai_tro !== s.r || tabsOf(me).join(",") !== (s.t || []).join(",") || JSON.stringify(moduleRolesOf(me)) !== JSON.stringify(s.m || {}) || kqOf(me) !== (s.k || ""))  // quyền vừa đổi -> cấp phiên mới
      setCookie(res, makeToken(me), SESSION_DAYS * 86400);

    if (action === "toi") {
      const cho = me.vai_tro === "admin" ? (await sql("SELECT count(*)::int AS n FROM mc_tai_khoan WHERE trang_thai='cho_duyet'"))[0].n : 0;
      return send(res, 200, { tai_khoan: { ...pub(me), quan_tri: canManageUsers(me) }, cho_duyet: cho });
    }

    if (action === "ban-hang-nhat-ky" && req.method === "GET") {
      const manager = me.vai_tro === "admin" || me.vai_tro === "quan_ly" || tabsOf(me).includes("ban-hang-nhat-ky");
      const rows = manager
        ? await sql(`SELECT id, nv_id AS "nvId", nv_ten AS employee, ngay AS "when", khach AS customer,
            lien_he AS contact, chuc_vu AS "contactTitle", phan_loai AS grade, hinh_thuc AS method,
            hang_muc AS category, noi_dung AS content, ket_luan AS conclusion, san_pham AS products, link
            FROM mc_bh_nhat_ky ORDER BY ngay DESC`)
        : await sql(`SELECT id, nv_id AS "nvId", nv_ten AS employee, ngay AS "when", khach AS customer,
            lien_he AS contact, chuc_vu AS "contactTitle", phan_loai AS grade, hinh_thuc AS method,
            hang_muc AS category, noi_dung AS content, ket_luan AS conclusion, san_pham AS products, link
            FROM mc_bh_nhat_ky WHERE nv_id=$1 ORDER BY ngay DESC`, [String(me.id)]);
      return send(res, 200, { nhat_ky: rows });
    }
    if (action === "ban-hang-thong-bao" && req.method === "GET") {
      if (!(me.vai_tro === "admin" || me.vai_tro === "quan_ly" || moduleLevel(me, "ban-hang-nhat-ky") === "admin"))
        return send(res, 403, { loi: "Không có quyền xem thông báo." });
      const rows = await sql(`SELECT id, nhat_ky_id AS "entryId", nv_ten AS employee, khach AS customer, tao_luc AS "createdAt"
        FROM mc_bh_thong_bao ORDER BY id DESC LIMIT 30`);
      return send(res, 200, { thong_bao: rows });
    }
    if (action === "ban-hang-nhat-ky-luu" && req.method === "POST") {
      const fields = { when: 40, customer: 300, contact: 200, contactTitle: 200, grade: 4,
        method: 40, category: 80, content: 5000, conclusion: 3000, link: 2000 };
      const row = Object.fromEntries(Object.entries(fields).map(([k, max]) => [k, String(b[k] || "").trim().slice(0, max)]));
      if (Object.values({ when: row.when, customer: row.customer, contact: row.contact, contactTitle: row.contactTitle,
        grade: row.grade, method: row.method, category: row.category, content: row.content, conclusion: row.conclusion }).some(v => !v))
        return send(res, 400, { loi: "Thiếu trường nhật ký bắt buộc." });
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(row.when) || !["A", "B", "C", "D"].includes(row.grade)
        || !["Gọi điện", "Gặp trực tiếp"].includes(row.method)
        || !["Xử lý đơn hàng", "Thông tin sản phẩm", "Thông tin đấu thầu", "Chăm sóc khách hàng", "Khác"].includes(row.category)
        || (row.link && !/^https?:\/\//i.test(row.link))) return send(res, 400, { loi: "Dữ liệu nhật ký không hợp lệ." });
      const products = Array.isArray(b.products) ? b.products.slice(0, 40).map(p => ({
        name: String(p?.name || "").trim().slice(0, 300), qty: String(p?.qty || "").slice(0, 40),
        unit: String(p?.unit || "").trim().slice(0, 40), price: String(p?.price || "").slice(0, 40),
      })).filter(p => p.name) : [];
      if (products.some(p => (p.qty && (!Number.isFinite(Number(p.qty)) || Number(p.qty) < 0))
        || (p.price && (!Number.isFinite(Number(p.price)) || Number(p.price) < 0))))
        return send(res, 400, { loi: "Số lượng hoặc giá sản phẩm không hợp lệ." });
      const id = String(b.id || crypto.randomUUID()).slice(0, 40);
      const [old] = await sql("SELECT nv_id, nv_ten FROM mc_bh_nhat_ky WHERE id=$1", [id]);
      if (old && old.nv_id !== String(me.id)) return send(res, 403, { loi: "Chỉ người tạo mới được sửa nhật ký." });
      await sql(`INSERT INTO mc_bh_nhat_ky (id,nv_id,nv_ten,ngay,khach,lien_he,chuc_vu,phan_loai,hinh_thuc,hang_muc,noi_dung,ket_luan,san_pham,link)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)
        ON CONFLICT (id) DO UPDATE SET ngay=EXCLUDED.ngay,khach=EXCLUDED.khach,lien_he=EXCLUDED.lien_he,chuc_vu=EXCLUDED.chuc_vu,
        phan_loai=EXCLUDED.phan_loai,hinh_thuc=EXCLUDED.hinh_thuc,hang_muc=EXCLUDED.hang_muc,noi_dung=EXCLUDED.noi_dung,
        ket_luan=EXCLUDED.ket_luan,san_pham=EXCLUDED.san_pham,link=EXCLUDED.link,cap_nhat=now()`,
      [id, old?.nv_id || String(me.id), old?.nv_ten || me.ten,
        row.when,row.customer,row.contact,row.contactTitle,row.grade,row.method,row.category,row.content,row.conclusion,JSON.stringify(products),row.link]);
      if (!old) await sql("INSERT INTO mc_bh_thong_bao (nhat_ky_id,nv_ten,khach) VALUES ($1,$2,$3)", [id, me.ten, row.customer]);
      return send(res, 200, { ok: true, id });
    }
    if (action === "ban-hang-nhat-ky-xoa" && req.method === "POST") {
      const [row] = await sql("SELECT nv_id FROM mc_bh_nhat_ky WHERE id=$1", [String(b.id || "")]);
      if (!row) return send(res, 404, { loi: "Không tìm thấy nhật ký." });
      if (row.nv_id !== String(me.id) && !["admin", "quan_ly"].includes(me.vai_tro)) return send(res, 403, { loi: "Không có quyền xóa nhật ký này." });
      await sql("DELETE FROM mc_bh_nhat_ky WHERE id=$1", [String(b.id)]);
      return send(res, 200, { ok: true });
    }

    if (action === "khach-nv") {
      const link = await cfg("khach_nv_link"), luc = await cfg("khach_nv_luc");
      let loi = "";
      if (link && (!luc || Date.now() - Date.parse(luc) > SYNC_MIN * 60000)) {
        try { await syncKhach(link); } catch (e) { loi = e.message; }  // lỗi thì dùng danh sách lần trước
      }
      let ds = (await sql("SELECT ten, nv FROM mc_khach_nv ORDER BY ten")).map(x => ({ ten: x.ten, nv: fixNv(x.nv) }));
      const mine = await customerNames(me);
      if (mine) ds = ds.filter(x => mine.has(x.ten));
      return send(res, 200, { ds, link: me.vai_tro === "admin" ? link : undefined, luc: await cfg("khach_nv_luc"), loi: loi || undefined });
    }
    if (action === "doanh-so-sheet" || action === "doanh-so") {
      if (action === "doanh-so" && me.vai_tro === "admin") {
        const link=await cfg("doanh_so_link"), luc=await cfg("doanh_so_luc");
        if(link&&(!luc||Date.now()-Date.parse(luc)>SYNC_MIN*60000)) try { const rows=await dashboardSheet(link,"doanh-so-khach-hang"); await setCfg("doanh_so_rows",JSON.stringify(rows)); await setCfg("doanh_so_luc",new Date().toISOString()); await setCfg("doanh_so_loi",""); } catch(e) { await setCfg("doanh_so_loi",e.message); }
        let rows=[]; try { rows=JSON.parse(await cfg("doanh_so_rows")||"[]"); } catch {}
        return send(res,200,{rows,loi:await cfg("doanh_so_loi")||undefined});
      }
      if (me.vai_tro !== "admin") return send(res, 403, { loi: "Chỉ admin được xem cấu hình Sheet doanh số." });
      const link = await cfg("doanh_so_link"), luc = await cfg("doanh_so_luc");
      let loi = "";
      let rows = []; try { rows = JSON.parse(await cfg("doanh_so_rows") || "[]"); } catch {}
      return send(res, 200, { link, so: rows.length, luc: await cfg("doanh_so_luc"), loi: loi || await cfg("doanh_so_loi") || undefined });
    }
    if (action === "dashboard-sheet") {
      if (me.vai_tro !== "admin") return send(res, 403, { loi: "Chỉ admin được xem cấu hình Sheet dashboard." });
      const type = new URL(req.url, "http://x").searchParams.get("type"), key = type === "muc-tieu" ? "dashboard_muc_tieu" : type === "doanh-so-thuong-hieu" ? "dashboard_doanh_so_thuong_hieu" : "";
      if (!key) return send(res, 400, { loi: "Loại Sheet không hợp lệ." });
      let rows = []; try { rows = JSON.parse(await cfg(`${key}_rows`) || "[]"); } catch {}
      return send(res, 200, { link: await cfg(`${key}_link`), so: rows.length, luc: await cfg(`${key}_luc`), loi: await cfg(`${key}_loi`) || undefined });
    }
    if (action === "dashboard-data") {
      const result = {};
      for (const [type, key] of [["muc-tieu", "dashboard_muc_tieu"], ["doanh-so-thuong-hieu", "dashboard_doanh_so_thuong_hieu"]]) {
        let rows = []; try { rows = JSON.parse(await cfg(`${key}_rows`) || "[]"); } catch {}
        const link = await cfg(`${key}_link`), luc = await cfg(`${key}_luc`);
        if (link && (!luc || Date.now() - Date.parse(luc) > SYNC_MIN * 60000)) {
          try { rows = await dashboardSheet(link, type); await setCfg(`${key}_rows`, JSON.stringify(rows)); await setCfg(`${key}_luc`, new Date().toISOString()); await setCfg(`${key}_loi`, ""); }
          catch (e) { await setCfg(`${key}_loi`, e.message); }
        }
        result[type] = rows;
      }
      return send(res, 200, result);
    }
    if (action === "doanh-so") {
      const link = await cfg("doanh_so_link"), luc = await cfg("doanh_so_luc");
      if (link && (!luc || Date.now() - Date.parse(luc) > SYNC_MIN * 60000)) {
        try { const rows = await dashboardSheet(link, "doanh-so-khach-hang"); await setCfg("doanh_so_rows", JSON.stringify(rows)); await setCfg("doanh_so_luc", new Date().toISOString()); await setCfg("doanh_so_loi", ""); }
        catch (e) { await setCfg("doanh_so_loi", e.message); }
      }
      let rows=[]; try { rows=JSON.parse(await cfg("doanh_so_rows")||"[]"); } catch {}
      return send(res,200,{rows,loi:await cfg("doanh_so_loi")||undefined});
    }
    if (action === "dashboard-sheet-link") return send(res, 403, { loi: "Chỉ admin được cấu hình Sheet dashboard." });
    if (action === "doanh-so") {
      const link = await cfg("doanh_so_link"), luc = await cfg("doanh_so_luc");
      if (link && (!luc || Date.now() - Date.parse(luc) > SYNC_MIN * 60000)) {
        try {
          const id = (link.match(/\/d\/([a-zA-Z0-9_-]{20,})/) || [])[1], gid = (link.match(/[?#&]gid=(\d+)/) || [])[1];
          if (!id) throw new Error("Link không phải Google Sheet.");
          const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? "&gid=" + gid : ""}`), text = await r.text();
          if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("Không đọc được Sheet doanh số.");
          const rows = parseCsv(text), fold = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
          const h = rows.slice(0, 30).findIndex(row => row.some(x => /khach hang|ten khach/.test(fold(x))) && row.some(x => /doanh so|gia tri/.test(fold(x))) && row.some(x => /muc tieu/.test(fold(x))));
          if (h < 0) throw new Error('Sheet cần cột "Khách hàng", "Doanh số", "Mục tiêu".');
          const heads = rows[h], col = re => heads.findIndex(x => re.test(fold(x))), ci = col(/khach hang|ten khach/), vi = col(/doanh so|gia tri/), mi = col(/muc tieu/), clean = x => String(x || "").replace(/[^\d,.-]/g, "").trim();
          const data = rows.slice(h + 1).map(row => ({ khach: String(row[ci] || "").trim(), doanh_so: clean(row[vi]), muc_tieu: clean(row[mi]) })).filter(x => x.khach && !/^tong/i.test(x.khach));
          await setCfg("doanh_so_rows", JSON.stringify(data)); await setCfg("doanh_so_luc", new Date().toISOString()); await setCfg("doanh_so_loi", "");
        } catch (e) { await setCfg("doanh_so_loi", e.message); }
      }
      let rows = []; try { rows = JSON.parse(await cfg("doanh_so_rows") || "[]"); } catch {}
      const all = await sql("SELECT ten, nv FROM mc_khach_nv");
      if (me.vai_tro !== "admin" && me.vai_tro !== "quan_ly" && !canManageUsers(me)) {
        const employees = [...kqList(me), me.ten].map(kfold).filter(Boolean);
        const assigned = all.filter(x => fixNv(x.nv).split(", ").some(n => employees.includes(kfold(n))));
        const byName = new Map(rows.map(x => [kfold(x.khach), x]));
        rows = assigned.map(x => byName.get(kfold(x.ten)) || { khach: x.ten, doanh_so: "0", muc_tieu: "0" });
      }
      return send(res, 200, { rows, loi: await cfg("doanh_so_loi") || undefined });
    }

    // dữ liệu KQ đã lọc theo khách của nhân viên (middleware chuyển yêu cầu file KQ về đây)
    // đọc 1 tệp KQ, lọc theo "chỉ khách của nhân viên" nếu tài khoản bị giới hạn
    const docKq = async (f, mine) => {
      const r = await fetch(`https://${req.headers.host}${f}`, { headers: { "x-mc-noi-bo": internalKey() } });
      if (!r.ok) return null;
      const d = await r.json();
      if (mine) {
        const ci = d.cot.indexOf("nha_thau");
        d.rows = d.rows.filter(row => String(row[ci] || "").split("; ").some(n => mine.ex.has(efold(n)) || mine.lo.has(kfold(n))));
        d.chi_khach_cua = kqOf(me);
      }
      return d;
    };
    const khachCua = async () => {
      const nvs = kqList(me); if (!nvs.length) return null;
      const all = await sql("SELECT ten, nv FROM mc_khach_nv"), cua = x => fixNv(x.nv).split(", ").some(n => nvs.includes(n));
      // tên rút gọn chỉ dùng khi không trùng với khách của nhân viên khác
      const lo = new Map(); all.forEach(x => { const k = kfold(x.ten), c = cua(x); lo.set(k, lo.has(k) && lo.get(k) !== c ? null : c); });
      return { ex: new Set(all.filter(cua).map(x => efold(x.ten))), lo: new Set([...lo].filter(([, c]) => c === true).map(([k]) => k)) };
    };

    // tab Quản lý công việc (mọi tài khoản đã đăng nhập; nhân viên chỉ thấy gói phân cho mình)
    const docFile = async f => {
      const r = await fetch(`https://${req.headers.host}${f}`, { headers: { "x-mc-noi-bo": internalKey() } });
      if (!r.ok) throw new Error("file " + r.status);
      return r.json();
    };
    if (action.startsWith("phieu-ho-tro") && !["admin", "quan_ly"].includes(me.vai_tro) && !tabsOf(me).includes("goi-thau"))
      return send(res, 403, { loi: "Kh?ng c? quy?n xem phi?u h? tr?." });
    if (action === "phieu-ho-tro" && req.method === "GET") {
      const rows = await sql(`SELECT id, ticket_code AS "ticketCode", hospital_clinic AS "hospitalClinic", department,
        contact_person AS "contactPerson", phone, equipment_model AS "equipmentModel", serial_number AS "serialNumber",
        issue_description AS "issueDescription", error_code AS "errorCode", priority, status,
        assigned_engineer_name AS "assignedEngineerName", notes, source, customer_type AS "customerType",
        created_at AS "createdAt", updated_at AS "updatedAt" FROM mc_phieu_ho_tro ORDER BY created_at DESC`);
      return send(res, 200, { phieu: rows });
    }
    if (["phieu-ho-tro-tao", "phieu-ho-tro-cap-nhat"].includes(action) && req.method === "POST") {
      const fields = { hospitalClinic: 240, department: 120, contactPerson: 120, phone: 40, equipmentModel: 64,
        serialNumber: 80, issueDescription: 4000, errorCode: 40, priority: 20, status: 24,
        assignedEngineerName: 120, notes: 2000 };
      const row = Object.fromEntries(Object.entries(fields).map(([k, max]) => [k, String(b[k] || "").trim().slice(0, max)]));
      if (!row.hospitalClinic || !row.equipmentModel || !row.issueDescription) return send(res, 400, { loi: "C? s? y t?, d?ng m?y v? m? t? s? c? l? b?t bu?c." });
      if (!["urgent", "normal", "scheduled"].includes(row.priority)) return send(res, 400, { loi: "M?c ?u ti?n kh?ng h?p l?." });
      if (!["pending", "assigned", "in_progress", "completed"].includes(row.status)) return send(res, 400, { loi: "Tr?ng th?i phi?u kh?ng h?p l?." });
      const cols = Object.keys(fields), vals = cols.map(k => row[k]);
      const names = {hospitalClinic:"hospital_clinic",department:"department",contactPerson:"contact_person",phone:"phone",equipmentModel:"equipment_model",serialNumber:"serial_number",issueDescription:"issue_description",errorCode:"error_code",priority:"priority",status:"status",assignedEngineerName:"assigned_engineer_name",notes:"notes"};
      const dbCols = cols.map(k => names[k]);
      if (action === "phieu-ho-tro-tao") {
        const id = crypto.randomBytes(12).toString("base64url"), code = `TICK-${new Date().getFullYear()}-${Date.now().toString().slice(-8)}`;
        const marks = dbCols.map((_,i)=>`$${i+3}`).join(",");
        const [ticket] = await sql(`INSERT INTO mc_phieu_ho_tro (id,ticket_code,${dbCols.join(",")},source,customer_type) VALUES ($1,$2,${marks},'internal_sales','B?nh vi?n') RETURNING id,ticket_code AS "ticketCode",hospital_clinic AS "hospitalClinic",department,contact_person AS "contactPerson",phone,equipment_model AS "equipmentModel",serial_number AS "serialNumber",issue_description AS "issueDescription",error_code AS "errorCode",priority,status,assigned_engineer_name AS "assignedEngineerName",notes,source,customer_type AS "customerType",created_at AS "createdAt"`, [id,code,...vals]);
        return send(res,200,{ok:true,phieu:ticket});
      }
      if (!b.id) return send(res,400,{loi:"Thi?u m? phi?u."});
      const set=dbCols.map((n,i)=>`${n}=$${i+2}`).join(",");
      const [ticket]=await sql(`UPDATE mc_phieu_ho_tro SET ${set},updated_at=now() WHERE id=$1 RETURNING id,ticket_code AS "ticketCode",hospital_clinic AS "hospitalClinic",department,contact_person AS "contactPerson",phone,equipment_model AS "equipmentModel",serial_number AS "serialNumber",issue_description AS "issueDescription",error_code AS "errorCode",priority,status,assigned_engineer_name AS "assignedEngineerName",notes,source,customer_type AS "customerType",created_at AS "createdAt",updated_at AS "updatedAt"`,[b.id,...vals]);
      if(!ticket)return send(res,404,{loi:"Kh?ng t?m th?y phi?u."});return send(res,200,{ok:true,phieu:ticket});
    }
    const cv = () => require("./_cong_viec")({ sql, cfg, setCfg, parseCsv, docFile, me });
    if (action === "cong-viec") return send(res, 200, await cv().ds());
    // bảng giá đại lý kênh ETC (giá nội bộ): người có quyền KQ Test hoặc admin
    const bg = () => require("./_bang_gia")({ cfg, setCfg, parseCsv, me });
    if (action === "bang-gia") {
      if (me.vai_tro !== "admin" && !tabsOf(me).includes("trung-thau")) return send(res, 403, { loi: "Không có quyền xem bảng giá." });
      return send(res, 200, await bg().xem());
    }
    if (action === "cong-viec-luu" && req.method === "POST") { const [c, d] = await cv().luu(b); return send(res, c, d); }
    // CRM: dùng chung action với bản local; nhân viên chỉ thấy bản ghi của mình
    const crm = () => require("./_crm")({ sql, docFile, me });
    if (action === "crm") return send(res, 200, await crm().ds());
    if (action === "crm-luu" && req.method === "POST") { const [c, d] = await crm().luu(b); return send(res, c, d); }
    if (action === "crm-xoa" && req.method === "POST") { const [c, d] = await crm().xoa(b); return send(res, c, d); }
    if (action === "crm-nhap" && req.method === "POST") { const [c, d] = await crm().nhap(b); return send(res, c, d); }

    if (action === "kq") {
      const f = new URL(req.url, "http://x").searchParams.get("f") || "";
      if (!/^\/(trung_thau|duong_huyet)(_\d{4})?\.json$/.test(f)) return send(res, 400, { loi: "Sai tệp." });
      const d = await docKq(f, await khachCua());
      if (!d) return send(res, 502, { loi: "Không đọc được dữ liệu." });
      return send(res, 200, d);
    }

    // trợ lý AI tab Kết quả: chỉ trả lời trên dữ liệu người hỏi được xem
    if (action === "hoi-kq" && req.method === "POST") {
      const tabs = tabsOf(me), loai = [];
      if (tabs.includes("trung-thau") || tabs.includes("so-sanh")) loai.push(["test", "trung_thau"]);
      if (tabs.includes("duong-huyet") || tabs.includes("so-sanh")) loai.push(["duong_huyet", "duong_huyet"]);
      if (!loai.length) return send(res, 403, { loi: "Tài khoản chưa được xem tab Kết quả." });
      const mine = await khachCua(), ds = [];
      let nhom_hang = [];
      const Y = new Date(Date.now() + 7 * 3600e3).getUTCFullYear();  // năm hiện tại giờ VN; năm cũ ở <tệp>_<năm>.json
      await Promise.all(loai.flatMap(([l, f]) => ["", `_${Y - 1}`, `_${Y - 2}`].map(async y => {
        const d = await docKq(`/${f}${y}.json`, mine).catch(() => null);
        if (d && !ds.some(x => x.loai === l && String(x.nam) === String(d.nam))) {  // đầu năm mới tệp chính có thể vẫn là năm cũ -> bỏ trùng
          ds.push({ loai: l, nam: d.nam, cot: d.cot, rows: d.rows }); if (l === "test" && !y) nhom_hang = d.nhom || []; }
      })));
      try {
        const out = await require("./_kq_ai").hoi({ ds, messages: b.messages, pham_vi: kqOf(me), nhom_hang });
        return send(res, 200, out);
      } catch (e) {
        console.error("hoi-kq", e.status || e.code || "", e.message);
        const code = [400, 429, 503].includes(e.code) ? e.code : 502;
        return send(res, code, { loi: code === 502 ? "Trợ lý AI đang lỗi, thử lại sau ít phút." : e.message });
      }
    }

    if (action === "doi-mat-khau" && req.method === "POST") {
      if (!checkPw(String(b.cu || ""), me.mat_khau)) return send(res, 400, { loi: "Mật khẩu hiện tại không đúng." });
      if (String(b.moi || "").length < 8) return send(res, 400, { loi: "Mật khẩu mới tối thiểu 8 ký tự." });
      await sql("UPDATE mc_tai_khoan SET mat_khau=$1 WHERE id=$2", [hashPw(String(b.moi)), me.id]);
      return send(res, 200, { ok: true });
    }

    if (me.vai_tro !== "admin") return send(res, 403, { loi: "Chỉ admin được làm việc này." });

    if (action === "link-doanh-so" && req.method === "POST") {
      const link = String(b.link || "").trim();
      // Force a fresh read, then return validation errors before reporting success.
      const id = (link.match(/\/d\/([a-zA-Z0-9_-]{20,})/) || [])[1], gid = (link.match(/[?#&]gid=(\d+)/) || [])[1];
      try {
        if (!id) throw new Error("Link không phải Google Sheet.");
        const r = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? "&gid=" + gid : ""}`), text = await r.text();
        if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("Không đọc được Sheet. Bật quyền xem bằng đường liên kết.");
        const rows = parseCsv(text), fold = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
        const h = rows.slice(0, 30).findIndex(row => row.some(x => /khach hang|ten khach/.test(fold(x))) && row.some(x => /doanh so|gia tri/.test(fold(x))) && row.some(x => /muc tieu/.test(fold(x))));
        if (h < 0) throw new Error('Sheet cần tiêu đề cột "Khách hàng", "Doanh số", "Mục tiêu".');
        const heads = rows[h], col = re => heads.findIndex(x => re.test(fold(x))), ci = col(/khach hang|ten khach/), vi = col(/doanh so|gia tri/), mi = col(/muc tieu/), clean = x => String(x || "").replace(/[^\d,.-]/g, "").trim();
        const data = rows.slice(h + 1).map(row => ({ khach: String(row[ci] || "").trim(), doanh_so: clean(row[vi]), muc_tieu: clean(row[mi]) })).filter(x => x.khach && !/^tong/i.test(x.khach));
        if (!data.length) throw new Error("Sheet chưa có dòng doanh số hợp lệ.");
        await setCfg("doanh_so_link", link); await setCfg("doanh_so_rows", JSON.stringify(data)); await setCfg("doanh_so_luc", new Date().toISOString()); await setCfg("doanh_so_loi", "");
        return send(res, 200, { ok: true, so: data.length });
      } catch (e) { return send(res, 400, { loi: e.message }); }
    }
    if (action === "dashboard-sheet-link" && req.method === "POST") {
      const type = String(b.type || ""), key = type === "muc-tieu" ? "dashboard_muc_tieu" : type === "doanh-so-thuong-hieu" ? "dashboard_doanh_so_thuong_hieu" : "";
      const link = String(b.link || "").trim();
      if (!key) return send(res, 400, { loi: "Loại Sheet không hợp lệ." });
      if (!link) { for (const suffix of ["link", "rows", "luc", "loi"]) await setCfg(`${key}_${suffix}`, suffix === "rows" ? "[]" : ""); return send(res, 200, { ok: true, so: 0 }); }
      if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[a-zA-Z0-9_-]+/.test(link)) return send(res, 400, { loi: "Link phải là Google Sheets URL hợp lệ." });
      try {
        const rows = await dashboardSheet(link, type);
        await setCfg(`${key}_link`, link); await setCfg(`${key}_rows`, JSON.stringify(rows)); await setCfg(`${key}_luc`, new Date().toISOString()); await setCfg(`${key}_loi`, "");
        return send(res, 200, { ok: true, so: rows.length });
      } catch (e) { return send(res, 400, { loi: e.message }); }
    }
    if (action === "link-doanh-so" && req.method === "POST") {
      const link=String(b.link||"").trim();
      if (!link) { for(const [k,v] of [["doanh_so_link",""],["doanh_so_rows","[]"],["doanh_so_luc",""],["doanh_so_loi",""]]) await setCfg(k,v); return send(res,200,{ok:true,so:0}); }
      if (!/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[a-zA-Z0-9_-]+/.test(link)) return send(res,400,{loi:"Link phải là Google Sheets URL hợp lệ."});
      try { const rows=await dashboardSheet(link,"doanh-so-khach-hang"); await setCfg("doanh_so_link",link); await setCfg("doanh_so_rows",JSON.stringify(rows)); await setCfg("doanh_so_luc",new Date().toISOString()); await setCfg("doanh_so_loi",""); return send(res,200,{ok:true,so:rows.length}); }
      catch(e) { return send(res,400,{loi:e.message}); }
    }

    if (action === "luu-khach-nv" && req.method === "POST") {  // thay toàn bộ danh sách
      const ds = (Array.isArray(b.ds) ? b.ds : []).map(x => ({ ten: String(x.ten || "").trim(), nv: String(x.nv || "").trim() }))
        .filter(x => x.ten && x.nv);
      if (!ds.length) return send(res, 400, { loi: "Danh sách trống." });
      await saveKhach(ds);
      await setCfg("khach_nv_link", "");  // tải file tay thì thôi đồng bộ theo link
      await setCfg("khach_nv_luc", new Date().toISOString());
      return send(res, 200, { ok: true, so: ds.length });
    }
    if (action === "link-bang-gia" && req.method === "POST") { const [c, d] = await bg().ganLink(b.link); return send(res, c, d); }
    if (action === "link-phan-cong" && req.method === "POST") { const [c, d] = await cv().ganLink(b.link); return send(res, c, d); }
    if (action === "link-khach-nv" && req.method === "POST") {  // lưu link Google Sheet và đọc ngay
      const link = String(b.link || "").trim();
      if (!link) { await setCfg("khach_nv_link", ""); return send(res, 200, { ok: true, so: 0 }); }
      try { const so = await syncKhach(link); await setCfg("khach_nv_link", link); return send(res, 200, { ok: true, so }); }
      catch (e) { return send(res, 400, { loi: e.message }); }
    }

    if (action === "ds") {
      const rows = await sql("SELECT * FROM mc_tai_khoan ORDER BY (trang_thai='cho_duyet') DESC, tao_luc DESC");
      return send(res, 200, { ds: rows.map(pub), vai_tro: ROLES });
    }
    const id = parseInt(b.id, 10);
    const [u] = id ? await sql("SELECT * FROM mc_tai_khoan WHERE id=$1", [id]) : [];
    if (!u) return send(res, 404, { loi: "Không tìm thấy tài khoản." });
    const admins = async () => (await sql("SELECT count(*)::int AS n FROM mc_tai_khoan WHERE vai_tro='admin' AND trang_thai='hoat_dong'"))[0].n;

    if (action === "sua" && req.method === "POST") {
      const vt = ROLES[b.vai_tro] ? b.vai_tro : u.vai_tro, tt = STATUS.includes(b.trang_thai) ? b.trang_thai : u.trang_thai;
      if (u.vai_tro === "admin" && u.trang_thai === "hoat_dong" && (vt !== "admin" || tt !== "hoat_dong") && (await admins()) <= 1)
        return send(res, 400, { loi: "Phải còn ít nhất 1 admin đang hoạt động." });
      const moduleRoles = b.module_roles && typeof b.module_roles === "object" && !Array.isArray(b.module_roles)
        ? Object.fromEntries(ALL_TABS.filter(t => ["user", "admin"].includes(b.module_roles[t])).map(t => [t, b.module_roles[t]])) : null;
      const tabs = moduleRoles ? Object.keys(moduleRoles).join(",") : (Array.isArray(b.tabs) ? b.tabs.filter(t => ALL_TABS.includes(t)).join(",") : u.tabs);
      const kqIn = Array.isArray(b.kq_nv) ? b.kq_nv : typeof b.kq_nv === "string" ? b.kq_nv.split(/[,;]/) : null;
      const kq = kqIn ? [...new Set(kqIn.map(x => String(x).trim().slice(0, 100)).filter(Boolean))].join(", ").slice(0, 1000) : (u.kq_nv || "");
      const cvn = typeof b.cv_nv === "string" ? b.cv_nv.trim().slice(0, 100) : (u.cv_nv || "");
      const ten = String(b.ten || "").trim().slice(0, ND.truong.ten.toi_da) || u.ten;
      const email = cleanEmail(b.email) || u.email;
      if (email !== u.email && (await sql("SELECT 1 FROM mc_tai_khoan WHERE email=$1", [email])).length)
        return send(res, 409, { loi: "Email này đã thuộc tài khoản khác." });
      const sdt = String(b.sdt || "").trim().slice(0, ND.truong.sdt.toi_da) || (u.sdt || "");
      const ngon = ND.gia_tri_hop_le.ngon_ngu.includes(String(b.ngon_ngu || "")) ? b.ngon_ngu : (u.ngon_ngu || "vi");
       const quanTri = b.quan_tri === undefined ? (u.quan_tri || moduleRolesOf(u)["quan-tri"] === "user") : Boolean(b.quan_tri);
       await sql(`UPDATE mc_tai_khoan SET vai_tro=$1, trang_thai=$2, ten=$3, email=$4, sdt=$5, ngon_ngu=$6,
                  tabs=$7, kq_nv=$8, cv_nv=$9, module_roles=COALESCE($10::jsonb,module_roles), quan_tri=$11,
                  duyet_luc = CASE WHEN $2='hoat_dong' AND duyet_luc IS NULL THEN now() ELSE duyet_luc END WHERE id=$12`,
         [vt, tt, ten, email, sdt, ngon, tabs, kq, cvn, moduleRoles ? JSON.stringify(moduleRoles) : null, quanTri, id]);
      return send(res, 200, { ok: true });
    }
    if (action === "xoa" && req.method === "POST") {
      if (u.id === me.id) return send(res, 400, { loi: "Không tự xóa tài khoản của mình." });
      if (u.vai_tro === "admin" && (await admins()) <= 1) return send(res, 400, { loi: "Phải còn ít nhất 1 admin." });
      await sql("DELETE FROM mc_tai_khoan WHERE id=$1", [id]);
      return send(res, 200, { ok: true });
    }
    if (action === "dat-mat-khau" && req.method === "POST") {
      if (String(b.mat_khau || "").length < 8) return send(res, 400, { loi: "Mật khẩu tối thiểu 8 ký tự." });
      await sql("UPDATE mc_tai_khoan SET mat_khau=$1 WHERE id=$2", [hashPw(String(b.mat_khau)), id]);
      return send(res, 200, { ok: true });
    }
    if (action === "gui-mat-khau" && req.method === "POST") {
      const token = crypto.randomBytes(18).toString("base64url");
      await sql("UPDATE mc_tai_khoan SET reset_token=$1, reset_exp=now() + interval '24 hours' WHERE id=$2", [token, id]);
      return send(res, 200, { ok: true, email: u.email, token, link: "/dang-nhap?reset=" + encodeURIComponent(token) });
    }
    return send(res, 404, { loi: "Không rõ thao tác." });
  } catch (e) {
    console.error("auth", action, e.message);
    return send(res, 500, { loi: "Lỗi máy chủ, thử lại sau." });
  }
};
