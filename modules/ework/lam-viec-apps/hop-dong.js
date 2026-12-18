/* ========== Module HỢP ĐỒNG – 4 loại: nguyên tắc · mua bán · đặt máy · tặng máy ==========
   Nhân viên dán / gửi ảnh thông tin khách → AI lọc ra các ô Bên B → app tự làm hợp đồng theo mẫu của loại đó.
   AI: capability "sample" của trang claude.ai (Claude đọc chữ và ảnh). Không có AI thì dùng bộ tách theo nhãn
   giống app Hợp đồng (hop-dong/public/static/app.js). Dùng chung escH, noD, dmy, vnd, docSo, SP, COMPANY… của bao-gia.js.
   Nội dung điều khoản là MẪU TẠM – thay bằng mẫu Word của công ty khi có. */
const LOAI_HD=[
  {k:'nt',ten:'HĐ nguyên tắc',full:'HỢP ĐỒNG NGUYÊN TẮC',hau:'-HĐNT/PBH',
   moTa:'Khung mua bán dài hạn: không ghi hàng hóa, mỗi lần mua theo đơn hàng / báo giá. Hiệu lực 1 năm, tự gia hạn.'},
  {k:'mb',ten:'HĐ mua bán',full:'HỢP ĐỒNG MUA BÁN',hau:'-HĐMB/PBH',
   moTa:'Mua bán từng lô hàng: danh mục hàng, đơn giá, VAT, giao hàng, thanh toán, bảo hành.'},
  {k:'dm',ten:'HĐ đặt máy',full:'HỢP ĐỒNG ĐẶT MÁY',hau:'-HĐĐM/PBH',
   moTa:'Công ty đặt máy tại khách (vẫn thuộc sở hữu công ty), khách cam kết mua hóa chất – vật tư chạy máy trong thời hạn đặt máy.'},
  {k:'tm',ten:'HĐ tặng máy',full:'HỢP ĐỒNG TẶNG CHO TÀI SẢN',hau:'-HĐTM/PBH',
   moTa:'Công ty tặng máy cho khách: quyền sở hữu chuyển sang khách khi bàn giao.'}
];
const ST_HD={nt:['Hiệu lực','Đã chấm dứt'],mb:['Đang thực hiện','Đã giao hàng','Đã thanh lý','Hủy'],dm:['Chờ bàn giao','Đang đặt máy','Đã thu hồi'],tm:['Chờ bàn giao','Đã bàn giao','Hủy']};
// Bên A: thông tin công ty – điền đúng khi có mẫu
const BEN_A={ten:COMPANY.ten,dia_chi:'286 Giải Phóng, Phường Phương Liệt, Thành phố Hà Nội',mst:'0104670584',dai_dien:'Ông Lê Thanh Tùng',chuc_vu:'Giám đốc',dien_thoai:'024 6686823',tk:'11124347555080 tại Ngân hàng Techcombank – CN Đông Đô'};
const O_B=[['ten','Tên Bên B',1],['dia_chi','Địa chỉ Bên B',1],['mst','MST Bên B',1],['dai_dien','Đại diện Bên B (kèm Ông/Bà)',1],['chuc_vu','Chức vụ',1],['email','Email Bên B',0],['dien_thoai','Điện thoại Bên B',0]];
const MAY=()=>SP.filter(s=>/^máy/i.test(s.ten)),HC=()=>SP.filter(s=>!/^máy/i.test(s.ten));
let HDS=dlNap('ew-hd');
/* ghi báo giá / TSKT / hợp đồng khi có thay đổi: sau mỗi lần vẽ trang, định kỳ 3 giây và khi rời trang */
const DL_LUU={};let dlBao=false;
function luuDL(){[['ew-bg',BGS],['ew-ts',TSK],['ew-hd',HDS]].forEach(([k,v])=>{let j;try{j=JSON.stringify(v)}catch(e){return}if(DL_LUU[k]===j)return;
  try{localStorage.setItem(k,j);DL_LUU[k]=j;dlBao=false}catch(e){if(!dlBao){dlBao=true;typeof toast==='function'&&toast('Không lưu được dữ liệu – bộ nhớ trình duyệt đã đầy')}}})}
[['ew-bg',BGS],['ew-ts',TSK],['ew-hd',HDS]].forEach(([k,v])=>DL_LUU[k]=JSON.stringify(v));
setInterval(luuDL,3000);addEventListener('pagehide',luuDL);document.addEventListener('visibilitychange',()=>{if(document.hidden)luuDL()});
let hdV={v:'list'},hdQ='',hdD=null,hdAnh=[],hdAiBusy=false,hdLoai=0;
const loaiOf=h=>LOAI_HD.find(l=>l.k===h.loai);
const hdSoTiep=k=>{const yy=T0.slice(2,4);let n=0;HDS.forEach(h=>{const m=/^(\d{2})(\d+)/.exec(h.so);if(h.loai===k&&m&&m[1]===yy)n=Math.max(n,+m[2])});return yy+String(n+1).padStart(3,'0')};
const namSau=(iso,y)=>{const [a,m,d]=iso.split('-').map(Number);return addD(`${a+y}-${p2(m)}-${p2(d)}`,-1)};
const thangSau=(iso,t)=>{const [a,m,d]=iso.split('-').map(Number),mm=m-1+(+t||0);return addD(`${a+Math.floor(mm/12)}-${p2(mm%12+1)}-${p2(Math.min(d,28))}`,-1)};
const sumIt=a=>(a||[]).reduce((s,x)=>s+(+x.sl||0)*(+x.gia||0),0);
const tienMb=h=>{const c=sumIt(h.items),v=Math.round(c*(+h.vat||0)/100);return {c,v,t:c+v}};
function hdGiaTri(h){return h.loai==='mb'?tienMb(h).t:h.loai==='dm'?sumIt(h.cam):h.loai==='tm'?(+h.may.gt||0)*(+h.may.sl||0):0}
function hdNoiDung(h){const s=h.may&&spOf(h.may.ma);
  return h.loai==='nt'?'Mua bán theo đơn hàng':h.loai==='mb'?h.items.map(x=>spOf(x.ma).ten).join(', '):
    h.loai==='dm'?`${s.ten} ${s.model} · ${h.thang} tháng`:`${h.may.sl} × ${s.ten} ${s.model}`}
function hdHan(h){return h.loai==='nt'?namSau(h.ngay,1):h.loai==='dm'?thangSau(h.ngay,h.thang):h.loai==='mb'?addD(h.ngay,(+h.gh||0)+(+h.tt||0)):addD(h.ngay,+h.bg||0)}
const HAN_NHAN={nt:'Hiệu lực đến',mb:'Hạn thanh toán (dự kiến)',dm:'Hết hạn đặt máy',tm:'Hạn bàn giao'};
const GT_NHAN={nt:'',mb:'Giá trị (gồm VAT)',dm:'Cam kết hóa chất / tháng',tm:'Giá trị tài sản tặng'};
const stCls=st=>/Hủy|thu hồi|chấm dứt/.test(st)?'b-bad':/Chờ|Đang thực/.test(st)?'b-warn':'b-ok';

const hdXemDuoc=h=>ewDuocXem('hop-dong',h&&h.b&&h.b.ten,[h&&h.nv]);
function pgHopDong(sub){
  hdLoai=Math.min(+sub||0,LOAI_HD.length-1);const L=LOAI_HD[hdLoai];
  if(hdV.v==='view'&&HDS[hdV.i]&&!hdXemDuoc(HDS[hdV.i]))hdV={v:'list'};
  if(hdV.v==='edit')return hdEditor();
  if(hdV.v==='view'&&HDS[hdV.i])return hdView(hdV.i);
  const ds=HDS.filter(h=>h.loai===L.k&&hdXemDuoc(h)),th=T0.slice(0,7),gt=ds.reduce((s,h)=>s+hdGiaTri(h),0);
  const k3={nt:['Tự gia hạn trong 30 ngày',ds.filter(h=>{const x=hdHan(h);return x>=T0&&x<=addD(T0,30)}).length],
    mb:['Tổng giá trị (gồm VAT)',vnd(gt)],dm:['Máy đang đặt',ds.filter(h=>h.st==='Đang đặt máy').reduce((s,h)=>s+(+h.may.sl||0),0)],
    tm:['Giá trị đã / sẽ tặng',vnd(gt)]}[L.k];
  return `<div class="ph"><h1>${L.full.charAt(0)+L.full.slice(1).toLowerCase()}</h1><span class="stamp">${ds.length} hợp đồng</span><div class="sp"></div>
    <button class="btn pri" onclick="hdNew()">${svg('ai',15)} Làm ${escH(L.ten)} bằng AI</button></div>
  <div class="kpis">
    <div class="kpi ok"><div>${L.k==='nt'?'Đang hiệu lực':'Số hợp đồng'}</div><div class="n">${ds.length}</div></div>
    <div class="kpi"><div>Làm trong tháng này</div><div class="n">${ds.filter(h=>h.ngay.startsWith(th)).length}</div></div>
    <div class="kpi warn"><div>${k3[0]}</div><div class="n" style="${String(k3[1]).length>8?'font-size:17px':''}">${k3[1]}</div></div>
    <div class="kpi bad"><div>Số hợp đồng kế tiếp</div><div class="n" style="font-size:17px">${hdSoTiep(L.k)}${L.hau}</div></div>
  </div>
  <div class="card" style="display:flex;gap:14px;align-items:center;margin-bottom:14px;background:linear-gradient(135deg,#eef1ff,#f6eefe)">
    <div class="bot" style="width:46px;height:46px;flex:none">${svg('ai',24,1.6)}</div>
    <div style="flex:1;line-height:1.55"><b>${escH(L.ten)}:</b> ${escH(L.moTa)}<br><span style="color:var(--muted)">Nhân viên chỉ cần dán tin nhắn Zalo / email hoặc gửi ảnh – PDF giấy phép kinh doanh, danh thiếp của khách;
    AI lọc ra tên, địa chỉ, MST, người đại diện… và app tự làm hợp đồng.</span></div>
    <button class="btn pri" onclick="hdNew()">Bắt đầu</button></div>
  <div class="toolbar"><label class="inp" style="min-width:min(420px,100%)">${svg('search',15)}<input placeholder="Tìm số hợp đồng, tên khách, MST…" value="${escH(hdQ)}" oninput="hdQ=this.value;$('#hdTb').innerHTML=hdRows()"></label></div>
  <div class="tbl-wrap"><table><thead><tr><th>Số hợp đồng</th><th>Ngày ký</th><th>Bên B (khách hàng)</th><th>${L.k==='nt'?'MST':'Nội dung'}</th>${GT_NHAN[L.k]?`<th style="text-align:right">${GT_NHAN[L.k]} (đ)</th>`:'<th>Đại diện</th>'}<th>${HAN_NHAN[L.k]}</th><th>NV làm</th><th>Trạng thái</th></tr></thead>
  <tbody id="hdTb">${hdRows()}</tbody></table></div>`;
}
function hdRows(){
  const q=noD(hdQ),L=LOAI_HD[hdLoai];
  return HDS.map((h,i)=>({h,i})).filter(({h})=>h.loai===L.k&&hdXemDuoc(h)&&(!q||noD([h.so,h.b.ten,h.b.mst,h.b.dai_dien].join(' ')).includes(q))).sort((a,b)=>b.h.ngay.localeCompare(a.h.ngay))
    .map(({h,i})=>`<tr style="cursor:pointer" onclick="hdV={v:'view',i:${i}};draw();scrollTo(0,0)"><td><a>${escH(h.so)}</a></td><td>${dmy(h.ngay)}</td><td><b style="font-weight:600">${escH(h.b.ten)}</b></td>
      <td>${L.k==='nt'?escH(h.b.mst):`<span style="display:inline-block;max-width:260px;white-space:normal">${escH(hdNoiDung(h))}</span>`}</td>
      ${GT_NHAN[L.k]?`<td class="num">${vnd(hdGiaTri(h))}</td>`:`<td>${escH(h.b.dai_dien)}</td>`}
      <td>${dmy(hdHan(h))}${L.k==='nt'?' <span style="color:var(--muted)">(tự gia hạn)</span>':''}</td><td>${escH(h.nv)}</td><td><span class="badge ${stCls(h.st)}">${escH(h.st)}</span></td></tr>`).join('')
    ||'<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:30px">Không có hợp đồng phù hợp</td></tr>';
}
function hdNew(){
  const L=LOAI_HD[hdLoai],m=MAY()[0]||{};
  hdD={loai:L.k,so:hdSoTiep(L.k),ngay:T0,dan:'',b:Object.fromEntries(O_B.map(([k])=>[k,'']))};
  if(L.k==='mb')Object.assign(hdD,{items:[{ma:'',sl:1,gia:0}],vat:5,gh:7,tt:30});
  if(L.k==='dm')Object.assign(hdD,{may:{ma:m.ma||'',serial:'',sl:1},thang:36,dmTt:30,cam:[{ma:'',sl:1,gia:0}]});
  if(L.k==='tm')Object.assign(hdD,{may:{ma:m.ma||'',serial:'',sl:1,gt:m.gia||0},md:'Phục vụ công tác khám, chữa bệnh tại đơn vị',bg:15});
  hdAnh=[];hdV={v:'edit'};draw();scrollTo(0,0);
}

/* ---------- Form làm hợp đồng ---------- */
function hdEditor(){
  const d=hdD,L=LOAI_HD.find(l=>l.k===d.loai);
  return `<div class="ph"><button class="btn" onclick="hdV={v:'list'};draw()">‹ Danh sách</button><h1>Làm ${escH(L.ten.replace('HĐ','hợp đồng'))}</h1><div class="sp"></div>
    <button class="btn" onclick="hdV={v:'list'};draw()">Hủy</button><button class="btn pri" onclick="hdTao()">Tạo hợp đồng</button></div>
  <div class="ed">
   <div class="card"><h3 style="margin-bottom:12px;font-size:16px">1. Thông tin khách gửi (AI lọc)</h3>
    <div class="fg" style="grid-template-columns:1fr"><div><label><b style="color:var(--text)">Dán đoạn thông tin khách gửi</b></label>
      <textarea id="hdDan" rows="5" placeholder="Ví dụ: Tên công ty, địa chỉ, MST, người đại diện, chức vụ… (có thể lộn xộn, AI sẽ tự sắp xếp)" oninput="hdD.dan=this.value">${escH(d.dan)}</textarea></div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
      <label class="btn" style="cursor:pointer">📎 Ảnh / PDF khách gửi<input type="file" accept="image/*,application/pdf" multiple hidden onchange="hdFile(this.files)"></label>
      <button class="btn pri" id="hdAiBtn" onclick="hdAi()">${svg('ai',15)} AI lọc thông tin</button>
      <span id="hdAnhL" style="color:var(--muted)">${hdAnhTxt()}</span></div>
    <p id="hdAiMsg" style="margin:10px 0 0;color:var(--muted)"></p></div>
   <div class="card"><h3 style="margin-bottom:12px;font-size:16px">2. Hợp đồng & Bên B (khách hàng)</h3>
    <div class="fg fg2">
      <div><label>Số hợp đồng (vd 26189) <b style="color:var(--bad)">*</b></label><input id="hd_so" value="${escH(d.so)}" oninput="hdD.so=this.value;$('#hdSoFull').textContent=this.value+'${L.hau}'"><small style="color:var(--muted)">Số đầy đủ: <span id="hdSoFull">${escH(d.so)}${L.hau}</span></small></div>
      <div><label>Ngày ký</label><input type="date" value="${d.ngay}" onchange="hdD.ngay=this.value"></div>
      ${O_B.map(([k,l,r])=>`<div><label>${l}${r?' <b style="color:var(--bad)">*</b>':''}</label><input id="hd_${k}" value="${escH(d.b[k])}" oninput="hdD.b.${k}=this.value;this.classList.remove('miss')"></div>`).join('')}
    </div>
    <p style="color:var(--muted);margin:12px 0 0">Bên B được lưu vào danh sách khách hàng.${L.k==='nt'?' Hợp đồng có hiệu lực 1 năm từ ngày ký, tự gia hạn.':''}</p></div>
   ${L.k==='mb'?hdFormMb():L.k==='dm'?hdFormDm():L.k==='tm'?hdFormTm():''}
  </div>`;
}
// bảng hàng: key = 'items' (mua bán) hoặc 'cam' (hóa chất cam kết của HĐ đặt máy)
function hdItHtml(key){
  const a=hdD[key],ds=key==='cam'?HC():SP,slN=key==='cam'?'SL / tháng':'SL',ttN=key==='cam'?'Thành tiền / tháng (đ)':'Thành tiền (đ)';
  return `<div style="overflow:auto"><table class="it"><thead><tr><th style="width:40px">STT</th><th>${key==='cam'?'Hóa chất – vật tư':'Sản phẩm'}</th><th>Hãng – nước SX</th><th>ĐVT</th><th style="width:100px">${slN}</th><th style="width:150px">Đơn giá (đ)</th><th style="width:170px;text-align:right">${ttN}</th><th style="width:40px"></th></tr></thead><tbody>${
    a.map((x,i)=>{const s=spOf(x.ma);return `<tr><td>${i+1}</td>
      <td style="min-width:240px"><select onchange="hdIt('${key}',${i},'ma',this.value)"><option value="">— Chọn —</option>${ds.map(p=>`<option value="${p.ma}" ${p.ma===x.ma?'selected':''}>${escH(p.ten)} (${escH(p.model)})</option>`).join('')}</select></td>
      <td>${escH(s.hang)}</td><td>${escH(s.dvt)}</td>
      <td><input type="number" min="0" value="${x.sl}" oninput="hdIt('${key}',${i},'sl',this.value)"></td>
      <td><input type="number" min="0" step="1000" value="${x.gia}" oninput="hdIt('${key}',${i},'gia',this.value)"></td>
      <td class="num" id="hdTT_${key}${i}">${vnd((+x.sl||0)*(+x.gia||0))}</td>
      <td><button class="btn" style="padding:4px 8px" title="Xoá dòng" onclick="hdD.${key}.splice(${i},1);hdItDraw('${key}')">×</button></td></tr>`}).join('')
  }</tbody></table></div>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-top:10px">
    <button class="btn" onclick="hdD.${key}.push({ma:'',sl:1,gia:0});hdItDraw('${key}')">+ Thêm dòng</button>
    <div class="tot" style="margin:0;display:block" id="hdTot_${key}">${hdTotHtml(key)}</div></div>`;
}
function hdTotHtml(key){
  if(key==='cam'){const t=sumIt(hdD.cam);return `<table><tr><td>Cam kết / tháng</td><td class="num">${vnd(t)}</td></tr><tr><td>Cả thời hạn (${+hdD.thang||0} tháng)</td><td class="num">${vnd(t*(+hdD.thang||0))}</td></tr></table>`}
  const t=tienMb(hdD);return `<table><tr><td>Cộng tiền hàng</td><td class="num">${vnd(t.c)}</td></tr><tr><td>Thuế VAT ${+hdD.vat||0}%</td><td class="num">${vnd(t.v)}</td></tr><tr><td>Tổng cộng</td><td class="num">${vnd(t.t)}</td></tr></table>
    <p style="text-align:right;color:var(--muted);margin:6px 0 0;max-width:420px"><i>Bằng chữ: ${docSo(t.t)}</i></p>`;
}
function hdItDraw(key){$('#hdIt_'+key).innerHTML=hdItHtml(key)}
function hdIt(key,i,k,v){const x=hdD[key][i];if(k==='ma'){x.ma=v;x.gia=spOf(v).gia;hdItDraw(key);return}x[k]=+v;$('#hdTT_'+key+i).textContent=vnd((+x.sl||0)*(+x.gia||0));$('#hdTot_'+key).innerHTML=hdTotHtml(key)}
const mayOpts=ma=>MAY().map(p=>`<option value="${p.ma}" ${p.ma===ma?'selected':''}>${escH(p.ten)} – ${escH(p.model)} (${escH(p.hang)})</option>`).join('');
function hdFormMb(){const d=hdD;return `<div class="card"><h3 style="margin-bottom:12px;font-size:16px">3. Hàng hóa, giao hàng & thanh toán</h3>
  <div id="hdIt_items">${hdItHtml('items')}</div>
  <div class="fg" style="margin-top:14px">
    <div><label>Thuế VAT (%)</label><input type="number" min="0" value="${d.vat}" oninput="hdD.vat=+this.value;$('#hdTot_items').innerHTML=hdTotHtml('items')"></div>
    <div><label>Giao hàng trong (ngày, kể từ ngày ký)</label><input type="number" min="0" value="${d.gh}" oninput="hdD.gh=+this.value"></div>
    <div><label>Thanh toán trong (ngày, kể từ khi nhận hàng)</label><input type="number" min="0" value="${d.tt}" oninput="hdD.tt=+this.value"></div>
  </div></div>`}
function hdFormDm(){const d=hdD;return `<div class="card"><h3 style="margin-bottom:12px;font-size:16px">3. Máy đặt tại khách</h3>
  <div class="fg">
    <div><label>Máy <b style="color:var(--bad)">*</b></label><select onchange="hdD.may.ma=this.value">${mayOpts(d.may.ma)}</select></div>
    <div><label>Số serial</label><input value="${escH(d.may.serial)}" placeholder="Điền khi bàn giao nếu chưa có" oninput="hdD.may.serial=this.value"></div>
    <div><label>Số lượng</label><input type="number" min="1" value="${d.may.sl}" oninput="hdD.may.sl=+this.value"></div>
    <div><label>Thời hạn đặt máy (tháng)</label><input type="number" min="1" value="${d.thang}" oninput="hdD.thang=+this.value;$('#hdTot_cam').innerHTML=hdTotHtml('cam')"></div>
    <div><label>Thanh toán hóa chất trong (ngày)</label><input type="number" min="0" value="${d.dmTt}" oninput="hdD.dmTt=+this.value"></div>
  </div></div>
  <div class="card"><h3 style="margin-bottom:4px;font-size:16px">4. Hóa chất – vật tư khách cam kết mua</h3>
  <p style="color:var(--muted);margin:0 0 10px">Số lượng dự kiến mỗi tháng để chạy máy. Không đạt cam kết, công ty được thu hồi máy.</p>
  <div id="hdIt_cam">${hdItHtml('cam')}</div></div>`}
function hdFormTm(){const d=hdD;return `<div class="card"><h3 style="margin-bottom:12px;font-size:16px">3. Máy tặng</h3>
  <div class="fg">
    <div><label>Máy <b style="color:var(--bad)">*</b></label><select onchange="hdD.may.ma=this.value;hdD.may.gt=spOf(this.value).gia;$('#hd_gt').value=hdD.may.gt">${mayOpts(d.may.ma)}</select></div>
    <div><label>Số serial</label><input value="${escH(d.may.serial)}" placeholder="Điền khi bàn giao nếu chưa có" oninput="hdD.may.serial=this.value"></div>
    <div><label>Số lượng</label><input type="number" min="1" value="${d.may.sl}" oninput="hdD.may.sl=+this.value"></div>
    <div><label>Giá trị 1 máy (đ, ghi sổ tài sản)</label><input id="hd_gt" type="number" min="0" step="1000" value="${d.may.gt}" oninput="hdD.may.gt=+this.value"></div>
    <div><label>Bàn giao trong (ngày, kể từ ngày ký)</label><input type="number" min="0" value="${d.bg}" oninput="hdD.bg=+this.value"></div>
    <div><label>Mục đích sử dụng</label><input value="${escH(d.md)}" oninput="hdD.md=this.value"></div>
  </div></div>`}

/* ---------- AI lọc thông tin khách ---------- */
const hdAnhTxt=()=>hdAnh.length?`Đã đính kèm ${hdAnh.length} ảnh/trang`:'';
async function hdFile(files){
  const msg=$('#hdAiMsg');msg.textContent='Đang đọc tệp…';
  try{for(const f of files){
    if(f.type==='application/pdf')hdAnh.push(...await pdfAnh(f));
    else if(f.type.startsWith('image/'))hdAnh.push(f);
  }msg.textContent=hdAnh.length?'Bấm “AI lọc thông tin” để AI đọc ảnh.':'';}
  catch(e){msg.textContent='Không đọc được PDF này – hãy chụp ảnh màn hình rồi gửi ảnh.'}
  $('#hdAnhL').textContent=hdAnhTxt();
}
// PDF → ảnh từng trang (tối đa 3 trang) để AI đọc
async function pdfAnh(f){
  if(!window.pdfjsLib){await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
    pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'}
  const pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise,out=[];
  for(let i=1;i<=Math.min(pdf.numPages,3);i++){const pg=await pdf.getPage(i),vp=pg.getViewport({scale:1.6}),cv=document.createElement('canvas');
    cv.width=vp.width;cv.height=vp.height;await pg.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;out.push(await new Promise(r=>cv.toBlob(r,'image/png')))}
  return out;
}
// tách theo nhãn "Mã số thuế: …" (dự phòng khi không có AI) – cùng quy tắc app Hợp đồng
function hdTach(txt){
  const KHOA=[['mst',/^(ma so thue|mst|ma so doanh nghiep|ma doanh nghiep)/],['dia_chi',/^(dia chi|tru so|dia chi tru so)/],['chuc_vu',/^chuc vu/],
    ['dai_dien',/^(nguoi dai dien|dai dien|giam doc|chu ho|chu doanh nghiep)/],['dien_thoai',/^(dien thoai|so dien thoai|sdt|so dt|dt|tel|mobile|hotline)/],
    ['email',/^(e-?mail|thu dien tu)/],['ten',/^(ten (cong ty|doanh nghiep|don vi|khach hang|giao dich|ho kinh doanh)|ben mua|ben b|ten)/]],kq={},du={};
  txt.split(/\r?\n/).forEach(dong=>{dong=dong.trim();if(!dong)return;const m=dong.match(/^([^:\t]{2,40})[:\t]\s*(.+)$/);
    if(m){const k=noD(m[1]).trim(),v=m[2].trim();if(/^ten (quoc te|viet tat|tieng anh)/.test(k))return;
      for(const [t,re] of KHOA)if(re.test(k)){if(!kq[t])kq[t]=v;if(t==='dai_dien'&&/^giam doc/.test(k)&&!kq.chuc_vu)kq.chuc_vu='Giám đốc';return}}
    const g=noD(dong);
    if(!du.email&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dong))du.email=dong;
    else if(!du.mst&&/^\d{10}(-\d{3})?$/.test(dong.replace(/\s/g,'')))du.mst=dong.replace(/\s/g,'');
    else if(!du.ten&&dong.length<120&&!/\b(minh|thong tin|nhu sau|gui|nhe)\b/.test(g)&&/^(cong ty|cty|ctcp|ho kinh doanh|hkd|chi nhanh|benh vien|phong kham|nha thuoc|tram y te|trung tam y te)/.test(g))du.ten=dong});
  for(const k in du)if(!kq[k])kq[k]=du[k];
  if(kq.mst)kq.mst=kq.mst.replace(/\s+/g,'');
  if(kq.dai_dien&&!/^(ông|bà)\s/i.test(kq.dai_dien)){const g=noD(kq.dai_dien);kq.dai_dien=(/\bthi\b/.test(g)?'Bà ':/\bvan\b/.test(g)?'Ông ':'Ông/Bà ')+kq.dai_dien}
  return kq;
}
function hdDien(kq,nguon){
  let n=0;O_B.forEach(([k])=>{const v=String(kq[k]??'').trim();if(v){hdD.b[k]=v;const el=$('#hd_'+k);if(el){el.value=v;el.classList.remove('miss');el.classList.add('ai');setTimeout(()=>el.classList.remove('ai'),1600)}n++}});
  const thieu=O_B.filter(([k,,r])=>r&&!hdD.b[k].trim()).map(([,l])=>l.replace(' Bên B','').replace(' (kèm Ông/Bà)',''));
  $('#hdAiMsg').innerHTML=n?`<b style="color:var(--ok)">${nguon} đã điền ${n} ô.</b> ${thieu.length?'Còn thiếu: '+escH(thieu.join(', '))+'. ':''}Kiểm tra lại trước khi tạo.`
    :'Không nhận ra thông tin nào. Hãy dán thêm chữ hoặc gửi ảnh rõ hơn.';
}
async function hdAi(){
  if(hdAiBusy)return;const txt=(hdD.dan||'').trim();
  if(!txt&&!hdAnh.length){$('#hdAiMsg').textContent='Hãy dán thông tin khách gửi hoặc đính kèm ảnh / PDF trước.';return}
  const btn=$('#hdAiBtn'),msg=$('#hdAiMsg');
  let sample=null;try{sample=await Promise.race([claude.use('sample'),new Promise(r=>setTimeout(()=>r(null),4000))])}catch(e){}
  if(!sample){if(hdAnh.length&&!txt){msg.textContent='Bản này chưa có AI đọc ảnh – hãy dán chữ, app sẽ tự tách theo nhãn.';return}hdDien(hdTach(txt),'Bộ tách tự động');return}
  hdAiBusy=true;btn.disabled=true;btn.textContent='AI đang lọc…';msg.textContent='AI đang đọc thông tin khách gửi…';
  try{
    let images=[];if(hdAnh.length){const lim=await sample.limits();if(lim.images)images=hdAnh.slice(0,4);else msg.textContent='AI không đọc được ảnh trên thiết bị này – chỉ lọc phần chữ.'}
    const L=LOAI_HD.find(l=>l.k===hdD.loai);
    const prompt=`Bạn là trợ lý pháp chế của công ty kinh doanh thiết bị y tế. Từ thông tin khách hàng gửi dưới đây${images.length?' và các ảnh đính kèm (giấy phép kinh doanh, danh thiếp, tin nhắn…)':''}, lọc ra thông tin BÊN B để làm ${L.full.toLowerCase()}.
Trả về DUY NHẤT một đối tượng JSON với các khóa: "ten" (tên đầy đủ pháp nhân, viết như trên giấy phép, không viết tắt), "dia_chi" (địa chỉ trụ sở đầy đủ), "mst" (mã số thuế, chỉ chữ số và dấu -), "dai_dien" (họ tên người đại diện theo pháp luật, bắt đầu bằng "Ông " hoặc "Bà " đoán theo tên đệm nếu không rõ), "chuc_vu" (chức vụ người đại diện), "email", "dien_thoai".
Không bịa: khóa nào không có thông tin thì để chuỗi rỗng. Chuẩn hóa chữ hoa đầu từ cho họ tên, giữ nguyên dấu tiếng Việt.
THÔNG TIN KHÁCH GỬI:
"""${txt||'(chỉ có ảnh đính kèm)'}"""`;
    const kq=await sample.json(prompt,{images:images.length?images:undefined,modelTier:'default'});
    hdDien(kq&&typeof kq==='object'?kq:{},'AI');
  }catch(e){
    if(e&&e.code==='not_granted'){hdDien(hdTach(txt),'Bộ tách tự động')}
    else msg.textContent=e&&e.code==='rate_limited'?'AI đang bận, thử lại sau ít phút.':'AI chưa lọc được: '+(e&&e.message||e);
  }finally{hdAiBusy=false;btn.disabled=false;btn.innerHTML=svg('ai',15)+' AI lọc thông tin'}
}
function hdTao(){
  const d=hdD,L=LOAI_HD.find(l=>l.k===d.loai);let loi=[];
  if(!/^\d{3,}$/.test(String(d.so).trim()))loi.push('Số hợp đồng (chỉ chữ số, vd 26189)');
  O_B.forEach(([k,l,r])=>{if(r&&!d.b[k].trim()){loi.push(l);const el=$('#hd_'+k);if(el)el.classList.add('miss')}});
  if(d.b.email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.b.email))loi.push('Email đúng định dạng');
  if(d.items&&!d.items.some(x=>x.ma))loi.push('Ít nhất 1 mặt hàng');
  if(d.cam&&!d.cam.some(x=>x.ma))loi.push('Ít nhất 1 hóa chất cam kết');
  if(d.may&&!d.may.ma)loi.push('Chọn máy');
  const so=String(d.so).trim()+L.hau;if(HDS.some(h=>h.so===so))loi.push(`Số ${so} đã có – đổi số khác`);
  if(loi.length){toast('Chưa đủ: '+loi.join(', '));return}
  const h=JSON.parse(JSON.stringify(d));delete h.dan;
  if(h.items)h.items=h.items.filter(x=>x.ma);if(h.cam)h.cam=h.cam.filter(x=>x.ma);
  Object.assign(h,{so,nv:ME,st:ST_HD[L.k][0]});HDS.push(h);donLuuSync('hd',h);
  if(!CUST.some(c=>noD(c[1])===noD(d.b.ten)))CUST.unshift(['KH'+String(CUST.length+1).padStart(3,'0'),d.b.ten,'—','Tư nhân',ME,d.b.dien_thoai||'—',0,'Đang giao dịch',dmy(T0)]);
  hdD=null;hdV={v:'view',i:HDS.length-1};draw();scrollTo(0,0);toast('Đã tạo hợp đồng '+so);
}

/* ---------- Văn bản hợp đồng ---------- */
function hdBangHang(a,cam){const t=sumIt(a);
  return `<table><thead><tr><th>STT</th><th>Tên hàng hóa – model</th><th>Hãng – nước SX</th><th>ĐVT</th><th>${cam?'SL / tháng':'SL'}</th><th>Đơn giá (đ)</th><th>${cam?'Thành tiền / tháng (đ)':'Thành tiền (đ)'}</th></tr></thead><tbody>${
    a.map((x,i)=>{const s=spOf(x.ma);return `<tr><td style="text-align:center">${i+1}</td><td><b>${escH(s.ten)}</b><br>Model: ${escH(s.model)}${s.slh?`<br>Số lưu hành: ${escH(s.slh)}`:''}</td><td>${escH(s.hang)}</td><td>${escH(s.dvt)}</td><td class="num">${vnd(x.sl)}</td><td class="num">${vnd(x.gia)}</td><td class="num">${vnd((+x.sl||0)*(+x.gia||0))}</td></tr>`}).join('')}</tbody>
    ${cam?`<tfoot><tr><td colspan="6" style="text-align:right">Tổng giá trị cam kết mỗi tháng</td><td class="num">${vnd(t)}</td></tr></tfoot>`:''}</table>`}
function hdBangMay(h,gt){const s=spOf(h.may.ma);
  return `<table><thead><tr><th>STT</th><th>Tên thiết bị – model</th><th>Hãng – nước SX</th><th>Số serial</th><th>ĐVT</th><th>SL</th>${gt?'<th>Giá trị 1 máy (đ)</th><th>Thành tiền (đ)</th>':''}</tr></thead><tbody>
    <tr><td style="text-align:center">1</td><td><b>${escH(s.ten)}</b><br>Model: ${escH(s.model)}${s.slh?`<br>Số lưu hành: ${escH(s.slh)}`:''}</td><td>${escH(s.hang)}</td><td>${escH(h.may.serial)||'Ghi tại biên bản bàn giao'}</td><td>${escH(s.dvt)}</td><td class="num">${vnd(h.may.sl)}</td>
    ${gt?`<td class="num">${vnd(h.may.gt)}</td><td class="num">${vnd(hdGiaTri(h))}</td>`:''}</tr></tbody></table>`}
const hdD_=(t,s)=>`<p><b>${t}</b><br>${s}</p>`;
function hdDieu(h){
  const D=hdD_,chung=n=>D(`Điều ${n}. Điều khoản chung`,'Hai bên cam kết thực hiện đúng các điều khoản đã thỏa thuận. Tranh chấp được giải quyết bằng thương lượng; không thương lượng được thì đưa ra Tòa án có thẩm quyền. Hợp đồng lập thành 04 bản có giá trị như nhau, mỗi bên giữ 02 bản.');
  if(h.loai==='nt')return [
    D('Điều 1. Nội dung','Bên A đồng ý bán và Bên B đồng ý mua trang thiết bị y tế, vật tư, sinh phẩm xét nghiệm do Bên A kinh doanh. Chủng loại, số lượng, đơn giá, thời gian giao hàng của từng lần mua được ghi trong đơn đặt hàng hoặc báo giá được hai bên xác nhận; các đơn hàng này là phần không tách rời của hợp đồng.'),
    D('Điều 2. Giá cả và thanh toán','Giá theo báo giá của Bên A tại thời điểm đặt hàng, đã gồm thuế GTGT. Bên B thanh toán bằng chuyển khoản theo thời hạn ghi trên đơn hàng, kể từ ngày nhận đủ hàng và hóa đơn hợp lệ.'),
    D('Điều 3. Giao nhận hàng hóa','Bên A giao hàng tại địa điểm Bên B chỉ định, kèm hóa đơn, phiếu giao hàng và chứng từ chất lượng (CO, CQ, số lưu hành khi có yêu cầu). Hai bên kiểm đếm, ký biên bản giao nhận khi giao.'),
    D('Điều 4. Chất lượng và bảo hành','Hàng mới 100%, đúng chủng loại, còn hạn dùng tối thiểu 12 tháng khi giao (trừ khi hai bên có thỏa thuận khác). Bảo hành theo tiêu chuẩn của nhà sản xuất.'),
    D('Điều 5. Trách nhiệm của các bên','Bên A giao hàng đúng chất lượng, số lượng, thời hạn. Bên B nhận hàng, thanh toán đúng hạn và bảo quản hàng theo hướng dẫn của nhà sản xuất.'),
    D('Điều 6. Hiệu lực hợp đồng',`Hợp đồng có hiệu lực từ ngày ký đến hết ngày ${dmy(hdHan(h))} và tự động gia hạn từng năm nếu không bên nào thông báo chấm dứt bằng văn bản trước ít nhất 30 ngày.`),
    chung(7)].join('');
  if(h.loai==='mb'){const t=tienMb(h);return [
    `<p><b>Điều 1. Hàng hóa, số lượng và giá trị hợp đồng</b></p>${hdBangHang(h.items)}
     <table style="width:auto;margin-left:auto"><tbody><tr><td>Cộng tiền hàng</td><td class="num">${vnd(t.c)}</td></tr><tr><td>Thuế GTGT ${+h.vat||0}%</td><td class="num">${vnd(t.v)}</td></tr><tr><td><b>Tổng giá trị hợp đồng</b></td><td class="num"><b>${vnd(t.t)}</b></td></tr></tbody></table>
     <p><i>Bằng chữ: ${docSo(t.t)}.</i> Giá trên đã gồm thuế GTGT, chi phí vận chuyển và giao hàng tại địa chỉ Bên B.</p>`,
    D('Điều 2. Chất lượng hàng hóa','Hàng mới 100%, đúng chủng loại, xuất xứ như Điều 1; có số lưu hành còn hiệu lực, CO, CQ. Hóa chất, sinh phẩm còn hạn dùng tối thiểu 12 tháng khi giao (trừ khi hai bên có thỏa thuận khác).'),
    D('Điều 3. Giao hàng',`Bên A giao hàng trong ${+h.gh||0} ngày kể từ ngày ký hợp đồng, tại địa chỉ Bên B. Hai bên kiểm đếm và ký biên bản giao nhận; với thiết bị, Bên A lắp đặt, chạy thử và hướng dẫn sử dụng.`),
    D('Điều 4. Thanh toán',`Bên B thanh toán 100% giá trị hợp đồng bằng chuyển khoản trong ${+h.tt||0} ngày kể từ ngày nhận đủ hàng, hóa đơn GTGT và biên bản giao nhận.`),
    D('Điều 5. Bảo hành','Thiết bị được bảo hành 12 tháng kể từ ngày bàn giao, theo tiêu chuẩn của nhà sản xuất. Bên A có mặt xử lý trong vòng 48 giờ kể từ khi nhận thông báo hỏng hóc.'),
    D('Điều 6. Phạt vi phạm','Bên chậm giao hàng hoặc chậm thanh toán chịu phạt 0,05% giá trị phần chậm cho mỗi ngày chậm, tổng mức phạt không quá 8% giá trị phần nghĩa vụ vi phạm.'),
    D('Điều 7. Hiệu lực hợp đồng','Hợp đồng có hiệu lực từ ngày ký đến khi hai bên hoàn thành nghĩa vụ và ký biên bản thanh lý.'),
    chung(8)].join('')}
  if(h.loai==='dm')return [
    `<p><b>Điều 1. Nội dung</b><br>Bên A đặt tại Bên B thiết bị dưới đây để Bên B sử dụng phục vụ xét nghiệm. Thiết bị thuộc quyền sở hữu của Bên A trong suốt thời hạn hợp đồng; Bên B không phải trả tiền thuê máy và cam kết mua hóa chất, vật tư chạy máy của Bên A theo Điều 3.</p>${hdBangMay(h)}`,
    D('Điều 2. Thời hạn đặt máy',`${+h.thang||0} tháng kể từ ngày ký (đến hết ngày ${dmy(hdHan(h))}). Ngày bắt đầu sử dụng tính theo biên bản bàn giao, lắp đặt và chạy thử. Hết thời hạn, hai bên có thể ký phụ lục gia hạn.`),
    `<p><b>Điều 3. Cam kết sử dụng hóa chất, vật tư</b><br>Bên B mua của Bên A hóa chất, vật tư dùng cho thiết bị với số lượng dự kiến mỗi tháng như sau:</p>${hdBangHang(h.cam,1)}
     <p>Đơn giá cố định trong 12 tháng đầu, đã gồm thuế GTGT. Bên B đặt hàng theo nhu cầu thực tế và thanh toán trong ${+h.dmTt||0} ngày kể từ ngày nhận hàng và hóa đơn.</p>`,
    D('Điều 4. Trách nhiệm của Bên A','Vận chuyển, lắp đặt, chạy thử và hướng dẫn sử dụng; bảo dưỡng định kỳ, sửa chữa và thay thế linh kiện miễn phí trong thời hạn đặt máy (trừ hư hỏng do Bên B sử dụng sai hướng dẫn). Có mặt xử lý sự cố trong vòng 48 giờ.'),
    D('Điều 5. Trách nhiệm của Bên B','Sử dụng thiết bị đúng mục đích, đúng hướng dẫn; bảo quản như tài sản của mình; không chuyển giao, cho mượn, cầm cố thiết bị; chỉ dùng hóa chất, vật tư do Bên A cung cấp hoặc được Bên A chấp thuận; thanh toán đúng hạn.'),
    D('Điều 6. Thu hồi thiết bị','Bên A được thu hồi thiết bị khi hết thời hạn đặt máy mà không gia hạn, hoặc khi Bên B có 03 tháng liên tiếp sử dụng dưới 70% số lượng cam kết, hoặc chậm thanh toán quá 60 ngày. Bên B bàn giao lại thiết bị nguyên trạng (trừ hao mòn tự nhiên) và lập biên bản thu hồi.'),
    chung(7)].join('');
  return [
    `<p><b>Điều 1. Tài sản tặng cho</b><br>Bên A đồng ý tặng cho Bên B và Bên B đồng ý nhận tài sản sau:</p>${hdBangMay(h,1)}
     <p>Tổng giá trị tài sản tặng cho: <b>${vnd(hdGiaTri(h))} đồng</b> (<i>bằng chữ: ${docSo(hdGiaTri(h))}</i>). Giá trị dùng để hai bên ghi sổ tài sản, Bên B không phải thanh toán.</p>`,
    D('Điều 2. Mục đích sử dụng',`${escH(h.md)}. Bên B không sử dụng tài sản vào mục đích khác hoặc chuyển nhượng cho bên thứ ba.`),
    D('Điều 3. Bàn giao tài sản',`Bên A bàn giao tài sản trong ${+h.bg||0} ngày kể từ ngày ký, tại địa chỉ Bên B, kèm hồ sơ thiết bị (CO, CQ, số lưu hành, hướng dẫn sử dụng). Bên A lắp đặt, chạy thử và hướng dẫn sử dụng; hai bên ký biên bản bàn giao.`),
    D('Điều 4. Quyền sở hữu','Quyền sở hữu tài sản chuyển sang Bên B kể từ ngày hai bên ký biên bản bàn giao. Bên B tiếp nhận, quản lý và hạch toán tài sản theo quy định áp dụng với đơn vị mình.'),
    D('Điều 5. Bảo hành','Bên A hỗ trợ bảo hành thiết bị 12 tháng kể từ ngày bàn giao, theo tiêu chuẩn của nhà sản xuất.'),
    chung(6)].join('');
}
function hdDoc(h){
  const b=h.b,a=BEN_A,L=loaiOf(h),[y,m,d]=h.ngay.split('-'),nhan=h.loai==='tm'?['BÊN TẶNG CHO (BÊN A)','BÊN NHẬN TẶNG CHO (BÊN B)']:h.loai==='dm'?['BÊN ĐẶT MÁY (BÊN A)','BÊN NHẬN ĐẶT MÁY (BÊN B)']:['BÊN BÁN (BÊN A)','BÊN MUA (BÊN B)'];
  const ben=(t,x)=>`<p style="margin:12px 0 4px"><b>${t}: ${escH(x.ten).toUpperCase()}</b></p><table class="nb"><tbody>
    <tr><td style="width:150px">Địa chỉ</td><td>: ${escH(x.dia_chi)}</td></tr><tr><td>Mã số thuế</td><td>: ${escH(x.mst)}</td></tr>
    ${x.dien_thoai?`<tr><td>Điện thoại</td><td>: ${escH(x.dien_thoai)}</td></tr>`:''}${x.email?`<tr><td>Email</td><td>: ${escH(x.email)}</td></tr>`:''}
    ${x.tk?`<tr><td>Tài khoản</td><td>: ${escH(x.tk)}</td></tr>`:''}<tr><td>Đại diện</td><td>: <b>${escH(x.dai_dien)}</b> &nbsp; Chức vụ: ${escH(x.chuc_vu)}</td></tr></tbody></table>`;
  return `<div class="doc hdnt">
    <div style="text-align:center"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><b><u>Độc lập – Tự do – Hạnh phúc</u></b></div>
    <h2 style="margin-top:22px">${L.full}</h2><p style="text-align:center;margin-top:-10px">Số: <b>${escH(h.so)}</b></p>
    <ul class="cc"><li><i>Căn cứ Bộ luật Dân sự số 91/2015/QH13;</i></li>${h.loai==='tm'?'':'<li><i>Căn cứ Luật Thương mại số 36/2005/QH11;</i></li>'}<li><i>Căn cứ nhu cầu và khả năng của hai bên.</i></li></ul>
    <p>Hôm nay, ngày ${d} tháng ${m} năm ${y}, chúng tôi gồm:</p>
    ${ben(nhan[0],a)}${ben(nhan[1],b)}
    <p>Hai bên thống nhất ký ${L.full.toLowerCase()} với các điều khoản sau:</p>
    ${hdDieu(h)}
    <table class="sgt"><tr><td>ĐẠI DIỆN BÊN A<br><i style="font-weight:400">(Ký, ghi rõ họ tên, đóng dấu)</i></td><td>ĐẠI DIỆN BÊN B<br><i style="font-weight:400">(Ký, ghi rõ họ tên, đóng dấu)</i><br><br><br><br><br>${escH(b.dai_dien)}</td></tr></table>
  </div>`;
}
function hdTai(i){const h=HDS[i];return mbXuat('hd'+h.loai,h,`${loaiOf(h).hau.slice(1,5)} ${h.so.split('-')[0]} - ${h.b.ten}`)}
function hdText(h){const b=h.b,L=loaiOf(h),gt=hdGiaTri(h);return `${L.full} ${h.so} – ký ngày ${dmy(h.ngay)}\nBên B: ${b.ten}\nĐịa chỉ: ${b.dia_chi}\nMST: ${b.mst}\nĐại diện: ${b.dai_dien} – ${b.chuc_vu}${b.dien_thoai?'\nĐiện thoại: '+b.dien_thoai:''}${b.email?'\nEmail: '+b.email:''}
${h.loai==='nt'?'':'Nội dung: '+hdNoiDung(h)+'\n'}${gt?GT_NHAN[h.loai]+': '+vnd(gt)+' đ\n':''}${HAN_NHAN[h.loai]}: ${dmy(hdHan(h))}`}
function hdSetSt(i,st){HDS[i].st=st;donLuuSync('hd',HDS[i]);draw();toast('Đã chuyển: '+st)}
async function hdXoa(i){const h=HDS[i];if(!(typeof laAdmin==='function'&&laAdmin())){toast('Chỉ Admin mới xóa được hợp đồng');return}if(!h||!confirm('Xóa hợp đồng '+h.so+' của khách '+h.b.ten+'? Dữ liệu trên Sheet cũng bị xóa hẳn.'))return;const ok=await donXoaSync('hd',h);if(ok===false)return;HDS.splice(i,1);hdV={v:'list'};draw();toast('Đã xóa hợp đồng '+h.so)}
function hdView(i){
  const h=HDS[i],L=loaiOf(h),gt=hdGiaTri(h);
  return `<div class="ph"><button class="btn" onclick="hdV={v:'list'};draw()">‹ Danh sách</button><h1>${escH(h.so)}</h1><span class="badge ${stCls(h.st)}">${escH(h.st)}</span><span class="stamp">${escH(h.b.ten)}</span></div>
  <div class="vw">${mbCo('hd'+h.loai)?`<div class="doc mbx" id="hdMau"><p style="color:var(--muted)">Đang dựng hợp đồng theo mẫu công ty…</p></div>${(setTimeout(()=>{const el=document.getElementById('hdMau');if(el)mbXem('hd'+h.loai,h,el)}),'')}`:hdDoc(h)}
    <div class="card side"><h3 style="margin-bottom:8px">Thông tin</h3>
      <div class="row2"><span>Loại</span><b>${escH(L.ten)}</b></div>
      <div class="row2"><span>Bên B</span><b>${escH(h.b.ten)}</b></div><div class="row2"><span>MST</span><b>${escH(h.b.mst)}</b></div>
      <div class="row2"><span>Ngày ký</span><b>${dmy(h.ngay)}</b></div>${gt?`<div class="row2"><span>${GT_NHAN[h.loai]}</span><b>${vnd(gt)} đ</b></div>`:''}
      <div class="row2"><span>${HAN_NHAN[h.loai]}</span><b>${dmy(hdHan(h))}</b></div>
      <div class="row2"><span>NV làm</span><b>${escH(h.nv)}</b></div>
      <div class="row2"><span>Trạng thái</span><select onchange="hdSetSt(${i},this.value)" style="border:1px solid var(--line);border-radius:6px;padding:4px 6px;font:inherit">${ST_HD[h.loai].map(s=>`<option ${s===h.st?'selected':''}>${s}</option>`).join('')}</select></div>
      <div class="acts"><button class="btn pri" onclick="hdTai(${i})">⬇ Tải file Word</button>
        <button class="btn" onclick="copyText(hdText(HDS[${i}]))">Sao chép thông tin</button>
        <button class="btn" onclick="bgNew();bgD.kh=HDS[${i}].b.ten;keepView=1;location.hash='bao-gia'">Lập báo giá cho khách này</button>
        ${(typeof laAdmin==='function'&&laAdmin())?`<button class="btn bad" onclick="hdXoa(${i})">Xóa hợp đồng</button>`:''}</div>
      ${mbCo('hd'+h.loai)?`<p style="color:var(--ok);font-size:12px;margin:14px 0 0">✓ File Word xuất theo mẫu công ty: ${escH(MAU['hd'+h.loai].fname)} (v${MAU['hd'+h.loai].ver}).</p>`:`<p style="color:var(--muted);font-size:12px;margin:14px 0 0">${MB_TT['hd'+h.loai]==='dang'?'Đang nạp mẫu công ty… ':String(MB_TT['hd'+h.loai]||'').startsWith('lỗi')?'<span style="color:var(--bad)">Không nạp được mẫu công ty ('+escH(MB_TT['hd'+h.loai])+').</span> ':''}Đang dùng mẫu tạm của app. Cập nhật mẫu Word của công ty tại <a href="#tai-khoan-t3">Quản trị hệ thống › Mẫu biểu</a>.</p>`}
    </div></div>`;
}
