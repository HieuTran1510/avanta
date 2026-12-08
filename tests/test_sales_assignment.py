import unittest

from http_app import _loc_doanh_so


class SalesAssignmentTest(unittest.TestCase):
    def test_staff_sees_only_assigned_customer_rows(self):
        rows = [
            {"khach": "Bệnh viện Ánh Dương", "doanh_so": "100"},
            {"khach": "Công ty khác", "doanh_so": "20"},
        ]
        assignments = [
            {"ten": "BỆNH VIỆN ÁNH DƯƠNG", "nv": "Nguyễn Văn An"},
            {"ten": "Công ty khác", "nv": "Nhân viên khác"},
        ]
        visible, scope = _loc_doanh_so(rows, {"ten": "Nguyen Van An", "vai_tro": "nhan_vien"}, assignments)
        self.assertEqual(scope, "mine")
        self.assertEqual([row["khach"] for row in visible], ["Bệnh viện Ánh Dương"])

    def test_admin_sees_all_rows(self):
        rows = [{"khach": "Một"}, {"khach": "Hai"}]
        visible, scope = _loc_doanh_so(rows, {"vai_tro": "admin"}, [])
        self.assertEqual(scope, "all")
        self.assertEqual(visible, rows)

    def test_unmatched_staff_does_not_leak_all_rows(self):
        rows = [{"khach": "Một"}]
        visible, scope = _loc_doanh_so(rows, {"ten": "Chưa phân công", "vai_tro": "nhan_vien"}, [])
        self.assertEqual(scope, "unassigned")
        self.assertEqual(visible, [])


if __name__ == "__main__":
    unittest.main()
