"""ADC eWork dưới /ework/: bắt buộc đăng nhập, phân quyền theo module, chặn đọc file ngoài thư mục."""
import http.client
import json
import os
import threading
import unittest
from http.server import ThreadingHTTPServer
from unittest import mock

import ework_service
import http_app

USERS = [
    {"id": "a1b2c3d4", "ten": "Quản trị", "email": "admin@example.com", "vai_tro": "admin", "trang_thai": "hoat_dong", "tabs": []},
    {"id": "e5f6a7b8", "ten": "Nguyễn Văn A", "email": "nv@example.com", "vai_tro": "nhan_vien", "trang_thai": "hoat_dong",
     "tabs": ["ework"], "kq_nv": "Kim Anh"},
    {"id": "c9d0e1f2", "ten": "Không quyền", "email": "x@example.com", "vai_tro": "nhan_vien", "trang_thai": "hoat_dong", "tabs": ["goi-thau"]},
    {"id": "0a1b2c3d", "ten": "Chờ duyệt", "email": "y@example.com", "vai_tro": "admin", "trang_thai": "cho_duyet", "tabs": []},
]


@unittest.skipUnless(os.path.isfile(os.path.join(ework_service.EWORK_DIR, "index.html")),
                     "chưa đóng gói modules/ework")
class EworkRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.patch = mock.patch.object(http_app, "_local_users", lambda: USERS)
        cls.patch.start()
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), http_app.Handler)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        cls.patch.stop()

    def req(self, path, cookie=None, method="GET", body=None):
        c = http.client.HTTPConnection("127.0.0.1", self.srv.server_address[1], timeout=10)
        h = {"Cookie": "mc_local=" + cookie} if cookie else {}
        if body is not None:
            h["Content-Type"] = "application/json"
        c.request(method, path, body=body, headers=h)
        r = c.getresponse()
        data = r.read()
        c.close()
        return r.status, dict(r.getheaders()), data

    def test_chua_dang_nhap_ve_trang_dang_nhap(self):
        st, h, _ = self.req("/ework/")
        self.assertEqual(st, 302)
        self.assertTrue(h["Location"].startswith("/dang-nhap"))
        self.assertEqual(self.req("/ework/lam-viec-apps/ban-hang.js")[0], 302)
        self.assertEqual(self.req("/api/ework/drive?id=x&kieu=csv")[0], 401)
        self.assertEqual(self.req("/api/ework/ai", method="POST", body="{}")[0], 401)

    def test_cookie_gia_hoac_chua_duyet_bi_chan(self):
        self.assertEqual(self.req("/ework/", "khong-ton-tai")[0], 302)
        self.assertEqual(self.req("/ework/", "0a1b2c3d")[0], 302)

    def test_chua_tick_ework_van_vao_duoc(self):
        # Mặc định mọi người đều vào eWork: chưa tick ADC eWork vẫn vào được (vai trò nv).
        st, h, b = self.req("/ework/", "c9d0e1f2")
        self.assertEqual(st, 200)
        self.assertIn('"vt": "nv"', b.decode())
        st, h, _ = self.req("/ework/lam-viec-apps/ban-hang.js", "c9d0e1f2")
        self.assertEqual(st, 200)
        # API vẫn kiểm tra đầu vào như cũ (qua được cổng vào thì dính lỗi tham số).
        st, h, b = self.req("/api/ework/drive?id=x&kieu=csv", "c9d0e1f2")
        self.assertEqual(st, 400)

    def test_admin_vao_duoc_va_trang_co_sso(self):
        st, h, data = self.req("/ework/", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn("text/html", h["Content-Type"])
        self.assertEqual(h["X-Robots-Tag"], "noindex, nofollow")
        html = data.decode()
        self.assertIn('window.EWORK_SSO={"so": 1234, "ten": "Quản trị", "email": "admin@example.com", "vt": "admin"}', html)
        self.assertLess(html.index("tai-khoan.js"), html.index("ework-vps.js"))
        self.assertNotIn('class="stt b-ok"', html)
        self.assertNotIn('class="stt b-warn"', html)
        self.assertEqual(self.req("/ework", "a1b2c3d4")[0], 301)
        st, h, _ = self.req("/quan-tri", "a1b2c3d4")
        self.assertEqual((st, h["Location"]), (302, "/ework/#tai-khoan"))
        st, h, b = self.req("/ework/ework-vps.js", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn("api/auth?action=ds", b.decode())
        self.assertIn("window.pgTkDs", b.decode())
        self.assertIn("Tên nhân viên bán hàng", b.decode())
        self.assertNotIn("ewf_cv", b.decode())
        self.assertIn("ewKqList", b.decode())
        self.assertIn("khach-nv", b.decode())
        self.assertIn("ewf_vt_r", b.decode())
        self.assertNotIn("Ban Lãnh Đạo", b.decode())
        self.assertNotIn("ewf_ew", b.decode())
        self.assertNotIn("Đã cấp eWork", b.decode())
        self.assertIn("/api/ework/bh", b.decode())
        self.assertIn("ewTuDongBh", b.decode())
        self.assertIn("window.pgTroLy", b.decode())
        self.assertIn("ewAsk", b.decode())
        self.assertIn("ewCaiTroLy", b.decode())
        self.assertIn("cong-viec", b.decode())
        self.assertIn("window.location.hash", b.decode())
        self.assertIn("ewBhChiTiet", b.decode())
        self.assertIn("v.hang", b.decode())
        self.assertIn("kiến thức chung", b.decode())
        self.assertIn("NHẬT KÝ CRM", b.decode())
        self.assertIn("maxPrompt=28000", b.decode())
        self.assertIn("Ngữ cảnh phụ đã rút gọn", b.decode())
        self.assertIn("ewSanPhamCtx", b.decode())
        self.assertIn("CATALOG VÀ HỒ SƠ SẢN PHẨM", b.decode())
        self.assertIn("ewLocCtxThem", b.decode())
        self.assertIn("isTender||isCrm", b.decode())
        self.assertIn("window.pgCongTac", b.decode())
        self.assertIn("width:min(100%,1000px);margin:0 auto", b.decode())
        st, h, b = self.req("/ework/", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn(".gtstick{position:sticky;top:88px", b.decode())
        st, h, b = self.req("/ework/lam-viec-apps/uq-thau.js", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn('return `<div class="gtstick">', b.decode())
        st, h, b = self.req("/ework/lam-viec-apps/nhat-ky.html", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn('data-theme="light"', b.decode())
        self.assertIn("/api/nhat-ky-sheet", b.decode())
        self.assertNotIn('<script src="mock.js"></script>', b.decode())
        st, h, b = self.req("/nhat-ky-sheet/cong-tac/", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn("/api/nhat-ky-sheet", b.decode())
        self.assertIn("EMBED", b.decode())

    def test_sso_quan_tri_thanh_admin(self):
        self.assertEqual(ework_service.sso({"vai_tro": "nhan_vien", "quan_tri": True, "ten": "A"})["vt"], "admin")
        self.assertEqual(ework_service.sso({"vai_tro": "nhan_vien", "ten": "A"})["vt"], "nv")

    def test_bh_filter_csv_only_keeps_assigned_employee_rows(self):
        csv = 'Ngày,Tên khách hàng,Nhân viên,Thành tiền\n1,"Công ty, A",Kim Anh,10\n2,Bệnh viện B,Khác,20\n'
        got = ework_service.bh_filter_csv(csv, ["Kim Anh"])
        self.assertIn('"Công ty, A"', got)
        self.assertNotIn("Bệnh viện B", got)
        self.assertIn("Tên khách hàng", got)

    def test_api_tai_khoan_chi_admin(self):
        st, _, _ = self.req("/api/auth?action=ds", "e5f6a7b8")
        self.assertEqual(st, 403)
        st, _, b = self.req("/api/auth?action=ds", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn("nv@example.com", b.decode())
        st, _, _ = self.req("/api/auth?action=sua", method="POST", body=json.dumps({"id": "e5f6a7b8", "vai_tro": "admin"}))
        self.assertEqual(st, 401)
        st, _, _ = self.req("/api/auth?action=sua", "e5f6a7b8", method="POST", body=json.dumps({"id": "e5f6a7b8", "vai_tro": "admin"}))
        self.assertEqual(st, 403)

    def test_bh_cache_va_endpoint(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            csvp = os.path.join(d, "bh.csv")
            metap = os.path.join(d, "bh.json")
            with open(csvp, "w", encoding="utf-8") as f:
                f.write("Tên khách hàng,Mã hàng\nKH1,SP1\n")
            with open(metap, "w", encoding="utf-8") as f:
                json.dump({"ngay": "2026-12-17", "link": "L", "dong": 1}, f)
            with mock.patch.object(ework_service, "BH_CSV", csvp), \
                    mock.patch.object(ework_service, "BH_META", metap):
                st, h, b = self.req("/api/ework/bh", "a1b2c3d4")
                self.assertEqual(st, 200)
                d2 = json.loads(b)
                self.assertEqual(d2["ngay"], "2026-12-17")
                self.assertIn("KH1", d2["csv"])
                st, h, b = self.req("/api/ework/bh")
                self.assertEqual(st, 401)

    def test_bh_endpoint_employee_without_assignment_gets_header_only(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            csvp, metap = os.path.join(d, "bh.csv"), os.path.join(d, "bh.json")
            with open(csvp, "w", encoding="utf-8") as f:
                f.write("Tên khách hàng,Mã hàng,Nhân viên\nKH1,SP1,Kim Anh\nKH2,SP2,Khác\n")
            with open(metap, "w", encoding="utf-8") as f:
                json.dump({"ngay": "2026-12-17", "link": "L", "dong": 2}, f)
            with mock.patch.object(ework_service, "BH_CSV", csvp), \
                    mock.patch.object(ework_service, "BH_META", metap):
                original_filter = ework_service.bh_filter_csv
                with mock.patch.object(ework_service, "bh_filter_csv", side_effect=lambda text, employees: original_filter(text, ())):
                    st, _, b = self.req("/api/ework/bh", "e5f6a7b8")
                self.assertEqual(st, 200)
                self.assertNotIn("KH1", json.loads(b)["csv"])
                self.assertNotIn("KH2", json.loads(b)["csv"])

    def test_bh_refresh_ghi_cache(self):
        import tempfile
        self.assertTrue(ework_service.bh_link_id().startswith("1nU2"))
        with tempfile.TemporaryDirectory() as d:
            csvp = os.path.join(d, "bh.csv")
            metap = os.path.join(d, "bh.json")
            fake = lambda fid, kieu, ssl=None: {"resource": {"text": "a,b\n1,2\n"}}
            with mock.patch.object(ework_service, "BH_CSV", csvp), \
                    mock.patch.object(ework_service, "BH_META", metap), \
                    mock.patch.object(ework_service, "drive", fake), \
                    mock.patch.object(ework_service, "bh_link_id", lambda: "FILEID1234567890"):
                meta = ework_service.bh_refresh()
                self.assertIn("ngay", meta)
                kq = ework_service.bh_cache()
                self.assertEqual(kq["csv"], "a,b\n1,2\n")
                self.assertEqual(kq["ngay"], meta["ngay"])

    def test_page_ep_giao_dien_sang(self):
        import tempfile
        sample = ('<html lang="vi"><head><style>'
                  '@media(prefers-color-scheme:dark){tr.grp td{color:#b9c4e4}}'
                  '</style></head><body>x</body></html>')
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "khach-hang.html")
            with open(p, "w", encoding="utf-8") as f:
                f.write(sample)
            html = ework_service.page(p, USERS[0]).decode("utf-8")
        self.assertIn('<html data-theme="light" lang="vi">', html)
        self.assertNotIn("tr.grp td{color:#b9c4e4}", html)

    def test_khach_hang_frame_co_sso_khong_mock(self):
        st, _, b = self.req("/ework/lam-viec-apps/khach-hang.html", "e5f6a7b8")
        self.assertEqual(st, 200)
        html = b.decode()
        self.assertIn("window.EWORK_SSO=", html)
        self.assertIn('"vt": "nv"', html)
        self.assertIn("classList.add('sso-nv');</script>", html)
        self.assertIn("/api/nhat-ky-sheet", html)
        self.assertNotIn("mock.js", html)
        self.assertEqual(self.req("/ework/lam-viec-apps/mock.js", "e5f6a7b8")[0], 404)
        st, _, b = self.req("/ework/lam-viec-apps/khach-hang.html", "a1b2c3d4")
        self.assertEqual(st, 200)
        self.assertIn('"vt": "admin"', b.decode())
        self.assertNotIn("classList.add('sso-nv');</script>", b.decode())
        self.assertIn("kh-cache:", html)

    def test_kh_cache_het_han_va_xoa(self):
        http_app._kh_cache_clear()
        self.assertIsNone(http_app._kh_cache_get("kd01"))
        http_app._kh_cache_put("kd01", {"ok": True})
        self.assertEqual(http_app._kh_cache_get("kd01"), {"ok": True})
        http_app._KH_TAI_CACHE["kd01"] = (0, {"ok": True})
        self.assertIsNone(http_app._kh_cache_get("kd01"))
        http_app._kh_cache_put("kd02", {"ok": True})
        http_app._kh_cache_clear()
        self.assertIsNone(http_app._kh_cache_get("kd02"))

    def test_page_tu_bo_badge_san_sang_khung(self):
        # Kể cả khi file đóng gói chứa lại badge (build lại từ repo eWork gốc),
        # máy chủ AVANTA tự gỡ trước khi phục vụ trang.
        import tempfile
        sample = ('<script src="lam-viec-apps/tai-khoan.js"></script>'
                  "const ready=['tong-quan','cong-tac'];"
                  "x=`${ready.includes(m.id)?'<span class=\"stt b-ok\">Sẵn sàng</span>':'<span class=\"stt b-warn\">Khung</span>'}`;")
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "index.html")
            with open(p, "w", encoding="utf-8") as f:
                f.write(sample)
            html = ework_service.page(p, USERS[0]).decode("utf-8")
        self.assertNotIn("ready.includes", html)
        self.assertNotIn('class="stt b-ok"', html)
        self.assertNotIn('class="stt b-warn"', html)
        self.assertIn("window.EWORK_SSO=", html)
        self.assertIn("ework-vps.js", html)

    def test_nhan_vien_dung_ten_nv_ban_hang(self):
        st, _, data = self.req("/ework/", "e5f6a7b8")
        self.assertEqual(st, 200)
        self.assertIn('"ten": "Kim Anh"', data.decode())
        self.assertIn('"vt": "nv"', data.decode())
        st, h, _ = self.req("/ework/lam-viec-apps/uq-thau.js", "e5f6a7b8")
        self.assertEqual(st, 200)
        self.assertIn("javascript", h["Content-Type"])

    def test_trang_chu_mac_dinh_vao_ework(self):
        st, h, _ = self.req("/", "a1b2c3d4")
        self.assertEqual((st, h["Location"]), (302, "/ework/"))
        st, h, _ = self.req("/", "e5f6a7b8")
        self.assertEqual((st, h["Location"]), (302, "/ework/"))
        st, h, _ = self.req("/", "c9d0e1f2")
        self.assertEqual((st, h["Location"]), (302, "/ework/"))

    def test_dashboard_cu_chuyen_sang_ework(self):
        for cookie in ("a1b2c3d4", "c9d0e1f2"):
            st, h, _ = self.req("/dashboard-kinh-doanh", cookie)
            self.assertEqual((st, h["Location"]), (302, "/ework/"))
        st, h, _ = self.req("/dashboard-kinh-doanh/", "a1b2c3d4")
        self.assertEqual((st, h["Location"]), (302, "/ework/"))

    def test_chan_doc_file_ngoai_thu_muc(self):
        for p in ("/ework/../http_app.py", "/ework/%2e%2e/http_app.py", "/ework/lam-viec-apps/%2e%2e/%2e%2e/%2e%2e/settings.py",
                  "/ework/.git/config", "/ework/lam-viec-apps", "/ework/khong-co.js"):
            self.assertEqual(self.req(p, "a1b2c3d4")[0], 404, p)

    def test_api_kiem_tra_dau_vao(self):
        self.assertEqual(self.req("/api/ework/drive?id=../../etc&kieu=csv", "a1b2c3d4")[0], 400)
        self.assertEqual(self.req("/api/ework/drive?id=1uv3tWKM7d6zi38hPWzJM1Lixq3P1p28&kieu=exe", "a1b2c3d4")[0], 400)
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            self.assertEqual(self.req("/api/ework/ai", "a1b2c3d4", "POST", json.dumps({"prompt": "x"}))[0], 503)
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "k"}):
            bad = json.dumps({"prompt": "x", "images": ["data:text/html;base64,PGI+"]})
            self.assertEqual(self.req("/api/ework/ai", "a1b2c3d4", "POST", bad)[0], 400)
            self.assertEqual(self.req("/api/ework/ai", "a1b2c3d4", "POST", json.dumps({"prompt": ""}))[0], 400)

    def test_ai_doc_json_tra_ve(self):
        fake = {"candidates": [{"content": {"parts": [{"text": '```json\n{"ten": "Công ty A"}\n```'}]}}]}

        class R:
            def __enter__(s): return s
            def __exit__(s, *a): return False
            def read(s): return json.dumps(fake).encode()
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "k"}), \
                mock.patch.object(ework_service.urllib.request, "urlopen", lambda *a, **k: R()):
            st, _, data = self.req("/api/ework/ai", "a1b2c3d4", "POST", json.dumps({"prompt": "đọc"}))
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(data), {"ket_qua": {"ten": "Công ty A"}})


if __name__ == "__main__":
    unittest.main()
