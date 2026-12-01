// CRM bán hàng: khách hàng, nhật ký đi gặp, mục tiêu theo mã hàng, kế hoạch chăm sóc.
// Dùng chung một bộ action với bản local (app.py) nên giao diện crm.html không đổi.
module.exports = ({ sql, docFile, me }) => {
  // Một hợp đồng với bản local (contract.json) — không giữ bản sao field ở đây nữa.
  const K = require('../contract.json').crm;
  const BANGS = Object.entries(K.bang);
  const TABLE = Object.fromEntries(BANGS.map(([b, c]) => [b, c.table]));
  const COLS = Object.fromEntries(BANGS.map(([b, c]) => [b, Object.fromEntries(Object.entries(c.truong).map(([f, s]) => [f, s.cot]))]));
  const LIMIT = Object.fromEntries(BANGS.map(([b, c]) => [b, Object.fromEntries(Object.entries(c.truong).map(([f, s]) => [f, s.toi_da]))]));
  const REQUIRED = Object.fromEntries(BANGS.map(([b, c]) => [b, Object.entries(c.truong).filter(([, s]) => s.bat_buoc).map(([f]) => f)]));
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  const quanLy = () => ['admin', 'quan_ly'].includes(me.vai_tro);
  const nvs = () => [me.cv_nv, me.kq_nv, me.email].map(x => String(x || '').trim()).filter(Boolean);
  const clean = (bang, row) => Object.fromEntries(Object.entries(LIMIT[bang]).filter(([k]) => !(bang === 'nhat_ky' && k === 'san_pham')).map(([k, max]) => [k, String(row[k] || '').trim().slice(0, max)]));
  const cleanRow = (bang, row) => {
    const out = clean(bang, row);
    if (bang === 'nhat_ky') {
      let products = row.san_pham;
      try { if (typeof products === 'string') products = JSON.parse(products); } catch { products = []; }
      out.san_pham = JSON.stringify(Array.isArray(products) ? products.slice(0, 40).filter(p => p && typeof p === 'object' && p.name).map(p => ({
        name: String(p.name).trim().slice(0, 300), qty: String(p.qty || '').slice(0, 40), unit: String(p.unit || '').trim().slice(0, 40), price: String(p.price || '').slice(0, 40),
      })) : []);
    }
    return out;
  };

  async function thucHien() {
    const out = {};
    for (const f of ['/trung_thau.json', '/duong_huyet.json']) {
      let d;
      try { d = await docFile(f); } catch (e) { continue; }
      if (!d || !Array.isArray(d.cot) || !Array.isArray(d.rows)) continue;
      const iMa = d.cot.indexOf('ma'), iSl = d.cot.indexOf('sl'), iKh = d.cot.indexOf('nha_thau'), iCdt = d.cot.indexOf('cdt');
      if (iMa < 0 || iSl < 0 || iKh < 0) continue;
      for (const row of d.rows) {
        if (!Array.isArray(row) || Math.max(iMa, iSl, iKh) >= row.length) continue;
        const ma = fold(row[iMa]); const sl = Number(String(row[iSl] || 0).replace(/,/g, '')) || 0;
        if (!ma || sl <= 0) continue;
        for (const kh of String(row[iKh] || '').split(';')) {
          if (!kh.trim()) continue;
          const key = ma + '|' + fold(kh);
          out[key] = (out[key] || 0) + sl;
          if (iCdt >= 0 && iCdt < row.length) {
            const ck = ma + '|' + fold(row[iCdt]);
            out[ck] = (out[ck] || 0) + sl;
          }
        }
      }
    }
    return out;
  }

  async function ds() {
    const out = {};
    for (const bang of Object.keys(TABLE)) {
      const cols = COLS[bang];
    const sel = ['id', ...Object.keys(cols).map(k => `${cols[k]} AS "${k}"`)].join(',');
      let rows = await sql(`SELECT ${sel} FROM ${TABLE[bang]} ORDER BY ${bang === 'nhat_ky' ? 'ngay DESC' : 'ten ASC'}`);
      if (!quanLy()) {
        const mine = nvs();
        rows = rows.filter(r => mine.some(v => fold(v) === fold(r.nv)) || (!r.nv && bang !== 'nhat_ky'));
      }
      out[bang] = rows;
    }
    const out2 = {};
    try { out2.khach_nv = await sql("SELECT DISTINCT ten, nv FROM mc_khach_nv WHERE ten <> '' ORDER BY ten"); }
    catch (e) { out2.khach_nv = []; }
    out2.nv = out2.khach_nv.map(x => x.ten);
    try {
      const more = await sql("SELECT DISTINCT nv FROM mc_crm_khach WHERE nv <> '' UNION SELECT DISTINCT nv FROM mc_crm_nhat_ky WHERE nv <> ''");
      out2.nv = [...new Set(out2.nv.concat(more.map(x => x.nv)))].sort();
    } catch (e) {}
    out.thuc_hien = await thucHien();
    out.toi = String(me.ten || '');
    out.la_ql = quanLy();
    out.cap_nhat = new Date().toISOString();
    return Object.assign(out, out2);
  }

  async function luu(b) {
    const bang = String(b.bang || '');
    if (!TABLE[bang]) return [400, { loi: 'Bảng không hợp lệ.' }];
    const row = cleanRow(bang, b.row || {});
    const thieu = (REQUIRED[bang] || []).filter(k => !row[k]);
    if (thieu.length) return [400, { loi: 'Thiếu: ' + thieu.join(', ') }];
    const id = String(b.row?.id || '').slice(0, 40) || require('crypto').randomBytes(9).toString('base64url');
    const cols = Object.keys(colsOf(bang));
    const vals = cols.map(k => bang === 'nhat_ky' && k === 'san_pham' ? row[k] : row[k]);
    const sets = cols.map((k, i) => `${colsOf(bang)[k]} = $${i + 2}`).join(', ');
    const marks = cols.map((_, i) => `$${i + 2}`).join(', ');
    const placeholders = cols.map((k,i) => bang === 'nhat_ky' && k === 'san_pham' ? `$${i+2}::jsonb` : `$${i+2}`).join(', ');
    await sql(`INSERT INTO ${TABLE[bang]} (id, ${cols.map(k => colsOf(bang)[k]).join(', ')}) VALUES ($1, ${placeholders})
      ON CONFLICT (id) DO UPDATE SET ${sets}, cap_nhat = now()`, [id, ...vals]);
    return [200, { ok: true, id }];
  }
  const colsOf = bang => COLS[bang];

  async function xoa(b) {
    const bang = String(b.bang || '');
    if (!TABLE[bang]) return [400, { loi: 'Bảng không hợp lệ.' }];
    if (!b.id) return [400, { loi: 'Thiếu mã bản ghi.' }];
    await sql(`DELETE FROM ${TABLE[bang]} WHERE id = $1`, [String(b.id).slice(0, 40)]);
    return [200, { ok: true }];
  }

  async function nhap(b) {
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : [];
    if (!rows.length) return [400, { loi: 'Danh sách nhập trống.' }];
    const old = await sql('SELECT id, ma_hang, khach, co_so FROM mc_crm_muc_tieu');
    let so = 0;
    for (const item of rows) {
      const row = clean('muc_tieu', item);
      const ma = String(item.ma_hang || '').trim().slice(0, 160);
      if (!ma) continue;
      row.ma_hang = ma;
      const key = [fold(ma), fold(row.khach), fold(row.co_so)].join('|');
      const found = old.find(x => [fold(x.ma_hang), fold(x.khach), fold(x.co_so)].join('|') === key);
      if (found) await sql(`UPDATE mc_crm_muc_tieu SET nam=$2, sl_muc_tieu=$3, ghi_chu=$4, cap_nhat=now() WHERE id=$1`, [found.id, row.nam, row.sl_muc_tieu, row.ghi_chu]);
      else await sql(`INSERT INTO mc_crm_muc_tieu (id, nam, ma_hang, khach, co_so, sl_muc_tieu, ghi_chu) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [require('crypto').randomBytes(9).toString('base64url'), row.nam, ma, row.khach, row.co_so, row.sl_muc_tieu, row.ghi_chu]);
      so++;
    }
    return [200, { ok: true, so }];
  }

  return { ds, luu, xoa, nhap };
};
