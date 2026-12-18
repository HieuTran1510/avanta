/* ========== Module BÁO GIÁ – 2 nhánh: Báo giá (tab 0) và TSKT – thông số kỹ thuật (tab 1) ==========
   Dữ liệu mẫu trong bộ nhớ; nối vào lam_viec.html qua pgBaoGia(sub). */
const escH=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const noD=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const p2=n=>String(n).padStart(2,'0');
const todayISO=()=>{const d=new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())};
const addD=(iso,n)=>{const [y,m,d]=iso.split('-').map(Number),t=new Date(y,m-1,d+n);return t.getFullYear()+'-'+p2(t.getMonth()+1)+'-'+p2(t.getDate())};
const dmy=iso=>iso?iso.split('-').reverse().join('/'):'';
const vnd=n=>Math.round(+n||0).toLocaleString('vi-VN');
const nowS=()=>{const d=new Date();return dmy(todayISO())+' '+p2(d.getHours())+':'+p2(d.getMinutes())};
// người đang đăng nhập (CUR ở tai-khoan.js) – dùng làm người lập
Object.defineProperty(window,'ME',{get:()=>typeof CUR!=='undefined'&&CUR?CUR.ten:''});
const COMPANY={ten:'CÔNG TY TNHH AVANTA DIAGNOSTICS',dong:['286 Giải Phóng, Phường Phương Liệt, Thành phố Hà Nội','MST: 0104670584 · Điện thoại: 024 6686823']};

/* đọc số tiền bằng chữ */
function docSo(n){
  n=Math.round(+n||0);if(!n)return 'Không đồng';
  const cs=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'],dv=['',' nghìn',' triệu',' tỷ'];
  const ba=(x,du)=>{const t=Math.floor(x/100),c=Math.floor(x%100/10),d=x%10,s=[];
    if(du||t)s.push(cs[t]+' trăm');
    if(c>1){s.push(cs[c]+' mươi');if(d===1)s.push('mốt');else if(d===5)s.push('lăm');else if(d)s.push(cs[d])}
    else if(c===1){s.push('mười');if(d===5)s.push('lăm');else if(d)s.push(cs[d])}
    else if(d){if(du||t)s.push('lẻ');s.push(cs[d])}
    return s.join(' ')};
  const g=[];while(n>0){g.push(n%1000);n=Math.floor(n/1000)}
  const out=[];for(let k=g.length-1;k>=0;k--){if(!g[k])continue;out.push(ba(g[k],k<g.length-1)+dv[k%4]+(k>=4?' tỷ':''))}
  const s=out.join(' ');return s[0].toUpperCase()+s.slice(1)+' đồng';
}

/* ---------- danh mục sản phẩm: đọc từ Google Sheet "TSKT APP 2027" (sp-ds.js) ----------
   Giá báo giá = cột GIÁ BÁN (VAT). Thông số TSKT lấy từ cột "Cấu hình, tính năng kỹ thuật cơ bản".
*/
const SP=spTuBang(SP_RAW);
const SP_MAY_MAU=[]; // đã bỏ 2 máy mẫu BS-200, TD-4277
SP.push(...SP_MAY_MAU);
// ô tìm sản phẩm: gợi ý "MÃ – tên (model)", tìm theo mã, model hoặc tên
const spNhan=s=>`${s.ma} – ${s.ten}${s.model&&s.model!==s.ma?' ('+s.model+')':''}`;
const spDatalist=()=>`<datalist id="spDL">${SP.map(s=>`<option value="${escH(spNhan(s))}">`).join('')}</datalist>`;
function spTim(v){v=String(v||'').normalize('NFC').trim();if(!v)return '';const a=SP.find(s=>spNhan(s).normalize('NFC')===v||s.ma===v);if(a)return a.ma;
  const q=noD(v),ds=SP.filter(s=>noD([s.ma,s.model,s.ten].join(' ')).includes(q));return ds.length===1?ds[0].ma:''}
/* chọn sản phẩm: tìm rồi tích chọn (báo giá + TSKT) – không cần bấm "Thêm dòng" */
let spcQ={bg:'',ts:''};
const SPC={bg:{d:()=>bgD,ve:()=>bgItemsDraw(),moi:ma=>({ma,gia:spOf(ma).gia})},ts:{d:()=>tsD,ve:()=>tsItemsDraw(),moi:ma=>({ma,ts:tsSpec(ma)})}};
function spChonHtml(k){return `<div class="spchon"><label class="inp">${svg('search',15)}<input placeholder="Tìm sản phẩm (mã, model, tên – không cần dấu) rồi tích chọn…" value="${escH(spcQ[k])}" oninput="spcQ.${k}=this.value;spcVe('${k}')"></label><div class="spds" id="spc_${k}">${spcDs(k)}</div></div>`}
function spcDs(k){const d=SPC[k].d();if(!d)return '';const co=new Set(d.items.map(x=>x.ma)),q=noD(spcQ[k]);
  const ds=SP.filter(s=>!q||noD([s.ma,s.model,s.ten,s.ttm,s.hang].join(' ')).includes(q));
  return `<div class="spdem">${co.size?`Đã chọn <b>${co.size}</b> sản phẩm · `:''}${ds.length} sản phẩm${q?' khớp':''}</div>`+(ds.map(s=>`<label class="${co.has(s.ma)?'on':''}"><input type="checkbox" ${co.has(s.ma)?'checked':''} onchange="spcTick('${k}','${escH(s.ma)}',this.checked)"><b>${escH(s.ma)}</b><span>${escH(s.ten)}</span><small>${escH([s.hang,s.qc,k==='bg'&&s.gia?vnd(s.gia)+' đ':''].filter(Boolean).join(' · '))}</small></label>`).join('')||'<p style="color:var(--muted);margin:8px">Không thấy sản phẩm</p>')}
function spcVe(k){const e=$('#spc_'+k);if(e){const y=e.scrollTop;e.innerHTML=spcDs(k);e.scrollTop=y}}
function spcTick(k,ma,on){const d=SPC[k].d();d.items=d.items.filter(x=>x.ma&&x.ma!==ma);if(on)d.items.push(SPC[k].moi(ma));SPC[k].ve()}
const spOf=ma=>SP.find(x=>x.ma===ma)||{ma:'',ten:'',model:'',hang:'',pl:'',slh:'',dvt:'',gia:0,specs:[]};
const DK0=()=>({giao:'Trong vòng 07 ngày kể từ ngày nhận đơn đặt hàng, giao tại kho của Quý đơn vị.',tt:'Chuyển khoản trong vòng 30 ngày kể từ ngày giao hàng và nhận đủ hóa đơn.',bh:'Theo tiêu chuẩn của nhà sản xuất; hàng còn hạn dùng tối thiểu 12 tháng khi giao.',gc:''});

/* ---------- dữ liệu ---------- */
const T0=todayISO();
/* báo giá, TSKT lưu trên trình duyệt (localStorage) – tải lại trang không mất. Lưu: luuDL() ở hop-dong.js */
const dlNap=k=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return Array.isArray(v)?v:[]}catch(e){return []}};
let BGS=dlNap('ew-bg');
let TSK=dlNap('ew-ts');

/* ---------- trạng thái giao diện ---------- */
const BG_ST=['Nháp','Đã gửi','Trúng / ký HĐ','Không trúng']; // báo giá không qua duyệt
const BG_C={'Nháp':'b-mute','Chờ duyệt':'b-warn','Đã gửi':'b-pri','Trúng / ký HĐ':'b-ok','Không trúng':'b-bad'};
const TS_ST=['Nháp','Đã gửi'],/* TSKT không qua duyệt */TS_C={'Nháp':'b-mute','Đã duyệt':'b-warn','Đã gửi':'b-ok'};
let bgV={v:'list'},bgQ='',bgSt='',bgD=null,tsV={v:'list'},tsQ='',tsSt='',tsD=null;
const bgTien=b=>{const c=b.items.reduce((s,i)=>s+(+i.sl||0)*(+i.gia||0),0),v=Math.round(c*(+b.vat||0)/100);return{c,v,t:c+v}};
const badge=(s,map)=>`<span class="badge ${map[s]||'b-mute'}">${escH(s)}</span>`;
/* Đồng bộ Báo giá/TSKT/Hợp đồng lên Sheet qua Apps Script (donTai/donLuu).
   localStorage chỉ còn là cache hiển thị; lỗi đồng bộ phải báo rõ cho người dùng. */
const donCoSSO=()=>typeof window!=='undefined'&&!!(window.EWORK_SSO||window.EWORK_SSO_PAGE);
async function donApi(fn,...args){const r=await fetch('/api/nhat-ky-sheet',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({fn,args})});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw new Error(j.error||j.loi||('HTTP '+r.status));return j.data}
function donLuuSync(loai,rec){
  if(!donCoSSO()||!rec)return Promise.resolve(null);
  const payload=Object.assign({},rec,{id:rec._donId||''});delete payload._donId;
  return donApi('donLuu',loai,payload).then(res=>{if(res&&res.id)rec._donId=res.id;return res})
    .catch(e=>{try{toast('Chưa đồng bộ lên Sheet: '+e.message)}catch(_){}return null});
}
function donXoaSync(loai,rec){
  if(!donCoSSO()||!rec||!rec._donId)return Promise.resolve(true);
  return donApi('donXoa',loai,rec._donId).then(()=>true)
    .catch(e=>{try{toast('Chưa xóa được trên Sheet: '+e.message)}catch(_){}return false});
}
async function donNapTuSheet(){
  if(!donCoSSO())return;
  try{
    const ve=rows=>(rows||[]).map(o=>Object.assign({},o.d,{_donId:o.id}));
    const bg=await donApi('donTai','bg'); if(bg&&Array.isArray(bg.rows))BGS=ve(bg.rows);
    const ts=await donApi('donTai','ts'); if(ts&&Array.isArray(ts.rows))TSK=ve(ts.rows);
    try{const hd=await donApi('donTai','hd'); if(hd&&Array.isArray(hd.rows)&&typeof HDS!=='undefined')HDS=ve(hd.rows);}catch(e){}
    try{const h=(location.hash||'');if(h.startsWith('#bao-gia')||h.startsWith('#hop-dong'))draw();}catch(e){}
  }catch(e){try{toast('Chưa tải được đơn từ Sheet: '+e.message)}catch(_){}}
}
setTimeout(donNapTuSheet,0);
/* Chọn khách hàng: theo danh sách khách hàng – nhân viên phụ trách (KH_DS, từ Google Sheet) hoặc tự điền.
   Nhân viên chỉ thấy khách của mình; các vai trò khác chọn nhân viên phụ trách (hoặc Tất cả). */
const khNvCo=()=>{const ds=[...newSetGuardKHDS()];return CUR.vt==='nv'?ds.filter(n=>n===CUR.ten):ds};
const ewTenChuan=s=>noD(String(s||'').trim().replace(/\s+/g,' '));
const ewToiTen=()=>ewTenChuan(typeof CUR!=='undefined'&&CUR?CUR.ten:'');
function newSetGuardKHDS(){try{return new Set((typeof KH_DS!=='undefined'?KH_DS:[]).map(c=>c&&c.nv).filter(Boolean))}catch(e){return new Set()}}
const ewKhTenSet=()=>{const ten=ewToiTen(),s=new Set();if(!ten||typeof KH_DS==='undefined')return s;(KH_DS||[]).forEach(c=>{if(c&&ewTenChuan(c.nv)===ten)s.add(ewTenChuan(c.ten))});return s};
/* Phạm vi xem Báo giá/Hợp đồng (và TSKT): mức "Toàn công ty/Toàn quyền" xem hết;
   còn lại chỉ thấy đơn do mình lập/phụ trách hoặc khách hàng được giao cho mình
   (Trưởng phòng: thêm đơn của cùng phòng nếu tra được từ danh sách tài khoản). */
const ewDuocXem=(mod,kh,owners)=>{
  try{if(typeof quyen==='function'&&quyen(mod)>=3)return true}catch(e){}
  if(typeof CUR!=='undefined'&&CUR&&(CUR.vt==='admin'||CUR.vt==='bld'))return true;
  const ten=ewToiTen();if(!ten)return false;
  if((owners||[]).some(o=>ewTenChuan(o)===ten))return true;
  const k=ewTenChuan(kh);if(k&&ewKhTenSet().has(k))return true;
  try{if(CUR.vt==='tp'&&CUR.phong&&typeof TK!=='undefined')return (owners||[]).some(o=>{const t=TK.find(x=>ewTenChuan(x.ten)===ewTenChuan(o));return t&&t.phong===CUR.phong})}catch(e){}
  return false};
const khCuaNv=nv=>KH_DS.filter(c=>CUR.vt==='nv'?c.nv===CUR.ten:(!nv||c.nv===nv));
const khOpts=nv=>{const seen=new Set();return khCuaNv(nv).filter(c=>!seen.has(c.ten)&&seen.add(c.ten)).map(c=>`<option value="${escH(c.ten)}"${nv?'':` label="${escH(c.nv)}"`}>`).join('')};
// o: bgD / tsD; v: tên biến ('bgD'); id: tiền tố id
function khPick(o,v,id){
  const nvs=khNvCo();if(o.nvpt===undefined)o.nvpt=nvs.includes(CUR.ten)?CUR.ten:(CUR.vt==='nv'?CUR.ten:'');
  const ds=CUR.vt==='nv'&&!nvs.length?[]:khCuaNv(o.nvpt);
  return `<div><label>Nhân viên phụ trách</label>${CUR.vt==='nv'?`<input value="${escH(CUR.ten)}" readonly>`:
      `<select id="${id}S" onchange="${v}.nvpt=this.value;khPickDs('${v}','${id}')"><option value="">Tất cả nhân viên</option>${nvs.map(n=>`<option ${n===o.nvpt?'selected':''}>${escH(n)}</option>`).join('')}</select>`}</div>
    <div class="w2"><label>Khách hàng *</label><input list="${id}L" value="${escH(o.kh)}" oninput="${v}.kh=this.value;khPickNv('${v}')" placeholder="Chọn trong danh sách hoặc tự điền tên khách hàng">
      <datalist id="${id}L">${CUR.vt==='nv'&&!nvs.length?'':khOpts(o.nvpt)}</datalist>
      <div id="${id}N" class="goi">${khPickGhi(o)}</div></div>`;
}
function khPickGhi(o){const nvs=khNvCo(),n=CUR.vt==='nv'&&!nvs.length?0:new Set(khCuaNv(o.nvpt).map(c=>c.ten)).size,
  co=o.kh&&KH_DS.some(c=>c.ten===o.kh.trim());
  return (n?`${n} khách hàng${o.nvpt?' của '+escH(o.nvpt):''} trong danh sách`:'Tài khoản này chưa có khách hàng trong danh sách')+' · '+(o.kh?(co?'<b style="color:var(--ok,#16a34a)">✓ có trong danh sách</b>':'khách hàng tự điền'):'có thể tự điền tên khách hàng mới')}
function khPickDs(v,id){const o=window[v]||eval(v);const d=$('#'+id+'L');if(d)d.innerHTML=khOpts(o.nvpt);const g=$('#'+id+'N');if(g)g.innerHTML=khPickGhi(o)}
function khPickNv(v){const o=eval(v),c=KH_DS.find(c=>c.ten===String(o.kh).trim()&&(CUR.vt!=='nv'||c.nv===CUR.ten));const id=v==='bgD'?'bgKh':'tsKh';
  if(c&&!o.nvpt&&CUR.vt!=='nv'){o.nvpt=c.nv;const se=$('#'+id+'S');if(se)se.value=c.nv}
  const g=$('#'+id+'N');if(g)g.innerHTML=khPickGhi(o)}
function pgBaoGia(sub){return sub===1?pgTskt():pgBg()}
function copyText(t){try{navigator.clipboard.writeText(t).then(()=>toast('Đã sao chép nội dung'),()=>toast('Trình duyệt không cho sao chép'))}catch(e){toast('Trình duyệt không cho sao chép')}}

/* ================= BÁO GIÁ ================= */
const bgXemDuoc=b=>ewDuocXem('bao-gia',b&&b.kh,[b&&b.nl,b&&b.nvpt]);
function pgBg(){
  if(bgV.v==='view'&&BGS[bgV.i]&&!bgXemDuoc(BGS[bgV.i]))bgV={v:'list'};
  if(bgV.v==='edit')return bgEditor();
  if(bgV.v==='view'&&BGS[bgV.i])return bgView(bgV.i);
  const BGX=BGS.filter(bgXemDuoc);
  const th=T0.slice(0,7),thang=BGX.filter(b=>b.ngay.startsWith(th));
  const gui=BGX.filter(b=>['Đã gửi','Trúng / ký HĐ'].includes(b.st)),tr=BGX.filter(b=>b.st==='Trúng / ký HĐ').length,tt=BGX.filter(b=>b.st==='Không trúng').length;
  const cnt=s=>BGX.filter(b=>b.st===s).length;
  return `<div class="ph"><h1>Báo giá</h1><span class="stamp">${BGX.length} báo giá</span><div class="sp"></div>
    <button class="btn pri" onclick="bgNew()">${svg('plus',15,2.2)} Tạo báo giá</button></div>
  <div class="kpis">
    <div class="kpi"><div>Báo giá tháng này</div><div class="n">${thang.length}</div></div>
    <div class="kpi warn"><div>Nháp – chưa gửi</div><div class="n">${cnt('Nháp')+cnt('Chờ duyệt')}</div></div>
    <div class="kpi ok"><div>Đã gửi khách</div><div class="n">${gui.length}</div></div>
    <div class="kpi bad"><div>Tỷ lệ trúng</div><div class="n">${tr+tt?Math.round(tr/(tr+tt)*100):0}%</div></div>
  </div>
  <div class="toolbar"><label class="inp" style="min-width:min(420px,100%)">${svg('search',15)}<input placeholder="Tìm số báo giá, khách hàng, sản phẩm…" value="${escH(bgQ)}" oninput="bgQ=this.value;$('#bgTb').innerHTML=bgRows()"></label></div>
  <div class="chips">${['',...BG_ST].map(s=>`<span class="chip ${s===bgSt?'on':''}" onclick="bgSt='${s}';draw()">${s||'Tất cả'} <b>${s?cnt(s):BGX.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Số báo giá</th><th>Ngày</th><th>Khách hàng</th><th>Mặt hàng</th><th style="text-align:right">Số mặt hàng</th><th>Hiệu lực đến</th><th>Người lập</th><th>Trạng thái</th><th></th></tr></thead>
  <tbody id="bgTb">${bgRows()}</tbody></table></div>`;
}
function bgRows(){
  const q=noD(bgQ);
  const l=BGS.map((b,i)=>({b,i})).filter(({b})=>bgXemDuoc(b)&&(!bgSt||b.st===bgSt)&&(!q||noD(b.so+' '+b.kh+' '+b.items.map(x=>spOf(x.ma).ten).join(' ')).includes(q)))
    .sort((x,y)=>y.b.ngay.localeCompare(x.b.ngay)||y.b.so.localeCompare(x.b.so));
  return l.map(({b,i})=>{const hh=addD(b.ngay,+b.hl||0),het=hh<T0&&['Nháp','Chờ duyệt','Đã gửi'].includes(b.st);
    return `<tr style="cursor:pointer" onclick="bgOpen(${i})"><td><a>${escH(b.so)}</a></td><td>${dmy(b.ngay)}</td><td><b style="font-weight:600">${escH(b.kh)}</b></td>
    <td style="white-space:normal;min-width:200px">${b.items.map(x=>escH(spOf(x.ma).ten)).join(', ')}</td><td class="num"><b>${b.items.length}</b></td>
    <td style="${het?'color:var(--bad);font-weight:600':''}">${dmy(hh)}${het?' (hết hạn)':''}</td><td>${escH(b.nl)}</td><td>${badge(b.st,BG_C)}</td>
    <td onclick="event.stopPropagation()"><button class="btn" style="padding:4px 10px" onclick="bgEdit(${i})">Sửa</button></td></tr>`}).join('')
    ||'<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:30px">Không có báo giá phù hợp</td></tr>';
}
const bgNextSo=()=>{const y=T0.slice(0,4),n=Math.max(0,...BGS.filter(b=>b.so.includes('-'+y+'-')).map(b=>+b.so.split('-').pop()));return `BG-${y}-${String(n+1).padStart(3,'0')}`};
function bgOpen(i){bgV={v:'view',i};draw();scrollTo(0,0)}
function bgBack(){bgV={v:'list'};draw()}
function bgNew(){spcQ={bg:'',ts:''};bgD={so:bgNextSo(),ngay:T0,kh:'',nn:'',hl:30,vat:5,items:[],dk:DK0(),kem:false,st:'Nháp',nl:ME,ls:[]};bgV={v:'edit',i:-1};draw();scrollTo(0,0)}
function bgEdit(i){if(!bgXemDuoc(BGS[i])){toast('Báo giá này không thuộc phạm vi của bạn');return}spcQ={bg:'',ts:''};bgD=JSON.parse(JSON.stringify(BGS[i]));bgV={v:'edit',i};draw();scrollTo(0,0)}
function bgDup(i){if(!bgXemDuoc(BGS[i])){toast('Báo giá này không thuộc phạm vi của bạn');return}spcQ={bg:'',ts:''};bgD=JSON.parse(JSON.stringify(BGS[i]));Object.assign(bgD,{so:bgNextSo(),ngay:T0,st:'Nháp',ls:[]});bgV={v:'edit',i:-1};draw();toast('Đã nhân bản – sửa rồi lưu');scrollTo(0,0)}

function bgEditor(){
  const b=bgD;
  return `<div class="ph"><button class="btn" onclick="bgBack()">‹ Danh sách</button><h1>${bgV.i<0?'Tạo báo giá':'Sửa báo giá'}</h1><span class="stamp">${escH(b.so)}</span>${badge(b.st,BG_C)}<div class="sp"></div>
    <button class="btn" onclick="bgBack()">Hủy</button><button class="btn" onclick="bgSave(false)">Lưu nháp</button><button class="btn pri" onclick="bgSave(true)">Lưu & đã gửi khách</button></div>
  <div class="ed">
    <div class="card gon"><h3>Thông tin chung</h3>
      <div class="fg gon">
        ${khPick(b,'bgD','bgKh')}
        <div><label>Người nhận / đơn vị nhận</label><input value="${escH(b.nn)}" oninput="bgD.nn=this.value" placeholder="VD: Khoa Dược – DS. Nguyễn Thị Hà"></div>
        <div><label>Người lập</label><input value="${escH(b.nl)}" readonly></div>
        <div><label>Ngày báo giá</label><input type="date" value="${b.ngay}" onchange="bgD.ngay=this.value"></div>
        <div><label>Hiệu lực (ngày)</label><input type="number" min="1" value="${b.hl}" oninput="bgD.hl=+this.value"></div>
        <div><label>Thuế VAT</label><select onchange="bgD.vat=+this.value;bgCalc()">${[0,5,8,10].map(v=>`<option value="${v}" ${v==b.vat?'selected':''}>${v}%</option>`).join('')}</select></div>
      </div></div>
    <div class="card"><div class="ch"><h3>Hàng hóa báo giá</h3></div>
      ${spChonHtml('bg')}<div id="bgItems">${bgItemsHtml()}</div></div>
    <div class="card"><h3 style="margin-bottom:12px">Điều khoản & ghi chú</h3>
      <div class="fg" style="grid-template-columns:1fr 1fr">
        <div><label>Giao hàng</label><textarea rows="2" oninput="bgD.dk.giao=this.value">${escH(b.dk.giao)}</textarea></div>
        <div><label>Thanh toán</label><textarea rows="2" oninput="bgD.dk.tt=this.value">${escH(b.dk.tt)}</textarea></div>
        <div><label>Bảo hành / hạn dùng</label><textarea rows="2" oninput="bgD.dk.bh=this.value">${escH(b.dk.bh)}</textarea></div>
        <div><label>Ghi chú</label><textarea rows="2" oninput="bgD.dk.gc=this.value">${escH(b.dk.gc)}</textarea></div>
      </div>
    </div>
  </div>`;
}
function bgItemsHtml(){
  const b=bgD,t=bgTien(b);
  return `<div style="overflow:auto"><table class="it"><thead><tr><th style="width:40px">STT</th><th>Sản phẩm</th><th>Hãng – nước SX</th><th>Dạng</th><th>Quy cách</th><th>ĐVT</th><th style="width:150px">Đơn giá (đ)</th><th style="width:40px"></th></tr></thead><tbody>${
    b.items.map((x,i)=>{const s=spOf(x.ma);return `<tr><td>${i+1}</td>
      <td style="min-width:260px"><b>${escH(x.ma)}</b> – ${escH(s.ten)}</td>
      <td>${escH(s.hang)}</td><td>${escH(s.dang||'')}</td><td>${escH(s.qc||'')}</td><td>${escH(s.dvt)}</td>
      <td><input type="number" min="0" step="1000" value="${x.gia}" oninput="bgItem(${i},'gia',this.value)"></td>
      <td><button class="btn" style="padding:4px 8px" title="Bỏ chọn" onclick="bgD.items.splice(${i},1);bgItemsDraw()">×</button></td></tr>`}).join('')||'<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:16px">Tìm sản phẩm ở ô trên rồi tích chọn – sản phẩm được thêm vào đây</td></tr>'
  }</tbody></table></div>
  <p style="color:var(--muted);margin:8px 0 0;font-size:12.5px">Đơn giá lấy theo cột GIÁ BÁN (VAT) trong sheet TSKT, sửa được từng dòng. Đơn giá đã gồm VAT <span id="bgVp">${b.vat}</span>%.</p>`;
}
function bgItemsDraw(){$('#bgItems').innerHTML=bgItemsHtml();spcVe('bg')}
function bgItem(i,k,v){const x=bgD.items[i];if(k==='ma'){x.ma=v;x.gia=spOf(v).gia;bgItemsDraw();return}x[k]=+v}
function bgCalc(){const e=$('#bgVp');if(e)e.textContent=bgD.vat}
function bgSave(gui){
  const b=bgD;b.items=b.items.filter(x=>x.ma);
  if(!b.kh.trim()){toast('Chưa nhập khách hàng');return}
  if(!b.items.length){toast('Chưa chọn sản phẩm nào – tìm và tích chọn sản phẩm');return}
  b.ls=b.ls||[];b.ls.push({t:nowS(),ai:ME,ct:bgV.i<0?'Tạo báo giá':'Sửa báo giá'});
  if(gui){b.st='Đã gửi';b.ls.push({t:nowS(),ai:ME,ct:'Gửi khách'})}
  let i=bgV.i;if(i<0){BGS.push(b);i=BGS.length-1}else BGS[i]=b;
  donLuuSync('bg',b);
  bgD=null;bgV={v:'view',i};draw();scrollTo(0,0);toast(gui?'Đã lưu – đánh dấu đã gửi khách':'Đã lưu nháp');
}
function bgSetSt(i,st,ct){const b=BGS[i];b.st=st;b.ls.push({t:nowS(),ai:ME,ct:ct||st});donLuuSync('bg',b);draw();toast(ct||st)}
async function bgXoa(i){const b=BGS[i];if(!(typeof laAdmin==='function'&&laAdmin())){toast('Chỉ Admin mới xóa được báo giá');return}if(!b||!confirm('Xóa báo giá '+b.so+' của khách '+b.kh+'? Dữ liệu trên Sheet cũng bị xóa hẳn.'))return;const ok=await donXoaSync('bg',b);if(ok===false)return;BGS.splice(i,1);bgV={v:'list'};draw();toast('Đã xóa báo giá '+b.so)}
function bgTsktOf(ma,kh){const k=TSK.filter(t=>t.items.some(x=>x.ma===ma)).sort((a,b)=>(b.kh===kh)-(a.kh===kh)||b.ngay.localeCompare(a.ngay))[0];return k?{so:k.so,ts:k.items.find(x=>x.ma===ma).ts}:null}
function bgDoc(b){
  const t=bgTien(b),[y,m,d]=b.ngay.split('-');
  return `<div class="doc">
    <div class="lh"><div><b style="font-size:15px">${escH(COMPANY.ten)}</b><br>${COMPANY.dong.map(escH).join('<br>')}</div><div style="text-align:right">Số: <b>${escH(b.so)}</b><br><i>Hà Nội, ngày ${d} tháng ${m} năm ${y}</i></div></div>
    <h2>BẢNG BÁO GIÁ</h2>
    <p>Kính gửi: <b>${escH(b.kh)}</b>${b.nn?' – '+escH(b.nn):''}</p>
    <p>${escH(COMPANY.ten)} trân trọng cảm ơn sự quan tâm của Quý đơn vị và xin gửi bảng báo giá các mặt hàng như sau:</p>
    <table><thead><tr><th>STT</th><th>Tên hàng hoá / Model</th><th>Hãng – nước SX</th><th>Phân loại / Số lưu hành</th><th>Dạng</th><th>Quy cách</th><th>ĐVT</th><th>Đơn giá (đ)</th></tr></thead><tbody>${
      b.items.map((x,i)=>{const s=spOf(x.ma);return `<tr><td style="text-align:center">${i+1}</td><td><b>${escH(s.ten)}</b><br>Model: ${escH(s.model)}</td><td>${escH(s.hang)}</td><td>Loại ${escH(s.pl)}<br>${escH(s.slh)}</td><td style="text-align:center">${escH(s.dang||'')}</td><td>${escH(s.qc||'')}</td><td style="text-align:center">${escH(s.dvt)}</td><td class="num">${vnd(x.gia)}</td></tr>`}).join('')}</tbody></table>
    <p><b>Điều khoản:</b></p><ul style="margin:0;padding-left:20px">
      <li>Đơn giá trên đã bao gồm thuế VAT ${b.vat}% và chi phí vận chuyển.</li><li>Giao hàng: ${escH(b.dk.giao)}</li><li>Thanh toán: ${escH(b.dk.tt)}</li><li>Bảo hành: ${escH(b.dk.bh)}</li>
      <li>Hiệu lực báo giá: ${b.hl} ngày kể từ ngày báo giá (đến ${dmy(addD(b.ngay,+b.hl||0))}).</li>${b.dk.gc?`<li>${escH(b.dk.gc)}</li>`:''}</ul>
    <div class="sg"><div>NGƯỜI LẬP<br><br><br><br>${escH(b.nl)}</div><div>ĐẠI DIỆN CÔNG TY<br><i style="font-weight:400">(Ký, ghi rõ họ tên, đóng dấu)</i></div></div>
    ${false&&b.kem?`<div class="pl"><h3>PHỤ LỤC – THÔNG SỐ KỸ THUẬT</h3>${b.items.map((x,i)=>{const s=spOf(x.ma),k=bgTsktOf(x.ma,b.kh),rows=(k?spSpecs(k.ts):s.specs).map(([a,,c])=>({ts:a,du:c}));
      return `<p style="margin:14px 0 4px"><b>${i+1}. ${escH(s.ten)}</b> – Model ${escH(s.model)} – ${escH(s.hang)}${k?` <span style="color:#666">(theo ${escH(k.so)})</span>`:''}</p>
      <table><thead><tr><th style="width:40px">STT</th><th>Thông số</th><th>Đặc tính kỹ thuật</th></tr></thead><tbody>${rows.map((r,j)=>`<tr><td style="text-align:center">${j+1}</td><td>${escH(r.ts)}</td><td>${escH(r.du)}</td></tr>`).join('')}</tbody></table>`}).join('')}</div>`:''}
  </div>`;
}
function bgText(b){const t=bgTien(b);return [`BÁO GIÁ ${b.so} – ngày ${dmy(b.ngay)}`,`Kính gửi: ${b.kh}${b.nn?' – '+b.nn:''}`,...b.items.map((x,i)=>{const s=spOf(x.ma);return `${i+1}. ${s.ten} / Model: ${s.model} – ${s.hang} – Loại ${s.pl} / ${s.slh||'chưa có SLH'} – Dạng: ${s.dang||'—'} – Quy cách: ${s.qc||'—'} – ĐVT: ${s.dvt} – Đơn giá: ${vnd(x.gia)} đ`}),
  `Đơn giá đã gồm VAT ${b.vat}%`,`Hiệu lực: ${b.hl} ngày`].join('\n')}
function bgView(i){
  const b=BGS[i],t=bgTien(b),A=[];
  if(b.st==='Nháp'||b.st==='Chờ duyệt')A.push(`<button class="btn pri" onclick="bgSetSt(${i},'Đã gửi','Gửi khách')">Đánh dấu đã gửi khách</button>`);
  if(b.st==='Đã gửi')A.push(`<button class="btn pri" onclick="bgSetSt(${i},'Trúng / ký HĐ','Cập nhật kết quả: Trúng / ký HĐ')">Khách đồng ý – trúng</button>`,`<button class="btn" onclick="bgSetSt(${i},'Không trúng','Cập nhật kết quả: Không trúng')">Không trúng</button>`);
  if(b.st==='Trúng / ký HĐ')A.push(`<button class="btn pri" onclick="toast('Module Hợp đồng đang thiết kế – sẽ tạo hợp đồng từ báo giá này')">Tạo hợp đồng từ báo giá</button>`);
  if(b.st==='Nháp'||b.st==='Chờ duyệt')A.push(`<button class="btn" onclick="bgEdit(${i})">Sửa báo giá</button>`);
  A.push(`<button class="btn" onclick="bgDup(${i})">Nhân bản</button>`,`<button class="btn" onclick="copyText(bgText(BGS[${i}]))">Sao chép nội dung</button>`,`<a class="btn" href="#bao-gia-t1">Xem TSKT</a>`,`<button class="btn" onclick="mbXuat('bg',BGS[${i}],'Bao gia '+BGS[${i}].so+' - '+BGS[${i}].kh)">⬇ Tải file Word</button>`,`${(typeof laAdmin==='function'&&laAdmin())?'<button class="btn bad" onclick="bgXoa(${i})">Xóa báo giá</button>':''}`);
  return `<div class="ph"><button class="btn" onclick="bgBack()">‹ Danh sách</button><h1>${escH(b.so)}</h1>${badge(b.st,BG_C)}<span class="stamp">${escH(b.kh)}</span></div>
  <div class="vw">${bgDoc(b)}
    <div class="card side"><h3 style="margin-bottom:8px">Thông tin</h3>
      <div class="row2"><span>Khách hàng</span><b>${escH(b.kh)}</b></div>${b.nvpt?`<div class="row2"><span>NV phụ trách</span><b>${escH(b.nvpt)}</b></div>`:''}
      <div class="row2"><span>Số mặt hàng</span><b>${b.items.length}</b></div>
      <div class="row2"><span>Thuế VAT</span><b>Đã gồm ${b.vat}%</b></div>
      <div class="row2"><span>Hiệu lực đến</span><b>${dmy(addD(b.ngay,+b.hl||0))}</b></div>
      <div class="row2"><span>Người lập</span><b>${escH(b.nl)}</b></div>
      <div class="acts">${A.join('')}</div>
      <h3 style="margin:16px 0 8px">Lịch sử</h3>
      <div class="hist">${(b.ls||[]).slice().reverse().map(l=>`<div><small>${escH(l.t)} · ${escH(l.ai)}</small>${escH(l.ct)}</div>`).join('')||'<small>Chưa có</small>'}</div>
    </div></div>`;
}

/* ================= TSKT – THÔNG SỐ KỸ THUẬT =================
   Làm giống báo giá: chọn nhiều sản phẩm, mỗi dòng lấy sẵn thông tin + cột "Cấu hình, tính năng kỹ thuật cơ bản"
   từ sheet TSKT (sửa được), ghi cho CSYT nào và ghi chú, rồi gửi khách hàng. */
const tsSpec=ma=>{const s=spOf(ma);return String(s.cauhinh||s.specs.map(r=>r[2]).join('\n')||'').trim()};
const tsXemDuoc=t=>ewDuocXem('bao-gia',t&&t.kh,[t&&t.nl,t&&t.nvpt]);
function pgTskt(){
  if(tsV.v==='view'&&TSK[tsV.i]&&!tsXemDuoc(TSK[tsV.i]))tsV={v:'list'};
  if(tsV.v==='edit')return tsEditor();
  if(tsV.v==='view'&&TSK[tsV.i])return tsView(tsV.i);
  const TSX=TSK.filter(tsXemDuoc);
  const th=T0.slice(0,7),cnt=s=>TSX.filter(t=>t.st===s).length;
  return `<div class="ph"><h1>Thông số kỹ thuật (TSKT)</h1><span class="stamp">${TSX.length} bảng TSKT</span><div class="sp"></div>
    <button class="btn pri" onclick="tsNew('')">${svg('plus',15,2.2)} Tạo TSKT</button></div>
  <div class="kpis">
    <div class="kpi"><div>Bảng TSKT</div><div class="n">${TSX.length}</div></div>
    <div class="kpi warn"><div>Nháp – chưa gửi</div><div class="n">${cnt('Nháp')+cnt('Đã duyệt')}</div></div>
    <div class="kpi ok"><div>Khách hàng có TSKT</div><div class="n">${new Set(TSX.map(t=>t.kh).filter(Boolean)).size}</div></div>
    <div class="kpi bad"><div>Đã gửi tháng này</div><div class="n">${TSX.filter(t=>t.st==='Đã gửi'&&t.ngay.startsWith(th)).length}</div></div>
  </div>
  <div class="toolbar"><label class="inp" style="min-width:min(420px,100%)">${svg('search',15)}<input placeholder="Tìm mã TSKT, khách hàng, cơ sở y tế, sản phẩm…" value="${escH(tsQ)}" oninput="tsQ=this.value;$('#tsTb').innerHTML=tsRows()"></label></div>
  <div class="chips">${['',...TS_ST].map(s=>`<span class="chip ${s===tsSt?'on':''}" onclick="tsSt='${s}';draw()">${s||'Tất cả'} <b>${s?cnt(s):TSX.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Mã TSKT</th><th>Ngày</th><th>Khách hàng / Cơ sở y tế</th><th>Mặt hàng</th><th style="text-align:right">Số mặt hàng</th><th>Ghi chú</th><th>Người lập</th><th>Trạng thái</th><th></th></tr></thead>
  <tbody id="tsTb">${tsRows()}</tbody></table></div>`;
}
function tsRows(){
  const q=noD(tsQ);
  return TSK.map((t,i)=>({t,i})).filter(({t})=>tsXemDuoc(t)&&(!tsSt||t.st===tsSt)&&(!q||noD([t.so,t.kh,t.csyt,t.gc,...t.items.map(x=>{const s=spOf(x.ma);return s.ma+' '+s.model+' '+s.ten})].join(' ')).includes(q)))
    .sort((a,b)=>b.t.ngay.localeCompare(a.t.ngay)||b.t.so.localeCompare(a.t.so))
    .map(({t,i})=>`<tr style="cursor:pointer" onclick="tsOpen(${i})"><td><a>${escH(t.so)}</a></td><td>${dmy(t.ngay)}</td><td style="white-space:normal;min-width:180px"><b style="font-weight:600">${escH(t.kh)}</b>${t.csyt?`<br><span style="color:var(--muted)">CSYT: ${escH(t.csyt)}</span>`:''}</td>
      <td style="white-space:normal;min-width:200px">${t.items.map(x=>escH(spOf(x.ma).ten)).join(', ')}</td><td class="num"><b>${t.items.length}</b></td>
      <td style="white-space:normal;max-width:220px;color:var(--muted)">${escH(t.gc||'')}</td><td>${escH(t.nl)}</td><td>${badge(t.st,TS_C)}</td>
      <td onclick="event.stopPropagation()"><button class="btn" style="padding:4px 10px" onclick="tsEdit(${i})">Sửa</button></td></tr>`).join('')
    ||'<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:30px">Không có TSKT phù hợp</td></tr>';
}
const tsNextSo=()=>{const y=T0.slice(0,4),n=Math.max(0,...TSK.filter(t=>t.so.includes('-'+y+'-')).map(t=>+t.so.split('-').pop()));return `TSKT-${y}-${String(n+1).padStart(3,'0')}`};
function tsOpen(i){tsV={v:'view',i};draw();scrollTo(0,0)}
function tsBack(){tsV={v:'list'};draw()}
function tsNew(ma){spcQ={bg:'',ts:''};tsD={so:tsNextSo(),ngay:T0,kh:'',csyt:'',gc:'',st:'Nháp',nl:ME,items:ma?[{ma,ts:tsSpec(ma)}]:[]};tsV={v:'edit',i:-1};draw();scrollTo(0,0)}
function tsEdit(i){if(!tsXemDuoc(TSK[i])){toast('TSKT này không thuộc phạm vi của bạn');return}spcQ={bg:'',ts:''};tsD=JSON.parse(JSON.stringify(TSK[i]));tsV={v:'edit',i};draw();scrollTo(0,0)}
function tsDup(i){if(!tsXemDuoc(TSK[i])){toast('TSKT này không thuộc phạm vi của bạn');return}spcQ={bg:'',ts:''};tsD=JSON.parse(JSON.stringify(TSK[i]));Object.assign(tsD,{so:tsNextSo(),ngay:T0,kh:'',csyt:'',st:'Nháp',drive:null});tsV={v:'edit',i:-1};draw();toast('Đã nhân bản – chọn khách hàng / CSYT mới rồi lưu');scrollTo(0,0)}
function tsEditor(){
  const t=tsD;
  return `<div class="ph"><button class="btn" onclick="tsBack()">‹ Danh sách</button><h1>${tsV.i<0?'Tạo bảng TSKT':'Sửa bảng TSKT'}</h1><span class="stamp">${escH(t.so)}</span>${badge(t.st,TS_C)}<div class="sp"></div>
    <button class="btn" onclick="tsBack()">Hủy</button><button class="btn" onclick="tsSave(false)">Lưu nháp</button><button class="btn pri" onclick="tsSave(true)">Lưu & đã gửi khách</button></div>
  <div class="ed">
    <div class="card gon"><h3>Thông tin chung</h3>
      <div class="fg gon">
        ${khPick(t,'tsD','tsKh')}
        <div><label>Ngày lập</label><input type="date" value="${t.ngay}" onchange="tsD.ngay=this.value"></div>
        <div><label>Người lập</label><input value="${escH(t.nl)}" readonly></div>
        <div><label>Cơ sở y tế</label><input list="tsCsL" value="${escH(t.csyt||'')}" oninput="tsD.csyt=this.value" placeholder="Bệnh viện / CSYT sử dụng">
          <datalist id="tsCsL">${[...new Set(KH_DS.map(c=>c.ten))].map(n=>`<option value="${escH(n)}">`).join('')}</datalist></div>
        <div class="w2"><label>Ghi chú</label><input value="${escH(t.gc||'')}" oninput="tsD.gc=this.value" placeholder="VD: Gửi kèm hồ sơ dự thầu gói vật tư xét nghiệm quý I/2027"></div>
      </div></div>
    <div class="card"><div class="ch"><h3>Hàng hóa & thông số kỹ thuật</h3></div>
      ${spChonHtml('ts')}<div id="tsItems">${tsItemsHtml()}</div></div>
  </div>`;
}
function tsItemsHtml(){
  return `<div style="overflow:auto"><table class="it"><thead><tr><th style="width:40px">STT</th><th>Sản phẩm</th><th>Hãng – nước SX</th><th>Phân loại / SLH</th><th>Quy cách</th><th>ĐVT</th><th style="width:40px"></th></tr></thead><tbody>${
    tsD.items.map((x,i)=>{const s=spOf(x.ma);return `<tr><td>${i+1}</td>
      <td style="min-width:260px"><b>${escH(x.ma)}</b> – ${escH(s.ten)}</td>
      <td>${escH(s.hang||'')}</td><td>${x.ma?escH([s.pl?'Loại '+s.pl:'',s.slh].filter(Boolean).join(' / ')):''}</td><td>${escH(s.qc||'')}</td><td>${escH(s.dvt||'')}</td>
      <td><button class="btn" style="padding:4px 8px" title="Bỏ chọn" onclick="tsD.items.splice(${i},1);tsItemsDraw()">×</button></td></tr>
      ${x.ma?`<tr class="tsct"><td></td><td colspan="6"><label style="font-size:12px;color:var(--muted)">Cấu hình, tính năng kỹ thuật cơ bản <span style="font-weight:400">(lấy từ sheet TSKT – sửa được)</span></label>
        <textarea rows="${Math.min(10,Math.max(3,x.ts.split('\n').length))}" style="width:100%;font-size:13px" oninput="tsD.items[${i}].ts=this.value">${escH(x.ts)}</textarea></td></tr>`:''}`}).join('')||'<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:16px">Tìm sản phẩm ở ô trên rồi tích chọn – sản phẩm được thêm vào đây</td></tr>'
  }</tbody></table></div>`;
}
function tsItemsDraw(){$('#tsItems').innerHTML=tsItemsHtml();spcVe('ts')}
function tsItem(i,ma){const x=tsD.items[i];x.ma=ma;x.ts=ma?tsSpec(ma):'';tsItemsDraw()}
function tsSave(duyet){
  const t=tsD;t.items=t.items.filter(x=>x.ma);t.drive=null; // nội dung đổi → tạo lại link Drive
  if(!t.kh.trim()){toast('Chưa nhập khách hàng');return}
  if(!t.items.length){toast('Chưa chọn sản phẩm nào – tìm và tích chọn sản phẩm');return}
  if(duyet)t.st='Đã gửi';let i=tsV.i;if(i<0){TSK.push(t);i=TSK.length-1}else TSK[i]=t;
  donLuuSync('ts',t);
  tsD=null;tsV={v:'view',i};draw();scrollTo(0,0);toast(duyet?'Đã lưu TSKT – đánh dấu đã gửi khách, đang tự tạo link Drive':'Đã lưu nháp TSKT – đang tự tạo link Drive');
}
const tsBr=v=>escH(v).replace(/\n/g,'<br>');
function tsDoc(t){
  const [y,m,d]=t.ngay.split('-');
  return `<div class="doc">
    <div class="lh"><div><b style="font-size:15px">${escH(COMPANY.ten)}</b><br>${COMPANY.dong.map(escH).join('<br>')}</div><div style="text-align:right">Số: <b>${escH(t.so)}</b><br><i>Hà Nội, ngày ${d} tháng ${m} năm ${y}</i></div></div>
    <h2>BẢNG THÔNG SỐ KỸ THUẬT</h2>
    <p>Kính gửi: <b>${escH(t.kh)}</b></p>${t.csyt?`
    <p>Cơ sở y tế sử dụng: <b>${escH(t.csyt)}</b></p>`:''}
    <p>${escH(COMPANY.ten)} xin gửi Quý đơn vị bảng thông số kỹ thuật các mặt hàng như sau:</p>
    <table><thead><tr><th>STT</th><th>Tên hàng hoá / Model</th><th>Hãng – nước SX</th><th>Phân loại / Số lưu hành</th><th>Quy cách</th><th>ĐVT</th><th>Cấu hình, tính năng kỹ thuật cơ bản</th></tr></thead><tbody>${
      t.items.map((x,i)=>{const s=spOf(x.ma);return `<tr><td style="text-align:center">${i+1}</td><td><b>${escH(s.ten)}</b><br>Model: ${escH(s.model)}</td><td>${escH(s.hang)}</td><td>${s.pl?'Loại '+escH(s.pl)+'<br>':''}${escH(s.slh||'')}</td><td>${escH(s.qc||'')}</td><td style="text-align:center">${escH(s.dvt)}</td><td style="font-size:12px;min-width:240px">${tsBr(x.ts)}</td></tr>`}).join('')}</tbody></table>
    ${t.gc?`<p><b>Ghi chú:</b> ${tsBr(t.gc)}</p>`:''}
    <p>Chúng tôi cam kết hàng hóa cung cấp đúng chủng loại, mới 100%, đáp ứng các thông số kỹ thuật nêu trên.</p>
    <div class="sg"><div>NGƯỜI LẬP<br><br><br><br>${escH(t.nl)}</div><div>ĐẠI DIỆN CÔNG TY<br><i style="font-weight:400">(Ký, ghi rõ họ tên, đóng dấu)</i></div></div>
  </div>`;
}
function tsText(t){return [`BẢNG THÔNG SỐ KỸ THUẬT ${t.so} – ngày ${dmy(t.ngay)}`,`Kính gửi: ${t.kh}`,t.csyt?'Cơ sở y tế: '+t.csyt:'',...t.items.map((x,i)=>{const s=spOf(x.ma);return `${i+1}. ${s.ten} / Model: ${s.model} – ${s.hang} – Loại ${s.pl} / ${s.slh||'chưa có SLH'} – Quy cách: ${s.qc||'—'} – ĐVT: ${s.dvt}\n${x.ts}`}),t.gc?'Ghi chú: '+t.gc:''].filter(Boolean).join('\n')}
/* ---- Link Google Drive gửi khách: bảng cột A–U của sheet TSKT, lấy theo mã SP ---- */
function tsAuRows(t){
  const H=SP_AU_H.length?SP_AU_H:SP_RAW[0].slice(0,21);
  return [H,...t.items.map(x=>{const s=spOf(x.ma);
    const r=s.au?s.au.slice():[s.ten,s.ttm||'',s.model,s.nhan||'',s.nam||'',s.nuoc||'',s.hangsx||s.hang,s.csh||'',s.mahs||'',s.pl,s.sopl||'',s.linkpl||'',s.slh,'',s.tuoi||'',s.qc||'',s.dvt,'',s.gia_ban?vnd(s.gia_ban):'','',''];
    r[17]=x.ts;return r})]}
const csvO=v=>{v=String(v??'');return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
const tsCsv=t=>tsAuRows(t).map(r=>r.map(csvO).join(',')).join('\r\n');
/* quy tắc lưu tên file: TSKT-KH-CSYT (không có CSYT thì TSKT-KH) */
const tsTen=t=>['TSKT',t.kh,t.csyt].map(x=>String(x||'').replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean).join('-');
let tsDang=0;
const tsMang=(o,k)=>{if(!o||typeof o!=='object')return;if(Array.isArray(o[k]))return o[k];for(const v of Object.values(o)){const x=tsMang(v,k);if(x)return x}};
const tsChuan=v=>String(v||'').normalize('NFC').replace(/\s+/g,' ').trim();
/* Sao chép nguyên file sheet TSKT (giữ định dạng), chỉ giữ dòng tiêu đề + các dòng theo mã SP, bỏ cột từ V trở đi */
async function tsBanSao(mcp,t,ten){
  const goc=driveId(SP_NGUON.link||SP_SHEET);if(!goc)throw new Error('Chưa có link sheet TSKT nguồn');
  const f=moGoi(await mcp.callTool('Google Drive','copy_file',{fileId:goc,title:ten}));
  const id=timKhoa(f,['id','fileId']);if(!id)throw new Error('Drive không trả về file sao chép');
  const info=moGoi(await mcp.callTool('Google Sheets','get_spreadsheet',{spreadsheetId:id,fields:['sheets.properties']}));
  const sh=(tsMang(info,'sheets')||[]).map(x=>x.properties||x),ws=sh.find(x=>/tskt/i.test(x.title||''))||sh[0];if(!ws)throw new Error('Không đọc được tab của file sao chép');
  const sid=ws.sheetId||0,nCot=(ws.gridProperties||{}).columnCount||35;
  const V=tsMang(moGoi(await mcp.callTool('Google Sheets','get_values',{spreadsheetId:id,range:`'${ws.title}'!A1:AH`})),'values')||[];
  const bo=v=>String(v||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase();
  const h=V.findIndex(r=>r.some(x=>/^model/.test(bo(x))));if(h<0)throw new Error('File sao chép không có dòng tiêu đề');
  const H=V[h].map(bo),cMa=H.findIndex(x=>/^mã sp$/.test(x)),cMo=H.findIndex(x=>/^model/.test(x)),cCh=H.findIndex(x=>/cấu hình/.test(x));
  const giu=new Map(),thieu=[];
  t.items.forEach(x=>{const s=spOf(x.ma);let r=V.findIndex((row,i)=>i>h&&cMa>=0&&tsChuan(row[cMa])===x.ma);
    if(r<0)r=V.findIndex((row,i)=>i>h&&tsChuan(row[cMo])===tsChuan(s.model));
    if(r<0)thieu.push(x.ma);else if(!giu.has(r))giu.set(r,x)});
  if(!giu.size)throw new Error('Không thấy mã SP nào trong sheet TSKT');
  const Q=[];
  // cấu hình đã sửa trong app → ghi vào cột R của bản sao
  if(cCh>=0)giu.forEach((x,r)=>{if(tsChuan(x.ts)!==tsChuan(V[r][cCh]))Q.push({updateCells:{start:{sheetId:sid,rowIndex:r,columnIndex:cCh},rows:[{values:[{userEnteredValue:{stringValue:x.ts}}]}],fields:'userEnteredValue'}})});
  // xoá dòng không thuộc bảng TSKT này (từ dưới lên)
  const xoa=[];for(let r=V.length-1;r>h;r--)if(!giu.has(r))xoa.push(r);
  for(let i=0;i<xoa.length;){let j=i;while(j+1<xoa.length&&xoa[j+1]===xoa[j]-1)j++;Q.push({deleteDimension:{range:{sheetId:sid,dimension:'ROWS',startIndex:xoa[j],endIndex:xoa[i]+1}}});i=j+1}
  if(nCot>21)Q.push({deleteDimension:{range:{sheetId:sid,dimension:'COLUMNS',startIndex:21,endIndex:nCot}}});
  sh.filter(x=>x.sheetId!==sid).forEach(x=>Q.push({deleteSheet:{sheetId:x.sheetId}}));
  await mcp.callTool('Google Sheets','update_spreadsheet',{spreadsheetId:id,requests:Q});
  return {id,link:timKhoa(f,['webViewLink','alternateLink'])||`https://docs.google.com/spreadsheets/d/${id}/edit`,thieu};
}
async function tsDrive(i){
  if(tsDang)return;const t=TSK[i];if(!t)return;tsDang=1;t.driveLoi='';draw();
  try{
    const mcp=!window.claude?null:await Promise.race([claude.use('mcp'),new Promise(r=>setTimeout(()=>r(null),6000))]).catch(()=>null);
    if(!mcp)throw new Error('Trang này chưa dùng được Google Drive – mở ADC eWork trong claude.ai, kết nối Google Drive, Google Sheets và cho phép trang dùng khi được hỏi');
    const ten=tsTen(t);
    let kq,form=true;
    try{kq=await tsBanSao(mcp,t,ten)}
    catch(e){if(e&&/auth|denied|not_granted|permission|consent/i.test((e.code||'')+' '+e.message))throw e;console.warn('Sao chép form TSKT lỗi, tạo bảng thường',e);form=false;
      const f=moGoi(await mcp.callTool('Google Drive','create_file',{title:ten,textContent:'﻿'+tsCsv(t),contentMimeType:'text/csv'}));
      const id=timKhoa(f,['id','fileId']);if(!id)throw new Error('Drive không trả về file mới');
      kq={id,link:timKhoa(f,['webViewLink','alternateLink'])||`https://docs.google.com/spreadsheets/d/${id}/edit`,thieu:[]}}
    let link=kq.link,ok=true;
    try{const sh=moGoi(await mcp.callTool('Google Drive','share_file',{fileId:kq.id,role:'reader',permissionId:'anyoneWithLink'}));link=timKhoa(sh,['shareableLink'])||link}catch(e){ok=false}
    t.drive={id:kq.id,link,ok,form,ngay:nowS(),thieu:kq.thieu};
    try{await navigator.clipboard.writeText(link)}catch(e){}
    toast((ok?'Đã tạo file Drive và sao chép link':'Đã tạo file Drive nhưng chưa chia sẻ được theo link – mở file và bấm Chia sẻ')+(kq.thieu.length?' · Không có trong sheet: '+kq.thieu.join(', '):''));
  }catch(e){t.driveLoi=String(e&&e.message||e);toast('Không tạo được link Drive: '+t.driveLoi)}
  tsDang=0;draw();
}
function tsDriveHtml(i){const t=TSK[i],d=t.drive;
  // tự tạo link khi mở bảng chưa có link (sau khi lưu / sửa)
  if(!d&&!t.driveLoi&&!tsDang)setTimeout(()=>{if(tsV.v==='view'&&tsV.i===i&&!TSK[i].drive)tsDrive(i)},50);
  return `<h3 style="margin:16px 0 8px">Link Google Drive gửi khách</h3>
  ${d?`<div style="font-size:13px;word-break:break-all;margin-bottom:8px"><a href="${escH(d.link)}" target="_blank" rel="noopener">${escH(d.link)}</a><br><small style="color:var(--muted)">${escH(d.ngay)} · ${d.form===false?'bảng thường (không sao chép được form)':'giữ form sheet TSKT, cột A–U'} · ${d.ok?'ai có link đều xem được':'chưa chia sẻ theo link – mở file để chia sẻ'}${d.thieu&&d.thieu.length?' · không có trong sheet: '+escH(d.thieu.join(', ')):''}</small></div>
    <div class="acts"><button class="btn pri" onclick="copyText(TSK[${i}].drive.link)">Sao chép link</button><button class="btn" onclick="tsDrive(${i})">Tạo lại file mới</button></div>`
  :t.driveLoi&&!tsDang?`<p style="color:var(--bad);font-size:12.5px;margin:0 0 8px">Chưa tạo được link: ${escH(t.driveLoi)}</p><div class="acts"><button class="btn pri" onclick="tsDrive(${i})">Thử lại</button></div>`
  :`<p style="color:var(--muted);font-size:13px;margin:0">⏳ Đang tự tạo link Drive…</p>`}`}
function tsSetSt(i,st){TSK[i].st=st;donLuuSync('ts',TSK[i]);draw();toast('Đã chuyển sang “'+st+'”')}
async function tsXoa(i){const t=TSK[i];if(!(typeof laAdmin==='function'&&laAdmin())){toast('Chỉ Admin mới xóa được TSKT');return}if(!t||!confirm('Xóa TSKT '+t.so+' của khách '+t.kh+'? Dữ liệu trên Sheet cũng bị xóa hẳn.'))return;const ok=await donXoaSync('ts',t);if(ok===false)return;TSK.splice(i,1);tsV={v:'list'};draw();toast('Đã xóa TSKT '+t.so)}
function tsView(i){
  const t=TSK[i],A=[];
  if(t.st==='Nháp'||t.st==='Đã duyệt')A.push(`<button class="btn pri" onclick="tsSetSt(${i},'Đã gửi')">Đánh dấu đã gửi khách</button>`,`<button class="btn" onclick="tsEdit(${i})">Sửa</button>`);
  A.push(`<button class="btn" onclick="tsDup(${i})">Nhân bản cho khách khác</button>`,`<button class="btn" onclick="copyText(tsText(TSK[${i}]))">Sao chép nội dung</button>`,`<button class="btn" onclick="mbXuat('tskt',TSK[${i}],tsTen(TSK[${i}]))">⬇ Tải file Word</button>`,`${(typeof laAdmin==='function'&&laAdmin())?'<button class="btn bad" onclick="tsXoa(${i})">Xóa TSKT</button>':''}`);
  return `<div class="ph"><button class="btn" onclick="tsBack()">‹ Danh sách</button><h1>${escH(t.so)}</h1>${badge(t.st,TS_C)}<span class="stamp">${escH(t.kh)}</span></div>
  <div class="vw">${tsDoc(t)}
    <div class="card side"><h3 style="margin-bottom:8px">Thông tin</h3>
      <div class="row2"><span>Khách hàng</span><b>${escH(t.kh)}</b></div>${t.csyt?`<div class="row2"><span>Cơ sở y tế</span><b>${escH(t.csyt)}</b></div>`:''}${t.nvpt?`<div class="row2"><span>NV phụ trách</span><b>${escH(t.nvpt)}</b></div>`:''}
      <div class="row2"><span>Số mặt hàng</span><b>${t.items.length}</b></div><div class="row2"><span>Ngày lập</span><b>${dmy(t.ngay)}</b></div><div class="row2"><span>Người lập</span><b>${escH(t.nl)}</b></div>
      ${t.gc?`<div style="margin-top:8px;font-size:13px"><span style="color:var(--muted)">Ghi chú</span><br>${tsBr(t.gc)}</div>`:''}
      <div class="acts">${A.join('')}</div>
      ${tsDriveHtml(i)}
    </div></div>`;
}
