/* ========== QUẢN TRỊ HỆ THỐNG – tài khoản & phân quyền 4 cấp ==========
   Ban Lãnh Đạo · Admin · Trưởng phòng · Nhân viên.
   Mỗi vai trò có phạm vi dữ liệu theo từng nghiệp vụ (Không / Của tôi / Của phòng / Toàn công ty / Toàn quyền) và các quyền đặc biệt.
   Bản demo: dữ liệu trong bộ nhớ; menu ảnh đại diện có "Xem như" để thử từng vai trò. */
const VT=[
  {k:'bld',ten:'Ban Lãnh Đạo',c:'#7c3aed',bg:'#f3eefe',mo:'Xem toàn bộ dữ liệu công ty, báo cáo tổng hợp; phê duyệt cấp cao (báo giá, hợp đồng, đề nghị). Không quản trị tài khoản.'},
  {k:'admin',ten:'Admin',c:'#dc2626',bg:'#fdecec',mo:'Quản trị hệ thống: tạo / khóa tài khoản, phân quyền, phòng ban, danh mục. Toàn quyền dữ liệu.'},
  {k:'tp',ten:'Trưởng phòng',c:'#d97706',bg:'#fff4e0',mo:'Xem và xử lý dữ liệu của phòng mình; giao việc, duyệt cấp phòng trước khi trình Ban Lãnh Đạo.'},
  {k:'nv',ten:'Nhân viên',c:'#2563eb',bg:'#eaf1ff',mo:'Làm việc trên dữ liệu của mình: khách hàng phụ trách, báo giá, hợp đồng, nhật ký; gửi duyệt lên Trưởng phòng.'}
];
const vtOf=k=>VT.find(v=>v.k===k)||VT[3];
const MUC=['Không','Của tôi','Của phòng','Toàn công ty','Toàn quyền'];
const MUC_CLS=['b-mute','b-pri','b-warn','b-ok','b-bad'];
// phạm vi dữ liệu theo nghiệp vụ: [bld, admin, tp, nv]
const PQ={
  'tong-quan':[3,4,2,1],'khach-hang':[3,4,2,1],'bao-gia':[3,4,2,1],'hop-dong':[3,4,2,1],'cong-viec':[3,4,2,1],
  'uq-thau':[3,4,2,1],'bao-cao':[3,4,2,1],'san-pham':[3,4,3,3],'cong-tac':[3,4,2,1],'de-nghi':[3,4,2,1],'ban-do':[3,4,2,1],'tai-khoan':[3,4,2,0]
};
const QDB=[ // quyền đặc biệt
  ['duyet_bg','Duyệt báo giá / TSKT',[1,1,1,0]],['duyet_hd','Duyệt & ký hợp đồng',[1,1,0,0]],['duyet_dn','Duyệt đề nghị thanh toán, công tác',[1,1,1,0]],
  ['gia_von','Xem giá vốn, lãi gộp',[1,1,0,0]],['xuat','Xuất dữ liệu (Excel, PDF)',[1,1,1,0]],['xoa','Xóa dữ liệu đã duyệt',[0,1,0,0]],['qt_tk','Quản trị tài khoản & phân quyền',[0,1,0,0]]
];
const VT_IDX={bld:0,admin:1,tp:2,nv:3};
let PHONG=['Ban Giám đốc','Phòng Kinh doanh 1','Phòng Kinh doanh 2','Phòng Kỹ thuật','Phòng Kế toán','Phòng Hành chính – IT'];
const tk=(id,ten,email,phong,chuc,vt,tt,last)=>({id,ten,email,sdt:'09'+String(10000000+id*7919).slice(0,8),phong,chuc,vt,tt:tt||'Hoạt động',last:last??-(id%5),tao:addD(T0,-400+id*17)});
let TK=[
  Object.assign(tk(15,'Admin KD06','kd06.adc@gmail.com','Phòng Hành chính – IT','Quản trị hệ thống','admin',0,0),{sdt:'',mk:'11507200aadee4fcb6a3e4538f56b371f26c2a115f33750f1da66f4c35074ceb'})
];
/* ---------- đăng nhập: email + mật khẩu (chỉ tài khoản đã đặt mật khẩu) ----------
   Mật khẩu lưu dạng băm SHA-256; mật khẩu Admin đặt / đổi trong bản demo lưu ở trình duyệt này. */
const lsG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},lsS=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
(()=>{let m={};try{m=JSON.parse(lsG('ew-mk')||'{}')}catch(e){}TK.forEach(t=>{const h=m[t.email.toLowerCase()];if(h)t.mk=h})})();
async function bamMk(email,mk){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('adc-ework|'+String(email).trim().toLowerCase()+'|'+mk));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function datMk(t,mk){t.mk=await bamMk(t.email,mk);let m={};try{m=JSON.parse(lsG('ew-mk')||'{}')}catch(e){}m[t.email.toLowerCase()]=t.mk;lsS('ew-mk',JSON.stringify(m))}
const daDangNhap=()=>{const id=+lsG('ew-dn');return !!(id&&TK.find(t=>t.id===id&&t.mk&&t.tt!=='Khóa'))};
function moDangNhap(loi){
  let o=document.getElementById('dnhap');if(!o){o=document.createElement('div');o.id='dnhap';document.body.appendChild(o)}
  o.style.cssText='position:fixed;inset:0;z-index:999;background:linear-gradient(135deg,#3d4fe0,#6b7bff);display:flex;align-items:center;justify-content:center;padding:16px';
  o.innerHTML=`<form onsubmit="event.preventDefault();xuLyDangNhap()" style="background:#fff;border-radius:16px;padding:30px 28px;width:min(380px,100%);box-shadow:0 20px 60px rgba(0,0,0,.25)">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px"><span style="width:38px;height:38px;border-radius:10px;background:#3d4fe0;color:#fff;display:grid;place-items:center;font-weight:800;font-size:20px">A</span><div><b style="font-size:19px">ADC eWork</b><div style="color:#6b7280;font-size:12.5px">Đăng nhập để làm việc</div></div></div>
    <label style="font-size:13px;font-weight:600">Email</label><input id="dn_email" type="email" autocomplete="username" required style="width:100%;margin:6px 0 12px;padding:10px 12px;border:1px solid #d0d5e0;border-radius:8px;font:inherit">
    <label style="font-size:13px;font-weight:600">Mật khẩu</label><input id="dn_mk" type="password" autocomplete="current-password" required style="width:100%;margin:6px 0 8px;padding:10px 12px;border:1px solid #d0d5e0;border-radius:8px;font:inherit">
    <p id="dn_loi" style="color:#dc2626;font-size:12.5px;min-height:18px;margin:4px 0 10px">${loi?escH(loi):''}</p>
    <button class="btn pri" id="dn_btn" style="width:100%;justify-content:center;padding:11px">Đăng nhập</button>
    <p style="color:#9aa0ad;font-size:11.5px;margin:14px 0 0;text-align:center">Quên mật khẩu? Liên hệ Admin để đặt lại.</p></form>`;
  setTimeout(()=>{const e=document.getElementById('dn_email');e&&e.focus()},50);
}
async function xuLyDangNhap(){
  const em=$('#dn_email').value.trim().toLowerCase(),mk=$('#dn_mk').value,loi=$('#dn_loi'),t=TK.find(x=>x.email.toLowerCase()===em);
  if(!t||!t.mk||t.mk!==await bamMk(em,mk)){loi.textContent=t&&!t.mk?'Tài khoản này chưa được đặt mật khẩu – liên hệ Admin.':'Email hoặc mật khẩu chưa đúng.';return}
  if(t.tt==='Khóa'){loi.textContent='Tài khoản đã bị khóa.';return}
  CUR=t;t.last=0;if(t.tt==='Chờ kích hoạt')t.tt='Hoạt động';lsS('ew-dn',t.id);lsS('ew-cur',t.id);
  document.getElementById('dnhap').remove();veNguoiDung();route();toast('Xin chào '+t.ten);
}
function dangXuat(){dongMenuND();lsS('ew-dn',null);lsS('ew-cur',null);location.hash='tong-quan';$('#page').innerHTML='';moDangNhap()}
let NKHT=[ // nhật ký hệ thống
];
const ghiNK=(hd,dt)=>NKHT.unshift({t:T0+' '+new Date().toTimeString().slice(0,5),ai:CUR.ten,hd,dt});
let CUR=TK.find(t=>t.id===(+(lsG('ew-cur')||lsG('ew-dn')||15)))||TK.find(t=>t.id===15);
const quyen=id=>(PQ[id]||[3,4,2,1])[VT_IDX[CUR.vt]];
const coQ=k=>!!(QDB.find(q=>q[0]===k)||[,,[0,0,0,0]])[2][VT_IDX[CUR.vt]];
const viet2=t=>t.split(' ').slice(-2).map(w=>w[0]).join('').toUpperCase();
const avaHtml=(t,z=30)=>`<span class="ava2" style="width:${z}px;height:${z}px;font-size:${Math.round(z*.37)}px;background:${vtOf(t.vt).c}">${viet2(t.ten)}</span>`;
const vtBadge=k=>{const v=vtOf(k);return `<span class="badge" style="background:${v.bg};color:${v.c}">${v.ten}</span>`};
let tkQ='',tkVt='',tkPh='';

/* ---------- thanh trên: ảnh đại diện + menu "Xem như" ---------- */
function veNguoiDung(){
  const a=document.querySelector('.top .avatar');if(!a)return;
  a.textContent=viet2(CUR.ten);a.style.background=vtOf(CUR.vt).c;a.title=CUR.ten+' – '+vtOf(CUR.vt).ten;a.style.cursor='pointer';a.onclick=e=>{e.stopPropagation();moMenuND()};
  const br=document.querySelector('.top .branch');if(br)br.firstChild.textContent=CUR.phong+' ';
  const g=document.querySelector('.top .ico-btn[title="Thiết lập"],.top .ico-btn[title="Quản trị hệ thống"]');
  if(g){g.title='Quản trị hệ thống';g.href='#tai-khoan';g.style.display=quyen('tai-khoan')?'':'none'}
}
function moMenuND(){
  let m=document.getElementById('umenu');if(m){m.remove();return}
  m=document.createElement('div');m.id='umenu';m.className='umenu';
  if(window.EWORK_SSO){
    m.innerHTML=`<div style="display:flex;gap:10px;align-items:center;padding:14px 14px 12px">${avaHtml(CUR,40)}<div style="min-width:0"><b>${escH(CUR.ten)}</b><div style="color:var(--muted);font-size:12px">${escH(CUR.email)}</div><div style="margin-top:4px">${vtBadge(CUR.vt)} <span style="color:var(--muted);font-size:12px">${escH(CUR.phong)}</span></div></div></div>
      ${quyen('tai-khoan')?'<a href="#tai-khoan" onclick="dongMenuND()">⚙ Quản trị hệ thống</a>':''}
      <a href="javascript:dangXuat()">⎋ Đăng xuất</a>`;
    document.body.appendChild(m);return;
  }
  const mau=VT.map(v=>TK.find(t=>t.vt===v.k&&t.tt==='Hoạt động')).filter(Boolean);
  m.innerHTML=`<div style="display:flex;gap:10px;align-items:center;padding:14px 14px 12px">${avaHtml(CUR,40)}<div style="min-width:0"><b>${escH(CUR.ten)}</b><div style="color:var(--muted);font-size:12px">${escH(CUR.email)}</div><div style="margin-top:4px">${vtBadge(CUR.vt)} <span style="color:var(--muted);font-size:12px">${escH(CUR.phong)}</span></div></div></div>
    ${mau.length>1?`<div class="umh">Xem như vai trò khác (bản demo)</div>
    ${mau.map(t=>`<a href="javascript:xemNhu(${t.id})" class="${t.id===CUR.id?'on':''}">${avaHtml(t,26)}<span style="flex:1;min-width:0"><b style="font-weight:600">${escH(t.ten)}</b><br><span style="color:var(--muted);font-size:12px">${vtOf(t.vt).ten} · ${escH(t.phong)}</span></span>${t.id===CUR.id?'✓':''}</a>`).join('')}`:''}
    <div class="umh" style="border-top:1px solid var(--line)"></div>
    ${quyen('tai-khoan')?'<a href="#tai-khoan" onclick="dongMenuND()">⚙ Quản trị hệ thống</a>':''}
    <a href="javascript:dangXuat()">⎋ Đăng xuất</a>`;
  document.body.appendChild(m);
}
function dongMenuND(){const m=document.getElementById('umenu');if(m)m.remove()}
addEventListener('click',e=>{if(!e.target.closest('#umenu'))dongMenuND()});
function xemNhu(id){
  CUR=TK.find(t=>t.id===id);try{localStorage.setItem('ew-cur',id)}catch(e){}
  dongMenuND();veNguoiDung();
  const cur=(location.hash.slice(1)||'tong-quan').replace(/-t\d+$/,'');
  if(!quyen(cur))location.hash='tong-quan';else draw();
  toast(`Đang xem như ${CUR.ten} – ${vtOf(CUR.vt).ten}`);
}
function pgKhongQuyen(m){return `<div class="card" style="max-width:520px;margin:60px auto;text-align:center;padding:36px">
  <div style="font-size:40px">🔒</div><h2 style="margin:10px 0 6px">Không có quyền truy cập</h2>
  <p style="color:var(--muted)">Vai trò <b>${vtOf(CUR.vt).ten}</b> chưa được cấp quyền vào <b>${escH(m?m.n:'mục này')}</b>. Liên hệ Admin để được cấp quyền.</p>
  <a class="btn pri" href="#tong-quan" style="display:inline-flex;margin-top:8px">Về Tổng quan</a></div>`}
const scopeChip=id=>{const q=quyen(id);return q?`<span class="scope" title="Phạm vi dữ liệu của vai trò ${vtOf(CUR.vt).ten}">${avaHtml(CUR,20)} ${vtOf(CUR.vt).ten} · <b>${MUC[q]}</b></span>`:''};

/* ---------- trang Quản trị hệ thống ---------- */
function pgTaiKhoan(sub){
  const q=quyen('tai-khoan');if(!q)return pgKhongQuyen({n:'Quản trị hệ thống'});
  return [pgTkDs,pgPhanQuyen,pgPhongBan,pgMauBieu,pgNkht][sub]?.()||pgTkDs();
}
const laAdmin=()=>quyen('tai-khoan')>=4;
const tkThay=()=>CUR.vt==='tp'?TK.filter(t=>t.phong===CUR.phong):TK; // trưởng phòng chỉ thấy phòng mình
function pgTkDs(){
  const ds=tkThay(),ad=laAdmin();
  return `<div class="ph"><h1>Tài khoản hệ thống</h1><span class="stamp">${ds.length} tài khoản${CUR.vt==='tp'?' · '+escH(CUR.phong):''}</span><div class="sp"></div>
    ${ad?`<button class="btn pri" onclick="tkForm()">+ Tạo tài khoản</button>`:`<span class="badge b-mute">Chỉ xem – Admin mới tạo / sửa tài khoản</span>`}</div>
  <div class="kpis">${VT.map(v=>`<div class="kpi" style="border-left-color:${v.c}"><div>${v.ten}</div><div class="n">${ds.filter(t=>t.vt===v.k).length}</div></div>`).join('')}</div>
  <div class="toolbar"><label class="inp" style="min-width:min(360px,100%)">${svg('search',15)}<input placeholder="Tìm tên, email, chức danh…" value="${escH(tkQ)}" oninput="tkQ=this.value;$('#tkTb').innerHTML=tkRows()"></label>
    ${CUR.vt==='tp'?'':`<select class="sel" onchange="tkPh=this.value;$('#tkTb').innerHTML=tkRows()"><option value="">Tất cả phòng ban</option>${PHONG.map(p=>`<option ${p===tkPh?'selected':''}>${escH(p)}</option>`).join('')}</select>`}</div>
  <div class="chips">${['',...VT.map(v=>v.k)].map(k=>`<span class="chip ${k===tkVt?'on':''}" onclick="tkVt='${k}';draw()">${k?vtOf(k).ten:'Tất cả'} <b>${k?ds.filter(t=>t.vt===k).length:ds.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Người dùng</th><th>Phòng ban</th><th>Chức danh</th><th>Vai trò</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th>${ad?'<th style="width:1%"></th>':''}</tr></thead><tbody id="tkTb">${tkRows()}</tbody></table></div>`;
}
function tkRows(){
  const q=noD(tkQ),ad=laAdmin();
  return tkThay().filter(t=>(!tkVt||t.vt===tkVt)&&(!tkPh||t.phong===tkPh)&&(!q||noD([t.ten,t.email,t.chuc,t.phong].join(' ')).includes(q)))
    .map(t=>`<tr style="${t.tt==='Khóa'?'opacity:.6':''}"><td><div style="display:flex;gap:10px;align-items:center">${avaHtml(t,32)}<div><b style="font-weight:600">${escH(t.ten)}</b>${t.id===CUR.id?' <span class="badge b-pri">Bạn</span>':''}<br><span style="color:var(--muted)">${escH(t.email)}</span></div></div></td>
      <td>${escH(t.phong)}</td><td>${escH(t.chuc)}</td><td>${vtBadge(t.vt)}</td>
      <td><span class="badge ${t.tt==='Hoạt động'?'b-ok':t.tt==='Khóa'?'b-bad':'b-warn'}">${t.tt}</span></td>
      <td>${t.last==null?'<span style="color:var(--muted)">Chưa đăng nhập</span>':t.last===0?'Hôm nay':dmy(addD(T0,t.last))}</td>
      ${ad?`<td style="white-space:nowrap"><button class="btn" style="padding:4px 10px" onclick="tkForm(${t.id})">Sửa</button>
        <button class="btn" style="padding:4px 10px" onclick="tkPin(${t.id})" title="Đặt lại mã PIN">PIN</button>
        ${t.id!==CUR.id?`<button class="btn" style="padding:4px 10px" onclick="tkKhoa(${t.id})">${t.tt==='Khóa'?'Mở khóa':'Khóa'}</button>`:''}</td>`:''}</tr>`).join('')
    ||'<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:30px">Không có tài khoản phù hợp</td></tr>';
}
function tkForm(id){
  const t=id?TK.find(x=>x.id===id):{ten:'',email:'',sdt:'',phong:tkPh||PHONG[1],chuc:'',vt:'nv',tt:'Chờ kích hoạt'};
  $('#dTitle').textContent=id?'Sửa tài khoản':'Tạo tài khoản';
  const f=(k,l,v,ty)=>`<div class="fld"><label>${l}</label><input id="t_${k}" type="${ty||'text'}" value="${escH(v)}"></div>`;
  $('#dBody').innerHTML=f('ten','Họ và tên *',t.ten)+f('email','Email đăng nhập *',t.email,'email')+f('sdt','Số điện thoại',t.sdt)
    +`<div class="fld"><label>Phòng ban *</label><select id="t_phong">${PHONG.map(p=>`<option ${p===t.phong?'selected':''}>${escH(p)}</option>`).join('')}</select></div>`
    +f('chuc','Chức danh',t.chuc)
    +`<div class="fld"><label>Vai trò *</label><div class="vtpick">${VT.map(v=>`<label class="vtc"><input type="radio" name="t_vt" value="${v.k}" ${v.k===t.vt?'checked':''} ${id===CUR.id?'disabled':''}><span><b style="color:${v.c}">${v.ten}</b><br><small>${v.mo}</small></span></label>`).join('')}</div>
      ${id===CUR.id?'<small style="color:var(--muted)">Không tự đổi vai trò của chính mình.</small>':''}</div>
    ${laAdmin()||id===CUR.id?`<div class="fld"><label>${id&&t.mk?'Đặt lại mật khẩu (để trống nếu không đổi)':'Mật khẩu đăng nhập'}</label><input id="t_mk" type="password" autocomplete="new-password" placeholder="Tối thiểu 8 ký tự"></div>`:''}
    ${id?'':'<p style="color:var(--muted);font-size:12.5px">Đặt mật khẩu để người dùng đăng nhập được ngay; để trống thì tài khoản ở trạng thái “Chờ kích hoạt”.</p>'}`;
  $('#dSave').onclick=async()=>{
    const mkM=$('#t_mk')?$('#t_mk').value:'';if(mkM&&mkM.length<8){toast('Mật khẩu tối thiểu 8 ký tự');return}
    const v=k=>$('#t_'+k).value.trim(),vt=(document.querySelector('input[name=t_vt]:checked')||{}).value||t.vt;
    if(!v('ten')||!v('email')){toast('Nhập họ tên và email');return}
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email'))){toast('Email chưa đúng');return}
    if(TK.some(x=>x.email.toLowerCase()===v('email').toLowerCase()&&x.id!==id)){toast('Email này đã có tài khoản');return}
    const tpCu=vt==='tp'&&TK.find(x=>x.vt==='tp'&&x.phong===v('phong')&&x.id!==id&&x.tt!=='Khóa');
    if(id){const cu=vtOf(t.vt).ten;const emCu=t.email;Object.assign(t,{ten:v('ten'),email:v('email'),sdt:v('sdt'),phong:v('phong'),chuc:v('chuc'),vt});if(mkM)await datMk(t,mkM);else if(t.mk&&emCu.toLowerCase()!==t.email.toLowerCase())t.mk=null;
      ghiNK(cu!==vtOf(vt).ten?'Đổi vai trò':'Sửa tài khoản',`${t.ten}${cu!==vtOf(vt).ten?`: ${cu} → ${vtOf(vt).ten}`:''}`);closeDrawer();toast('Đã lưu tài khoản');}
    else{const n={id:Math.max(...TK.map(x=>x.id))+1,ten:v('ten'),email:v('email'),sdt:v('sdt'),phong:v('phong'),chuc:v('chuc')||vtOf(vt).ten,vt,tt:'Chờ kích hoạt',last:null,tao:T0};
      if(mkM){await datMk(n,mkM);n.tt='Hoạt động'}TK.push(n);ghiNK('Tạo tài khoản',`${n.ten} – ${vtOf(vt).ten}, ${n.phong}`);closeDrawer();toast(mkM?`Đã tạo tài khoản ${n.email} – đăng nhập được ngay`:'Đã tạo tài khoản (chờ kích hoạt – chưa có mật khẩu)');}
    if(tpCu)setTimeout(()=>toast(`Lưu ý: ${v('phong')} đã có Trưởng phòng ${tpCu.ten}`),2600);
    draw();
  };
  openDrawer();
}
function tkKhoa(id){const t=TK.find(x=>x.id===id);t.tt=t.tt==='Khóa'?'Hoạt động':'Khóa';ghiNK(t.tt==='Khóa'?'Khóa tài khoản':'Mở khóa tài khoản',t.ten);draw();toast((t.tt==='Khóa'?'Đã khóa ':'Đã mở khóa ')+t.ten)}
function tkPin(id){const t=TK.find(x=>x.id===id),p=String(Math.floor(1000+Math.random()*9000));ghiNK('Đặt lại mã PIN',t.ten);toast(`PIN tạm mới của ${t.ten}: ${p} – đã gửi tới ${t.email}`)}

function pgPhanQuyen(){
  const ad=laAdmin(),mods=[...MODS.map(m=>[m.id,m.n,m.ic]),['tai-khoan','Quản trị hệ thống','set']];
  return `<div class="ph"><h1>Vai trò & phân quyền</h1><div class="sp"></div>${ad?'<span class="badge b-ok">Bấm vào ô để đổi quyền</span>':'<span class="badge b-mute">Chỉ xem</span>'}</div>
  <div class="vtgrid">${VT.map(v=>`<div class="card" style="border-top:3px solid ${v.c}"><div style="display:flex;justify-content:space-between;align-items:center"><b style="color:${v.c};font-size:15px">${v.ten}</b><span style="color:var(--muted)">${TK.filter(t=>t.vt===v.k).length} người</span></div><p style="color:var(--muted);margin:6px 0 0;font-size:12.5px;line-height:1.5">${v.mo}</p></div>`).join('')}</div>
  <div class="card" style="margin-top:14px"><h3 style="margin-bottom:4px">Phạm vi dữ liệu theo nghiệp vụ</h3>
    <p style="color:var(--muted);margin:0 0 10px;font-size:12.5px"><b>Không</b>: ẩn nghiệp vụ · <b>Của tôi</b>: dữ liệu mình tạo / phụ trách · <b>Của phòng</b>: dữ liệu cả phòng · <b>Toàn công ty</b>: xem và xử lý mọi dữ liệu · <b>Toàn quyền</b>: thêm cả cấu hình, xóa</p>
    <div class="tbl-wrap" style="box-shadow:none"><table class="pq"><thead><tr><th>Nghiệp vụ</th>${VT.map(v=>`<th style="text-align:center;color:${v.c}">${v.ten}</th>`).join('')}</tr></thead><tbody>
    ${mods.map(([id,n,ic])=>`<tr><td><span style="display:inline-flex;gap:8px;align-items:center">${svg(ic,16)} ${escH(n)}</span></td>${VT.map((v,j)=>{const q=(PQ[id]||[3,4,2,1])[j];
      return `<td style="text-align:center">${ad&&!(id==='tai-khoan'&&v.k==='admin')?`<select class="pqs ${MUC_CLS[q]}" onchange="pqDoi('${id}',${j},+this.value)">${MUC.map((m,i)=>`<option value="${i}" ${i===q?'selected':''}>${m}</option>`).join('')}</select>`:`<span class="badge ${MUC_CLS[q]}">${MUC[q]}</span>`}</td>`}).join('')}</tr>`).join('')}
    </tbody></table></div></div>
  <div class="card" style="margin-top:14px"><h3 style="margin-bottom:10px">Quyền đặc biệt</h3>
    <div class="tbl-wrap" style="box-shadow:none"><table class="pq"><thead><tr><th>Quyền</th>${VT.map(v=>`<th style="text-align:center;color:${v.c}">${v.ten}</th>`).join('')}</tr></thead><tbody>
    ${QDB.map(([k,n,a])=>`<tr><td>${escH(n)}</td>${VT.map((v,j)=>`<td style="text-align:center"><input type="checkbox" ${a[j]?'checked':''} ${ad&&!(k==='qt_tk'&&v.k==='admin')?`onchange="qdbDoi('${k}',${j},this.checked)"`:'disabled'} style="width:17px;height:17px"></td>`).join('')}</tr>`).join('')}
    </tbody></table></div></div>`;
}
function pqDoi(id,j,v){const cu=PQ[id][j];PQ[id][j]=v;const n=id==='tai-khoan'?'Quản trị hệ thống':MODS.find(m=>m.id===id).n;ghiNK('Đổi phân quyền',`${VT[j].ten} · ${n}: ${MUC[cu]} → ${MUC[v]}`);veNguoiDung();draw();toast(`${VT[j].ten} · ${n}: ${MUC[v]}`)}
function qdbDoi(k,j,v){const q=QDB.find(x=>x[0]===k);q[2][j]=v?1:0;ghiNK('Đổi quyền đặc biệt',`${VT[j].ten} · ${q[1]}: ${v?'bật':'tắt'}`);toast(`${VT[j].ten} · ${q[1]}: ${v?'bật':'tắt'}`)}

function pgPhongBan(){
  const ad=laAdmin(),ds=CUR.vt==='tp'?[CUR.phong]:PHONG;
  return `<div class="ph"><h1>Phòng ban</h1><span class="stamp">${ds.length} phòng ban</span><div class="sp"></div>${ad?'<button class="btn pri" onclick="pbThem()">+ Thêm phòng ban</button>':''}</div>
  <div class="pbgrid">${ds.map(p=>{const ns=TK.filter(t=>t.phong===p),tp=ns.filter(t=>t.vt==='tp'||t.vt==='bld');
    return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:15px">${escH(p)}</b><span class="badge b-pri">${ns.length} người</span></div>
      <div style="margin:10px 0;color:var(--muted);font-size:12.5px">${p==='Ban Giám đốc'?'Lãnh đạo':'Trưởng phòng'}: <b style="color:var(--text)">${tp.length?tp.map(t=>escH(t.ten)).join(', '):'<span style="color:var(--bad)">Chưa có</span>'}</b></div>
      <div style="display:flex;flex-wrap:wrap;gap:4px">${ns.map(t=>`<span title="${escH(t.ten)} – ${vtOf(t.vt).ten}" style="${t.tt==='Khóa'?'opacity:.4':''}">${avaHtml(t,30)}</span>`).join('')}</div>
      ${ad?`<div style="margin-top:12px;display:flex;gap:8px"><button class="btn" style="padding:4px 10px" onclick="tkPh='${escH(p)}';tkVt='';location.hash='tai-khoan'">Xem tài khoản</button><button class="btn" style="padding:4px 10px" onclick="tkPh='${escH(p)}';tkForm()">+ Thêm người</button></div>`:''}</div>`}).join('')}</div>`;
}
function pbThem(){
  $('#dTitle').textContent='Thêm phòng ban';
  $('#dBody').innerHTML='<div class="fld"><label>Tên phòng ban *</label><input id="pb_ten" placeholder="vd: Phòng Kinh doanh 3"></div>';
  $('#dSave').onclick=()=>{const n=$('#pb_ten').value.trim();if(!n){toast('Nhập tên phòng ban');return}if(PHONG.includes(n)){toast('Đã có phòng ban này');return}
    PHONG.push(n);ghiNK('Thêm phòng ban',n);closeDrawer();draw();toast('Đã thêm '+n)};
  openDrawer();
}
function pgNkht(){
  return `<div class="ph"><h1>Nhật ký hệ thống</h1><span class="stamp">${NKHT.length} thao tác</span></div>
  <div class="tbl-wrap"><table><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody>
  ${NKHT.map(n=>`<tr><td style="white-space:nowrap">${dmy(n.t.slice(0,10))} ${n.t.slice(11)}</td><td>${escH(n.ai)}</td><td><b style="font-weight:600">${escH(n.hd)}</b></td><td>${escH(n.dt)}</td></tr>`).join('')}</tbody></table></div>`;
}
