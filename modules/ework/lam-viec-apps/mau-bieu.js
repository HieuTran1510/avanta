/* ========== MẪU BIỂU – Quản trị hệ thống › Mẫu biểu ==========
   Admin tải lên file Word (.docx) của công ty cho từng loại văn bản. Trong file đặt các "trường trộn" dạng {ten_kh}, {so_hd}…
   Khi nhân viên bấm "Tải file Word", app điền dữ liệu vào đúng mẫu đó (giữ nguyên định dạng của công ty).
   Bảng hàng hóa: trong 1 dòng của bảng đặt {#hang} … {/hang}, dòng đó được nhân lên theo số mặt hàng.
   Chưa có mẫu thì app dùng mẫu tạm sẵn có. Bản demo: mẫu lưu trong bộ nhớ (tải lại trang là mất). */
const MB_NHOM=['Hợp đồng','Báo giá – TSKT','Khách hàng','Khác'];
const TR_BEN_B=[['so_hd','Số hợp đồng đầy đủ','26005-HĐNT/PBH'],['ngay_ky','Ngày ký','15/12/2026'],['ngay_ky_chu','Ngày ký bằng chữ','ngày 15 tháng 12 năm 2026'],
  ['ten_kh','Tên Bên B','Công ty TNHH TBYT An Khang'],['ten_kh_hoa','Tên Bên B viết HOA','CÔNG TY TNHH TBYT AN KHANG'],['dia_chi','Địa chỉ Bên B',''],['mst','MST Bên B',''],
  ['dai_dien','Đại diện Bên B (kèm Ông/Bà)','Bà Nguyễn Thị Hà'],['chuc_vu','Chức vụ',''],['dien_thoai','Điện thoại Bên B',''],['email','Email Bên B',''],['nv_lam','Nhân viên làm hợp đồng','']];
const TR_HANG=[['stt','STT'],['ten_hang','Tên hàng'],['model','Model'],['hang_sx','Hãng – nước SX'],['so_luu_hanh','Số lưu hành'],['dvt','Đơn vị tính'],['sl','Số lượng'],['don_gia','Đơn giá'],['thanh_tien','Thành tiền']];
const TR_BG=[['stt','STT'],['ten_model','Tên hàng hoá / Model'],['hang_sx','Hãng – nước SX'],['phan_loai_slh','Phân loại / Số lưu hành'],['dang','Dạng'],['quy_cach','Quy cách'],['dvt','ĐVT'],['don_gia','Đơn giá']];
const TR_MAY=[['ten_may','Tên máy'],['model_may','Model máy'],['hang_may','Hãng – nước SX'],['serial','Số serial'],['so_luong_may','Số lượng máy']];
const MB_LOAI=[
  {k:'hdnt',nhom:'Hợp đồng',ten:'Hợp đồng nguyên tắc',ma:'ADM03901',tr:[...TR_BEN_B,['hieu_luc_den','Hiệu lực đến','']]},
  {k:'hdmb',nhom:'Hợp đồng',ten:'Hợp đồng mua bán',ma:'',tr:[...TR_BEN_B,['danh_sach_hang','Danh sách hàng (dạng dòng chữ)',''],['cong_tien','Cộng tiền hàng',''],['thue_vat','% VAT',''],['tien_vat','Tiền VAT',''],['tong_tien','Tổng giá trị',''],['tong_tien_chu','Tổng giá trị bằng chữ',''],['so_ngay_giao','Số ngày giao hàng',''],['so_ngay_tt','Số ngày thanh toán','']],loop:['hang',TR_HANG]},
  {k:'hddm',nhom:'Hợp đồng',ten:'Hợp đồng đặt máy',ma:'',tr:[...TR_BEN_B,...TR_MAY,['thoi_han_thang','Thời hạn đặt máy (tháng)',''],['het_han','Hết hạn đặt máy',''],['danh_sach_hoa_chat','Hóa chất cam kết (dạng dòng chữ)',''],['cam_ket_thang','Giá trị cam kết / tháng',''],['so_ngay_tt','Số ngày thanh toán hóa chất','']],loop:['hoa_chat',TR_HANG]},
  {k:'hdtm',nhom:'Hợp đồng',ten:'Hợp đồng tặng máy',ma:'',tr:[...TR_BEN_B,...TR_MAY,['gia_tri_1_may','Giá trị 1 máy',''],['gia_tri','Tổng giá trị',''],['gia_tri_chu','Tổng giá trị bằng chữ',''],['muc_dich','Mục đích sử dụng',''],['so_ngay_ban_giao','Số ngày bàn giao','']]},
  {k:'bg',nhom:'Báo giá – TSKT',ten:'Báo giá',ma:'',tr:[['so_bg','Số báo giá',''],['ngay','Ngày báo giá',''],['ngay_chu','Ngày bằng chữ',''],['kinh_gui','Kính gửi (khách hàng)',''],['nguoi_nhan','Người / khoa nhận',''],['danh_sach_hang','Danh sách hàng (dạng dòng chữ)',''],['thue_vat','% VAT (đã gồm trong đơn giá)',''],['hieu_luc_ngay','Hiệu lực (ngày)',''],['hieu_luc_den','Hiệu lực đến',''],['dk_giao','Điều khoản giao hàng',''],['dk_tt','Điều khoản thanh toán',''],['dk_bh','Bảo hành',''],['nguoi_lap','Người lập','']],loop:['hang',TR_BG]},
  {k:'tskt',nhom:'Báo giá – TSKT',ten:'Bảng thông số kỹ thuật',ma:'',tr:[['so_tskt','Số bảng TSKT',''],['ngay','Ngày lập',''],['ngay_chu','Ngày bằng chữ',''],['kinh_gui','Kính gửi (khách hàng)',''],['co_so_y_te','Cơ sở y tế',''],['ghi_chu','Ghi chú',''],['danh_sach_hang','Danh sách hàng (dạng dòng chữ)',''],['nguoi_lap','Người lập','']],loop:['hang',[['stt','STT'],['ten_model','Tên hàng hoá / Model'],['hang_sx','Hãng – nước SX'],['phan_loai_slh','Phân loại / Số lưu hành'],['quy_cach','Quy cách'],['dvt','ĐVT'],['thong_so','Cấu hình, tính năng kỹ thuật cơ bản']]]},
  {k:'khnv',nhom:'Khách hàng',ten:'Danh sách khách hàng – nhân viên',ma:'',tr:[['nam','Năm','2026'],['nhan_vien','Nhân viên BH (trống khi xuất tất cả)','Kim Anh'],['so_kh','Tổng cộng số khách hàng','32'],['ngay','Ngày lập','15/12/2026'],['nguoi_lap','Người lập','']],
    loop:['khach_hang',[['stt','STT'],['ten_kh','Tên khách hàng'],['nhan_vien_bh','Nhân viên BH'],['kenh_ban_hang','Kênh bán hàng']]]},
  {k:'bbgn',nhom:'Khác',ten:'Biên bản giao nhận – nghiệm thu',ma:'',tr:[],sau:1},
  {k:'dntt',nhom:'Khác',ten:'Giấy đề nghị thanh toán',ma:'',tr:[],sau:1},
  {k:'dnct',nhom:'Khác',ten:'Giấy đề nghị công tác',ma:'',tr:[],sau:1}
];
const mbLoai=k=>MB_LOAI.find(l=>l.k===k);
let MAU={};
// link mẫu công ty trên Google Drive, điền sẵn vào ô “Link Google Drive”
const MB_LINK={hdnt:'https://docs.google.com/document/d/1LV-SCKpb-AGINy-jwUwTVHkm0F0Hk-lTSYV6iXrfBgM/edit'};
// mẫu công ty đóng gói sẵn trong app: nạp khi mở trang
const MB_SAN={hdnt:{url:'lam-viec-apps/mau/hdnt.docx.b64.txt',fname:'HĐNT MẪU 2026-2027 (app).docx',ngay:'2026-12-15'}};
const MB_TT={}; // k → 'dang' | 'ok' | 'lỗi …'
(async()=>{for(const [k,m] of Object.entries(MB_SAN)){if(MAU[k]&&MAU[k].file)continue;MB_TT[k]='dang';
  try{const r=await fetch(m.url);if(!r.ok){MB_TT[k]='lỗi tải mẫu ('+r.status+')';continue}const f=new File([b64Blob((await r.text()).trim(),DOCX_MIME)],m.fname,{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),id=(MB_LINK[k].match(/\/d\/([\w-]+)/)||[])[1];
    MAU[k]={file:f,fname:m.fname,ver:1,ngay:m.ngay,ng:'Tải sẵn',drive:MB_LINK[k]?{link:MB_LINK[k],id}:null,ls:[{ver:1,fname:m.fname,ngay:m.ngay,ng:'Tải sẵn',gc:'Mẫu công ty đóng gói sẵn trong app',file:f}]};
    MB_TT[k]='ok';if(/^#(tai-khoan-t3|hop-dong)/.test(location.hash))draw()}catch(e){MB_TT[k]='lỗi '+(e&&e.message||e);if(/^#hop-dong/.test(location.hash))draw()}}})();
/* xem văn bản đã trộn vào mẫu công ty ngay trên màn hình (Word → HTML) */
async function napMammoth(){if(window.mammoth)return;await new Promise((ok,no)=>{const s=document.createElement('script');s.src='lam-viec-apps/lib/mammoth.browser.min.js';s.onload=ok;s.onerror=()=>no(new Error('không tải được thư viện xem Word'));document.head.appendChild(s)})}
const mbXemCache={};
async function mbXem(k,o,el){const m=MAU[k],key=k+'|'+o.so+'|'+m.ver+'|'+JSON.stringify(o).length;
  try{if(!mbXemCache[key]){const [d,L]=mbDuLieu(k,o),blob=await tronDocx(m.file,d,L);await napMammoth();
      const r=await mammoth.convertToHtml({arrayBuffer:await blob.arrayBuffer()},{ignoreEmptyParagraphs:false});mbXemCache[key]=r.value}
    if(el.isConnected)el.innerHTML=mbXemCache[key]}catch(e){if(el.isConnected)el.innerHTML=`<p style="color:var(--bad)">Chưa hiển thị được theo mẫu: ${escH(e&&e.message||e)}. File Word tải về vẫn theo mẫu công ty.</p>`}} // k → {file, fname, ver, ngay, ng, ls:[{ver,fname,ngay,ng,file}]}
const mbCo=k=>!!(MAU[k]&&MAU[k].file);

async function napJSZip(){if(window.JSZip)return;await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';s.onload=ok;s.onerror=()=>no(new Error('không tải được thư viện Word'));document.head.appendChild(s)})}
async function luuFile(ten,blob){
  let dl=null;try{dl=await Promise.race([claude.use('downloads'),new Promise(r=>setTimeout(()=>r(null),3000))])}catch(e){}
  if(dl)await dl.save({filename:ten,data:blob});
  else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=ten;document.body.appendChild(a);a.click();a.remove()}
}
const tenFile=s=>s.replace(/[\\/:*?"<>|]+/g,'-');
const ngayChu=iso=>{const [y,m,d]=iso.split('-');return `ngày ${d} tháng ${m} năm ${y}`};

/* ---------- trộn dữ liệu vào .docx ---------- */
const xmlEsc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const xmlVal=s=>xmlEsc(s).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
// Word hay cắt {ten_kh} thành nhiều đoạn chữ: gom lại thành 1 trường liền
const gomTruong=x=>x.replace(/\{((?:<[^>]+>|[^<{}])*?)\}/g,(m,g)=>{const k=g.replace(/<[^>]+>/g,'');return /^[#\/]?[a-z0-9_]+$/.test(k)?'{'+k+'}':m});
function tronXml(x,data,loops){
  x=gomTruong(x);
  x=x.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g,row=>{const m=row.match(/\{#([a-z0-9_]+)\}/);if(!m||!loops[m[1]])return row;
    const r0=row.replace(/\{[#\/][a-z0-9_]+\}/g,'');return loops[m[1]].map(it=>r0.replace(/\{([a-z0-9_]+)\}/g,(z,k)=>k in it?xmlVal(it[k]):z)).join('')});
  return x.replace(/\{([a-z0-9_]+)\}/g,(z,k)=>k in data?xmlVal(data[k]):z);
}
async function tronDocx(file,data,loops){
  await napJSZip();const zip=await JSZip.loadAsync(await file.arrayBuffer());
  const parts=Object.keys(zip.files).filter(n=>/^word\/(document|header\d*|footer\d*)\.xml$/.test(n));
  for(const n of parts)zip.file(n,tronXml(await zip.file(n).async('string'),data,loops));
  return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
async function quetTruong(file){ // liệt kê các trường có trong mẫu
  await napJSZip();const zip=await JSZip.loadAsync(await file.arrayBuffer()),s=new Set();
  for(const n of Object.keys(zip.files).filter(n=>/^word\/(document|header\d*|footer\d*)\.xml$/.test(n)))
    for(const m of gomTruong(await zip.file(n).async('string')).matchAll(/\{([#\/]?[a-z0-9_]+)\}/g))s.add(m[1]);
  return [...s];
}

/* ---------- dữ liệu cho từng loại ---------- */
const itHang=a=>a.map((x,i)=>{const s=spOf(x.ma);return {stt:i+1,ten_hang:s.ten,model:s.model,ten_model:s.ten+' / Model: '+s.model,phan_loai:s.pl?'Loại '+s.pl:'',phan_loai_slh:[s.pl?'Loại '+s.pl:'',s.slh].filter(Boolean).join(' / '),dang:s.dang||'',quy_cach:s.qc||'',hang_sx:s.hang,so_luu_hanh:s.slh,dvt:s.dvt,sl:vnd(x.sl),don_gia:vnd(x.gia),thanh_tien:vnd((+x.sl||0)*(+x.gia||0))}});
const dongHang=a=>itHang(a).map(r=>`${r.stt}. ${r.ten_hang} – ${r.model} (${r.hang_sx}): ${r.sl} ${r.dvt} × ${r.don_gia} đ = ${r.thanh_tien} đ`).join('\n');
function mbDuLieu(k,o){
  if(k.startsWith('hd')){const b=o.b,d={so_hd:o.so,ngay_ky:dmy(o.ngay),ngay_ky_chu:ngayChu(o.ngay),ten_kh:b.ten,ten_kh_hoa:b.ten.toUpperCase(),dia_chi:b.dia_chi,mst:b.mst,dai_dien:b.dai_dien,chuc_vu:b.chuc_vu,dien_thoai:b.dien_thoai,email:b.email,nv_lam:o.nv,hieu_luc_den:dmy(hdHan(o))},L={};
    if(o.loai==='mb'){const t=tienMb(o);Object.assign(d,{danh_sach_hang:dongHang(o.items),cong_tien:vnd(t.c),thue_vat:o.vat,tien_vat:vnd(t.v),tong_tien:vnd(t.t),tong_tien_chu:docSo(t.t),so_ngay_giao:o.gh,so_ngay_tt:o.tt});L.hang=itHang(o.items)}
    if(o.may){const s=spOf(o.may.ma);Object.assign(d,{ten_may:s.ten,model_may:s.model,hang_may:s.hang,serial:o.may.serial||'',so_luong_may:o.may.sl})}
    if(o.loai==='dm'){Object.assign(d,{thoi_han_thang:o.thang,het_han:dmy(hdHan(o)),danh_sach_hoa_chat:dongHang(o.cam),cam_ket_thang:vnd(sumIt(o.cam)),so_ngay_tt:o.dmTt});L.hoa_chat=itHang(o.cam)}
    if(o.loai==='tm'){const g=hdGiaTri(o);Object.assign(d,{gia_tri_1_may:vnd(o.may.gt),gia_tri:vnd(g),gia_tri_chu:docSo(g),muc_dich:o.md,so_ngay_ban_giao:o.bg})}
    return [d,L]}
  if(k==='bg'){return [{so_bg:o.so,ngay:dmy(o.ngay),ngay_chu:ngayChu(o.ngay),kinh_gui:o.kh,nguoi_nhan:o.nn,danh_sach_hang:itHang(o.items).map(r=>`${r.stt}. ${r.ten_model} (${r.hang_sx}) – ${r.phan_loai_slh} – ${r.dang} – ${r.quy_cach}: ${r.don_gia} đ/${r.dvt}`).join('\n'),thue_vat:o.vat,
    hieu_luc_ngay:o.hl,hieu_luc_den:dmy(addD(o.ngay,+o.hl||0)),dk_giao:o.dk.giao,dk_tt:o.dk.tt,dk_bh:o.dk.bh,nguoi_lap:o.nl},{hang:itHang(o.items)}]}
  if(k==='tskt'){const L=itHang(o.items).map((r,i)=>Object.assign(r,{thong_so:o.items[i].ts}));return [{so_tskt:o.so,ngay:dmy(o.ngay),ngay_chu:ngayChu(o.ngay),kinh_gui:o.kh,co_so_y_te:o.csyt||'',ghi_chu:o.gc||'',danh_sach_hang:L.map(r=>`${r.stt}. ${r.ten_model} (${r.hang_sx}) – ${r.phan_loai_slh} – ${r.quy_cach} – ${r.dvt}`).join('\n'),nguoi_lap:o.nl},{hang:L}]}
  if(k==='khnv'){const r=khnvRows(o.nv);return [{nam:T0.slice(0,4),nhan_vien:o.nv==='*'?'':o.nv,so_kh:r.length,ngay:dmy(T0),nguoi_lap:CUR.ten},
    {khach_hang:r.map((c,i)=>({stt:i+1,ten_kh:c.ten,nhan_vien_bh:c.nv,kenh_ban_hang:c.kenh}))}]}
  return [{},{}];
}
/* ---------- Khách hàng theo nhân viên ---------- */
const khnvRows=nv=>nv==='*'?KH_DS:KH_DS.filter(c=>c.nv===nv);
const khnvO=nv=>({nv,so:'DS KH - '+(nv==='*'?'Tat ca':nv)});
function khnvDs(){ // nhân viên BH được xuất: Nhân viên chỉ danh sách của mình; các vai trò khác: tất cả
  const ds=[...new Set(KH_DS.map(c=>c.nv))];
  return CUR.vt==='nv'?ds.filter(n=>n===CUR.ten):ds;
}
const khnvTieuDe=o=>`DANH SÁCH KHÁCH HÀNG NĂM ${T0.slice(0,4)}`+(o.nv==='*'?'':` – NHÂN VIÊN BH: ${o.nv.toUpperCase()}`);
function khnvDoc(o){const [d,L]=mbDuLieu('khnv',o);
  return `<h2>${escH(khnvTieuDe(o))}</h2>
  <table><tr><th style="width:50px">STT</th><th>TÊN KHÁCH HÀNG</th><th>NHÂN VIÊN BH</th><th>KÊNH BÁN HÀNG</th></tr>
  <tr><td></td><td><b>TỔNG CỘNG</b></td><td><b>${d.so_kh} khách hàng</b></td><td></td></tr>
  ${L.khach_hang.map(r=>`<tr><td style="text-align:center">${r.stt}</td><td>${escH(r.ten_kh)}</td><td>${escH(r.nhan_vien_bh)}</td><td>${escH(r.kenh_ban_hang)}</td></tr>`).join('')}</table>`}
// Excel giống bố cục sheet mẫu: dòng 1 tiêu đề, dòng 2 tiêu đề cột, dòng 3 TỔNG CỘNG, sau đó từng khách
async function khnvXlsx(o){
  await napJSZip();const [d,L]=mbDuLieu('khnv',o),z=new JSZip(),x=xmlEsc;
  const col=i=>'ABCD'[i],c=(r,i,v,st)=>v===''||v==null?`<c r="${col(i)}${r}" s="${st}"/>`:typeof v==='number'?`<c r="${col(i)}${r}" s="${st}"><v>${v}</v></c>`:`<c r="${col(i)}${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const row=(r,vs,st,h)=>`<row r="${r}"${h?` ht="${h}" customHeight="1"`:''}>${vs.map((v,i)=>c(r,i,v,Array.isArray(st)?st[i]:st)).join('')}</row>`;
  const rows=[row(1,[khnvTieuDe(o),'','',''],1,28),row(2,['STT','TÊN KHÁCH HÀNG','NHÂN VIÊN BH','KÊNH BÁN HÀNG'],2,22),row(3,['','TỔNG CỘNG',d.so_kh,''],[3,3,6,3]),
    ...L.khach_hang.map((r,i)=>row(4+i,[r.stt,r.ten_kh,r.nhan_vien_bh,r.kenh_ban_hang],[5,4,4,4]))];
  z.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  z.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>');
  z.file('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  const bd='<border><left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top style="thin"><color rgb="FF808080"/></top><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/></border>';
  // s: 0 mặc định, 1 tiêu đề, 2 đầu cột, 3 tổng cộng, 4 ô thường, 5 STT giữa, 6 tổng cộng số
  z.file('xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Times New Roman"/></font><font><b/><sz val="11"/><name val="Times New Roman"/></font><font><b/><sz val="14"/><name val="Times New Roman"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${bd}</borders><cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="7"><xf/><xf fontId="2" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="1" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf fontId="1" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  z.file('xl/worksheets/sheet1.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="7" customWidth="1"/><col min="2" max="2" width="62" customWidth="1"/><col min="3" max="3" width="22" customWidth="1"/><col min="4" max="4" width="18" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData><autoFilter ref="A2:D${3+L.khach_hang.length}"/><mergeCells count="1"><mergeCell ref="A1:D1"/></mergeCells><pageMargins left="0.5" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>`);
  return z.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function khnvXuat(){
  const ds=khnvDs(),dem=n=>khnvRows(n).length;$('#dTitle').textContent='Xuất danh sách khách hàng – nhân viên';
  if(!ds.length){$('#dBody').innerHTML=`<p>Tài khoản <b>${escH(CUR.ten)}</b> chưa có khách hàng nào trong danh sách (cột Nhân viên BH).</p>`;$('#dSave').onclick=closeDrawer;openDrawer();return}
  $('#dBody').innerHTML=`<div class="fld"><label>Nhân viên BH</label><select id="kn_nv">${ds.length>1?`<option value="*">Tất cả nhân viên (${KH_DS.length} khách)</option>`:''}${ds.map(n=>`<option value="${escH(n)}">${escH(n)} (${dem(n)})</option>`).join('')}</select></div>
    <div class="fld"><label>Định dạng</label><select id="kn_dd"><option value="x">Excel (.xlsx) – đúng bố cục sheet mẫu</option><option value="w">Word (.docx)${mbCo('khnv')?' – theo mẫu '+escH(MAU.khnv.fname):' – mẫu tạm'}</option></select></div>
    <div id="kn_tt" style="color:var(--muted);font-size:12.5px"></div>
    <p style="font-size:12.5px;color:var(--muted)">Nguồn dữ liệu: <a href="${escH(KH_NGUON.link)}" target="_blank" rel="noopener">${escH(KH_NGUON.ten||'3010 DANH SÁCH KHÁCH HÀNG - NHÂN VIÊN')}</a> (Google Sheet, cập nhật ${dmy(KH_NGUON.ngay)}). Cột: STT · Tên khách hàng · Nhân viên BH · Kênh bán hàng, dòng TỔNG CỘNG ở đầu.</p>`;
  const tt=()=>{$('#kn_tt').innerHTML=`<b>${dem($('#kn_nv').value)}</b> khách hàng sẽ được xuất`};$('#kn_nv').onchange=tt;tt();
  $('#dSave').textContent='⬇ Xuất file';
  $('#dSave').onclick=async()=>{const v=$('#kn_nv').value,o=khnvO(v),ten=tenFile(`DANH SACH KHACH HANG ${T0.slice(0,4)} - ${v==='*'?'TAT CA':v}`);const x=$('#kn_dd').value==='x';closeDrawer();
    if(!x)return mbXuat('khnv',o,ten);
    try{await luuFile(ten+'.xlsx',await khnvXlsx(o));toast(`Đã xuất ${ten}.xlsx (${dem(v)} khách hàng)`)}catch(e){toast('Chưa xuất được: '+(e&&e.message||e))}};
  openDrawer();
}
const mbMauBan=k=>k==='khnv'?khnvO(khnvDs()[0]||'*'):k==='bg'?BGS[0]:k==='tskt'?TSK[0]:HDS.find(h=>'hd'+h.loai===k);

// xuất 1 văn bản: có mẫu công ty → .docx theo mẫu; chưa có → .doc từ mẫu tạm của app
async function mbXuat(k,o,tenGoc){
  const ten=tenFile(tenGoc||o.so);
  try{
    if(mbCo(k)){const [d,L]=mbDuLieu(k,o);await luuFile(ten+'.docx',await tronDocx(MAU[k].file,d,L));toast(`Đã xuất ${ten}.docx theo mẫu ${MAU[k].fname}`);return}
    const body=k==='khnv'?khnvDoc(o):k==='bg'?bgDoc(o):k==='tskt'?tsDoc(o):hdDoc(o);
    const html=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escH(o.so)}</title>
<style>@page{size:A4;margin:2cm 1.5cm 2cm 2.5cm}body{font-family:"Times New Roman";font-size:13pt;line-height:1.4}h2,h3{text-align:center}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #555;padding:3px 5px;vertical-align:top}.nb td,.sgt td{border:0}.nb{width:auto}.sgt td{text-align:center;font-weight:bold;width:50%}.num{text-align:right}.cc{list-style:none;padding:0}</style></head><body>${body}</body></html>`;
    await luuFile(ten+'.doc',new Blob(['﻿'+html],{type:'application/msword'}));toast(`Đã xuất ${ten}.doc (mẫu tạm – chưa có mẫu công ty)`);
  }catch(e){toast('Chưa xuất được: '+(e&&e.message||e))}
}

/* ---------- trang Mẫu biểu ---------- */
function pgMauBieu(){
  const ad=laAdmin(),dung=MB_LOAI.filter(l=>!l.sau);
  return `<div class="ph"><h1>Mẫu biểu</h1><span class="stamp">${Object.values(MAU).filter(m=>m.file).length}/${dung.length} loại đã có mẫu công ty</span><div class="sp"></div>
    ${ad?'':'<span class="badge b-mute">Chỉ xem – Admin mới cập nhật mẫu</span>'}</div>
  <div class="card" style="margin-bottom:14px;line-height:1.6;background:linear-gradient(135deg,#eef1ff,#f6eefe)"><b>Cách cập nhật mẫu</b>
    <ol style="margin:6px 0 0;padding-left:20px"><li>Bấm <b>Tải file mẫu gợi ý</b> để có file Word đã đặt sẵn các trường trộn – hoặc mở file mẫu của công ty.</li>
    <li>Trong file Word, chỗ nào cần điền dữ liệu thì gõ tên trường trong ngoặc nhọn, ví dụ <code>{ten_kh}</code>, <code>{so_hd}</code>, <code>{tong_tien_chu}</code> (xem nút <b>Trường trộn</b>). Bảng hàng hóa: đặt <code>{#hang}</code> ở ô đầu và <code>{/hang}</code> ở ô cuối của 1 dòng.</li>
    <li>Lưu file dạng <b>.docx</b> rồi bấm <b>Tải lên mẫu</b> – hoặc để file trên Google Drive (Word hay Google Docs đều được) và bấm <b>Link Google Drive</b>, dán đường link. Từ đó nút “Tải file Word” ở các nghiệp vụ sẽ xuất theo mẫu này.</li></ol></div>
  ${MB_NHOM.map(n=>`<h3 style="margin:18px 0 10px">${n}</h3><div class="mbgrid">${MB_LOAI.filter(l=>l.nhom===n).map(l=>{const m=MAU[l.k];
    return `<div class="card mbc"><div style="display:flex;gap:12px;align-items:flex-start"><div class="mbi" style="${m&&m.file?'background:#e7f6ec;color:#16a34a':''}">W</div>
      <div style="flex:1;min-width:0"><b>${escH(l.ten)}</b>${l.ma?` <span style="color:var(--muted);font-size:12px">· ${escH(l.ma)}</span>`:''}
        <div style="margin-top:4px">${l.sau?'<span class="badge b-mute">Lưu trữ – nghiệp vụ chưa làm</span>':m&&m.file?`<span class="badge b-ok">Mẫu công ty · v${m.ver}</span>`:'<span class="badge b-warn">Đang dùng mẫu tạm của app</span>'}</div>
        ${m&&m.file?`<div style="color:var(--muted);font-size:12px;margin-top:6px;overflow-wrap:anywhere">📄 ${escH(m.fname)}${m.drive?` · <a href="${escH(m.drive.link)}" target="_blank" rel="noopener">mở trên Drive</a>`:''}<br>Cập nhật ${dmy(m.ngay)} · ${escH(m.ng)}</div>`:''}</div></div>
      ${l.k==='khnv'?`<div style="font-size:12px;margin:8px 0 0;padding:8px 10px;background:#f0f7ff;border-radius:8px;line-height:1.5">📊 Dữ liệu: <a href="${escH(KH_NGUON.link)}" target="_blank" rel="noopener">${escH(KH_NGUON.ten||'3010 DANH SÁCH KHÁCH HÀNG - NHÂN VIÊN')}</a> (Google Sheet)<br><b>${KH_DS.length}</b> khách hàng · ${new Set(KH_DS.map(c=>c.nv)).size} nhân viên BH · cập nhật ${dmy(KH_NGUON.ngay)} · ${escH(KH_NGUON.ng)}</div>`:''}
      <div class="mbact">${ad?`<label class="btn pri" style="cursor:pointer">⬆ Tải lên mẫu<input type="file" accept=".docx" hidden onchange="mbTaiLen('${l.k}',this.files[0]);this.value=''"></label><button class="btn" onclick="mbDrive('${l.k}')">${l.k==='khnv'?'🔗 Link Google Sheet':'🔗 Link Google Drive'}</button>`:''}
        ${ad&&l.k==='khnv'?`<button class="btn" onclick="khDongBo()" title="Đọc lại sheet để cập nhật danh sách">↻ Lấy lại từ Sheet</button>`:''}
        ${ad&&m&&m.drive?`<button class="btn" onclick="mbDongBo('${l.k}')" title="Lấy bản mới nhất từ Google Drive">↻ Đồng bộ Drive</button>`:''}
        ${m&&m.file?`<button class="btn" onclick="mbTaiMau('${l.k}')">⬇ Mẫu đang dùng</button>`:''}
        ${l.tr.length?`<button class="btn" onclick="mbTruong('${l.k}')">Trường trộn</button><button class="btn" onclick="mbGoiY('${l.k}')">File mẫu gợi ý</button>`:''}
        ${l.k==='khnv'?`<button class="btn pri" onclick="khnvXuat()">⬇ Xuất danh sách</button>`:''}
        ${m&&m.file&&!l.sau?`<button class="btn" onclick="mbThu('${l.k}')">Thử trộn</button>`:''}
        ${m&&m.ls.length>1?`<button class="btn" onclick="mbLs('${l.k}')">Lịch sử (${m.ls.length})</button>`:''}</div></div>`}).join('')}</div>`).join('')}`;
}
async function mbTaiLen(k,f,src){
  if(!f)return;const l=mbLoai(k);
  if(!/\.docx$/i.test(f.name)){toast('Cần file .docx – mở file trong Word và Lưu thành (.docx)');return}
  let ts=[];try{ts=await quetTruong(f)}catch(e){toast('Không đọc được file Word này: '+(e&&e.message||e));return}
  const biet=new Set([...l.tr.map(t=>t[0]),...(l.loop?[ '#'+l.loop[0],'/'+l.loop[0],...l.loop[1].map(t=>t[0])]:[])]);
  const dung=ts.filter(t=>biet.has(t)),la=ts.filter(t=>!biet.has(t));
  $('#dTitle').textContent='Tải lên mẫu – '+l.ten;
  $('#dBody').innerHTML=`<p>File: <b>${escH(f.name)}</b> (${Math.round(f.size/1024)} KB)${src?'<br><span style="color:var(--muted);font-size:12.5px">Nguồn: Google Drive</span>':''}</p>
    ${l.tr.length?`<p><b style="color:var(--ok)">${dung.length} trường hợp lệ</b>${dung.length?': '+dung.map(t=>`<code>{${t}}</code>`).join(' '):''}</p>
    ${la.length?`<p style="color:var(--bad)"><b>${la.length} trường lạ</b> (sẽ giữ nguyên chữ, không điền): ${la.map(t=>`<code>{${escH(t)}}</code>`).join(' ')}<br><small>Kiểm tra chính tả tên trường ở nút “Trường trộn”.</small></p>`:''}
    ${!dung.length?'<p style="color:var(--warn)">Mẫu chưa có trường trộn nào – văn bản xuất ra sẽ giống hệt file mẫu.</p>':''}`:''}
    <div class="fld"><label>Ghi chú phiên bản</label><input id="mb_gc" placeholder="vd: Cập nhật điều khoản thanh toán 2027"></div>
    ${MAU[k]&&MAU[k].file?`<p style="color:var(--muted);font-size:12.5px">Mẫu hiện tại v${MAU[k].ver} vẫn được giữ trong lịch sử.</p>`:''}`;
  $('#dSave').onclick=()=>{const m=MAU[k]||(MAU[k]={ver:0,ls:[]});m.ver++;Object.assign(m,{file:f,fname:f.name,ngay:T0,ng:CUR.ten,drive:src||null});
    m.ls.unshift({ver:m.ver,fname:f.name,ngay:T0,ng:CUR.ten,gc:$('#mb_gc').value.trim()||(src?'Lấy từ Google Drive':''),file:f});ghiNK('Cập nhật mẫu biểu',`${l.ten}: ${f.name} (v${m.ver})`);closeDrawer();draw();toast(`Đã cập nhật mẫu ${l.ten} v${m.ver}`)};
  openDrawer();
}
function mbTaiMau(k){const m=MAU[k];luuFile(m.fname,m.file)}
function mbTruong(k){
  const l=mbLoai(k);$('#dTitle').textContent='Trường trộn – '+l.ten;
  const dong=([t,n,v])=>`<tr><td><code class="cp" onclick="copyText('{${t}}')" title="Bấm để sao chép">{${t}}</code></td><td>${escH(n)}${v?`<br><small style="color:var(--muted)">vd: ${escH(v)}</small>`:''}</td></tr>`;
  $('#dBody').innerHTML=`<p style="color:var(--muted);font-size:12.5px">Bấm vào tên trường để sao chép rồi dán vào file Word.</p>
    <table class="trt"><tbody>${l.tr.map(dong).join('')}</tbody></table>
    ${l.loop?`<h4 style="margin:16px 0 6px">Bảng lặp theo dòng: <code>{#${l.loop[0]}}</code> … <code>{/${l.loop[0]}}</code></h4>
      <p style="color:var(--muted);font-size:12.5px;margin:0 0 6px">Đặt <code>{#${l.loop[0]}}</code> ở đầu ô đầu tiên và <code>{/${l.loop[0]}}</code> ở cuối ô cuối của 1 dòng trong bảng; dòng đó lặp lại cho mỗi dòng dữ liệu (mặt hàng, khách hàng…). Các trường dùng trong dòng:</p>
      <table class="trt"><tbody>${l.loop[1].map(([t,n])=>dong([t,n,''])).join('')}</tbody></table>`:''}`;
  $('#dSave').onclick=closeDrawer;openDrawer();
}
function mbLs(k){
  const m=MAU[k],l=mbLoai(k);$('#dTitle').textContent='Lịch sử mẫu – '+l.ten;
  $('#dBody').innerHTML=m.ls.map((v,i)=>`<div class="card" style="margin-bottom:8px;padding:10px 12px"><b>v${v.ver}</b> ${i?'':'<span class="badge b-ok">Đang dùng</span>'} · ${dmy(v.ngay)} · ${escH(v.ng)}<br>
    <span style="color:var(--muted);font-size:12.5px">${escH(v.fname)}${v.gc?' – '+escH(v.gc):''}</span>
    <div style="margin-top:6px;display:flex;gap:6px"><button class="btn" style="padding:3px 10px" onclick="luuFile(MAU['${k}'].ls[${i}].fname,MAU['${k}'].ls[${i}].file)">Tải</button>
    ${i&&laAdmin()?`<button class="btn" style="padding:3px 10px" onclick="mbKhoiPhuc('${k}',${i})">Dùng lại bản này</button>`:''}</div></div>`).join('');
  $('#dSave').onclick=closeDrawer;openDrawer();
}
function mbKhoiPhuc(k,i){const m=MAU[k],v=m.ls[i];m.ver++;Object.assign(m,{file:v.file,fname:v.fname,ngay:T0,ng:CUR.ten});m.ls.unshift({...v,ver:m.ver,ngay:T0,ng:CUR.ten,gc:'Dùng lại v'+v.ver});
  ghiNK('Khôi phục mẫu biểu',`${mbLoai(k).ten}: v${v.ver} → v${m.ver}`);closeDrawer();draw();toast('Đã dùng lại mẫu v'+v.ver)}
function mbThu(k){const o=mbMauBan(k);if(!o){toast('Chưa có văn bản mẫu để thử');return}mbXuat(k,o,'THU-'+o.so)}

// tạo file .docx gợi ý: tiêu đề + mọi trường dạng "Nhãn: {truong}" + bảng lặp
async function mbGoiY(k){
  const l=mbLoai(k);await napJSZip();
  const p=(t,o={})=>`<w:p>${o.c?'<w:pPr><w:jc w:val="center"/></w:pPr>':''}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${o.b?'<w:b/>':''}<w:sz w:val="${o.s||26}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r></w:p>`;
  const o=(t,b)=>`<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${p(t,{b,s:22})}</w:tc>`;
  let body=p(COMPANY.ten,{b:1})+p(l.ten.toUpperCase(),{b:1,c:1,s:32})+p('(File mẫu gợi ý – sửa nội dung, giữ các trường trong ngoặc nhọn ở chỗ cần điền)',{c:1,s:20})+p('');
  body+=l.tr.map(([t,n])=>p(`${n}: {${t}}`)).join('');
  if(l.loop){const [lk,cs]=l.loop,b='<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(s=>`<w:${s} w:val="single" w:sz="4" w:color="555555"/>`).join('')+'</w:tblBorders>';
    body+=p('')+p('Bảng (dòng thứ 2 lặp lại cho mỗi dòng dữ liệu):',{b:1})+`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>${b}</w:tblPr>`
      +`<w:tr>${cs.map(([,n])=>o(n,1)).join('')}</w:tr><w:tr>${cs.map(([t],i)=>o(`${i?'':'{#'+lk+'}'}{${t}}${i===cs.length-1?'{/'+lk+'}':''}`)).join('')}</w:tr></w:tbl>`}
  const doc=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="851" w:bottom="1134" w:left="1418" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const z=new JSZip();
  z.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml',doc);
  await luuFile(tenFile('Mau goi y - '+l.ten)+'.docx',await z.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));
  toast('Đã tải file mẫu gợi ý – sửa trong Word rồi tải lên lại');
}

/* ---------- lấy mẫu từ link Google Drive (qua kết nối Google Drive của người dùng trên claude.ai) ---------- */
const DOCX_MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
function driveId(link){link=String(link||'').trim();const m=link.match(/\/d\/([\w-]{15,})/)||link.match(/[?&]id=([\w-]{15,})/)||link.match(/^([\w-]{20,})$/);return m&&m[1]}
// kết quả công cụ có thể là JSON hoặc chữ: tìm trường theo tên / chuỗi base64 dài nhất
function moGoi(r){let p=r&&(r.payload??r);if(typeof p==='string'){try{p=JSON.parse(p)}catch(e){}}
  if(p&&Array.isArray(p.content)){const t=p.content.filter(c=>c&&c.type==='text').map(c=>c.text).join('');let j=t;try{j=JSON.parse(t)}catch(e){}return {chu:j,goc:p}}return p}
// nội dung file trong kết quả tải: base64 (blob) hoặc chữ (text) của phần resource; không có thì lấy chuỗi base64 dài nhất
function layTep(o){let tep=null;const di=v=>{if(tep||!v||typeof v!=='object')return;if(v.resource&&typeof v.resource==='object'){const r=v.resource;if(typeof r.blob==='string'&&r.blob){tep={b64:r.blob};return}if(typeof r.text==='string'){tep={text:r.text};return}}
  if(typeof v.blob==='string'&&v.blob.length>64){tep={b64:v.blob};return}Object.values(v).forEach(di)};di(o);if(tep)return tep;const b=timB64(o);return b?{b64:b}:null}
function timKhoa(o,keys){if(!o||typeof o!=='object')return;for(const k of keys)if(typeof o[k]==='string'&&o[k])return o[k];for(const v of Object.values(o)){const x=timKhoa(v,keys);if(x)return x}}
function timB64(o){let best='';const di=v=>{if(typeof v==='string'){const s=v.replace(/\s/g,'');if(s.length>best.length&&s.length>64&&/^[A-Za-z0-9+/_-]+=*$/.test(s))best=s}else if(v&&typeof v==='object')Object.values(v).forEach(di)};di(o);return best}
const b64Blob=(b,type)=>{b=b.replace(/-/g,'+').replace(/_/g,'/');const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Blob([u],{type})};
async function layDrive(link){
  const id=driveId(link);if(!id)throw new Error('Link Google Drive chưa đúng – cần link dạng drive.google.com/…/d/<mã file>/…');
  const mcp=!window.claude?null:await Promise.race([claude.use('mcp'),new Promise(r=>setTimeout(()=>r(null),6000))]).catch(()=>null);
  if(!mcp)throw new Error('Trang này chưa dùng được Google Drive – mở ADC eWork trong claude.ai và kết nối Google Drive');
  let ten='Mau tu Drive.docx',mime='';
  try{const md=moGoi(await mcp.callTool('Google Drive','get_file_metadata',{fileId:id,excludeContentSnippets:true}));ten=timKhoa(md,['title','name'])||ten;mime=timKhoa(md,['mimeType','mime_type'])||''}catch(e){if(e&&/auth|denied|not_granted|permission/i.test(e.code+' '+e.message))throw e}
  if(mime==='application/vnd.google-apps.spreadsheet'||/spreadsheetml|ms-excel|text\/csv/.test(mime)||/\/spreadsheets\//.test(link)){const e=new Error('Link này là bảng tính (Google Sheet/Excel). Mẫu biểu cần file Word .docx hoặc Google Docs. Danh sách khách hàng thì dán link Sheet vào thẻ “Danh sách khách hàng – nhân viên” (nhóm Khách hàng).');e.code='la_sheet';throw e}
  const google=mime.startsWith('application/vnd.google-apps');
  if(mime&&!google&&mime!==DOCX_MIME)throw new Error(`File trên Drive là ${mime.split('/').pop()}, cần file Word .docx hoặc Google Docs`);
  const dl=moGoi(await mcp.callTool('Google Drive','download_file_content',google?{fileId:id,exportMimeType:DOCX_MIME}:{fileId:id}));
  const t=layTep(dl),b=t&&t.b64;if(!b)throw new Error('Không đọc được nội dung file từ Drive');
  if(!/\.docx$/i.test(ten))ten=ten.replace(/\.(doc|gdoc)$/i,'')+'.docx';
  return {file:new File([b64Blob(b,DOCX_MIME)],ten,{type:DOCX_MIME}),src:{link:String(link).trim(),id}};
}
/* ---------- Khách hàng: lấy danh sách từ Google Sheet ---------- */
let KH_NGUON={link:KH_SHEET,ngay:'2026-12-15',ng:'(dữ liệu ban đầu)',so:KH_DS.length};
function docCsv(t){const R=[];let r=[],c='',q=false;t=t.replace(/^\uFEFF/,'');
  for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}
    else if(ch==='"')q=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;r.push(c);R.push(r);r=[];c=''}else c+=ch}
  if(c||r.length){r.push(c);R.push(r)}return R}
function khTuCsv(t){
  const R=docCsv(t),bo=s=>String(s||'').normalize('NFC').toLowerCase().trim(),h=R.findIndex(r=>r.some(x=>/tên khách hàng/.test(bo(x))));
  if(h<0)throw new Error('Không thấy cột “TÊN KHÁCH HÀNG” trong sheet');
  const H=R[h].map(bo),ci=re=>H.findIndex(x=>re.test(x)),cT=ci(/tên khách hàng/),cN=ci(/nhân viên/),cK=ci(/kênh/);
  if(cN<0)throw new Error('Không thấy cột “Nhân viên BH” trong sheet');
  return R.slice(h+1).map(r=>({ten:String(r[cT]||'').replace(/\s+/g,' ').trim(),nv:String(r[cN]||'').replace(/\s+/g,' ').trim(),kenh:cK<0?'':String(r[cK]||'').trim()}))
    .filter(x=>x.ten&&!/^tổng cộng$/i.test(x.ten));
}
// đọc một Google Sheet (tab đầu) thành CSV qua Google Drive của người dùng
async function sheetCsv(link){
  const id=driveId(link);if(!id)throw new Error('Link Google Sheet chưa đúng – cần link dạng docs.google.com/spreadsheets/d/<mã>/…');
  const mcp=!window.claude?null:await Promise.race([claude.use('mcp'),new Promise(r=>setTimeout(()=>r(null),6000))]).catch(()=>null);
  if(!mcp)throw new Error('Trang này chưa dùng được Google Drive – mở ADC eWork trong claude.ai, kết nối Google Drive và cho phép trang dùng Google Drive khi được hỏi');
  let ten='';try{const md=moGoi(await mcp.callTool('Google Drive','get_file_metadata',{fileId:id,excludeContentSnippets:true}));ten=timKhoa(md,['title','name'])||'';const mime=timKhoa(md,['mimeType'])||'';
    if(mime&&mime!=='application/vnd.google-apps.spreadsheet'&&mime!=='text/csv')throw Object.assign(new Error('Link này không phải Google Sheet ('+mime.split('/').pop()+'). Nếu là file Excel, hãy mở bằng Google Sheets (Tệp › Lưu dưới dạng Google Trang tính) rồi dán link mới.'),{code:'sai_loai'})}
  catch(e){if(e&&(e.code==='sai_loai'||/auth|denied|not_granted|permission/i.test(e.code+' '+e.message)))throw e}
  const t=layTep(moGoi(await mcp.callTool('Google Drive','download_file_content',{fileId:id,exportMimeType:'text/csv'})));
  if(!t)throw new Error('Không đọc được nội dung sheet từ Drive');
  return {ten,csv:t.text??new TextDecoder('utf-8').decode(Uint8Array.from(atob(t.b64.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))};
}
async function khSheetNap(link){
  const {ten,csv}=await sheetCsv(link);
  const ds=khTuCsv(csv);if(!ds.length)throw new Error('Sheet chưa có khách hàng nào');
  KH_DS.length=0;KH_DS.push(...ds);KH_NGUON={link:String(link).trim(),ten,ngay:T0,ng:CUR.ten,so:ds.length};
  ghiNK('Cập nhật danh sách khách hàng',`${ten||'Google Sheet'}: ${ds.length} khách hàng`);return ds.length;
}
/* ---------- danh mục sản phẩm lấy từ Google Sheet TSKT ---------- */
let SP_NGUON={link:SP_SHEET,ten:'TSKT APP 2027',ngay:'2026-12-15',ng:'(dữ liệu ban đầu)',so:SP.filter(s=>!s.mau).length};
async function spSheetNap(link){
  const {ten,csv}=await sheetCsv(link);
  const ds=spTuBang(docCsv(csv));if(!ds.length)throw new Error('Sheet chưa có sản phẩm nào');
  SP.length=0;SP.push(...ds,...SP_MAY_MAU);
  SP.forEach(s=>{const c=SPX[s.ma];SPX[s.ma]={nhom:s.nhom||'Hóa chất – test',ton:c?c.ton:null,tt:s.tt||'Đang kinh doanh'}});
  hsDung();SP_NGUON={link:String(link).trim(),ten,ngay:T0,ng:CUR.ten,so:ds.length};
  ghiNK('Cập nhật danh mục sản phẩm',`${ten||'Google Sheet'}: ${ds.length} sản phẩm`);return ds.length;
}
function spSheet(){
  $('#dTitle').textContent='Danh mục sản phẩm – lấy từ Google Sheet';
  $('#dBody').innerHTML=`<div class="fld"><label>Link Google Sheet thông số kỹ thuật</label><input id="sp_link" value="${escH(SP_NGUON.link)}" placeholder="https://docs.google.com/spreadsheets/d/…"></div>
    <p style="color:var(--muted);font-size:12.5px;line-height:1.5">App đọc tab đầu tiên. Cần các cột <b>TÊN TRANG THIẾT BỊ Y TẾ</b>, <b>MODEL HOẶC KÝ MÃ HIỆU</b>; các cột khác (phân loại, số lưu hành, quy cách, ĐVT, cấu hình kỹ thuật, GIÁ BÁN (VAT) / TƯ VẤN / KÊ KHAI, link giấy tờ, <b>MÃ SP</b>, <b>NHÓM SP</b>, <b>TRẠNG THÁI KD</b>) được nhận theo tên tiêu đề.
    Giá báo giá lấy từ cột GIÁ BÁN (VAT). Sửa sheet xong thì bấm <b>↻ Lấy lại từ Sheet</b>.</p><p id="sp_msg" style="font-size:12.5px"></p>`;
  $('#dSave').textContent='Lấy danh mục';
  $('#dSave').onclick=async()=>{const m=$('#sp_msg'),btn=$('#dSave');btn.disabled=true;m.style.color='var(--muted)';m.textContent='Đang đọc Google Sheet…';
    try{const n=await spSheetNap($('#sp_link').value);closeDrawer();draw();toast(`Đã cập nhật ${n} sản phẩm từ Google Sheet`)}
    catch(e){btn.disabled=false;m.style.color='var(--bad)';m.textContent=(e&&e.code==='server_not_connected'?'Chưa kết nối Google Drive với Claude – vào Cài đặt › Kết nối để thêm Google Drive.':'')||(e&&e.message)||String(e)}};
  openDrawer();
}
async function spDongBo(){toast('Đang lấy lại danh mục từ Google Sheet…');
  try{const n=await spSheetNap(SP_NGUON.link);draw();toast(`Đã cập nhật ${n} sản phẩm từ Google Sheet`)}catch(e){toast('Chưa lấy được: '+((e&&e.message)||e))}}
function khSheet(){
  $('#dTitle').textContent='Danh sách khách hàng – lấy từ Google Sheet';
  $('#dBody').innerHTML=`<div class="fld"><label>Link Google Sheet danh sách khách hàng</label><input id="kh_link" value="${escH(KH_NGUON.link)}" placeholder="https://docs.google.com/spreadsheets/d/…"></div>
    <p style="color:var(--muted);font-size:12.5px;line-height:1.5">Sheet cần có dòng tiêu đề với cột <b>TÊN KHÁCH HÀNG</b> và <b>Nhân viên BH</b> (cột <b>KÊNH BÁN HÀNG</b> nếu có). Dòng TỔNG CỘNG được bỏ qua.
    App đọc sheet bằng tài khoản Google Drive bạn đã kết nối với Claude – sheet không cần chia sẻ công khai. Sửa sheet xong thì bấm <b>↻ Lấy lại từ Sheet</b>.</p><p id="kh_msg" style="font-size:12.5px"></p>`;
  $('#dSave').textContent='Lấy danh sách';
  $('#dSave').onclick=async()=>{const m=$('#kh_msg'),btn=$('#dSave');btn.disabled=true;m.style.color='var(--muted)';m.textContent='Đang đọc Google Sheet…';
    try{const n=await khSheetNap($('#kh_link').value);closeDrawer();draw();toast(`Đã cập nhật ${n} khách hàng từ Google Sheet`)}
    catch(e){btn.disabled=false;m.style.color='var(--bad)';m.textContent=(e&&e.code==='server_not_connected'?'Chưa kết nối Google Drive với Claude – vào Cài đặt › Kết nối để thêm Google Drive.':'')||(e&&e.message)||String(e)}};
  openDrawer();
}
async function khDongBo(){toast('Đang lấy lại danh sách từ Google Sheet…');
  try{const n=await khSheetNap(KH_NGUON.link);draw();toast(`Đã cập nhật ${n} khách hàng từ Google Sheet`)}catch(e){toast('Chưa lấy được: '+((e&&e.message)||e))}}
/* ---------- doanh số bán hàng lấy từ Google Sheet BÁN HÀNG (gắn vào module Khách hàng) ---------- */
async function bhSheetNap(link){
  const {ten,csv}=await sheetCsv(link);
  const d=bhTuBang(docCsv(csv));if(!d.dong)throw new Error('Sheet chưa có dòng bán hàng nào');
  BH_DATA=d;BH_BAN=bhBan(d);window.BH_DATA=BH_DATA;window.BH_BAN=BH_BAN;
  BH_NGUON={link:String(link).trim(),ten,ngay:T0,ng:CUR.ten,dong:d.dong};
  ghiNK('Cập nhật doanh số bán hàng',`${ten||'Google Sheet'}: ${d.dong} dòng, ${d.k.length} khách hàng`);return d;
}
function bhSheet(){
  $('#dTitle').textContent='Doanh số bán hàng – lấy từ Google Sheet';
  $('#dBody').innerHTML=`<div class="fld"><label>Link Google Sheet bán hàng</label><input id="bh_link" value="${escH(BH_NGUON.link)}" placeholder="https://docs.google.com/spreadsheets/d/…"></div>
    <p style="color:var(--muted);font-size:12.5px;line-height:1.5">App đọc tab đầu tiên. Cần các cột <b>Tên khách hàng</b>, <b>Mã hàng</b>, <b>Thành tiền</b>; thêm <b>Tháng</b>, <b>Năm</b> (hoặc <b>Ngày chứng từ</b>), <b>Hãng SX</b>, <b>Tên hàng</b>, <b>ĐVT</b>, <b>Số lượng bán</b>, <b>Nhân viên</b>. Số trong ngoặc ( ) là hàng trả lại.
    Doanh số được gắn vào từng khách hàng (module Khách hàng – mục 2.1 và III).</p><p id="bh_msg" style="font-size:12.5px"></p>`;
  $('#dSave').textContent='Lấy doanh số';
  $('#dSave').onclick=async()=>{const m=$('#bh_msg'),btn=$('#dSave');btn.disabled=true;m.style.color='var(--muted)';m.textContent='Đang đọc Google Sheet (file lớn, có thể mất vài chục giây)…';
    try{const d=await bhSheetNap($('#bh_link').value);closeDrawer();draw();toast(`Đã cập nhật ${d.dong} dòng bán hàng của ${d.k.length} khách hàng`)}
    catch(e){btn.disabled=false;m.style.color='var(--bad)';m.textContent=(e&&e.code==='server_not_connected'?'Chưa kết nối Google Drive với Claude – vào Cài đặt › Kết nối để thêm Google Drive.':'')||(e&&e.message)||String(e)}};
  openDrawer();
}
async function bhDongBo(){toast('Đang lấy lại doanh số từ Google Sheet…');
  try{const d=await bhSheetNap(BH_NGUON.link);draw();toast(`Đã cập nhật ${d.dong} dòng bán hàng của ${d.k.length} khách hàng`)}catch(e){toast('Chưa lấy được: '+((e&&e.message)||e))}}
function mbDrive(k){if(k==='khnv')return khSheet();
  const l=mbLoai(k),cu=(MAU[k]&&MAU[k].drive)||(MB_LINK[k]&&{link:MB_LINK[k]});$('#dTitle').textContent='Lấy mẫu từ Google Drive – '+l.ten;
  $('#dBody').innerHTML=`<div class="fld"><label>Link file trên Google Drive</label><input id="mb_link" placeholder="https://docs.google.com/document/d/…  hoặc  https://drive.google.com/file/d/…" value="${cu?escH(cu.link):''}"></div>
    <p style="color:var(--muted);font-size:12.5px;line-height:1.5">Dùng được file Word (.docx) hoặc Google Docs. App đọc file bằng tài khoản Google Drive bạn đã kết nối với Claude – file không cần chia sẻ công khai.
    Sau này sửa mẫu trên Drive thì bấm <b>↻ Đồng bộ Drive</b> để lấy bản mới.</p><p id="mb_dmsg" style="font-size:12.5px"></p>`;
  $('#dSave').textContent='Lấy file';
  $('#dSave').onclick=async()=>{const msg=$('#mb_dmsg'),btn=$('#dSave');btn.disabled=true;msg.style.color='var(--muted)';msg.textContent='Đang lấy file từ Google Drive…';
    try{const {file,src}=await layDrive($('#mb_link').value);$('#dSave').textContent='Lưu';btn.disabled=false;mbTaiLen(k,file,src)}
    catch(e){btn.disabled=false;msg.style.color='var(--bad)';msg.textContent=(e&&e.code==='server_not_connected'?'Chưa kết nối Google Drive với Claude – vào Cài đặt › Kết nối để thêm Google Drive.':'')||(e&&e.message)||String(e)}};
  openDrawer();
}
async function mbDongBo(k){const m=MAU[k];toast('Đang lấy bản mới từ Google Drive…');
  try{const {file,src}=await layDrive(m.drive.link);mbTaiLen(k,file,src)}catch(e){toast('Chưa đồng bộ được: '+((e&&e.message)||e))}}
