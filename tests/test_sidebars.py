"""Sidebar shared across sales pages where needed."""
import os
import unittest

import settings

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(rel):
    path = settings.PAGE_FILE.get(rel, os.path.join(ROOT, rel))
    with open(path, encoding="utf-8") as f:
        return f.read()


class SidebarsHidden(unittest.TestCase):
    def test_tender_pages_keep_shared_sidebar(self):
        for name in ("goi_thau.html", "bao_gia.html", "co_so_y_te.html", "trung_thau.html"):
            s = read(os.path.join("pages", "ban-hang", name))
            self.assertIn('class="app-sidebar"', s, name)
            self.assertIn('href="/dashboard-kinh-doanh"', s, name)
            self.assertIn("app-sidebar{display:flex!important}", s, name)

    def test_root_redirects_to_ework_by_default(self):
        s = read("http_app.py")
        self.assertIn('if user and user.get("vai_tro") in ("admin", "nhan_vien", "quan_ly"):', s)
        self.assertIn('self.send_header("Location", "/ework/")', s)
        login = read("dang_nhap.html")
        self.assertIn(": '/ework/';", login)
        self.assertNotIn("/dashboard-kinh-doanh", login)
        self.assertIn("chua-co-quyen-ework", login)

    def test_dashboard_route_redirects_to_ework(self):
        s = read("http_app.py")
        self.assertIn('elif u.path in ("/dashboard-kinh-doanh", "/dashboard-kinh-doanh/"):', s)

    def test_dashboard_sidebar_uses_white_theme(self):
        s = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        self.assertRegex(s, r"\.side\s*\{\s*background:\s*#fff;\s*color:\s*#111827;")

    def test_dashboard_tender_menu_has_no_duplicate_items(self):
        s = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        start = s.index('id="tender-subnav"')
        end = s.index("</div>", start)
        menu = s[start:end]
        for route in ("/trung-thau?from=dashboard", "/duong-huyet?from=dashboard", "/so-sanh?from=dashboard"):
            self.assertEqual(menu.count(route), 1, route)
        self.assertEqual(menu.count("/quan-tri?from=dashboard"), 0)

    def test_admin_menu_is_separate_parent_group(self):
        s = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        self.assertIn('<a class="nav-parent" data-admin-only hidden href="/ework/#tai-khoan">', s)
        self.assertNotIn('admin-subnav', s)
        self.assertEqual(s.count('href="/quan-tri?from=dashboard"'), 0)
        self.assertEqual(s.count('href="/ework/#tai-khoan"'), 1)

    def test_contract_apps_are_nested_under_contract_parent(self):
        s = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        start = s.index('id="contracts-subnav"')
        end = s.index("</div>", start)
        menu = s[start:end]
        for route in ("/hop-dong-app/muc/hop-dong", "/hop-dong-app/muc/bao-gia",
                      "/hop-dong-app/muc/ban-hang", "/hop-dong-app/muc/kho",
                      "/hop-dong-app/tro-ly", "/hop-dong-app/nguoi-dung"):
            self.assertIn(route, menu)

    def test_common_and_business_overview_menus_are_separate(self):
        dashboard = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        self.assertIn('href="/tong-quan"', dashboard)
        self.assertIn('Tổng quan chung</a>', dashboard)
        self.assertIn('Tổng quan</a>', dashboard)
        app = read("http_app.py")
        self.assertIn('open(PAGE_FILE["tong_quan.html"], "rb").read()', app)

    def test_quote_module_link_is_nested_under_quote_parent(self):
        s = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        start = s.index('id="quotes-subnav"')
        end = s.index("</div>", start)
        self.assertIn('/hop-dong-app/muc/bao-gia', s[start:end])
        self.assertNotIn('<a href="#quotes">', s)

    def test_dashboard_subpages_hide_duplicate_sidebar(self):
        s = read("http_app.py")
        self.assertIn("def hide_sales_sidebar(self, page):", s)
        self.assertIn('self.hide_sales_sidebar(page)', s)
        self.assertIn('page_path = urllib.parse.urlparse(self.path).path', s)
        self.assertIn('markup = markup.replace(\'href="#overview"\', \'href="/dashboard-kinh-doanh#overview"\')', s)
        self.assertIn('"/trung-thau", "/duong-huyet", "/so-sanh", "/so-sanh-duong-huyet")', s)
        self.assertIn('group = "customer" if page_path == "/dashboard-khach-hang"', s)
        dashboard = read(os.path.join("pages", "ban-hang", "dashboard_kinh_doanh.html"))
        for route in ("/goi-thau?from=dashboard", "/co-so-y-te?from=dashboard",
                      "/bao-gia?from=dashboard", "/trung-thau?from=dashboard",
                      "/duong-huyet?from=dashboard", "/so-sanh?from=dashboard"):
            self.assertIn(route, dashboard)
        self.assertIn('"/so-sanh", "/so-sanh-duong-huyet")', s)

    def test_static_pages_hide_their_sidebar(self):
        for name in ("goi_thau.html", "bao_gia.html", "co_so_y_te.html", "trung_thau.html",
                     "tong_quan.html", "index.html", "quan_tri.html", "cong_viec.html", "trang_chu.html",
                     "phong_ban.html", "phieu_ho_tro.html"):
            s = read(name)
            if 'class="app-sidebar"' in s or 'class="sidebar"' in s:
                self.assertIn('id="an-sidebar"', s, name + " thiếu override ẩn sidebar")
                self.assertIn("display:none", s, name + " không ẩn sidebar")

    def test_tra_cuu_tile_is_visible_without_sidebar(self):
        s = read("trang_chu.html")
        self.assertIn("id: 'tra-cuu'", s)
        self.assertRegex(s, r"\{ id: 'tra-cuu',[^}]*luon: true")

    def test_react_css_module_has_no_sidebar(self):
        s = read(os.path.join("modules", "css", "src", "App.tsx"))
        self.assertNotIn("Điều hướng Phòng CSS", s)
        self.assertNotIn("md:pl-[250px]", s)
        self.assertNotIn("showCssNav", s)


if __name__ == "__main__":
    unittest.main()
