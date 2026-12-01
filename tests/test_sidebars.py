"""Mọi module đều không có panel sidebar; nội dung chiếm toàn bộ chiều ngang."""
import os
import unittest

import settings

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(rel):
    path = settings.PAGE_FILE.get(rel, os.path.join(ROOT, rel))
    with open(path, encoding="utf-8") as f:
        return f.read()


class SidebarsHidden(unittest.TestCase):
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
