"""Kiểm tra bản dựng Vercel: đủ file và vercel_build.sh không quên nguồn mới."""
import os
import sys

# Tệp nguồn phải được vercel_build.sh đưa vào public/
SOURCES = ("goi_thau.html", "bao_gia.html", "co_so_y_te.html", "trung_thau.html",
           "dang_nhap.html", "quan_tri.html", "tai_khoan.js", "tro_ly.js",
           "cong_viec.html", "crm.html", "index.html", "trang_chu.html", "tong_quan.html")

# Tệp phải có trong public sau khi chạy build
PUBLIC = ("goi-thau.html", "bao-gia.html", "co-so-y-te.html", "trung-thau.html",
          "duong-huyet.html", "so-sanh.html", "so-sanh-duong-huyet.html",
          "dang-nhap.html", "quan-tri.html", "cong-viec.html", "crm.html",
          "tra-cuu.html", "trang-chu.html", "index.html", "tong-quan.html",
          "tai-khoan.js", "tro-ly.js", "manifest.webmanifest", "sw.js")


def missing_sources(root):
    with open(os.path.join(root, "vercel_build.sh"), encoding="utf-8") as f:
        script = f.read()
    return [name for name in SOURCES if name not in script]


def missing_public(root):
    folder = os.path.join(root, "public")
    out = []
    for name in PUBLIC:
        path = os.path.join(folder, name)
        if not os.path.isfile(path) or os.path.getsize(path) == 0:
            out.append(name)
    return out


def main(root=None):
    root = root or os.path.dirname(os.path.abspath(__file__))
    bad_sources, bad_public = missing_sources(root), missing_public(root)
    if bad_sources:
        print("vercel_build.sh missing sources: " + ", ".join(bad_sources), file=sys.stderr)
    if bad_public:
        print("public/ missing after build: " + ", ".join(bad_public), file=sys.stderr)
    if bad_sources or bad_public:
        return 1
    print(f"build ok: {len(PUBLIC)} public files, {len(SOURCES)} packaged sources")
    return 0


if __name__ == "__main__":
    sys.exit(main())
