/* ========== CÔNG TÁC – Tờ trình công tác (mẫu FOM318, phiên bản A01, hiệu lực 17/08/2026) ==========
   Lập tờ trình → gửi duyệt → Trưởng bộ phận → Kế toán trưởng (TCKT) → Giám đốc phê duyệt. In ra A4 đúng mẫu FOM318.
   Lưu trên trình duyệt (localStorage 'ew-ct') như báo giá / hợp đồng. Phần quyết toán chi phí và tạm ứng ở cuối file. */
const CT_MAU={ma:'FOM318',pb:'A01',hl:'17/08/2026',nv:'Nhân sự',bm:'B'};
const CT_KP=[['ve','Vé máy bay/đi lại'],['ks','Khách sạn'],['an','Ăn'],['tk','Tiếp khách'],['khac','Chi phí khác']];
const CT_KY=[['nl','Người lập'],['tbp','Trưởng Bộ phận'],['tckt','TCKT'],['pd','Phê duyệt']];
// bước duyệt: trạng thái chờ → ô ký → vai trò được ký
// Người duyệt theo chức danh của tài khoản (Quản trị › Tài khoản › Chức danh):
//   Trưởng bộ phận = vai trò Trưởng phòng của đúng bộ phận thực hiện; TCKT = Kế toán trưởng; Phê duyệt = Giám đốc / Tổng giám đốc (không gồm Phó GĐ)
const ctChuc=t=>String(t&&t.chuc||'').normalize('NFC').trim().toLowerCase();
const CT_AI={
  tbp:{ten:'Trưởng bộ phận',dk:(t,c)=>t.vt==='tp'&&(!c.bp||t.phong===c.bp)},
  tckt:{ten:'Kế toán trưởng',dk:t=>/kế toán trưởng/.test(ctChuc(t))},
  pd:{ten:'Giám đốc',dk:t=>/^(tổng )?giám đốc\b/.test(ctChuc(t))}};
// Admin được duyệt thay mọi bước (tự duyệt khi chưa có người duyệt)
const ctAdmin=(t=CUR)=>!!t&&t.vt==='admin';
const ctVaiKy=(b,t,x)=>ctAdmin(t)&&!CT_AI[b[1]].dk(t,x)?'Admin (thay '+CT_AI[b[1]].ten+')':CT_AI[b[1]].ten;
const CT_BUOC=[['Chờ Trưởng BP duyệt','tbp'],['Chờ Kế toán trưởng duyệt','tckt'],['Chờ Giám đốc phê duyệt','pd']];
const CT_ST=['Nháp',...CT_BUOC.map(b=>b[0]),'Đã duyệt','Từ chối'];
const CT_C={'Nháp':'b-mute','Đã duyệt':'b-ok','Từ chối':'b-bad'};CT_BUOC.forEach(b=>CT_C[b[0]]='b-warn');
let CTS=dlNap('ew-ct');
CTS.forEach(c=>{c.st=({'Chờ TCKT duyệt':'Chờ Kế toán trưởng duyệt','Chờ BGĐ phê duyệt':'Chờ Giám đốc phê duyệt'})[c.st]||c.st});
(()=>{let luu=JSON.stringify(CTS),bao=false;const ghi=()=>{let j;try{j=JSON.stringify(CTS)}catch(e){return}if(j===luu)return;
  try{localStorage.setItem('ew-ct',j);luu=j;bao=false}catch(e){if(!bao){bao=true;toast('Không lưu được tờ trình – bộ nhớ trình duyệt đã đầy')}}};
  setInterval(ghi,3000);addEventListener('pagehide',ghi);document.addEventListener('visibilitychange',()=>{if(document.hidden)ghi()});window.ctGhi=ghi})();
let ctV={v:'list'},ctD=null,ctQ='',ctSt='';
const ctTien=n=>n?fmt(Math.round(+n)):'';
const ctTong=c=>CT_KP.reduce((s,[k])=>s+(+c.kp[k]||0),0);
const ctSoNgay=c=>c.tu&&c.den&&c.den>=c.tu?Math.round((new Date(c.den)-new Date(c.tu))/864e5)+1:0;
const ctCuaToi=c=>c.nl===ME||c.npt===ME||c.tv.some(x=>x.ten===ME);
const ctThay=()=>CTS.map((c,i)=>({c,i})).filter(({c})=>quyen('cong-tac')!==1||ctCuaToi(c));
function ctNguoi(){const S=new Set();(typeof TK!=='undefined'?TK:[]).forEach(t=>t.ten&&S.add(t.ten));
  (typeof KH_DS!=='undefined'?KH_DS:[]).forEach(o=>{const n=Array.isArray(o)?o[0]:o&&o.nv;if(n&&!/^(CSS|Đối tác)$/i.test(n))S.add(n)});return [...S].sort((a,b)=>a.localeCompare(b,'vi'))}
function ctSoTiep(){const y=T0.slice(0,4);let n=0;CTS.forEach(c=>{const m=/^CT-(\d{4})-(\d+)$/.exec(c.so);if(m&&m[1]===y)n=Math.max(n,+m[2])});return `CT-${y}-${String(n+1).padStart(3,'0')}`}
function ctBuocCho(c){return CT_BUOC.find(b=>b[0]===c.st)}
function ctDuocKy(c,t){t=t||CUR;const b=ctBuocCho(c);return !!b&&!!t&&t.tt!=='Khóa'&&(CT_AI[b[1]].dk(t,c)||ctAdmin(t))}
// tên những người được duyệt bước đang chờ (để người lập biết đang chờ ai)
function ctNguoiDuyet(c){const b=ctBuocCho(c);return b?(typeof TK!=='undefined'?TK:[]).filter(t=>t.tt!=='Khóa'&&CT_AI[b[1]].dk(t,c)).map(t=>t.ten):[]}

function pgCongTac(sub){
  if(sub===1)return ctLich();
  if(sub===2)return tuTrang();
  if(sub===3)return qtTrang();
  if(ctV.v==='edit'&&ctD)return ctEditor();
  if(ctV.v==='view'&&CTS[ctV.i])return ctXem(ctV.i);
  const L=ctThay().map(x=>x.c),th=T0.slice(0,7),cnt=s=>L.filter(c=>c.st===s).length;
  const cho=L.filter(c=>ctBuocCho(c)).length,dangDi=L.filter(c=>c.st==='Đã duyệt'&&c.tu<=T0&&c.den>=T0).length;
  const toiDuyet=CTS.filter(c=>ctDuocKy(c)).length;
  return `<div class="ph"><h1>Tờ trình công tác</h1><span class="stamp">Mẫu ${CT_MAU.ma} · ${L.length} tờ trình</span><div class="sp"></div>
    <button class="btn pri" onclick="ctMoi()">${svg('plus',15,2.2)} Lập tờ trình</button></div>
  <div class="kpis">
    <div class="kpi"><div>Tờ trình tháng này</div><div class="n">${L.filter(c=>(c.tu||c.ngay).startsWith(th)).length}</div></div>
    <div class="kpi warn"><div>Đang chờ duyệt</div><div class="n">${cho}</div>${toiDuyet?`<div class="sub">${toiDuyet} chờ bạn duyệt</div>`:''}</div>
    <div class="kpi ok"><div>Đang đi công tác</div><div class="n">${dangDi}</div></div>
    <div class="kpi bad"><div>Kinh phí đã duyệt</div><div class="n">${ctTien(L.filter(c=>c.st==='Đã duyệt').reduce((s,c)=>s+ctTong(c),0))||0} <small>đ</small></div></div>
  </div>
  <div class="toolbar"><label class="inp" style="min-width:min(420px,100%)">${svg('search',15)}<input placeholder="Tìm số tờ trình, địa điểm, người tham gia, mục đích…" value="${escH(ctQ)}" oninput="ctQ=this.value;$('#ctTb').innerHTML=ctRows()"></label></div>
  <div class="chips">${['',...CT_ST].map(s=>`<span class="chip ${s===ctSt?'on':''}" onclick="ctSt='${s}';draw()">${s||'Tất cả'} <b>${s?cnt(s):L.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Số tờ trình</th><th>Thời gian</th><th style="text-align:right">Số ngày</th><th>Địa điểm</th><th>Người phụ trách</th><th>Thành phần</th><th style="text-align:right">Kinh phí dự kiến (đ)</th><th>Trạng thái</th></tr></thead>
  <tbody id="ctTb">${ctRows()}</tbody></table></div>`;
}
function ctRows(){
  const q=noD(ctQ);
  const l=ctThay().filter(({c})=>(!ctSt||c.st===ctSt)&&(!q||noD([c.so,c.dd,c.npt,c.md,c.bp,...c.tv.map(x=>x.ten)].join(' ')).includes(q)))
    .sort((x,y)=>(y.c.tu||'').localeCompare(x.c.tu||'')||y.c.so.localeCompare(x.c.so));
  return l.map(({c,i})=>`<tr style="cursor:pointer" onclick="ctMo(${i})"><td><a>${escH(c.so)}</a>${ctDuocKy(c)?' <span class="badge b-warn">Cần bạn duyệt</span>':''}</td>
    <td>${dmy(c.tu)} – ${dmy(c.den)}</td><td class="num">${ctSoNgay(c)||''}</td><td style="white-space:normal;min-width:180px">${escH(c.dd)}</td><td>${escH(c.npt)}</td>
    <td style="white-space:normal;min-width:160px">${c.tv.map(x=>escH(x.ten)).join(', ')}</td><td class="num"><b>${ctTien(ctTong(c))}</b></td><td>${badge(c.st,CT_C)}</td></tr>`).join('')
    ||`<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:22px">Chưa có tờ trình công tác nào${ctQ||ctSt?' khớp bộ lọc':''}. Bấm “Lập tờ trình” để tạo.</td></tr>`;
}

/* ---------- lập / sửa ---------- */
function ctMoi(){
  const phong=(CUR&&CUR.phong)||'';
  ctD={so:ctSoTiep(),ngay:T0,nl:ME,st:'Nháp',tu:addD(T0,1),den:addD(T0,2),dd:'',bp:phong,npt:ME,tv:[{ten:ME,bp:phong}],md:'',nd:'',
    kp:{ve:'',ks:'',an:'',tk:'',khac:''},ky:{},ls:[]};
  ctV={v:'edit',i:-1};draw();scrollTo(0,0);
}
function ctSua(i){ctD=JSON.parse(JSON.stringify(CTS[i]));ctV={v:'edit',i};draw();scrollTo(0,0)}
function ctMo(i){ctV={v:'view',i};draw();scrollTo(0,0)}
function ctVe(){ctV={v:'list'};ctD=null;draw()}
function ctEditor(){
  const c=ctD,ng=ctNguoi(),ph=typeof PHONG!=='undefined'?PHONG:[];
  return `<div class="ph"><button class="btn" onclick="ctVe()">‹ Danh sách</button><h1>${ctV.i<0?'Lập tờ trình công tác':'Sửa tờ trình công tác'}</h1><span class="stamp">${escH(c.so)}</span>${badge(c.st,CT_C)}<div class="sp"></div>
    <button class="btn" onclick="ctVe()">Hủy</button><button class="btn" onclick="ctLuu(false)">Lưu nháp</button><button class="btn pri" onclick="ctLuu(true)">Lưu & gửi duyệt</button></div>
  <datalist id="ctNg">${ng.map(n=>`<option value="${escH(n)}">`).join('')}</datalist><datalist id="ctPh">${ph.map(n=>`<option value="${escH(n)}">`).join('')}</datalist>
  <div class="ed ctf">
    <div class="card"><h3>1. Thông tin công tác</h3>
      <div class="fg">
        <div><label>Từ ngày <i>*</i></label><input type="date" value="${c.tu}" onchange="ctD.tu=this.value;ctSoNgayVe()"></div>
        <div><label>Đến ngày <i>*</i></label><input type="date" value="${c.den}" onchange="ctD.den=this.value;ctSoNgayVe()"></div>
        <div><label>Số ngày</label><input id="ctSn" value="${ctSoNgay(c)||''}" readonly></div>
        <div style="grid-column:1/-1"><label>Địa điểm <i>*</i></label><textarea rows="2" oninput="ctD.dd=this.value" placeholder="VD: Bệnh viện Đa khoa tỉnh Thanh Hóa, Trung tâm Y tế huyện Hoằng Hóa – Thanh Hóa">${escH(c.dd)}</textarea></div>
        <div><label>Bộ phận thực hiện <i>*</i></label><input list="ctPh" value="${escH(c.bp)}" oninput="ctD.bp=this.value"></div>
        <div><label>Người phụ trách <i>*</i></label><input list="ctNg" value="${escH(c.npt)}" oninput="ctD.npt=this.value"></div>
        <div><label>Người lập</label><input value="${escH(c.nl)}" readonly></div>
      </div></div>
    <div class="card"><div class="ch"><h3>2. Thành phần tham gia</h3><div class="sp"></div><button class="btn" onclick="ctD.tv.push({ten:'',bp:ctD.bp});ctTvVe()">${svg('plus',14,2.2)} Thêm người</button></div>
      <div id="ctTv">${ctTvHtml()}</div></div>
    <div class="card"><h3>3. Mục đích công tác <i>*</i></h3>
      <textarea class="ctta" rows="3" oninput="ctD.md=this.value" placeholder="VD: Giới thiệu sản phẩm xét nghiệm nhanh, làm việc với khoa Xét nghiệm về kế hoạch 2027…">${escH(c.md)}</textarea></div>
    <div class="card"><h3>4. Nội dung công tác <i>*</i></h3>
      <textarea class="ctta" rows="7" oninput="ctD.nd=this.value" placeholder="Lịch trình từng ngày, đơn vị / khách hàng làm việc, người gặp, công việc cụ thể…">${escH(c.nd)}</textarea></div>
    <div class="card"><h3>5. Kinh phí dự kiến</h3>
      <div style="overflow:auto"><table class="it ctkp"><thead><tr><th>Khoản mục</th><th style="width:220px;text-align:right">Dự kiến (đ)</th></tr></thead><tbody>
      ${CT_KP.map(([k,n])=>`<tr><td>${n}</td><td><input type="number" min="0" step="10000" style="text-align:right" value="${c.kp[k]}" oninput="ctD.kp.${k}=this.value;ctTongVe()"></td></tr>`).join('')}
      <tr class="ctsum"><td>Tổng cộng</td><td id="ctTong" class="num">${ctTien(ctTong(c))||0}</td></tr></tbody></table></div></div>
    <div class="card"><h3>6. Trách nhiệm thực hiện</h3>
      <p style="margin:0">Sau chuyến công tác, người phụ trách <b>${escH(c.npt||'…')}</b> sẽ báo cáo kết quả và quyết toán chi phí theo quy định của công ty.</p>
      <p style="margin:6px 0 0;color:var(--muted)">Gửi duyệt: Trưởng bộ phận → Kế toán trưởng (TCKT) → Giám đốc phê duyệt.</p></div>
  </div>`;
}
function ctTvHtml(){
  return `<div style="overflow:auto"><table class="it" style="min-width:520px"><thead><tr><th style="width:46px">TT</th><th>Họ tên</th><th>Bộ phận</th><th style="width:44px"></th></tr></thead><tbody>${
    ctD.tv.map((x,i)=>`<tr><td>${i+1}</td><td><input list="ctNg" value="${escH(x.ten)}" oninput="ctD.tv[${i}].ten=this.value" placeholder="Họ tên"></td>
    <td><input list="ctPh" value="${escH(x.bp)}" oninput="ctD.tv[${i}].bp=this.value"></td>
    <td><button class="btn" style="padding:4px 8px" title="Bỏ" onclick="ctD.tv.splice(${i},1);ctTvVe()">×</button></td></tr>`).join('')
    ||'<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:14px">Bấm “Thêm người”</td></tr>'}</tbody></table></div>`;
}
const ctTvVe=()=>{$('#ctTv').innerHTML=ctTvHtml()};
const ctTongVe=()=>{$('#ctTong').textContent=ctTien(ctTong(ctD))||0};
const ctSoNgayVe=()=>{$('#ctSn').value=ctSoNgay(ctD)||''};
function ctLuu(gui,chiGui){
  const c=ctD;c.tv=c.tv.map(x=>({ten:x.ten.trim(),bp:x.bp.trim()})).filter(x=>x.ten);
  ['dd','bp','npt','md','nd'].forEach(k=>c[k]=String(c[k]||'').trim());
  const loi=[];
  if(!c.tu||!c.den)loi.push('thời gian');else if(c.den<c.tu)loi.push('đến ngày phải sau từ ngày');
  if(!c.dd)loi.push('địa điểm');if(!c.bp)loi.push('bộ phận thực hiện');if(!c.npt)loi.push('người phụ trách');
  if(!c.tv.length)loi.push('ít nhất 1 người tham gia');if(gui&&!c.md)loi.push('mục đích');if(gui&&!c.nd)loi.push('nội dung');
  if(loi.length){toast('Còn thiếu: '+loi.join(', '));if(!c.tv.length)c.tv.push({ten:'',bp:c.bp});ctTvVe();return}
  const moi=ctV.i<0;c.ls=c.ls||[];if(!chiGui)c.ls.push({t:nowS(),ai:ME,ct:moi?'Lập tờ trình':'Sửa tờ trình'});
  if(c.st==='Từ chối')c.st='Nháp';
  if(gui){c.st=CT_BUOC[0][0];c.ky={nl:{ten:ME,ngay:T0}};c.lyDo='';c.ls.push({t:nowS(),ai:ME,ct:'Gửi duyệt'})}
  if(moi)CTS.push(c);else CTS[ctV.i]=c;
  const i=moi?CTS.length-1:ctV.i;ctD=null;ctV={v:'view',i};ctGhi();draw();scrollTo(0,0);toast(gui?'Đã gửi duyệt '+c.so:'Đã lưu nháp '+c.so);
}

/* ---------- xem / duyệt ---------- */
function ctXem(i){
  const c=CTS[i],b=ctBuocCho(c),duyet=ctDuocKy(c),sua=['Nháp','Từ chối'].includes(c.st)&&(c.nl===ME||CUR.vt==='admin');
  return `<div class="ph"><button class="btn" onclick="ctVe()">‹ Danh sách</button><h1>Tờ trình công tác</h1><span class="stamp">${escH(c.so)}</span>${badge(c.st,CT_C)}<div class="sp"></div>
    ${sua?`<button class="btn" onclick="ctXoa(${i})">Xóa</button><button class="btn" onclick="ctSua(${i})">Sửa</button><button class="btn" onclick="ctGuiLai(${i})">Gửi duyệt</button>`:''}
    ${b&&(c.nl===ME||CUR.vt==='admin')&&!duyet?`<button class="btn" onclick="ctThuHoi(${i})">Thu hồi</button>`:''}
    ${c.st==='Đã duyệt'?(()=>{const us=tuCuaCT(c.so);return us.length?`<button class="btn" onclick="tuMo(${us[us.length-1].i})">Tạm ứng ${escH(us[us.length-1].u.so)}</button>`:qtCua(c)<0&&(ctCuaToi(c)||CUR.vt==='admin')?`<button class="btn" onclick="tuMoi(${i})">Đề nghị tạm ứng</button>`:''})():''}
    ${c.st==='Đã duyệt'?(()=>{const j=qtCua(c);return j>=0?`<button class="btn" onclick="qtMo(${j})">Quyết toán ${escH(QTS[j].so)}</button>`:c.tu<=T0&&(ctCuaToi(c)||CUR.vt==='admin')?`<button class="btn" onclick="qtMoi(${i})">Lập quyết toán</button>`:''})():''}
    <button class="btn" onclick="ctSaoChep(${i})">Sao chép</button>
    <button class="btn pri" onclick="ctIn(${i})">${svg('dl',15)} In / PDF</button></div>
  ${duyet?`<div class="card ctduyet"><b>${escH(b[0])}</b> – bạn duyệt với vai trò <b>${ctVaiKy(b,CUR,c)}</b>.
    <div class="sp"></div><input id="ctLyDo" placeholder="Lý do (bắt buộc khi từ chối)"><button class="btn" onclick="ctTuChoi(${i})">Từ chối</button><button class="btn pri" onclick="ctDuyet(${i})">Duyệt</button></div>`:''}
  ${b&&!duyet?(()=>{const ds=ctNguoiDuyet(c);return `<div class="bcnote">Đang chờ <b>${CT_AI[b[1]].ten}${b[1]==='tbp'&&c.bp?' – '+escH(c.bp):''}</b> ${b[1]==='pd'?'phê duyệt':'duyệt'}${ds.length?': '+ds.map(escH).join(', '):'. <b style="color:var(--bad)">Chưa có tài khoản nào '+(b[1]==='tbp'?'là Trưởng phòng của bộ phận này':'có chức danh '+CT_AI[b[1]].ten)+'</b> – Admin vào Quản trị › Tài khoản để đặt.'}</div>`})():''}
  ${c.st==='Từ chối'&&c.lyDo?`<div class="bcnote" style="border-color:var(--bad)">Bị từ chối: ${escH(c.lyDo)}</div>`:''}
  <div class="card ctgiay">${ctGiay(c)}</div>
  <div class="card"><h3>Lịch sử</h3><table style="min-width:0"><tbody>${(c.ls||[]).slice().reverse().map(x=>`<tr><td style="width:150px;color:var(--muted)">${escH(x.t)}</td><td style="width:180px">${escH(x.ai)}</td><td>${escH(x.ct)}</td></tr>`).join('')}</tbody></table></div>`;
}
function ctGuiLai(i){const c=CTS[i];ctD=JSON.parse(JSON.stringify(c));ctV={v:'edit',i};ctLuu(true,true)}
function ctDuyet(i){const c=CTS[i],b=ctBuocCho(c);if(!b||!ctDuocKy(c))return;
  c.ky[b[1]]={ten:CUR.ten,ngay:T0};const k=CT_BUOC.indexOf(b);c.st=k<CT_BUOC.length-1?CT_BUOC[k+1][0]:'Đã duyệt';
  c.ls.push({t:nowS(),ai:ME,ct:ctVaiKy(b,CUR,c)+(b[1]==='pd'?' phê duyệt':' duyệt')});ctGhi();draw();toast(c.st==='Đã duyệt'?'Đã phê duyệt '+c.so:'Đã duyệt – chuyển '+c.st.toLowerCase())}
function ctTuChoi(i){const c=CTS[i],ld=($('#ctLyDo').value||'').trim();if(!ld){toast('Nhập lý do từ chối');$('#ctLyDo').focus();return}
  const b=ctBuocCho(c);c.st='Từ chối';c.lyDo=ld;c.ls.push({t:nowS(),ai:ME,ct:CT_AI[b[1]].ten+' từ chối: '+ld});ctGhi();draw();toast('Đã từ chối '+c.so)}
function ctThuHoi(i){const c=CTS[i];c.st='Nháp';c.ky={};c.ls.push({t:nowS(),ai:ME,ct:'Thu hồi để sửa'});ctGhi();draw();toast('Đã thu hồi '+c.so)}
function ctXoa(i){if(!confirm('Xóa tờ trình '+CTS[i].so+'?'))return;CTS.splice(i,1);ctGhi();ctVe();toast('Đã xóa')}
function ctSaoChep(i){const c=JSON.parse(JSON.stringify(CTS[i]));Object.assign(c,{so:ctSoTiep(),ngay:T0,nl:ME,st:'Nháp',ky:{},ls:[],lyDo:''});ctD=c;ctV={v:'edit',i:-1};draw();scrollTo(0,0);toast('Đã sao chép – sửa ngày và nội dung rồi lưu')}

/* ---------- giấy tờ trình đúng mẫu FOM318 (dùng cho xem và in) ---------- */
function ctGiay(c){
  const d=s=>s?dmy(s):'____/____/______',dong=s=>escH(s||'').replace(/\n/g,'<br>');
  const tv=c.tv.length>=5?c.tv:[...c.tv,...Array(5-c.tv.length).fill({ten:'',bp:''})];
  return `<table class="cthd"><tr><td rowspan="2" class="ctlogo">AVANTA</td><td rowspan="2" class="ctten">TỜ TRÌNH CÔNG TÁC</td><td>Mã tài liệu</td><td><b>${CT_MAU.ma}</b></td></tr>
    <tr><td>Phiên bản / Hiệu lực</td><td>${CT_MAU.pb} · ${CT_MAU.hl}</td></tr></table>
  <p class="ctso">Số: <b>${escH(c.so)}</b></p>
  <h4>1. THÔNG TIN CÔNG TÁC</h4>
  <p>Thời gian: Từ ngày <b>${d(c.tu)}</b> đến <b>${d(c.den)}</b>${ctSoNgay(c)?` (${ctSoNgay(c)} ngày)`:''}</p>
  <p>Địa điểm: <b>${dong(c.dd)}</b></p>
  <p>Bộ phận thực hiện: <b>${escH(c.bp)}</b> &nbsp;&nbsp; Người phụ trách: <b>${escH(c.npt)}</b></p>
  <h4>2. THÀNH PHẦN THAM GIA</h4>
  <table class="ctbg"><thead><tr><th style="width:50px">TT</th><th>HỌ TÊN</th><th>BỘ PHẬN</th></tr></thead><tbody>${tv.map((x,i)=>`<tr><td class="c">${i+1}</td><td>${escH(x.ten)}</td><td>${escH(x.bp)}</td></tr>`).join('')}</tbody></table>
  <h4>3. MỤC ĐÍCH CÔNG TÁC</h4><p class="ctvb">${dong(c.md)||'&nbsp;'}</p>
  <h4>4. NỘI DUNG CÔNG TÁC</h4><p class="ctvb">${dong(c.nd)||'&nbsp;'}</p>
  <h4>5. KINH PHÍ DỰ KIẾN</h4>
  <table class="ctbg"><thead><tr><th>KHOẢN MỤC</th><th style="width:200px">DỰ KIẾN (đ)</th></tr></thead><tbody>
    ${CT_KP.map(([k,n])=>`<tr><td>${n}</td><td class="r">${ctTien(c.kp[k])}</td></tr>`).join('')}
    <tr><td><b>Tổng cộng</b></td><td class="r"><b>${ctTien(ctTong(c))||0}</b></td></tr></tbody></table>
  <h4>6. TRÁCH NHIỆM THỰC HIỆN</h4>
  <p>Sau chuyến công tác, người phụ trách <b>${escH(c.npt)}</b> sẽ báo cáo kết quả và quyết toán chi phí theo quy định của công ty.</p>
  <p><i>Kính đề nghị Ban Giám đốc xem xét và phê duyệt.</i></p>
  <table class="ctky"><tr>${CT_KY.map(([k,n])=>{const x=(c.ky||{})[k];return `<td>Ngày ${x?dmy(x.ngay):'____/____/______'}<br><b>${n}</b><br><span class="ctkyh">(Ký, họ tên)</span>
    <div class="ctkyo">${x?`<span class="ctdau">${k==='nl'?'Đã ký điện tử':'Đã duyệt điện tử'}</span><br><b>${escH(x.ten)}</b>`:''}</div></td>`}).join('')}</tr></table>`;
}
function ctIn(i){
  let el=document.getElementById('ctIn');if(!el){el=document.createElement('div');el.id='ctIn';document.body.appendChild(el)}
  el.innerHTML=ctGiay(CTS[i]);document.body.classList.add('ctin');setTimeout(()=>{window.print();document.body.classList.remove('ctin')},50);
}

/* ---------- Lịch công tác ---------- */
function ctLich(){
  const L=ctThay().map(x=>x).filter(({c})=>c.st!=='Từ chối'&&c.den>=addD(T0,-30)).sort((a,b)=>a.c.tu.localeCompare(b.c.tu));
  const tt=c=>c.st!=='Đã duyệt'?badge(c.st,CT_C):c.den<T0?'<span class="badge b-mute">Đã đi</span>':c.tu<=T0?'<span class="badge b-ok">Đang đi</span>':'<span class="badge b-pri">Sắp đi</span>';
  return `<div class="ph"><h1>Lịch công tác</h1><span class="stamp">30 ngày qua và sắp tới</span></div>
  <div class="tbl-wrap"><table><thead><tr><th>Thời gian</th><th style="text-align:right">Số ngày</th><th>Người tham gia</th><th>Địa điểm</th><th>Mục đích</th><th>Số tờ trình</th><th>Tình trạng</th></tr></thead><tbody>
  ${L.map(({c,i})=>`<tr style="cursor:pointer" onclick="ctV={v:'view',i:${i}};location.hash='cong-tac'"><td>${dmy(c.tu)} – ${dmy(c.den)}</td><td class="num">${ctSoNgay(c)}</td>
    <td style="white-space:normal;min-width:160px">${c.tv.map(x=>escH(x.ten)).join(', ')}</td><td style="white-space:normal;min-width:180px">${escH(c.dd)}</td>
    <td style="white-space:normal;min-width:200px">${escH(c.md)}</td><td><a>${escH(c.so)}</a></td><td>${tt(c)}</td></tr>`).join('')
  ||'<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:22px">Chưa có chuyến công tác nào.</td></tr>'}</tbody></table></div>`;
}

/* ========== QUYẾT TOÁN CHI PHÍ CÔNG TÁC (SOP070 bước 6–7) ==========
   Lập từ tờ trình đã duyệt, trong 05 ngày làm việc sau khi kết thúc chuyến đi. Gồm 3 phần in A4:
   FOM232 Báo cáo kết quả công tác · FOM306 (FOM30601) Bảng kê thanh toán · FOM223 (FOM22301, mẫu 04-TT TT 99/2025) Giấy thanh toán tiền tạm ứng.
   Duyệt: Trưởng BP xác nhận → Kế toán trưởng kiểm tra (ghi kết luận) → Giám đốc phê duyệt → TCKT chi / thu hồi → Hoàn tất.
   Lưu trên trình duyệt (localStorage 'ew-qt'). */
const QT_MAU={bc:{ma:'FOM232',ten:'BÁO CÁO KẾT QUẢ CÔNG TÁC',pb:'A01',hl:'17/08/2026'},bk:{ma:'FOM30601',ten:'BẢNG KÊ THANH TOÁN',hl:'17/08/2026'},tu:{ma:'FOM22301',ten:'GIẤY THANH TOÁN TIỀN TẠM ỨNG',hl:'01/01/2026'}};
const QT_BUOC=[['Chờ Trưởng BP xác nhận','tbp'],['Chờ Kế toán trưởng kiểm tra','tckt'],['Chờ Giám đốc phê duyệt','pd']];
const QT_ST=['Nháp',...QT_BUOC.map(b=>b[0]),'Chờ thanh toán','Hoàn tất','Từ chối'];
const QT_C={'Nháp':'b-mute','Chờ thanh toán':'b-pri','Hoàn tất':'b-ok','Từ chối':'b-bad'};QT_BUOC.forEach(b=>QT_C[b[0]]='b-warn');
const QT_KL=['Đủ điều kiện thanh toán – được trừ thuế TNDN','Đủ điều kiện thanh toán – không được trừ thuế TNDN','Không thanh toán (ghi rõ lý do)'];
const QT_TRA={nv:'NV tự trả',ct:'Công ty trả trực tiếp'};
let QTS=dlNap('ew-qt');
(()=>{let luu=JSON.stringify(QTS),bao=false;const ghi=()=>{let j;try{j=JSON.stringify(QTS)}catch(e){return}if(j===luu)return;
  try{localStorage.setItem('ew-qt',j);luu=j;bao=false}catch(e){if(!bao){bao=true;toast('Không lưu được quyết toán – bộ nhớ trình duyệt đã đầy')}}};
  setInterval(ghi,3000);addEventListener('pagehide',ghi);document.addEventListener('visibilitychange',()=>{if(document.hidden)ghi()});window.qtGhi=ghi})();
let qtV={v:'list'},qtD=null,qtQ='',qtSt='';
const qtDi=()=>{location.hash==='#cong-tac-t3'?draw():location.hash='#cong-tac-t3';scrollTo(0,0)};
// hạn quyết toán: 05 ngày làm việc (bỏ thứ 7, chủ nhật) kể từ ngày kết thúc chuyến đi
function qtHan(den){let d=den,n=0;while(n<5){d=addD(d,1);const w=new Date(d+'T00:00').getDay();if(w&&w<6)n++}return d}
const qtCua=t=>QTS.findIndex(q=>q.t.so===t.so);
const qtThuc=(q,k)=>q.bk.reduce((s,r)=>s+(!k||r.km===k?+r.tien||0:0),0);
const qtNvChi=q=>q.bk.reduce((s,r)=>s+(r.tra!=='ct'?+r.tien||0:0),0);
const qtTu=q=>(+q.tuTruoc||0)+(Array.isArray(q.pc)?q.pc.reduce((s,x)=>s+(+x.tien||0),0):(+q.tu||0));
const qtCL=q=>qtTu(q)-qtNvChi(q);   // >0: NV nộp lại; <0: công ty thanh toán thêm
const qtVuot=q=>qtThuc(q)>ctTong(q.t);
const qtCuaToi=q=>q.nl===ME||ctCuaToi(q.t);
const qtThay=()=>QTS.map((q,i)=>({q,i})).filter(({q})=>quyen('cong-tac')!==1||qtCuaToi(q));
function qtBuocCho(q){return QT_BUOC.find(b=>b[0]===q.st)}
function qtDuocKy(q,t){t=t||CUR;const b=qtBuocCho(q);return !!b&&!!t&&t.tt!=='Khóa'&&(CT_AI[b[1]].dk(t,q.t)||ctAdmin(t))}
const qtLaKT=(t=CUR)=>!!t&&t.tt!=='Khóa'&&(CT_AI.tckt.dk(t)||ctAdmin(t));
function qtNguoiDuyet(q){const b=qtBuocCho(q);return b?(typeof TK!=='undefined'?TK:[]).filter(t=>t.tt!=='Khóa'&&CT_AI[b[1]].dk(t,q.t)).map(t=>t.ten):[]}
function qtSoTiep(){const y=T0.slice(0,4);let n=0;QTS.forEach(q=>{const m=/^QT-(\d{4})-(\d+)$/.exec(q.so);if(m&&m[1]===y)n=Math.max(n,+m[2])});return `QT-${y}-${String(n+1).padStart(3,'0')}`}
// tờ trình đã duyệt, chuyến đi đã bắt đầu, chưa có quyết toán
const qtChoLap=()=>ctThay().filter(({c})=>c.st==='Đã duyệt'&&c.tu<=T0&&qtCua(c)<0);

function qtTrang(){
  if(qtV.v==='edit'&&qtD)return qtEditor();
  if(qtV.v==='view'&&QTS[qtV.i])return qtXem(qtV.i);
  const L=qtThay().map(x=>x.q),cl=qtChoLap(),qh=cl.filter(({c})=>c.den<T0&&qtHan(c.den)<T0).length,cnt=s=>L.filter(q=>q.st===s).length;
  const toiDuyet=QTS.filter(q=>qtDuocKy(q)).length,choTT=L.filter(q=>q.st==='Chờ thanh toán');
  return `<div class="ph"><h1>Quyết toán chi phí công tác</h1><span class="stamp">FOM232 · FOM306 · FOM223 · ${L.length} bộ quyết toán</span><div class="sp"></div></div>
  <div class="kpis">
    <div class="kpi ${qh?'bad':''}"><div>Chuyến chờ lập quyết toán</div><div class="n">${cl.length}</div>${qh?`<div class="sub">${qh} quá hạn 05 ngày làm việc</div>`:''}</div>
    <div class="kpi warn"><div>Đang chờ duyệt</div><div class="n">${L.filter(q=>qtBuocCho(q)).length}</div>${toiDuyet?`<div class="sub">${toiDuyet} chờ bạn duyệt</div>`:''}</div>
    <div class="kpi"><div>Chờ thanh toán / thu hồi</div><div class="n">${choTT.length}</div></div>
    <div class="kpi ok"><div>Thực chi đã quyết toán</div><div class="n">${ctTien(L.filter(q=>['Chờ thanh toán','Hoàn tất'].includes(q.st)).reduce((s,q)=>s+qtThuc(q),0))||0} <small>đ</small></div></div>
  </div>
  ${cl.length?`<div class="card"><div class="ch"><h3>Chuyến công tác cần quyết toán</h3><div class="sp"></div><span style="color:var(--muted);font-size:12.5px">SOP070: nộp trong 05 ngày làm việc kể từ ngày kết thúc chuyến đi</span></div>
    <div style="overflow:auto"><table style="min-width:640px"><thead><tr><th>Tờ trình</th><th>Thời gian</th><th>Địa điểm</th><th>Người phụ trách</th><th style="text-align:right">Dự toán (đ)</th><th>Hạn quyết toán</th><th></th></tr></thead><tbody>
    ${cl.map(({c,i})=>{const h=qtHan(c.den),tre=c.den<T0&&h<T0;return `<tr><td><a onclick="ctMo(${i});location.hash='cong-tac'">${escH(c.so)}</a></td><td>${dmy(c.tu)} – ${dmy(c.den)}</td><td style="white-space:normal">${escH(c.dd)}</td><td>${escH(c.npt)}</td><td class="num">${ctTien(ctTong(c))}</td>
      <td>${c.den>=T0?'<span class="badge b-pri">Đang đi</span>':`${dmy(h)} ${tre?'<span class="badge b-bad">Quá hạn</span>':'<span class="badge b-warn">Còn hạn</span>'}`}</td>
      <td><button class="btn pri" onclick="qtMoi(${i})">${svg('plus',14,2.2)} Lập quyết toán</button></td></tr>`}).join('')}</tbody></table></div></div>`:''}
  <div class="toolbar"><label class="inp" style="min-width:min(420px,100%)">${svg('search',15)}<input placeholder="Tìm số quyết toán, tờ trình, địa điểm, người đi…" value="${escH(qtQ)}" oninput="qtQ=this.value;$('#qtTb').innerHTML=qtRows()"></label></div>
  <div class="chips">${['',...QT_ST].map(s=>`<span class="chip ${s===qtSt?'on':''}" onclick="qtSt='${s}';draw()">${s||'Tất cả'} <b>${s?cnt(s):L.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Số quyết toán</th><th>Tờ trình</th><th>Chuyến đi</th><th>Người phụ trách</th><th style="text-align:right">Dự toán (đ)</th><th style="text-align:right">Thực chi (đ)</th><th style="text-align:right">Tạm ứng (đ)</th><th style="text-align:right">NV nộp lại / được TT thêm (đ)</th><th>Trạng thái</th></tr></thead>
  <tbody id="qtTb">${qtRows()}</tbody></table></div>`;
}
function qtCLHtml(q){const v=qtCL(q);return v>0?`<span style="color:#b45309">Nộp lại ${ctTien(v)}</span>`:v<0?`<span style="color:#15803d">TT thêm ${ctTien(-v)}</span>`:'0'}
function qtRows(){
  const s=noD(qtQ);
  const l=qtThay().filter(({q})=>(!qtSt||q.st===qtSt)&&(!s||noD([q.so,q.t.so,q.t.dd,q.t.npt,...q.t.tv.map(x=>x.ten)].join(' ')).includes(s)))
    .sort((x,y)=>y.q.so.localeCompare(x.q.so));
  return l.map(({q,i})=>`<tr style="cursor:pointer" onclick="qtMo(${i})"><td><a>${escH(q.so)}</a>${qtDuocKy(q)?' <span class="badge b-warn">Cần bạn duyệt</span>':''}${q.st==='Chờ thanh toán'&&qtLaKT()?' <span class="badge b-pri">Cần chi / thu hồi</span>':''}</td>
    <td>${escH(q.t.so)}</td><td style="white-space:normal;min-width:200px">${dmy(q.t.tu)} – ${dmy(q.t.den)}<div class="gts">${escH(q.t.dd)}</div></td><td>${escH(q.t.npt)}</td>
    <td class="num">${ctTien(ctTong(q.t))}</td><td class="num"><b style="${qtVuot(q)?'color:var(--bad)':''}">${ctTien(qtThuc(q))||0}</b></td><td class="num">${ctTien(qtTu(q))||0}</td><td class="num">${qtCLHtml(q)}</td><td>${badge(q.st,QT_C)}</td></tr>`).join('')
    ||`<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:22px">Chưa có quyết toán nào${qtQ||qtSt?' khớp bộ lọc':''}. Quyết toán được lập từ tờ trình công tác đã duyệt.</td></tr>`;
}

/* ---------- lập / sửa ---------- */
function qtMoi(ci){
  const c=CTS[ci];if(!c||c.st!=='Đã duyệt'){toast('Chỉ lập quyết toán cho tờ trình đã duyệt');return}
  const j=qtCua(c);if(j>=0){qtMo(j);return}
  const t=JSON.parse(JSON.stringify({so:c.so,tu:c.tu,den:c.den,dd:c.dd,bp:c.bp,npt:c.npt,md:c.md,tv:c.tv,kp:c.kp}));
  const tuDaChi=TUS.filter(u=>u.t.so===c.so&&u.pc),ctTraTT=[...new Set(tuDaChi.flatMap(u=>u.ctTra||[]))];
  qtD={so:qtSoTiep(),ngay:T0,nl:ME,st:'Nháp',t,qd:'',qdNgay:'',viec:[{nd:'',kq:'',gc:''}],dg:'',
    bk:CT_KP.filter(([k])=>+c.kp[k]).map(([k,n])=>({ngay:c.tu,km:k,nd:n,shd:'',tien:'',tra:ctTraTT.includes(k)?'ct':'nv'})),tuTruoc:'',pc:tuDaChi.map(u=>({so:u.pc.so,ngay:u.pc.ngay,tien:String(u.tien)})),vuot:'',hs:{hd:false,mb:+c.kp.ve>0,bp:false},kl:'',klGc:'',ky:{},ls:[]};
  if(!qtD.bk.length)qtD.bk.push({ngay:c.tu,km:'khac',nd:'',shd:'',tien:'',tra:'nv'});
  qtV={v:'edit',i:-1};qtDi();
}
function qtSua(i){qtD=JSON.parse(JSON.stringify(QTS[i]));qtV={v:'edit',i};draw();scrollTo(0,0)}
function qtMo(i){qtV={v:'view',i};qtDi()}
function qtVe(){qtV={v:'list'};qtD=null;draw()}
function qtEditor(){
  const q=qtD,t=q.t;
  return `<div class="ph"><button class="btn" onclick="qtVe()">‹ Danh sách</button><h1>${qtV.i<0?'Lập quyết toán chi phí':'Sửa quyết toán chi phí'}</h1><span class="stamp">${escH(q.so)} · theo ${escH(t.so)}</span>${badge(q.st,QT_C)}<div class="sp"></div>
    <button class="btn" onclick="qtVe()">Hủy</button><button class="btn" onclick="qtLuu(false)">Lưu nháp</button><button class="btn pri" onclick="qtLuu(true)">Lưu & gửi duyệt</button></div>
  <div class="ed ctf">
    <div class="card"><h3>1. Chuyến công tác (theo tờ trình ${escH(t.so)})</h3>
      <p style="margin:0 0 4px">${dmy(t.tu)} – ${dmy(t.den)} (${ctSoNgay(t)} ngày) · <b>${escH(t.dd)}</b></p>
      <p style="margin:0 0 10px;color:var(--muted)">Bộ phận ${escH(t.bp)} · Phụ trách ${escH(t.npt)} · Tham gia: ${t.tv.map(x=>escH(x.ten)).join(', ')} · Hạn quyết toán ${dmy(qtHan(t.den))}</p>
      <div class="fg"><div><label>Quyết định cử đi công tác số</label><input value="${escH(q.qd)}" oninput="qtD.qd=this.value" placeholder="Nếu có"></div>
        <div><label>Ký ngày</label><input type="date" value="${q.qdNgay}" onchange="qtD.qdNgay=this.value"></div></div></div>
    <div class="card"><div class="ch"><h3>2. Báo cáo kết quả công tác (FOM232)</h3><div class="sp"></div><button class="btn" onclick="qtD.viec.push({nd:'',kq:'',gc:''});qtViecVe()">${svg('plus',14,2.2)} Thêm dòng</button></div>
      <p style="margin:0 0 8px;color:var(--muted)">Mục đích: ${escH(t.md)}</p>
      <div id="qtViec">${qtViecHtml()}</div>
      <label style="display:block;margin:12px 0 4px;font-weight:600">Đánh giá và đề xuất <i style="color:var(--bad)">*</i></label>
      <textarea class="ctta" rows="3" oninput="qtD.dg=this.value" placeholder="Mức độ hoàn thành mục tiêu, cơ hội bán hàng, việc cần theo dõi tiếp…">${escH(q.dg)}</textarea></div>
    <div class="card"><div class="ch"><h3>3. Bảng kê chứng từ chi phí (FOM306)</h3><div class="sp"></div><button class="btn" onclick="qtD.bk.push({ngay:qtD.t.tu,km:'khac',nd:'',shd:'',tien:'',tra:'nv'});qtBkVe()">${svg('plus',14,2.2)} Thêm chứng từ</button></div>
      <div id="qtBk">${qtBkHtml()}</div>
      <p style="margin:8px 0 0;color:var(--muted);font-size:12.5px">“Công ty trả trực tiếp” = công ty chuyển khoản thẳng cho nhà cung cấp (vé, khách sạn…), không tính vào số nhân viên được thanh toán.</p></div>
    <div class="card"><h3>4. So sánh với dự toán đã duyệt</h3><div id="qtSS">${qtSSHtml(q)}</div></div>
    <div class="card"><h3>5. Thanh toán tạm ứng (FOM223)</h3>
      <div class="fg"><div><label>Số tạm ứng các kỳ trước chưa chi hết (đ)</label><input type="number" min="0" step="10000" style="text-align:right" value="${q.tuTruoc||''}" oninput="qtD.tuTruoc=this.value;qtTinhVe()" placeholder="0"></div></div>
      <div class="ch" style="margin-top:10px"><b>Số tạm ứng kỳ này – theo phiếu chi</b><div class="sp"></div><button class="btn" onclick="qtD.pc.push({so:'',ngay:qtD.t.tu,tien:''});qtPcVe()">${svg('plus',14,2.2)} Thêm phiếu chi</button></div>
      <div id="qtPc">${qtPcHtml()}</div>
      <div id="qtTU">${qtTUHtml(q)}</div></div>
    <div class="card"><h3>6. Hồ sơ nộp kèm (INS072)</h3>
      <label class="qtck"><input type="checkbox" ${q.hs.hd?'checked':''} onchange="qtD.hs.hd=this.checked"> Đã có đủ hóa đơn, chứng từ gốc của các khoản trong bảng kê <i style="color:var(--bad)">*</i></label>
      <label class="qtck"><input type="checkbox" ${q.hs.mb?'checked':''} onchange="qtD.hs.mb=this.checked"> Có đi máy bay</label>
      <label class="qtck"><input type="checkbox" ${q.hs.bp?'checked':''} onchange="qtD.hs.bp=this.checked"> Đã có thẻ lên máy bay (Boarding Pass) – bắt buộc nếu đi máy bay</label>
      <p style="margin:6px 0 0;color:var(--muted)">Phiếu xác nhận báo cáo do Trưởng bộ phận xác nhận khi duyệt. Gửi duyệt: Trưởng BP xác nhận → Kế toán trưởng kiểm tra → Giám đốc phê duyệt → TCKT chi / thu hồi.</p></div>
  </div>`;
}
function qtViecHtml(){
  return `<div style="overflow:auto"><table class="it" style="min-width:620px"><thead><tr><th style="width:46px">TT</th><th>Nội dung công việc</th><th>Kết quả đạt được</th><th style="width:160px">Ghi chú</th><th style="width:44px"></th></tr></thead><tbody>${
    qtD.viec.map((x,i)=>`<tr><td>${i+1}</td><td><textarea rows="2" oninput="qtD.viec[${i}].nd=this.value" placeholder="VD: Làm việc với khoa Xét nghiệm BV tỉnh">${escH(x.nd)}</textarea></td>
    <td><textarea rows="2" oninput="qtD.viec[${i}].kq=this.value" placeholder="VD: Khoa đồng ý dùng thử 2 hộp">${escH(x.kq)}</textarea></td><td><input value="${escH(x.gc)}" oninput="qtD.viec[${i}].gc=this.value"></td>
    <td><button class="btn" style="padding:4px 8px" title="Bỏ" onclick="qtD.viec.splice(${i},1);qtViecVe()">×</button></td></tr>`).join('')
    ||'<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:14px">Bấm “Thêm dòng”</td></tr>'}</tbody></table></div>`;
}
function qtBkHtml(){
  return `<div style="overflow:auto"><table class="it" style="min-width:900px"><thead><tr><th style="width:40px">TT</th><th style="width:140px">Ngày</th><th style="width:170px">Khoản mục</th><th>Nội dung chi</th><th style="width:140px">Số HĐ / chứng từ</th><th style="width:140px;text-align:right">Số tiền (đ)</th><th style="width:170px">Người trả</th><th style="width:44px"></th></tr></thead><tbody>${
    qtD.bk.map((r,i)=>`<tr><td>${i+1}</td><td><input type="date" value="${r.ngay}" onchange="qtD.bk[${i}].ngay=this.value"></td>
    <td><select onchange="qtD.bk[${i}].km=this.value;qtTinhVe()">${CT_KP.map(([k,n])=>`<option value="${k}" ${r.km===k?'selected':''}>${n}</option>`).join('')}</select></td>
    <td><input value="${escH(r.nd)}" oninput="qtD.bk[${i}].nd=this.value" placeholder="VD: Khách sạn 2 đêm"></td><td><input value="${escH(r.shd)}" oninput="qtD.bk[${i}].shd=this.value" placeholder="Số hóa đơn"></td>
    <td><input type="number" min="0" step="1000" style="text-align:right" value="${r.tien}" oninput="qtD.bk[${i}].tien=this.value;qtTinhVe()"></td>
    <td><select onchange="qtD.bk[${i}].tra=this.value;qtTinhVe()">${Object.entries(QT_TRA).map(([k,n])=>`<option value="${k}" ${r.tra===k?'selected':''}>${n}</option>`).join('')}</select></td>
    <td><button class="btn" style="padding:4px 8px" title="Bỏ" onclick="qtD.bk.splice(${i},1);qtBkVe()">×</button></td></tr>`).join('')
    ||'<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:14px">Bấm “Thêm chứng từ”</td></tr>'}
    <tr class="ctsum"><td colspan="5">Tổng cộng</td><td class="num" id="qtBkTong">${ctTien(qtThuc(qtD))||0}</td><td colspan="2"></td></tr></tbody></table></div>`;
}
function qtSSHtml(q,ed=true){
  const rows=CT_KP.map(([k,n])=>{const a=+q.t.kp[k]||0,b=qtThuc(q,k);return [n,a,b,b-a]}).filter(r=>r[1]||r[2]),A=ctTong(q.t),B=qtThuc(q);
  const cl=v=>v>0?`<b style="color:var(--bad)">+${ctTien(v)}</b>`:v<0?`<span style="color:#15803d">−${ctTien(-v)}</span>`:'0';
  return `<div style="overflow:auto"><table class="it ctkp" style="min-width:520px"><thead><tr><th>Khoản mục</th><th style="text-align:right">Dự toán (đ)</th><th style="text-align:right">Thực chi (đ)</th><th style="text-align:right">Chênh lệch (đ)</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r[0]}</td><td class="num">${ctTien(r[1])||0}</td><td class="num">${ctTien(r[2])||0}</td><td class="num">${cl(r[3])}</td></tr>`).join('')}
    <tr class="ctsum"><td>Tổng cộng</td><td class="num">${ctTien(A)||0}</td><td class="num">${ctTien(B)||0}</td><td class="num">${cl(B-A)}</td></tr></tbody></table></div>
  ${B>A?(ed?`<div class="bcnote" style="border-color:var(--bad);margin-top:10px">Thực chi vượt dự toán ${ctTien(B-A)} đ. Theo SOP070, vượt dự toán phải có phê duyệt bổ sung trước khi quyết toán – ghi giải trình:
      <textarea class="ctta" rows="2" style="margin-top:6px" oninput="qtD.vuot=this.value" placeholder="Lý do vượt, ai đã phê duyệt bổ sung, ngày…">${escH(q.vuot)}</textarea></div>`
    :`<div class="bcnote" style="border-color:var(--bad);margin-top:10px">Vượt dự toán ${ctTien(B-A)} đ – giải trình: ${escH(q.vuot)}</div>`):''}`;
}
function qtTUHtml(q){
  const nv=qtNvChi(q),ct=qtThuc(q)-nv,v=qtCL(q);
  return `<table class="it ctkp" style="min-width:0;max-width:560px;margin-top:8px"><tbody>
    <tr><td>Số tiền tạm ứng</td><td class="num">${ctTien(qtTu(q))||0}</td></tr>
    <tr><td>Số nhân viên đã chi (NV tự trả)</td><td class="num">${ctTien(nv)||0}</td></tr>
    <tr><td style="color:var(--muted)">Công ty trả trực tiếp (không qua tạm ứng)</td><td class="num" style="color:var(--muted)">${ctTien(ct)||0}</td></tr>
    <tr class="ctsum"><td>${v>0?'Tạm ứng chi không hết – nhân viên nộp lại':v<0?'Chi quá tạm ứng – công ty thanh toán thêm cho nhân viên':'Chênh lệch'}</td><td class="num">${ctTien(Math.abs(v))||0}</td></tr></tbody></table>`;
}
function qtPcHtml(){if(!Array.isArray(qtD.pc))qtD.pc=+qtD.tu?[{so:'',ngay:qtD.t.tu,tien:qtD.tu}]:[];
  return `<div style="overflow:auto"><table class="it" style="min-width:520px;max-width:720px"><thead><tr><th style="width:40px">TT</th><th>Phiếu chi số</th><th style="width:160px">Ngày</th><th style="width:170px;text-align:right">Số tiền (đ)</th><th style="width:44px"></th></tr></thead><tbody>${
    qtD.pc.map((x,i)=>`<tr><td>${i+1}</td><td><input value="${escH(x.so)}" oninput="qtD.pc[${i}].so=this.value" placeholder="VD: PC12/0045"></td><td><input type="date" value="${x.ngay}" onchange="qtD.pc[${i}].ngay=this.value"></td>
    <td><input type="number" min="0" step="10000" style="text-align:right" value="${x.tien}" oninput="qtD.pc[${i}].tien=this.value;qtTinhVe()"></td><td><button class="btn" style="padding:4px 8px" title="Bỏ" onclick="qtD.pc.splice(${i},1);qtPcVe()">×</button></td></tr>`).join('')
    ||'<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:12px">Không tạm ứng – bỏ trống</td></tr>'}</tbody></table></div>`}
const qtPcVe=()=>{$('#qtPc').innerHTML=qtPcHtml();qtTinhVe()};
const qtViecVe=()=>{$('#qtViec').innerHTML=qtViecHtml()};
const qtBkVe=()=>{$('#qtBk').innerHTML=qtBkHtml();qtTinhVe()};
function qtTinhVe(){const a=$('#qtBkTong');if(a)a.textContent=ctTien(qtThuc(qtD))||0;
  const f=document.activeElement,inVuot=f&&f.closest&&f.closest('#qtSS');if(!inVuot)$('#qtSS').innerHTML=qtSSHtml(qtD);$('#qtTU').innerHTML=qtTUHtml(qtD)}
function qtLuu(gui,chiGui){
  const q=qtD;
  q.viec=q.viec.map(x=>({nd:x.nd.trim(),kq:x.kq.trim(),gc:x.gc.trim()})).filter(x=>x.nd||x.kq);
  q.bk=q.bk.map(r=>({...r,nd:r.nd.trim(),shd:r.shd.trim()})).filter(r=>r.nd||+r.tien);
  if(!Array.isArray(q.pc))q.pc=+q.tu?[{so:'',ngay:q.t.tu,tien:q.tu}]:[];
  q.pc=q.pc.map(x=>({...x,so:String(x.so||'').trim()})).filter(x=>x.so||+x.tien);delete q.tu;
  q.dg=String(q.dg||'').trim();q.vuot=String(q.vuot||'').trim();
  const loi=[];
  if(q.bk.some(r=>!(+r.tien>0)))loi.push('số tiền của từng chứng từ');if(q.pc.some(x=>!(+x.tien>0)))loi.push('số tiền của phiếu chi tạm ứng');
  if(gui){if(!q.viec.length)loi.push('nội dung công việc đã thực hiện');if(!q.dg)loi.push('đánh giá và đề xuất');
    if(!q.bk.length)loi.push('ít nhất 1 chứng từ chi phí');if(!q.hs.hd)loi.push('xác nhận đủ hóa đơn, chứng từ gốc');
    if(q.hs.mb&&!q.hs.bp)loi.push('thẻ lên máy bay');if(qtVuot(q)&&!q.vuot)loi.push('giải trình vượt dự toán')}
  if(loi.length){toast('Còn thiếu: '+loi.join(', '));if(!q.viec.length)q.viec.push({nd:'',kq:'',gc:''});if(!q.bk.length)q.bk.push({ngay:q.t.tu,km:'khac',nd:'',shd:'',tien:'',tra:'nv'});qtViecVe();qtBkVe();return}
  const moi=qtV.i<0;if(!chiGui)q.ls.push({t:nowS(),ai:ME,ct:moi?'Lập quyết toán':'Sửa quyết toán'});
  if(q.st==='Từ chối')q.st='Nháp';
  if(gui){q.st=QT_BUOC[0][0];q.ky={nl:{ten:ME,ngay:T0}};q.lyDo='';q.kl='';q.klGc='';q.ls.push({t:nowS(),ai:ME,ct:'Gửi duyệt'+(T0>qtHan(q.t.den)?' (quá hạn '+dmy(qtHan(q.t.den))+')':'')})}
  if(moi)QTS.push(q);else QTS[qtV.i]=q;
  const i=moi?QTS.length-1:qtV.i;qtD=null;qtV={v:'view',i};qtGhi();draw();scrollTo(0,0);toast(gui?'Đã gửi duyệt '+q.so:'Đã lưu nháp '+q.so);
}

/* ---------- xem / duyệt ---------- */
function qtXem(i){
  const q=QTS[i],b=qtBuocCho(q),duyet=qtDuocKy(q),cuaMinh=q.nl===ME||CUR.vt==='admin',sua=['Nháp','Từ chối'].includes(q.st)&&cuaMinh;
  const ci=CTS.findIndex(c=>c.so===q.t.so),v=qtCL(q);
  return `<div class="ph"><button class="btn" onclick="qtVe()">‹ Danh sách</button><h1>Quyết toán chi phí công tác</h1><span class="stamp">${escH(q.so)}</span>${badge(q.st,QT_C)}<div class="sp"></div>
    ${ci>=0?`<button class="btn" onclick="ctMo(${ci});location.hash='cong-tac'">Tờ trình ${escH(q.t.so)}</button>`:''}
    ${sua?`<button class="btn" onclick="qtXoa(${i})">Xóa</button><button class="btn" onclick="qtSua(${i})">Sửa</button><button class="btn" onclick="qtGuiLai(${i})">Gửi duyệt</button>`:''}
    ${b&&cuaMinh&&!duyet?`<button class="btn" onclick="qtThuHoi(${i})">Thu hồi</button>`:''}
    <button class="btn pri" onclick="qtIn(${i})">${svg('dl',15)} In / PDF</button></div>
  ${duyet?`<div class="card ctduyet"><b>${escH(b[0])}</b> – bạn ${b[1]==='tbp'?'xác nhận báo cáo':b[1]==='tckt'?'kiểm tra hồ sơ':'phê duyệt'} với vai trò <b>${ctVaiKy(b,CUR,q.t)}</b>.
    ${b[1]==='tckt'?`<select id="qtKl" style="max-width:330px"><option value="">— Kết luận của TCKT —</option>${QT_KL.map(k=>`<option>${k}</option>`).join('')}</select>`:''}
    <div class="sp"></div><input id="ctLyDo" placeholder="${b[1]==='tckt'?'Ghi chú / lý do (bắt buộc khi từ chối hoặc không thanh toán)':'Lý do (bắt buộc khi từ chối)'}"><button class="btn" onclick="qtTuChoi(${i})">Từ chối</button><button class="btn pri" onclick="qtDuyet(${i})">${b[1]==='tbp'?'Xác nhận':'Duyệt'}</button></div>`:''}
  ${b&&!duyet?(()=>{const ds=qtNguoiDuyet(q);return `<div class="bcnote">Đang chờ <b>${CT_AI[b[1]].ten}${b[1]==='tbp'&&q.t.bp?' – '+escH(q.t.bp):''}</b>${ds.length?': '+ds.map(escH).join(', '):'. <b style="color:var(--bad)">Chưa có tài khoản nào '+(b[1]==='tbp'?'là Trưởng phòng của bộ phận này':'có chức danh '+CT_AI[b[1]].ten)+'</b> – Admin vào Quản trị › Tài khoản để đặt.'}</div>`})():''}
  ${q.st==='Chờ thanh toán'?(qtLaKT()?`<div class="card ctduyet"><b>Giám đốc đã phê duyệt.</b> ${v>0?`Thu hồi tạm ứng thừa <b>${ctTien(v)} đ</b> từ ${escH(q.nl)}`:v<0?`Thanh toán thêm <b>${ctTien(-v)} đ</b> cho ${escH(q.nl)}`:'Không phát sinh chênh lệch tạm ứng'} (SOP070: trong 03 ngày làm việc).
      <div class="sp"></div><button class="btn pri" onclick="qtXongTT(${i})">${v>0?'Đã thu hồi':v<0?'Đã thanh toán':'Hoàn tất'}</button></div>`
    :`<div class="bcnote">Đã phê duyệt – chờ Kế toán ${v>0?'thu hồi '+ctTien(v)+' đ tạm ứng thừa':v<0?'thanh toán thêm '+ctTien(-v)+' đ':'hoàn tất hồ sơ'}.</div>`):''}
  ${q.kl?`<div class="bcnote">Kết luận TCKT: <b>${escH(q.kl)}</b>${q.klGc?' – '+escH(q.klGc):''}</div>`:''}
  ${q.st==='Từ chối'&&q.lyDo?`<div class="bcnote" style="border-color:var(--bad)">Bị từ chối: ${escH(q.lyDo)}</div>`:''}
  <div class="card"><h3>Tóm tắt</h3><div class="kpis" style="margin:0">
    <div class="kpi"><div>Dự toán</div><div class="n">${ctTien(ctTong(q.t))||0}</div></div>
    <div class="kpi ${qtVuot(q)?'bad':'ok'}"><div>Thực chi</div><div class="n">${ctTien(qtThuc(q))||0}</div></div>
    <div class="kpi"><div>Tạm ứng</div><div class="n">${ctTien(qtTu(q))||0}</div></div>
    <div class="kpi warn"><div>${v>0?'NV nộp lại':v<0?'Công ty TT thêm':'Chênh lệch tạm ứng'}</div><div class="n">${ctTien(Math.abs(v))||0}</div></div></div>
    <div style="margin-top:12px">${qtSSHtml(q,false)}</div></div>
  <div class="card ctgiay">${qtGiay(q)}</div>
  <div class="card"><h3>Lịch sử</h3><table style="min-width:0"><tbody>${(q.ls||[]).slice().reverse().map(x=>`<tr><td style="width:150px;color:var(--muted)">${escH(x.t)}</td><td style="width:180px">${escH(x.ai)}</td><td>${escH(x.ct)}</td></tr>`).join('')}</tbody></table></div>`;
}
function qtGuiLai(i){qtD=JSON.parse(JSON.stringify(QTS[i]));qtV={v:'edit',i};qtLuu(true,true)}
function qtDuyet(i){const q=QTS[i],b=qtBuocCho(q);if(!b||!qtDuocKy(q))return;
  const gc=(($('#ctLyDo')||{}).value||'').trim();
  if(b[1]==='tckt'){const kl=($('#qtKl')||{}).value;if(!kl){toast('Chọn kết luận của TCKT');return}
    if(kl===QT_KL[2]){if(!gc){toast('Ghi lý do không thanh toán');$('#ctLyDo').focus();return}
      q.st='Từ chối';q.kl=kl;q.klGc=gc;q.lyDo='TCKT kết luận không thanh toán: '+gc;q.ls.push({t:nowS(),ai:ME,ct:'Kế toán trưởng: không thanh toán – '+gc});qtGhi();draw();toast('Đã trả lại '+q.so);return}
    q.kl=kl;q.klGc=gc}
  q.ky[b[1]]={ten:CUR.ten,ngay:T0};const k=QT_BUOC.indexOf(b);q.st=k<QT_BUOC.length-1?QT_BUOC[k+1][0]:'Chờ thanh toán';
  q.ls.push({t:nowS(),ai:ME,ct:ctVaiKy(b,CUR,q.t)+(b[1]==='tbp'?' xác nhận báo cáo':b[1]==='tckt'?' kiểm tra: '+q.kl:' phê duyệt')});qtGhi();draw();
  toast(q.st==='Chờ thanh toán'?'Đã phê duyệt '+q.so:'Đã duyệt – chuyển '+q.st.toLowerCase())}
function qtTuChoi(i){const q=QTS[i],ld=($('#ctLyDo').value||'').trim();if(!ld){toast('Nhập lý do từ chối');$('#ctLyDo').focus();return}
  const b=qtBuocCho(q);q.st='Từ chối';q.lyDo=ld;q.ls.push({t:nowS(),ai:ME,ct:CT_AI[b[1]].ten+' từ chối: '+ld});qtGhi();draw();toast('Đã từ chối '+q.so)}
function qtThuHoi(i){const q=QTS[i];q.st='Nháp';q.ky={};q.kl='';q.ls.push({t:nowS(),ai:ME,ct:'Thu hồi để sửa'});qtGhi();draw();toast('Đã thu hồi '+q.so)}
function qtXongTT(i){const q=QTS[i];if(q.st!=='Chờ thanh toán'||!qtLaKT())return;const v=qtCL(q);
  q.st='Hoàn tất';q.tt={ten:ME,ngay:T0};q.ls.push({t:nowS(),ai:ME,ct:v>0?'Đã thu hồi tạm ứng thừa '+ctTien(v)+' đ':v<0?'Đã thanh toán thêm '+ctTien(-v)+' đ':'Hoàn tất hồ sơ'});qtGhi();draw();toast('Đã hoàn tất '+q.so)}
function qtXoa(i){if(!confirm('Xóa quyết toán '+QTS[i].so+'?'))return;QTS.splice(i,1);qtGhi();qtVe();toast('Đã xóa')}

/* ---------- giấy in: FOM232 + FOM306 + FOM223 ---------- */
function qtDau(m,so){return `<table class="cthd"><tr><td rowspan="2" class="ctlogo">AVANTA</td><td rowspan="2" class="ctten">${m.ten}</td><td>Mã tài liệu</td><td><b>${m.ma}</b></td></tr>
  <tr><td>Phiên bản / Hiệu lực</td><td>${m.pb?m.pb+' · '+m.hl:'&nbsp;'}</td></tr></table><p class="ctso">Số: <b>${escH(so)}</b></p>`}
// đầu trang theo mẫu kế toán (FOM306/FOM223): Công ty + hiệu lực | Tên mẫu | Mã + số
function qtDauKT(m,so,mau){return `${mau?`<p style="text-align:right;font-size:.85em;margin:0 0 4px"><b>${mau}</b></p>`:''}<table class="cthd"><tr><td class="ctlogo" style="width:26%">AVANTA<div style="font-weight:400;font-size:.8em;color:#333">Hiệu lực: ${m.hl}</div></td>
  <td class="ctten">${m.ten}</td><td style="width:26%;text-align:center"><b>${m.ma}</b><br>Số: <b>${escH(so)}</b></td></tr></table>`}
function qtKy(q,o){return `<table class="ctky"><tr>${o.map(([k,n])=>{const x=k==='tt'?q.tt:(q.ky||{})[k];return `<td>Ngày ${x?dmy(x.ngay):'____/____/______'}<br><b>${n}</b><br><span class="ctkyh">(Ký, họ tên)</span>
  <div class="ctkyo">${x?`<span class="ctdau">${k==='nl'?'Đã ký điện tử':k==='tbp'?'Đã xác nhận điện tử':'Đã duyệt điện tử'}</span><br><b>${escH(x.ten)}</b>`:''}</div></td>`}).join('')}</tr></table>`}
function qtGiay(q){
  const t=q.t,d=s=>s?dmy(s):'____/____/______',dong=s=>escH(s||'').replace(/\n/g,'<br>'),tk=(typeof TK!=='undefined'?TK:[]).find(x=>x.ten===q.nl)||{};
  const viec=q.viec.length>=4?q.viec:[...q.viec,...Array(4-q.viec.length).fill({nd:'',kq:'',gc:''})],nv=qtNvChi(q),v=qtCL(q),kp=n=>(CT_KP.find(x=>x[0]===n)||['',''])[1];
  return `<div class="qtpg">${qtDau(QT_MAU.bc,q.so)}
  <p>Họ và tên: <b>${escH(q.nl)}</b> &nbsp;&nbsp; Bộ phận: <b>${escH(tk.phong||t.bp)}</b> &nbsp;&nbsp; Chức vụ: <b>${escH(tk.chuc||'')}</b></p>
  <p>Thời gian công tác: Từ ngày <b>${d(t.tu)}</b> đến ngày <b>${d(t.den)}</b>.</p>
  <p>Địa điểm công tác: <b>${dong(t.dd)}</b></p>
  <p>Căn cứ ${q.qd?`Quyết định cử đi công tác số <b>${escH(q.qd)}</b> ký ngày <b>${d(q.qdNgay)}</b>`:`Tờ trình công tác số <b>${escH(t.so)}</b> đã được phê duyệt`}. Tôi xin được báo cáo kết quả thực hiện công tác như sau:</p>
  <h4>1. MỤC ĐÍCH CHUYẾN CÔNG TÁC</h4><p class="ctvb">${dong(t.md)||'&nbsp;'}</p>
  <h4>2. NỘI DUNG CÔNG VIỆC ĐÃ THỰC HIỆN</h4>
  <table class="ctbg"><thead><tr><th style="width:40px">TT</th><th>NỘI DUNG CÔNG VIỆC</th><th>KẾT QUẢ ĐẠT ĐƯỢC</th><th style="width:110px">GHI CHÚ</th></tr></thead><tbody>
  ${viec.map((x,i)=>`<tr><td class="c">${i+1}</td><td>${dong(x.nd)}</td><td>${dong(x.kq)}</td><td>${escH(x.gc)}</td></tr>`).join('')}</tbody></table>
  <h4>3. ĐÁNH GIÁ VÀ ĐỀ XUẤT</h4><p class="ctvb">${dong(q.dg)||'&nbsp;'}</p>
  ${qtKy(q,[['nl','Người báo cáo'],['tbp','Trưởng bộ phận']])}</div>
  <div class="qtpg">${qtDauKT(QT_MAU.bk,q.so)}
  <p style="margin-top:8px">Bộ phận: <b>${escH(tk.phong||t.bp)}</b> &nbsp;&nbsp;&nbsp; Nguồn chi: <b>Chi phí công tác – tờ trình ${escH(t.so)}</b></p>
  <table class="ctbg"><thead><tr><th style="width:40px">TT</th><th style="width:90px">NGÀY</th><th>NỘI DUNG</th><th style="width:110px">SỐ TIỀN</th><th style="width:150px">GHI CHÚ</th></tr></thead><tbody>
  ${q.bk.map((r,i)=>`<tr><td class="c">${i+1}</td><td class="c">${dmy(r.ngay)}</td><td>${escH(kp(r.km))}: ${escH(r.nd)}</td><td class="r">${ctTien(r.tien)}</td><td>${[r.shd?'HĐ '+escH(r.shd):'',r.tra==='ct'?'Công ty trả trực tiếp':''].filter(Boolean).join('; ')}</td></tr>`).join('')}
  <tr><td></td><td></td><td class="c"><b>Cộng</b></td><td class="r"><b>${ctTien(qtThuc(q))||0}</b></td><td></td></tr></tbody></table>
  <p style="margin-top:6px"><i>Trong đó: nhân viên đã chi ${ctTien(nv)||0} đ; công ty trả trực tiếp ${ctTien(qtThuc(q)-nv)||0} đ. Dự toán đã duyệt ${ctTien(ctTong(t))||0} đ${qtVuot(q)?`; vượt ${ctTien(qtThuc(q)-ctTong(t))} đ – giải trình: ${escH(q.vuot)}`:''}.</i></p>
  ${q.kl?`<p>Kết luận TCKT: <b>${escH(q.kl)}</b>${q.klGc?' – '+escH(q.klGc):''}</p>`:''}
  ${qtKy(q,[['nl','Người đề nghị'],['tbp','Trưởng phòng/ban'],['pd','Giám đốc/NUQ']])}</div>
  <div class="qtpg">${qtDauKT(QT_MAU.tu,q.so,'Mẫu số: 04 - TT<br><span style="font-weight:400">(Kèm theo Thông tư số 99/2025/TT-BTC ngày 27 tháng 10 năm 2025 của Bộ trưởng Bộ Tài chính)</span>')}
  <p style="text-align:right;margin-top:6px">Nợ: ______________________<br>Có: ______________________</p>
  <p>Họ và tên người thanh toán: <b>${escH(q.nl)}</b></p>
  <p>Bộ phận (hoặc địa chỉ): <b>${escH(tk.phong||t.bp)}</b></p>
  <p>Số tiền tạm ứng được thanh toán theo bảng dưới đây:</p>
  <table class="ctbg"><thead><tr><th>DIỄN GIẢI</th><th style="width:170px">SỐ TIỀN</th></tr><tr><th>A</th><th>1</th></tr></thead><tbody>
    <tr><td><b>I. Số tiền tạm ứng</b></td><td class="r"><b>${ctTien(qtTu(q))||0}</b></td></tr>
    <tr><td>1. Số tạm ứng các kỳ trước chưa chi hết</td><td class="r">${ctTien(q.tuTruoc)}</td></tr>
    <tr><td>2. Số tạm ứng kỳ này:</td><td class="r">${ctTien(qtTu(q)-(+q.tuTruoc||0))}</td></tr>
    ${(q.pc||[]).map(x=>`<tr><td>&nbsp;&nbsp;&nbsp;Phiếu chi số ${escH(x.so)||'______'} ngày ${x.ngay?dmy(x.ngay):'____/____/______'}</td><td class="r">${ctTien(x.tien)}</td></tr>`).join('')}
    <tr><td><b>II. Số tiền đã chi</b></td><td class="r"><b>${ctTien(nv)||0}</b></td></tr>
    ${q.bk.filter(r=>r.tra!=='ct').map((r,i)=>`<tr><td>&nbsp;&nbsp;&nbsp;${i+1}. ${r.shd?'Hóa đơn số '+escH(r.shd):'Chứng từ'} ngày ${dmy(r.ngay)} – ${escH(r.nd)}</td><td class="r">${ctTien(r.tien)}</td></tr>`).join('')}
    <tr><td><b>III. Chênh lệch</b></td><td class="r"><b>${ctTien(Math.abs(v))||0}</b></td></tr>
    <tr><td>1. Số tạm ứng chi không hết (I-II)</td><td class="r">${v>0?ctTien(v):''}</td></tr>
    <tr><td>2. Chi quá số tạm ứng (II-I)</td><td class="r">${v<0?ctTien(-v):''}</td></tr></tbody></table>
  ${qtKy(q,[['nl','Người đề nghị thanh toán'],['tt','Kế toán thanh toán'],['tckt','Kế toán trưởng'],['pd','Giám đốc']])}</div>`;
}
function qtIn(i){
  let el=document.getElementById('ctIn');if(!el){el=document.createElement('div');el.id='ctIn';document.body.appendChild(el)}
  el.innerHTML=qtGiay(QTS[i]);document.body.classList.add('ctin');setTimeout(()=>{window.print();document.body.classList.toggle('ctin',false)},50);
}

/* ========== TẠM ỨNG TRƯỚC CHUYẾN ĐI (SOP070 bước 4) ==========
   Lập từ tờ trình đã duyệt. Giấy đề nghị tạm ứng theo mẫu 03-TT (Thông tư 99/2025/TT-BTC).
   Duyệt: Trưởng BP → Kế toán trưởng → Giám đốc → Kế toán chi tiền (ghi số phiếu chi) → Đã chi.
   Khoản mục công ty trả trực tiếp cho nhà cung cấp (ưu tiên theo SOP070) không tạm ứng.
   Không cấp tạm ứng mới khi người đề nghị còn tạm ứng quá hạn quyết toán, trừ phê duyệt đặc biệt.
   Khi lập quyết toán, các tạm ứng đã chi của chuyến tự điền vào FOM223. Lưu localStorage 'ew-tu'. */
const TU_MAU={ma:'Mẫu số: 03 - TT',ten:'GIẤY ĐỀ NGHỊ TẠM ỨNG',tt:'(Kèm theo Thông tư số 99/2025/TT-BTC ngày 27 tháng 10 năm 2025 của Bộ trưởng Bộ Tài chính)'};
const TU_BUOC=[['Chờ Trưởng BP duyệt','tbp'],['Chờ Kế toán trưởng duyệt','tckt'],['Chờ Giám đốc duyệt','pd']];
const TU_ST=['Nháp',...TU_BUOC.map(b=>b[0]),'Chờ chi tiền','Đã chi','Đã quyết toán','Từ chối'];
const TU_C={'Nháp':'b-mute','Chờ chi tiền':'b-pri','Đã chi':'b-ok','Đã quyết toán':'b-mute','Từ chối':'b-bad','Quá hạn quyết toán':'b-bad'};TU_BUOC.forEach(b=>TU_C[b[0]]='b-warn');
let TUS=dlNap('ew-tu');
(()=>{let luu=JSON.stringify(TUS),bao=false;const ghi=()=>{let j;try{j=JSON.stringify(TUS)}catch(e){return}if(j===luu)return;
  try{localStorage.setItem('ew-tu',j);luu=j;bao=false}catch(e){if(!bao){bao=true;toast('Không lưu được tạm ứng – bộ nhớ trình duyệt đã đầy')}}};
  setInterval(ghi,3000);addEventListener('pagehide',ghi);document.addEventListener('visibilitychange',()=>{if(document.hidden)ghi()});window.tuGhi=ghi})();
let tuV={v:'list'},tuD=null,tuQ='',tuSt='';
const tuDi=()=>{location.hash==='#cong-tac-t2'?draw():location.hash='#cong-tac-t2';scrollTo(0,0)};
const tuCuaCT=so=>TUS.map((u,i)=>({u,i})).filter(({u})=>u.t.so===so);
// trạng thái hiển thị: Đã chi → Đã quyết toán (khi quyết toán của chuyến đã được Giám đốc duyệt) / Quá hạn quyết toán
function tuTT(u){if(u.st!=='Đã chi')return u.st;const q=QTS.find(x=>x.t.so===u.t.so);
  if(q&&['Chờ thanh toán','Hoàn tất'].includes(q.st))return 'Đã quyết toán';
  if(qtHan(u.t.den)<T0&&(!q||['Nháp','Từ chối'].includes(q.st)))return 'Quá hạn quyết toán';return 'Đã chi'}
// tạm ứng quá hạn của một người (để chặn cấp tạm ứng mới)
const tuQuaHan=ten=>TUS.filter(u=>u.nl===ten&&tuTT(u)==='Quá hạn quyết toán');
const tuThay=()=>TUS.map((u,i)=>({u,i})).filter(({u})=>quyen('cong-tac')!==1||u.nl===ME||ctCuaToi(u.t));
function tuBuocCho(u){return TU_BUOC.find(b=>b[0]===u.st)}
function tuDuocKy(u,t){t=t||CUR;const b=tuBuocCho(u);return !!b&&!!t&&t.tt!=='Khóa'&&(CT_AI[b[1]].dk(t,u.t)||ctAdmin(t))}
function tuNguoiDuyet(u){const b=tuBuocCho(u);return b?(typeof TK!=='undefined'?TK:[]).filter(t=>t.tt!=='Khóa'&&CT_AI[b[1]].dk(t,u.t)).map(t=>t.ten):[]}
function tuSoTiep(){const y=T0.slice(0,4);let n=0;TUS.forEach(u=>{const m=/^TU-(\d{4})-(\d+)$/.exec(u.so);if(m&&m[1]===y)n=Math.max(n,+m[2])});return `TU-${y}-${String(n+1).padStart(3,'0')}`}
const tuDeXuat=u=>CT_KP.reduce((s,[k])=>s+(u.ctTra.includes(k)?0:+u.t.kp[k]||0),0);
const tuDaUng=(so,tru)=>TUS.filter((u,i)=>u.t.so===so&&i!==tru&&!['Nháp','Từ chối'].includes(u.st)).reduce((s,u)=>s+(+u.tien||0),0);
const tuChu=n=>typeof docSo==='function'?docSo(n):'';
// tờ trình đã duyệt, chưa có quyết toán – có thể đề nghị tạm ứng
const tuCoTheLap=()=>ctThay().filter(({c})=>c.st==='Đã duyệt'&&qtCua(c)<0&&c.den>=addD(T0,-3)&&!tuCuaCT(c.so).length);

function tuTrang(){
  if(tuV.v==='edit'&&tuD)return tuEditor();
  if(tuV.v==='view'&&TUS[tuV.i])return tuXem(tuV.i);
  const L=tuThay().map(x=>x.u),cl=tuCoTheLap(),cnt=s=>L.filter(u=>tuTT(u)===s).length,toi=TUS.filter(u=>tuDuocKy(u)).length;
  const dangUng=L.filter(u=>['Đã chi','Quá hạn quyết toán'].includes(tuTT(u))),qh=L.filter(u=>tuTT(u)==='Quá hạn quyết toán');
  return `<div class="ph"><h1>Tạm ứng công tác</h1><span class="stamp">Giấy đề nghị tạm ứng mẫu 03-TT · ${L.length} đề nghị</span><div class="sp"></div></div>
  <div class="kpis">
    <div class="kpi warn"><div>Đang chờ duyệt</div><div class="n">${L.filter(u=>tuBuocCho(u)).length}</div>${toi?`<div class="sub">${toi} chờ bạn duyệt</div>`:''}</div>
    <div class="kpi"><div>Chờ chi tiền</div><div class="n">${cnt('Chờ chi tiền')}</div></div>
    <div class="kpi ok"><div>Đang tạm ứng (chưa quyết toán)</div><div class="n">${ctTien(dangUng.reduce((s,u)=>s+(+u.tien||0),0))||0} <small>đ</small></div></div>
    <div class="kpi bad"><div>Quá hạn quyết toán</div><div class="n">${qh.length}</div>${qh.length?`<div class="sub">${ctTien(qh.reduce((s,u)=>s+(+u.tien||0),0))} đ – không cấp tạm ứng mới</div>`:''}</div>
  </div>
  ${cl.length?`<div class="card"><div class="ch"><h3>Chuyến công tác đã duyệt – có thể đề nghị tạm ứng</h3><div class="sp"></div><span style="color:var(--muted);font-size:12.5px">SOP070: ưu tiên công ty thanh toán trực tiếp cho nhà cung cấp</span></div>
    <div style="overflow:auto"><table style="min-width:640px"><thead><tr><th>Tờ trình</th><th>Thời gian</th><th>Địa điểm</th><th>Người phụ trách</th><th style="text-align:right">Dự toán (đ)</th><th></th></tr></thead><tbody>
    ${cl.map(({c,i})=>`<tr><td><a onclick="ctMo(${i});location.hash='cong-tac'">${escH(c.so)}</a></td><td>${dmy(c.tu)} – ${dmy(c.den)}</td><td style="white-space:normal">${escH(c.dd)}</td><td>${escH(c.npt)}</td><td class="num">${ctTien(ctTong(c))}</td>
      <td><button class="btn pri" onclick="tuMoi(${i})">${svg('plus',14,2.2)} Đề nghị tạm ứng</button></td></tr>`).join('')}</tbody></table></div></div>`:''}
  <div class="toolbar"><label class="inp" style="min-width:min(420px,100%)">${svg('search',15)}<input placeholder="Tìm số đề nghị, tờ trình, người đề nghị, địa điểm…" value="${escH(tuQ)}" oninput="tuQ=this.value;$('#tuTb').innerHTML=tuRows()"></label></div>
  <div class="chips">${['',...TU_ST.slice(0,-1),'Quá hạn quyết toán','Từ chối'].map(s=>`<span class="chip ${s===tuSt?'on':''}" onclick="tuSt='${s}';draw()">${s||'Tất cả'} <b>${s?cnt(s):L.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table><thead><tr><th>Số đề nghị</th><th>Ngày</th><th>Người đề nghị</th><th>Tờ trình / chuyến đi</th><th style="text-align:right">Số tiền (đ)</th><th>Hình thức</th><th>Phiếu chi</th><th>Hạn quyết toán</th><th>Trạng thái</th></tr></thead>
  <tbody id="tuTb">${tuRows()}</tbody></table></div>`;
}
function tuRows(){
  const s=noD(tuQ);
  const l=tuThay().filter(({u})=>(!tuSt||tuTT(u)===tuSt)&&(!s||noD([u.so,u.t.so,u.nl,u.t.dd].join(' ')).includes(s))).sort((x,y)=>y.u.so.localeCompare(x.u.so));
  return l.map(({u,i})=>`<tr style="cursor:pointer" onclick="tuMo(${i})"><td><a>${escH(u.so)}</a>${tuDuocKy(u)?' <span class="badge b-warn">Cần bạn duyệt</span>':''}${u.st==='Chờ chi tiền'&&qtLaKT()?' <span class="badge b-pri">Cần chi tiền</span>':''}${u.dacBiet?' <span class="badge b-bad" title="Còn tạm ứng quá hạn">Đặc biệt</span>':''}</td>
    <td>${dmy(u.ngay)}</td><td>${escH(u.nl)}</td><td style="white-space:normal;min-width:200px">${escH(u.t.so)} · ${dmy(u.t.tu)} – ${dmy(u.t.den)}<div class="gts">${escH(u.t.dd)}</div></td>
    <td class="num"><b>${ctTien(u.tien)}</b></td><td>${escH(u.ht)}</td><td>${u.pc?escH(u.pc.so)+' · '+dmy(u.pc.ngay):''}</td><td>${dmy(qtHan(u.t.den))}</td><td>${badge(tuTT(u),TU_C)}</td></tr>`).join('')
    ||`<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:22px">Chưa có đề nghị tạm ứng nào${tuQ||tuSt?' khớp bộ lọc':''}. Đề nghị tạm ứng được lập từ tờ trình công tác đã duyệt.</td></tr>`;
}

/* ---------- lập / sửa ---------- */
function tuMoi(ci){
  const c=CTS[ci];if(!c||c.st!=='Đã duyệt'){toast('Chỉ đề nghị tạm ứng cho tờ trình đã duyệt');return}
  if(qtCua(c)>=0){toast('Chuyến này đã lập quyết toán – không tạm ứng thêm');return}
  const t=JSON.parse(JSON.stringify({so:c.so,tu:c.tu,den:c.den,dd:c.dd,bp:c.bp,npt:c.npt,md:c.md,tv:c.tv,kp:c.kp}));
  tuD={so:tuSoTiep(),ngay:T0,nl:ME,st:'Nháp',t,ctTra:+c.kp.ve?['ve']:[],tien:'',ht:'Chuyển khoản',stk:'',nh:'',ghiChu:'',dacBiet:'',ky:{},ls:[]};
  tuD.tien=String(Math.max(0,tuDeXuat(tuD)-tuDaUng(c.so,-1))||'');
  tuV={v:'edit',i:-1};tuDi();
}
function tuSua(i){tuD=JSON.parse(JSON.stringify(TUS[i]));tuV={v:'edit',i};draw();scrollTo(0,0)}
function tuMo(i){tuV={v:'view',i};tuDi()}
function tuVe(){tuV={v:'list'};tuD=null;draw()}
function tuEditor(){
  const u=tuD,t=u.t,qh=tuQuaHan(u.nl),truoc=tuDaUng(t.so,tuV.i);
  return `<div class="ph"><button class="btn" onclick="tuVe()">‹ Danh sách</button><h1>${tuV.i<0?'Đề nghị tạm ứng':'Sửa đề nghị tạm ứng'}</h1><span class="stamp">${escH(u.so)} · theo ${escH(t.so)}</span>${badge(u.st,TU_C)}<div class="sp"></div>
    <button class="btn" onclick="tuVe()">Hủy</button><button class="btn" onclick="tuLuu(false)">Lưu nháp</button><button class="btn pri" onclick="tuLuu(true)">Lưu & gửi duyệt</button></div>
  ${qh.length?`<div class="bcnote" style="border-color:var(--bad)"><b style="color:var(--bad)">${escH(u.nl)} còn ${qh.length} tạm ứng quá hạn quyết toán</b> (${qh.map(x=>escH(x.so)+' – '+ctTien(x.tien)+' đ').join('; ')}). Theo SOP070 không cấp tạm ứng mới, trừ phê duyệt đặc biệt – ghi lý do để Giám đốc xem xét:
    <textarea class="ctta" rows="2" style="margin-top:6px" oninput="tuD.dacBiet=this.value" placeholder="Lý do cần tạm ứng đặc biệt…">${escH(u.dacBiet)}</textarea></div>`:''}
  <div class="ed ctf">
    <div class="card"><h3>1. Chuyến công tác (tờ trình ${escH(t.so)} – đã duyệt)</h3>
      <p style="margin:0 0 4px">${dmy(t.tu)} – ${dmy(t.den)} (${ctSoNgay(t)} ngày) · <b>${escH(t.dd)}</b></p>
      <p style="margin:0;color:var(--muted)">Bộ phận ${escH(t.bp)} · Phụ trách ${escH(t.npt)} · Mục đích: ${escH(t.md)}</p></div>
    <div class="card"><h3>2. Khoản mục và số tiền tạm ứng</h3>
      <p style="margin:0 0 8px;color:var(--muted)">Tích các khoản <b>công ty thanh toán trực tiếp</b> cho nhà cung cấp (vé máy bay, khách sạn…) – các khoản này không tạm ứng.</p>
      <div style="overflow:auto"><table class="it ctkp" style="min-width:520px;max-width:760px"><thead><tr><th>Khoản mục</th><th style="text-align:right">Dự toán (đ)</th><th style="width:200px">Công ty trả trực tiếp</th></tr></thead><tbody>
      ${CT_KP.filter(([k])=>+t.kp[k]).map(([k,n])=>`<tr><td>${n}</td><td class="num">${ctTien(t.kp[k])}</td><td><label class="qtck" style="margin:0"><input type="checkbox" ${u.ctTra.includes(k)?'checked':''} onchange="tuKhoan('${k}',this.checked)"> Công ty trả</label></td></tr>`).join('')}
      <tr class="ctsum"><td>Đề xuất tạm ứng (dự toán − công ty trả${truoc?' − đã tạm ứng '+ctTien(truoc):''})</td><td class="num" id="tuDx">${ctTien(Math.max(0,tuDeXuat(u)-truoc))||0}</td><td></td></tr></tbody></table></div>
      <div class="fg" style="margin-top:12px">
        <div><label>Số tiền đề nghị tạm ứng (đ) <i>*</i></label><input id="tuTien" type="number" min="0" step="10000" style="text-align:right" value="${u.tien}" oninput="tuD.tien=this.value;tuChuVe()"></div>
        <div style="grid-column:span 2"><label>Bằng chữ</label><input id="tuChu" value="${escH(+u.tien?tuChu(u.tien):'')}" readonly></div>
      </div></div>
    <div class="card"><h3>3. Hình thức nhận tiền</h3>
      <div class="fg">
        <div><label>Hình thức</label><select onchange="tuD.ht=this.value;draw()">${['Chuyển khoản','Tiền mặt'].map(x=>`<option ${u.ht===x?'selected':''}>${x}</option>`).join('')}</select></div>
        ${u.ht==='Chuyển khoản'?`<div><label>Số tài khoản <i>*</i></label><input value="${escH(u.stk)}" oninput="tuD.stk=this.value"></div><div><label>Ngân hàng <i>*</i></label><input value="${escH(u.nh)}" oninput="tuD.nh=this.value" placeholder="VD: Vietcombank – CN Hà Nội"></div>`:''}
        <div style="grid-column:1/-1"><label>Ghi chú</label><input value="${escH(u.ghiChu)}" oninput="tuD.ghiChu=this.value"></div>
      </div>
      <p style="margin:8px 0 0;color:var(--muted)">Thời hạn thanh toán (quyết toán) tạm ứng: <b>${dmy(qtHan(t.den))}</b> – 05 ngày làm việc sau ngày kết thúc chuyến đi. Gửi duyệt: Trưởng BP → Kế toán trưởng → Giám đốc → Kế toán chi tiền.</p></div>
  </div>`;
}
function tuKhoan(k,on){const a=tuD.ctTra.filter(x=>x!==k);if(on)a.push(k);tuD.ctTra=a;
  const dx=Math.max(0,tuDeXuat(tuD)-tuDaUng(tuD.t.so,tuV.i));$('#tuDx').textContent=ctTien(dx)||0;tuD.tien=String(dx||'');$('#tuTien').value=tuD.tien;tuChuVe()}
const tuChuVe=()=>{$('#tuChu').value=+tuD.tien?tuChu(tuD.tien):''};
function tuLuu(gui,chiGui){
  const u=tuD;['stk','nh','ghiChu','dacBiet'].forEach(k=>u[k]=String(u[k]||'').trim());
  const loi=[],tran=ctTong(u.t)-tuDaUng(u.t.so,tuV.i);
  if(!(+u.tien>0))loi.push('số tiền tạm ứng');else if(+u.tien>tran)loi.push('số tiền vượt dự toán còn lại ('+ctTien(Math.max(0,tran))+' đ)');
  if(gui&&u.ht==='Chuyển khoản'&&(!u.stk||!u.nh))loi.push('số tài khoản, ngân hàng');
  if(gui&&tuQuaHan(u.nl).length&&!u.dacBiet)loi.push('lý do tạm ứng đặc biệt (còn tạm ứng quá hạn)');
  if(loi.length){toast('Còn thiếu: '+loi.join(', '));return}
  if(!tuQuaHan(u.nl).length)u.dacBiet='';
  const moi=tuV.i<0;if(!chiGui)u.ls.push({t:nowS(),ai:ME,ct:moi?'Lập đề nghị tạm ứng':'Sửa đề nghị tạm ứng'});
  if(u.st==='Từ chối')u.st='Nháp';
  if(gui){u.st=TU_BUOC[0][0];u.ky={nl:{ten:ME,ngay:T0}};u.lyDo='';u.ls.push({t:nowS(),ai:ME,ct:'Gửi duyệt'+(u.dacBiet?' (đề nghị đặc biệt)':'')})}
  if(moi)TUS.push(u);else TUS[tuV.i]=u;
  const i=moi?TUS.length-1:tuV.i;tuD=null;tuV={v:'view',i};tuGhi();draw();scrollTo(0,0);toast(gui?'Đã gửi duyệt '+u.so:'Đã lưu nháp '+u.so);
}

/* ---------- xem / duyệt / chi tiền ---------- */
function tuXem(i){
  const u=TUS[i],b=tuBuocCho(u),duyet=tuDuocKy(u),cuaMinh=u.nl===ME||CUR.vt==='admin',sua=['Nháp','Từ chối'].includes(u.st)&&cuaMinh,ci=CTS.findIndex(c=>c.so===u.t.so),qi=QTS.findIndex(q=>q.t.so===u.t.so),tt=tuTT(u);
  return `<div class="ph"><button class="btn" onclick="tuVe()">‹ Danh sách</button><h1>Đề nghị tạm ứng</h1><span class="stamp">${escH(u.so)}</span>${badge(tt,TU_C)}<div class="sp"></div>
    ${ci>=0?`<button class="btn" onclick="ctMo(${ci});location.hash='cong-tac'">Tờ trình ${escH(u.t.so)}</button>`:''}
    ${qi>=0?`<button class="btn" onclick="qtMo(${qi})">Quyết toán ${escH(QTS[qi].so)}</button>`:u.st==='Đã chi'&&ci>=0&&CTS[ci].tu<=T0&&cuaMinh?`<button class="btn" onclick="qtMoi(${ci})">Lập quyết toán</button>`:''}
    ${sua?`<button class="btn" onclick="tuXoa(${i})">Xóa</button><button class="btn" onclick="tuSua(${i})">Sửa</button><button class="btn" onclick="tuGuiLai(${i})">Gửi duyệt</button>`:''}
    ${b&&cuaMinh&&!duyet?`<button class="btn" onclick="tuThuHoi(${i})">Thu hồi</button>`:''}
    <button class="btn pri" onclick="tuIn(${i})">${svg('dl',15)} In / PDF</button></div>
  ${u.dacBiet?`<div class="bcnote" style="border-color:var(--bad)"><b style="color:var(--bad)">Đề nghị đặc biệt</b> – người đề nghị còn tạm ứng quá hạn quyết toán. Lý do: ${escH(u.dacBiet)}</div>`:''}
  ${duyet?`<div class="card ctduyet"><b>${escH(b[0])}</b> – bạn duyệt với vai trò <b>${ctVaiKy(b,CUR,u.t)}</b>.
    <div class="sp"></div><input id="ctLyDo" placeholder="Lý do (bắt buộc khi từ chối)"><button class="btn" onclick="tuTuChoi(${i})">Từ chối</button><button class="btn pri" onclick="tuDuyet(${i})">Duyệt</button></div>`:''}
  ${b&&!duyet?(()=>{const ds=tuNguoiDuyet(u);return `<div class="bcnote">Đang chờ <b>${CT_AI[b[1]].ten}${b[1]==='tbp'&&u.t.bp?' – '+escH(u.t.bp):''}</b>${ds.length?': '+ds.map(escH).join(', '):'. <b style="color:var(--bad)">Chưa có tài khoản nào '+(b[1]==='tbp'?'là Trưởng phòng của bộ phận này':'có chức danh '+CT_AI[b[1]].ten)+'</b> – Admin vào Quản trị › Tài khoản để đặt.'}</div>`})():''}
  ${u.st==='Chờ chi tiền'?(qtLaKT()?`<div class="card ctduyet"><b>Giám đốc đã duyệt.</b> Chi tạm ứng <b>${ctTien(u.tien)} đ</b> cho ${escH(u.nl)} – ${escH(u.ht)}${u.ht==='Chuyển khoản'?' TK '+escH(u.stk)+' · '+escH(u.nh):''}.
      <div class="sp"></div><input id="tuPcSo" placeholder="Số phiếu chi / UNC *" style="max-width:180px"><input id="tuPcNgay" type="date" value="${T0}" style="max-width:160px"><button class="btn pri" onclick="tuChi(${i})">Đã chi tiền</button></div>`
    :`<div class="bcnote">Đã duyệt – chờ Kế toán chi tiền.</div>`):''}
  ${u.pc?`<div class="bcnote">Đã chi theo phiếu chi <b>${escH(u.pc.so)}</b> ngày ${dmy(u.pc.ngay)} (${escH(u.pc.ai)}). Hạn quyết toán: <b>${dmy(qtHan(u.t.den))}</b>.</div>`:''}
  ${u.st==='Từ chối'&&u.lyDo?`<div class="bcnote" style="border-color:var(--bad)">Bị từ chối: ${escH(u.lyDo)}</div>`:''}
  <div class="card ctgiay">${tuGiay(u)}</div>
  <div class="card"><h3>Lịch sử</h3><table style="min-width:0"><tbody>${(u.ls||[]).slice().reverse().map(x=>`<tr><td style="width:150px;color:var(--muted)">${escH(x.t)}</td><td style="width:180px">${escH(x.ai)}</td><td>${escH(x.ct)}</td></tr>`).join('')}</tbody></table></div>`;
}
function tuGuiLai(i){tuD=JSON.parse(JSON.stringify(TUS[i]));tuV={v:'edit',i};tuLuu(true,true)}
function tuDuyet(i){const u=TUS[i],b=tuBuocCho(u);if(!b||!tuDuocKy(u))return;
  u.ky[b[1]]={ten:CUR.ten,ngay:T0};const k=TU_BUOC.indexOf(b);u.st=k<TU_BUOC.length-1?TU_BUOC[k+1][0]:'Chờ chi tiền';
  u.ls.push({t:nowS(),ai:ME,ct:ctVaiKy(b,CUR,u.t)+' duyệt'});tuGhi();draw();toast(u.st==='Chờ chi tiền'?'Đã duyệt '+u.so+' – chờ chi tiền':'Đã duyệt – chuyển '+u.st.toLowerCase())}
function tuTuChoi(i){const u=TUS[i],ld=($('#ctLyDo').value||'').trim();if(!ld){toast('Nhập lý do từ chối');$('#ctLyDo').focus();return}
  const b=tuBuocCho(u);u.st='Từ chối';u.lyDo=ld;u.ls.push({t:nowS(),ai:ME,ct:CT_AI[b[1]].ten+' từ chối: '+ld});tuGhi();draw();toast('Đã từ chối '+u.so)}
function tuThuHoi(i){const u=TUS[i];u.st='Nháp';u.ky={};u.ls.push({t:nowS(),ai:ME,ct:'Thu hồi để sửa'});tuGhi();draw();toast('Đã thu hồi '+u.so)}
function tuChi(i){const u=TUS[i];if(u.st!=='Chờ chi tiền'||!qtLaKT())return;const so=($('#tuPcSo').value||'').trim(),ng=$('#tuPcNgay').value||T0;
  if(!so){toast('Nhập số phiếu chi / UNC');$('#tuPcSo').focus();return}
  u.pc={so,ngay:ng,ai:ME};u.st='Đã chi';u.ls.push({t:nowS(),ai:ME,ct:'Đã chi tạm ứng '+ctTien(u.tien)+' đ – phiếu chi '+so});tuGhi();draw();toast('Đã ghi nhận chi tạm ứng '+u.so)}
function tuXoa(i){if(!confirm('Xóa đề nghị tạm ứng '+TUS[i].so+'?'))return;TUS.splice(i,1);tuGhi();tuVe();toast('Đã xóa')}

/* ---------- giấy đề nghị tạm ứng mẫu 03-TT ---------- */
function tuGiay(u){
  const t=u.t,tk=(typeof TK!=='undefined'?TK:[]).find(x=>x.ten===u.nl)||{},ngay=u.ky&&u.ky.nl?u.ky.nl.ngay:u.ngay,[y,m,d]=ngay.split('-');
  const ctTra=CT_KP.filter(([k])=>u.ctTra.includes(k)&&+t.kp[k]).map(x=>x[1]);
  return `<p style="text-align:right;font-size:.85em;margin:0 0 4px"><b>${TU_MAU.ma}</b><br>${TU_MAU.tt}</p>
  <table class="cthd"><tr><td class="ctlogo" style="width:26%">AVANTA</td><td class="ctten">${TU_MAU.ten}<div style="font-weight:400;font-size:.75em;font-style:italic">Ngày ${d} tháng ${m} năm ${y}</div></td><td style="width:26%;text-align:center">Số: <b>${escH(u.so)}</b></td></tr></table>
  <p style="margin-top:10px">Kính gửi: <b>Giám đốc Công ty</b></p>
  <p>Tên tôi là: <b>${escH(u.nl)}</b></p>
  <p>Bộ phận (hoặc địa chỉ): <b>${escH(tk.phong||t.bp)}</b></p>
  <p>Đề nghị cho tạm ứng số tiền: <b>${ctTien(u.tien)||0} đồng</b> (Viết bằng chữ): <i>${escH(+u.tien?tuChu(u.tien):'')}</i></p>
  <p>Lý do tạm ứng: Chi phí công tác tại <b>${escH(t.dd)}</b> từ ${dmy(t.tu)} đến ${dmy(t.den)} theo tờ trình công tác số <b>${escH(t.so)}</b> (dự toán ${ctTien(ctTong(t))} đ${ctTra.length?'; công ty thanh toán trực tiếp: '+ctTra.join(', '):''}).</p>
  <p>Thời hạn thanh toán: <b>${dmy(qtHan(t.den))}</b></p>
  <p>Hình thức nhận: ${escH(u.ht)}${u.ht==='Chuyển khoản'?` – Số tài khoản: <b>${escH(u.stk)}</b> – Ngân hàng: <b>${escH(u.nh)}</b>`:''}${u.ghiChu?'. '+escH(u.ghiChu):''}</p>
  ${u.dacBiet?`<p><i>Đề nghị đặc biệt (còn tạm ứng quá hạn): ${escH(u.dacBiet)}</i></p>`:''}
  ${u.pc?`<p>Đã chi theo phiếu chi số <b>${escH(u.pc.so)}</b> ngày ${dmy(u.pc.ngay)}.</p>`:''}
  ${qtKy(u,[['pd','Giám đốc'],['tckt','Kế toán trưởng'],['tbp','Phụ trách bộ phận'],['nl','Người đề nghị tạm ứng']])}`;
}
function tuIn(i){
  let el=document.getElementById('ctIn');if(!el){el=document.createElement('div');el.id='ctIn';document.body.appendChild(el)}
  el.innerHTML=tuGiay(TUS[i]);document.body.classList.add('ctin');setTimeout(()=>{window.print();document.body.classList.toggle('ctin',false)},50);
}
