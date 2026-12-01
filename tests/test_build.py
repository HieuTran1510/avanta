"""Không được quên đóng gói trang/module mới vào public."""
import os
import unittest

import build_check

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class BuildCoverage(unittest.TestCase):
    def test_build_script_covers_every_source(self):
        self.assertEqual(build_check.missing_sources(ROOT), [])

    def test_new_module_is_packaged(self):
        with open(os.path.join(ROOT, "vercel_build.sh"), encoding="utf-8") as f:
            script = f.read()
        self.assertIn("cp pages/quan-tri/crm.html public/crm.html", script)

    def test_expected_public_list_is_nonempty_and_unique(self):
        self.assertGreater(len(build_check.PUBLIC), 10)
        self.assertEqual(len(build_check.PUBLIC), len(set(build_check.PUBLIC)))
        self.assertEqual(len(build_check.SOURCES), len(set(build_check.SOURCES)))


if __name__ == "__main__":
    unittest.main()
