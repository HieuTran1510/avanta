/* ========== Module SẢN PHẨM – 2 nhánh: Catalog (tab 0) và Hồ sơ SP (tab 1) ==========
   Catalog: danh mục sản phẩm dùng chung với Báo giá / TSKT / Hợp đồng (mảng SP của bao-gia.js).
   Hồ sơ SP: giấy tờ pháp lý từng sản phẩm (số lưu hành, phân loại, CFS, ISO 13485, ủy quyền hãng, catalogue, CO-CQ),
   theo dõi hạn và gom bộ hồ sơ dự thầu. AI (capability "sample") đọc ảnh/PDF giấy tờ để điền số, ngày cấp, ngày hết hạn. */

const NHOM_SP=['Máy','Hóa chất – test','Vật tư'];
// nhóm / trạng thái kinh doanh lấy từ cột NHÓM SP, TRẠNG THÁI KD của sheet; tồn kho chưa có nguồn nên để trống
const SPX={};SP.forEach(s=>SPX[s.ma]={nhom:s.nhom||'Hóa chất – test',ton:null,tt:s.tt||'Đang kinh doanh'});
const spx=ma=>SPX[ma]||(SPX[ma]={nhom:spOf(ma).nhom||(/^máy/i.test(spOf(ma).ten)?'Máy':'Hóa chất – test'),ton:null,tt:spOf(ma).tt||'Đang kinh doanh'});
const coTon=x=>x.ton!=null&&x.ton!=='';
const NHOM_MAU={'Máy':['#3d4fe0','#eef0ff'],'Hóa chất – test':['#0d9488','#e6f7f5'],'Vật tư':['#d97706','#fff4e0']};

/* ---------- Hồ sơ sản phẩm ---------- */
const LOAI_HS=[
  {k:'slh',ten:'Số lưu hành / Giấy phép nhập khẩu',ngan:'SLH',han:0},
  {k:'pl',ten:'Kết quả phân loại TTBYT',ngan:'Phân loại',han:0},
  {k:'cfs',ten:'CFS – Giấy chứng nhận lưu hành tự do',ngan:'CFS',han:1},
  {k:'iso',ten:'ISO 13485 của nhà sản xuất',ngan:'ISO',han:1},
  {k:'loa',ten:'Giấy ủy quyền của hãng (LOA)',ngan:'Ủy quyền',han:1},
  {k:'hdvn',ten:'Hướng dẫn sử dụng tiếng Việt (HDSD VN)',ngan:'HDSD VN',han:0},
  {k:'hden',ten:'Hướng dẫn sử dụng tiếng Anh (HDSD EN)',ngan:'HDSD EN',han:0},
  {k:'coq',ten:'CO, CQ lô gần nhất',ngan:'CO-CQ',han:0},
  {k:'tkhq',ten:'Tờ khai hải quan',ngan:'Tờ khai HQ',han:0}
];
const hs=(ma,k,so,cap,han,file)=>({ma,k,so,cap:cap==null?'':addD(T0,cap),han:han==null?'':addD(T0,han),file:file===undefined?`${ma}_${k.toUpperCase()}.pdf`:file,ng:ME,ls:[]});
const noiDia=ma=>/việt nam/i.test(spOf(ma).hang);
// hồ sơ dựng từ sheet: số lưu hành, số bản phân loại, hạn ISO 13485 và các cột link tài liệu (GCN ĐKLH, Phân loại TBYT, FSC, ISO, UQ CSH, HDSD, CO-CQ, Tờ khai HQ)
const hsTu=(s,k,so,han,url)=>({ma:s.ma,k,so,cap:'',han:han||'',file:url?'Mở tài liệu':'',url:url||'',ng:'Sheet TSKT',ls:[]});
let HS=[];
function hsDung(){const giu=HS.filter(h=>h.ng!=='Sheet TSKT');HS.length=0;HS.push(...giu);SP.forEach(s=>{if(s.mau)return;const d=s.docs||{};
  if(s.slh||d.slh)HS.push(hsTu(s,'slh',s.slh||'(xem file)','',d.slh));
  if(s.sopl||d.pl)HS.push(hsTu(s,'pl',s.sopl||'(xem file)','',d.pl||s.linkpl));
  if(d.iso||s.isoHan)HS.push(hsTu(s,'iso','ISO 13485 – '+(s.hangsx||s.hang),s.isoHan,d.iso));
  [['cfs','CFS / FSC'],['loa','Ủy quyền chủ sở hữu'],['hdvn','HDSD tiếng Việt'],['hden','HDSD tiếng Anh'],['coq','CO-CQ'],['tkhq','Tờ khai hải quan']]
    .forEach(([k,t])=>{if(d[k])HS.push(hsTu(s,k,t+' – '+s.model,'',d[k]))});
})}
hsDung();
let spV={v:'list'},hsV={v:'list'},spQ='',spNhom='',spHang='',spLuoi=1,hsQ='',hsLoc='',hsDang=null;
const hsOf=(ma,k)=>HS.find(h=>h.ma===ma&&h.k===k);
// loại A không cần CFS / ISO; hàng sản xuất trong nước không cần HDSD EN, tờ khai hải quan
const hsCan=(ma,k)=>((k!=='cfs'&&k!=='iso')||spOf(ma).pl!=='A')&&((k!=='hden'&&k!=='tkhq')||!noiDia(ma));
function hsSt(h){if(!h)return 'Thiếu';if(!h.han)return 'Có';if(h.han<T0)return 'Hết hạn';if(h.han<=addD(T0,60))return 'Sắp hết hạn';return 'Còn hạn'}
const HS_CLS={'Thiếu':'b-mute','Có':'b-ok','Còn hạn':'b-ok','Sắp hết hạn':'b-warn','Hết hạn':'b-bad'};
const HS_DOT={'Thiếu':'#c3c8d4','Có':'#16a34a','Còn hạn':'#16a34a','Sắp hết hạn':'#f59e0b','Hết hạn':'#dc2626'};
function hsTong(ma){const cs=LOAI_HS.filter(l=>hsCan(ma,l.k)).map(l=>hsSt(hsOf(ma,l.k)));
  return {can:cs.length,co:cs.filter(s=>s==='Có'||s==='Còn hạn'||s==='Sắp hết hạn').length,thieu:cs.filter(s=>s==='Thiếu').length,het:cs.filter(s=>s==='Hết hạn').length,sap:cs.filter(s=>s==='Sắp hết hạn').length}}
function hsTrangThai(ma){const t=hsTong(ma);return t.het?'Hết hạn':t.thieu?'Thiếu':t.sap?'Sắp hết hạn':'Đầy đủ'}
const HSTT_CLS={'Hết hạn':'b-bad','Thiếu':'b-mute','Sắp hết hạn':'b-warn','Đầy đủ':'b-ok'};

function pgSanPham(sub){
  if(sub===1)return hsV.v==='view'?hsView(hsV.ma):pgHoSo();
  return spV.v==='view'?spView(spV.ma):pgCatalog();
}

/* ---------- CATALOG ---------- */
function pgCatalog(){
  const hangs=[...new Set(SP.map(s=>s.hang))].sort();
  return `<div class="ph"><h1>Catalog sản phẩm</h1><span class="stamp">${SP.length} sản phẩm · nguồn: <a href="${escH(SP_NGUON.link)}" target="_blank" rel="noopener">${escH(SP_NGUON.ten||'Google Sheet')}</a> (${dmy(SP_NGUON.ngay)})</span><div class="sp"></div>
    ${laAdmin()?`<button class="btn" onclick="spDongBo()" title="Đọc lại Google Sheet để cập nhật danh mục, giá, thông số, link giấy tờ">↻ Lấy lại từ Sheet</button><button class="btn" onclick="spSheet()">🔗 Đổi Sheet</button>`:''}
    <div class="seg"><button class="${spLuoi?'on':''}" onclick="spLuoi=1;draw()">▦ Lưới</button><button class="${spLuoi?'':'on'}" onclick="spLuoi=0;draw()">☰ Bảng</button></div>
    <button class="btn pri" onclick="spForm()">+ Thêm sản phẩm</button></div>
  <div class="kpis">${NHOM_SP.map((n,i)=>`<div class="kpi ${['','ok','warn'][i]}"><div>${n}</div><div class="n">${SP.filter(s=>spx(s.ma).nhom===n).length}</div></div>`).join('')}
    <div class="kpi bad"><div>Hết hàng / ngừng KD</div><div class="n">${SP.filter(s=>(coTon(spx(s.ma))&&spx(s.ma).ton<=0)||spx(s.ma).tt!=='Đang kinh doanh').length}</div></div></div>
  <div class="toolbar"><label class="inp" style="min-width:min(380px,100%)">${svg('search',15)}<input placeholder="Tìm tên, model, hãng, số lưu hành…" value="${escH(spQ)}" oninput="spQ=this.value;$('#spList').innerHTML=spListHtml()"></label>
    <select class="sel" onchange="spHang=this.value;$('#spList').innerHTML=spListHtml()"><option value="">Tất cả hãng</option>${hangs.map(h=>`<option ${h===spHang?'selected':''}>${escH(h)}</option>`).join('')}</select></div>
  <div class="chips">${['',...NHOM_SP].map(n=>`<span class="chip ${n===spNhom?'on':''}" onclick="spNhom='${n}';draw()">${n||'Tất cả'} <b>${n?SP.filter(s=>spx(s.ma).nhom===n).length:SP.length}</b></span>`).join('')}</div>
  <div id="spList">${spListHtml()}</div>`;
}
function spLoc(){const q=noD(spQ);return SP.filter(s=>(!spNhom||spx(s.ma).nhom===spNhom)&&(!spHang||s.hang===spHang)&&(!q||noD([s.ma,s.ten,s.model,s.hang,s.slh].join(' ')).includes(q)))}
const spTile=(s,z)=>{const [c,bg]=NHOM_MAU[spx(s.ma).nhom]||NHOM_MAU['Máy'];return `<div class="sptile" style="background:${bg};color:${c};width:${z}px;height:${z}px">${svg(spx(s.ma).nhom==='Máy'?'sp':spx(s.ma).nhom==='Vật tư'?'bg':'ai',Math.round(z*.48),1.6)}</div>`};
const tonHtml=s=>{const x=spx(s.ma);return x.tt==='Ngừng kinh doanh'?'<span class="badge b-mute">Ngừng KD</span>':x.tt==='Tạm hết hàng'||(coTon(x)&&x.ton<=0)?'<span class="badge b-bad">Hết hàng</span>':!coTon(x)?'':`<span style="color:var(--muted)">Tồn: <b style="color:var(--text)">${vnd(x.ton)}</b></span>`};
function spListHtml(){
  const ds=spLoc();if(!ds.length)return '<div class="card" style="text-align:center;color:var(--muted);padding:30px">Không có sản phẩm phù hợp</div>';
  if(spLuoi)return `<div class="spgrid">${ds.map(s=>{const st=hsTrangThai(s.ma);return `<div class="card spc" onclick="spMo('${s.ma}')">
    <div style="display:flex;gap:12px;align-items:flex-start">${spTile(s,48)}<div style="min-width:0;flex:1"><b class="spn">${escH(s.ten)}</b>
      <div style="color:var(--muted);font-size:12.5px;margin-top:2px">${escH(s.model)} · ${escH(s.hang)}</div></div></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:10px 0"><span class="badge b-pri">Loại ${escH(s.pl)}</span><span class="badge ${HSTT_CLS[st]}">Hồ sơ: ${st}</span></div>
    <div style="font-size:12px;color:var(--muted)">SLH: ${escH(s.slh)}</div>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:10px;border-top:1px dashed var(--line);padding-top:10px">
      <div><b style="font-size:16px;color:var(--brand)">${vnd(s.gia)}</b> <span style="color:var(--muted);font-size:12px">đ / ${escH(s.dvt)}</span></div>${tonHtml(s)}</div></div>`}).join('')}</div>`;
  return `<div class="tbl-wrap"><table><thead><tr><th>Mã</th><th>Sản phẩm</th><th>Nhóm</th><th>Hãng – nước SX</th><th>Phân loại</th><th>Số lưu hành</th><th>ĐVT</th><th style="text-align:right">Giá bán VAT (đ)</th><th style="text-align:right">Tồn</th><th>Hồ sơ</th></tr></thead><tbody>${
    ds.map(s=>{const st=hsTrangThai(s.ma),x=spx(s.ma);return `<tr style="cursor:pointer" onclick="spMo('${s.ma}')"><td><a>${escH(s.ma)}</a></td><td><b style="font-weight:600">${escH(s.ten)}</b><br><span style="color:var(--muted)">${escH(s.model)}</span></td><td>${escH(x.nhom)}</td><td>${escH(s.hang)}</td><td>Loại ${escH(s.pl)}</td><td>${escH(s.slh)}</td><td>${escH(s.dvt)}</td><td class="num">${vnd(s.gia)}</td><td class="num">${!coTon(x)?'—':x.ton<=0?'<b style="color:var(--bad)">0</b>':vnd(x.ton)}</td><td><span class="badge ${HSTT_CLS[st]}">${st}</span></td></tr>`}).join('')}</tbody></table></div>`;
}
function spMo(ma){spV={v:'view',ma};draw();scrollTo(0,0)}
function spView(ma){
  const s=spOf(ma),x=spx(ma),t=hsTong(ma),st=hsTrangThai(ma),nTs=TSK.filter(k=>k.items.some(x=>x.ma===ma)).length,nBg=BGS.filter(b=>b.items.some(i=>i.ma===ma)).length;
  return `<div class="ph"><button class="btn" onclick="spV={v:'list'};draw()">‹ Catalog</button><h1>${escH(s.ten)}</h1><span class="stamp">${escH(s.ma)}</span><div class="sp"></div>
    <button class="btn" onclick="spForm('${ma}')">Sửa</button></div>
  <div class="vw"><div style="display:grid;gap:14px;min-width:0">
    <div class="card" style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap">${spTile(s,88)}
      <div style="flex:1;min-width:240px"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px"><span class="badge b-pri">${escH(x.nhom)}</span><span class="badge b-pri">TTBYT loại ${escH(s.pl)}</span><span class="badge ${x.tt==='Đang kinh doanh'?'b-ok':'b-mute'}">${escH(x.tt)}</span></div>
        <div class="info4" style="grid-template-columns:repeat(2,minmax(0,1fr))">
          ${s.ttm?`<div style="grid-column:1/-1"><span>Tên thương mại</span><b>${escH(s.ttm)}</b></div>`:''}
          <div><span>Model</span><b>${escH(s.model)}</b></div><div><span>Hãng – nước SX</span><b>${escH(s.hang)}</b></div>
          ${s.csh?`<div><span>Chủ sở hữu</span><b>${escH(s.csh)}</b></div>`:''}${s.nhan?`<div><span>Nhãn hiệu</span><b>${escH(s.nhan)}</b></div>`:''}
          <div><span>Số lưu hành</span><b>${escH(s.slh)||'<span style="color:var(--bad)">Chưa có</span>'}</b></div>
          <div><span>Bản phân loại</span><b>${s.linkpl?`<a href="${escH(s.linkpl)}" target="_blank" rel="noopener">${escH(s.sopl||'Xem')}</a>`:escH(s.sopl||'—')}</b></div>
          ${s.qc?`<div><span>Quy cách</span><b>${escH(s.qc)}</b></div>`:''}<div><span>Đơn vị tính</span><b>${escH(s.dvt)}</b></div>
          ${s.tuoi?`<div><span>Tuổi thọ</span><b>${escH(s.tuoi)}</b></div>`:''}${s.mahs?`<div><span>Mã HS</span><b>${escH(s.mahs)}</b></div>`:''}
          ${s.mau?`<div><span>Giá niêm yết</span><b style="color:var(--brand)">${vnd(s.gia)} đ</b></div>`:`<div><span>Giá bán (VAT)</span><b style="color:var(--brand)">${s.gia_ban?vnd(s.gia_ban)+' đ':'—'}</b></div>
          <div><span>Giá tư vấn</span><b>${s.gia_tv?vnd(s.gia_tv)+' đ':'—'}</b></div><div><span>Giá kê khai</span><b>${s.gia_kk?vnd(s.gia_kk)+' đ':'—'}</b></div>`}
          <div><span>Tồn kho</span><b>${coTon(x)?vnd(x.ton):'—'}</b></div></div>
        ${s.mau?'<p style="color:var(--muted);font-size:12px;margin:8px 0 0">Máy mẫu – sheet TSKT chưa có máy, giữ lại để demo hợp đồng đặt / tặng máy.</p>':''}</div></div>
    <div class="card"><h3 style="margin-bottom:10px">Thông số kỹ thuật (cấu hình, tính năng kỹ thuật cơ bản)</h3>
      ${s.specs.length?`<div class="tbl-wrap" style="box-shadow:none"><table><thead><tr><th style="width:40px">STT</th><th>Thông số</th><th>Giá trị của sản phẩm</th></tr></thead><tbody>${s.specs.map(([a,,c],i)=>`<tr><td>${i+1}</td><td>${escH(a)}</td><td>${escH(c)}</td></tr>`).join('')}</tbody></table></div>`:'<p style="color:var(--muted)">Chưa có thông số.</p>'}</div>
    <div class="card"><div style="display:flex;align-items:center;margin-bottom:10px"><h3 style="flex:1">Hồ sơ sản phẩm</h3><span class="badge ${HSTT_CLS[st]}">${st} · ${t.co}/${t.can}</span></div>
      ${LOAI_HS.filter(l=>hsCan(ma,l.k)).map(l=>{const h=hsOf(ma,l.k),z=hsSt(h);return `<div class="row2"><span><i class="dot" style="background:${HS_DOT[z]}"></i>${escH(l.ten)}</span><b>${h?escH(h.so):'—'}${h&&h.han?` <span style="color:var(--muted);font-weight:400">· hạn ${dmy(h.han)}</span>`:''}</b></div>`}).join('')}
      <button class="btn" style="margin-top:12px" onclick="hsV={v:'view',ma:'${ma}'};keepView=1;location.hash='san-pham-t1'">Mở hồ sơ sản phẩm ›</button></div>
  </div>
  <div class="card side"><h3 style="margin-bottom:8px">Dùng sản phẩm này</h3>
    <div class="row2"><span>Báo giá có SP này</span><b>${nBg}</b></div><div class="row2"><span>Bảng TSKT đã làm</span><b>${nTs}</b></div>
    <div class="acts"><button class="btn pri" onclick="spBaoGia('${ma}')">Lập báo giá</button>
      <button class="btn" onclick="tsNew('${ma}');keepView=1;location.hash='bao-gia-t1'">Làm bảng TSKT</button>
      <button class="btn" onclick="copyText(spText('${ma}'))">Sao chép thông tin</button></div>
  </div></div>`;
}
function spBaoGia(ma){bgNew();bgD.items=[{ma,gia:spOf(ma).gia}];keepView=1;location.hash='bao-gia'}
function spText(ma){const s=spOf(ma);return [`${s.ten} – Model ${s.model}`,`Hãng – nước SX: ${s.hang}`,`Phân loại TTBYT: loại ${s.pl} · Số lưu hành: ${s.slh}`,`ĐVT: ${s.dvt} · Giá: ${vnd(s.gia)} đ`,...s.specs.map(([a,,c])=>`- ${a}: ${c}`)].join('\n')}
function spForm(ma){
  const s=ma?spOf(ma):{ma:'',ten:'',model:'',hang:'',pl:'B',slh:'',dvt:'',gia:0},x=ma?spx(ma):{nhom:spNhom||'Máy',ton:0,tt:'Đang kinh doanh'};
  const f=(id,l,v,t)=>`<div class="fld"><label>${l}</label><input id="${id}" type="${t||'text'}" value="${escH(v)}" ${ma&&id==='f_ma'?'disabled':''}></div>`;
  const sel=(id,l,v,o)=>`<div class="fld"><label>${l}</label><select id="${id}">${o.map(a=>`<option ${a===v?'selected':''}>${a}</option>`).join('')}</select></div>`;
  $('#dTitle').textContent=ma?'Sửa sản phẩm '+ma:'Thêm sản phẩm';
  $('#dBody').innerHTML=f('f_ma','Mã sản phẩm *',s.ma)+f('f_ten','Tên sản phẩm *',s.ten)+f('f_model','Model *',s.model)+f('f_hang','Hãng – nước sản xuất *',s.hang)
    +sel('f_nhom','Nhóm',x.nhom,NHOM_SP)+sel('f_pl','Phân loại TTBYT',s.pl,['A','B','C','D'])+f('f_slh','Số lưu hành',s.slh)+f('f_dvt','Đơn vị tính *',s.dvt)
    +f('f_gia','Giá báo giá (đ)',s.gia,'number')+f('f_ton','Tồn kho',x.ton,'number')+sel('f_tt','Trạng thái kinh doanh',x.tt,['Đang kinh doanh','Tạm hết hàng','Ngừng kinh doanh']);
  $('#dSave').onclick=()=>{
    const v=id=>$('#'+id).value.trim(),m=ma||v('f_ma').toUpperCase();
    if(!m||!v('f_ten')||!v('f_model')||!v('f_hang')||!v('f_dvt')){toast('Điền đủ các ô có dấu *');return}
    if(!ma&&SP.some(p=>p.ma===m)){toast('Mã '+m+' đã có');return}
    const o=ma?spOf(ma):{ma:m,specs:[],docs:{}};Object.assign(o,{docs:o.docs||{},ten:v('f_ten'),model:v('f_model'),hang:v('f_hang'),pl:v('f_pl'),slh:v('f_slh'),dvt:v('f_dvt'),gia:+v('f_gia')||0});
    if(!ma){SP.push(o);if(o.slh)HS.push(hs(m,'slh',o.slh,0,null,''))}
    SPX[m]={nhom:v('f_nhom'),ton:v('f_ton')===''?null:+v('f_ton'),tt:v('f_tt')};o.nhom=v('f_nhom');o.tt=v('f_tt');
    closeDrawer();toast(ma?'Đã lưu':'Đã thêm '+m+' – bổ sung hồ sơ ở tab Hồ sơ SP');ma?draw():spMo(m)};
  openDrawer();
}

/* ---------- HỒ SƠ SẢN PHẨM ---------- */
function pgHoSo(){
  const tt=SP.map(s=>hsTrangThai(s.ma)),dem=k=>tt.filter(x=>x===k).length;
  const sap=HS.filter(h=>hsSt(h)==='Sắp hết hạn'||hsSt(h)==='Hết hạn').sort((a,b)=>a.han.localeCompare(b.han));
  return `<div class="ph"><h1>Hồ sơ sản phẩm</h1><span class="stamp">${HS.length} giấy tờ · ${SP.length} sản phẩm</span><div class="sp"></div>
    <button class="btn pri" onclick="hsUp()">${svg('ai',15)} Tải giấy tờ – AI đọc</button></div>
  <div class="kpis"><div class="kpi ok"><div>Hồ sơ đầy đủ</div><div class="n">${dem('Đầy đủ')}/${SP.length}</div></div>
    <div class="kpi warn"><div>Sắp hết hạn (60 ngày)</div><div class="n">${dem('Sắp hết hạn')}</div></div>
    <div class="kpi bad"><div>Có giấy tờ hết hạn</div><div class="n">${dem('Hết hạn')}</div></div>
    <div class="kpi"><div>Còn thiếu giấy tờ</div><div class="n">${dem('Thiếu')}</div></div></div>
  ${sap.length?`<div class="card" style="margin-bottom:14px;border-left:3px solid var(--warn)"><b>Cần gia hạn / xin lại</b>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${sap.map(h=>{const s=spOf(h.ma),l=LOAI_HS.find(x=>x.k===h.k),z=hsSt(h);
      return `<span class="chip" onclick="hsV={v:'view',ma:'${h.ma}'};draw();scrollTo(0,0)"><i class="dot" style="background:${HS_DOT[z]}"></i>${escH(l.ngan)} · ${escH(s.model)} – ${z==='Hết hạn'?'đã hết hạn':'hết hạn'} ${dmy(h.han)}</span>`}).join('')}</div></div>`:''}
  <div class="toolbar"><label class="inp" style="min-width:min(380px,100%)">${svg('search',15)}<input placeholder="Tìm sản phẩm, số giấy tờ…" value="${escH(hsQ)}" oninput="hsQ=this.value;$('#hsTb').innerHTML=hsRows()"></label></div>
  <div class="chips">${['','Đầy đủ','Sắp hết hạn','Hết hạn','Thiếu'].map(k=>`<span class="chip ${k===hsLoc?'on':''}" onclick="hsLoc='${k}';draw()">${k||'Tất cả'} <b>${k?dem(k):SP.length}</b></span>`).join('')}</div>
  <div class="tbl-wrap"><table class="hsm"><thead><tr><th>Sản phẩm</th>${LOAI_HS.map(l=>`<th title="${escH(l.ten)}" style="text-align:center">${l.ngan}</th>`).join('')}<th style="text-align:center">Đủ</th><th>Tình trạng</th></tr></thead>
  <tbody id="hsTb">${hsRows()}</tbody></table></div>
  <p style="color:var(--muted);margin-top:8px"><i class="dot" style="background:#16a34a"></i>Có / còn hạn &nbsp; <i class="dot" style="background:#f59e0b"></i>Sắp hết hạn &nbsp; <i class="dot" style="background:#dc2626"></i>Hết hạn &nbsp; <i class="dot" style="background:#c3c8d4"></i>Thiếu &nbsp; – không cần (TTBYT loại A không cần CFS, ISO; hàng sản xuất trong nước không cần HDSD EN, tờ khai hải quan)</p>`;
}
function hsRows(){
  const q=noD(hsQ);
  return SP.filter(s=>(!hsLoc||hsTrangThai(s.ma)===hsLoc)&&(!q||noD([s.ma,s.ten,s.model,s.hang,...HS.filter(h=>h.ma===s.ma).map(h=>h.so)].join(' ')).includes(q)))
    .map(s=>{const t=hsTong(s.ma),st=hsTrangThai(s.ma);return `<tr style="cursor:pointer" onclick="hsV={v:'view',ma:'${s.ma}'};draw();scrollTo(0,0)"><td><b style="font-weight:600">${escH(s.ten)}</b><br><span style="color:var(--muted)">${escH(s.model)} · Loại ${escH(s.pl)}</span></td>
      ${LOAI_HS.map(l=>{if(!hsCan(s.ma,l.k))return '<td style="text-align:center;color:#c3c8d4">–</td>';const h=hsOf(s.ma,l.k),z=hsSt(h);
        return `<td style="text-align:center" title="${escH(l.ten)}: ${z}${h&&h.han?' – hạn '+dmy(h.han):''}"><i class="dot big" style="background:${HS_DOT[z]}"></i>${h&&h.han&&z!=='Còn hạn'?`<div style="font-size:11px;color:${HS_DOT[z]}">${dmy(h.han).slice(0,5)}</div>`:''}</td>`}).join('')}
      <td style="text-align:center"><b>${t.co}</b>/${t.can}</td><td><span class="badge ${HSTT_CLS[st]}">${st}</span></td></tr>`}).join('')
    ||'<tr><td colspan="${LOAI_HS.length+3}" style="text-align:center;color:var(--muted);padding:30px">Không có sản phẩm phù hợp</td></tr>';
}
function hsView(ma){
  const s=spOf(ma),t=hsTong(ma),st=hsTrangThai(ma);
  return `<div class="ph"><button class="btn" onclick="hsV={v:'list'};draw()">‹ Hồ sơ SP</button><h1>${escH(s.ten)}</h1><span class="badge ${HSTT_CLS[st]}">${st} · ${t.co}/${t.can}</span><span class="stamp">${escH(s.model)} · ${escH(s.hang)}</span></div>
  <div class="vw"><div class="card" style="padding:6px 0">${LOAI_HS.map(l=>{
    if(!hsCan(ma,l.k))return `<div class="hsr" style="opacity:.55"><div class="hsi">${svg('bg',18)}</div><div style="flex:1"><b>${escH(l.ten)}</b><div class="sub">${l.k==='hden'||l.k==='tkhq'?'Không yêu cầu với hàng sản xuất trong nước':'Không yêu cầu với TTBYT loại '+escH(s.pl)}</div></div></div>`;
    const h=hsOf(ma,l.k),z=hsSt(h);
    return `<div class="hsr"><div class="hsi" style="color:${HS_DOT[z]}">${svg('bg',18)}</div>
      <div style="flex:1;min-width:0"><b>${escH(l.ten)}</b> <span class="badge ${HS_CLS[z]}">${z}</span>
        <div class="sub">${h?`Số: <b>${escH(h.so)}</b>${h.cap?` · Cấp ${dmy(h.cap)}`:''}${h.han?` · Hết hạn <b style="color:${HS_DOT[z]}">${dmy(h.han)}</b>`:''}${h.file?` · <a href="javascript:hsXem('${ma}','${l.k}')">📄 ${escH(h.file)}</a>`:''}`:'Chưa có giấy tờ'}</div></div>
      <button class="btn" onclick="hsUp('${ma}','${l.k}')">${h?'Cập nhật':'+ Tải lên'}</button></div>`}).join('')}</div>
  <div class="card side"><h3 style="margin-bottom:4px">Bộ hồ sơ dự thầu</h3><p style="color:var(--muted);margin:0 0 8px;font-size:12.5px">Chọn giấy tờ để ghép thành 1 file PDF <b>${escH(ma)}.pdf</b> gửi kèm hồ sơ thầu / báo giá.</p>
    ${LOAI_HS.filter(l=>hsCan(ma,l.k)).map(l=>{const h=hsOf(ma,l.k),z=hsSt(h),ok=h&&z!=='Hết hạn';return `<label class="ck"><input type="checkbox" class="hsck" value="${l.k}" ${ok?'checked':'disabled'}> ${escH(l.ngan)}${ok?'':` <span style="color:var(--bad);font-size:12px">(${z.toLowerCase()})</span>`}</label>`}).join('')}
    <div class="acts"><button class="btn pri" id="hsGhepBtn" onclick="hsGhep('${ma}')">📎 Ghép hồ sơ</button>
      <button class="btn" onclick="spMo('${ma}');keepView=1;location.hash='san-pham'">Xem trong Catalog</button></div></div></div>`;
}
function hsXem(ma,k){const h=hsOf(ma,k);if(h&&h.url)window.open(h.url,'_blank');else toast('File mẫu – bản demo chưa có file thật')}
function hsBo(ma){const s=spOf(ma),ks=[...document.querySelectorAll('.hsck:checked')].map(c=>c.value);if(!ks.length){toast('Chưa chọn giấy tờ nào');return}
  copyText([`DANH MỤC HỒ SƠ SẢN PHẨM: ${s.ten} – ${s.model} (${s.hang})`,...ks.map((k,i)=>{const h=hsOf(ma,k),l=LOAI_HS.find(x=>x.k===k);return `${i+1}. ${l.ten}: ${h.so}${h.cap?', cấp '+dmy(h.cap):''}${h.han?', hiệu lực đến '+dmy(h.han):''}`})].join('\n'))}

// tải giấy tờ: chọn SP + loại, đính file; AI đọc số / ngày cấp / ngày hết hạn
function hsUp(ma,k){
  ma=ma||(hsV.v==='view'?hsV.ma:SP[0].ma);k=k||'cfs';const h=hsOf(ma,k);hsDang={file:null};
  $('#dTitle').textContent='Tải giấy tờ sản phẩm';
  $('#dBody').innerHTML=`<div class="fld"><label>Sản phẩm</label><select id="u_ma" onchange="hsUpFill()">${SP.map(s=>`<option value="${s.ma}" ${s.ma===ma?'selected':''}>${escH(s.ten)} – ${escH(s.model)}</option>`).join('')}</select></div>
    <div class="fld"><label>Loại giấy tờ</label><select id="u_k" onchange="hsUpFill()">${LOAI_HS.map(l=>`<option value="${l.k}" ${l.k===k?'selected':''}>${escH(l.ten)}</option>`).join('')}</select></div>
    <div class="fld"><label>File giấy tờ (ảnh / PDF)</label><input type="file" id="u_f" accept="image/*,application/pdf" onchange="hsDang.file=this.files[0]||null"></div>
    <button class="btn" id="u_ai" onclick="hsAi()" style="margin-bottom:6px">${svg('ai',15)} AI đọc giấy tờ</button><p id="u_msg" style="color:var(--muted);margin:0 0 12px;font-size:12.5px">AI đọc file để điền số, ngày cấp, ngày hết hạn – kiểm tra lại trước khi lưu.</p>
    <div class="fld"><label>Số giấy tờ *</label><input id="u_so"></div>
    <div class="fld"><label>Ngày cấp</label><input id="u_cap" type="date"></div>
    <div class="fld"><label>Ngày hết hạn <span id="u_hn" style="color:var(--muted)"></span></label><input id="u_han" type="date"></div>`;
  hsUpFill();
  $('#dSave').onclick=hsUpLuu;openDrawer();
}
function hsUpFill(){const h=hsOf($('#u_ma').value,$('#u_k').value),l=LOAI_HS.find(x=>x.k===$('#u_k').value);
  $('#u_so').value=h?h.so:'';$('#u_cap').value=h?h.cap:'';$('#u_han').value=h?h.han:'';$('#u_hn').textContent=l.han?'*':'(nếu có)'}
async function hsAi(){
  const f=hsDang.file,msg=$('#u_msg'),btn=$('#u_ai');if(!f){msg.textContent='Chọn file giấy tờ trước.';return}
  let sample=null;try{sample=await Promise.race([claude.use('sample'),new Promise(r=>setTimeout(()=>r(null),4000))])}catch(e){}
  if(!sample){msg.textContent='Bản này chưa có AI – hãy điền tay các ô bên dưới.';return}
  btn.disabled=true;msg.textContent='AI đang đọc giấy tờ…';
  try{
    if(!(await sample.limits()).images){msg.textContent='AI không đọc được ảnh trên thiết bị này – hãy điền tay.';return}
    const imgs=f.type==='application/pdf'?(await pdfAnh(f)).slice(0,3):[f],l=LOAI_HS.find(x=>x.k===$('#u_k').value),s=spOf($('#u_ma').value);
    const kq=await sample.json(`Đây là ảnh giấy tờ "${l.ten}" của sản phẩm trang thiết bị y tế "${s.ten} – ${s.model}" (hãng ${s.hang}). Đọc và trả về DUY NHẤT JSON: {"so": số hiệu / số chứng nhận của giấy tờ, "cap": ngày cấp dạng YYYY-MM-DD, "han": ngày hết hạn dạng YYYY-MM-DD, "san_pham": tên sản phẩm / model ghi trên giấy, "khop": true nếu giấy tờ đúng là của sản phẩm này}. Thông tin nào không có thì để chuỗi rỗng, không bịa.`,{images:imgs,modelTier:'default'});
    let n=0;[['so','u_so'],['cap','u_cap'],['han','u_han']].forEach(([a,b])=>{const v=String(kq&&kq[a]||'').trim();if(v&&(a==='so'||/^\d{4}-\d{2}-\d{2}$/.test(v))){$('#'+b).value=v;n++}});
    msg.innerHTML=(n?`<b style="color:var(--ok)">AI đã điền ${n} ô.</b> `:'AI không đọc được thông tin. ')+(kq&&kq.khop===false?`<b style="color:var(--bad)">Cảnh báo: giấy tờ có vẻ không phải của sản phẩm này${kq.san_pham?' ('+escH(kq.san_pham)+')':''}.</b>`:'Kiểm tra lại trước khi lưu.');
  }catch(e){msg.textContent=e&&e.code==='not_granted'?'Chưa cho phép dùng AI – hãy điền tay.':'AI chưa đọc được: '+(e&&e.message||e)}
  finally{btn.disabled=false}
}
function hsUpLuu(){
  const ma=$('#u_ma').value,k=$('#u_k').value,so=$('#u_so').value.trim(),cap=$('#u_cap').value,han=$('#u_han').value,l=LOAI_HS.find(x=>x.k===k);
  if(!so){toast('Nhập số giấy tờ');return}if(l.han&&!han){toast('Loại giấy tờ này cần ngày hết hạn');return}
  let h=hsOf(ma,k);if(!h){h={ma,k,ng:ME,ls:[]};HS.push(h)}
  Object.assign(h,{so,cap,han,ng:ME});if(hsDang.file){h.file=hsDang.file.name;h.url=URL.createObjectURL(hsDang.file);h.blob=hsDang.file}
  closeDrawer();toast('Đã lưu '+l.ngan+' – '+spOf(ma).model);hsV={v:'view',ma};if(location.hash!=='#san-pham-t1'){keepView=1;location.hash='san-pham-t1'}else draw();
}

/* ---------- Ghép hồ sơ: các giấy tờ đã chọn → 1 file PDF tên <Mã SP>.pdf ----------
   Trang bìa + danh mục, rồi lần lượt từng giấy tờ: file PDF thật thì chép nguyên các trang, ảnh thì đặt vừa trang A4.
   Giấy tờ mẫu chưa có file thật → 1 trang thay thế ghi thông tin giấy tờ. Chữ tiếng Việt vẽ qua canvas rồi chèn ảnh. */
async function napPdfLib(){
  if(window.PDFLib)return;
  await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';s.onload=ok;s.onerror=()=>no(new Error('không tải được thư viện PDF'));document.head.appendChild(s)});
}
// vẽ 1 trang A4 (595×842 pt) bằng canvas, trả PNG
async function trangChu(ve){
  const k=2,cv=document.createElement('canvas');cv.width=595*k;cv.height=842*k;const c=cv.getContext('2d');c.scale(k,k);
  c.fillStyle='#fff';c.fillRect(0,0,595,842);c.fillStyle='#111';c.textBaseline='top';
  const FONT='"Times New Roman",Times,serif';
  const viet=(t,x,y,{size=12,bold=0,w=475,align='left',color='#111',lh=1.4}={})=>{c.font=`${bold?'bold ':''}${size}px ${FONT}`;c.fillStyle=color;c.textAlign=align;
    const ws=String(t).split(' ');let d='',yy=y;const ra=s=>{c.fillText(s,align==='center'?x+w/2:x,yy);yy+=size*lh};
    ws.forEach(o=>{const th=d?d+' '+o:o;if(c.measureText(th).width>w&&d){ra(d);d=o}else d=th});if(d)ra(d);return yy};
  ve(c,viet);
  return new Uint8Array(await (await new Promise(r=>cv.toBlob(r,'image/png'))).arrayBuffer());
}
async function themAnhTrang(doc,png){const im=await doc.embedPng(png),pg=doc.addPage([595,842]);pg.drawImage(im,{x:0,y:0,width:595,height:842})}
async function hsGhep(ma){
  const s=spOf(ma),ks=[...document.querySelectorAll('.hsck:checked')].map(c=>c.value),btn=$('#hsGhepBtn');
  if(!ks.length){toast('Chưa chọn giấy tờ nào');return}
  btn.disabled=true;btn.textContent='Đang ghép…';
  try{
    await napPdfLib();const {PDFDocument}=PDFLib,doc=await PDFDocument.create();
    doc.setTitle(`Hồ sơ sản phẩm ${ma} – ${s.ten}`);doc.setAuthor(COMPANY.ten);
    const ds=ks.map(k=>({l:LOAI_HS.find(x=>x.k===k),h:hsOf(ma,k)}));
    // trang bìa + danh mục
    await themAnhTrang(doc,await trangChu((c,viet)=>{
      let y=60;y=viet(COMPANY.ten,60,y,{size:13,bold:1});y=viet(COMPANY.dong[0],60,y,{size:11,color:'#444'});
      y=viet('BỘ HỒ SƠ SẢN PHẨM',60,y+70,{size:22,bold:1,align:'center'});
      y=viet(s.ten,60,y+10,{size:16,bold:1,align:'center'});y=viet(`Model: ${s.model} · Hãng – nước SX: ${s.hang}`,60,y+4,{size:12,align:'center',color:'#333'});
      y=viet(`Mã sản phẩm: ${ma} · Phân loại TTBYT: loại ${s.pl} · Số lưu hành: ${s.slh}`,60,y+2,{size:12,align:'center',color:'#333'});
      y+=34;c.strokeStyle='#999';c.beginPath();c.moveTo(60,y);c.lineTo(535,y);c.stroke();y=viet('DANH MỤC GIẤY TỜ',60,y+14,{size:13,bold:1});y+=6;
      ds.forEach(({l,h},i)=>{const y0=y;viet(`${i+1}.`,60,y,{size:12,bold:1,w:20});y=viet(l.ten,82,y,{size:12,bold:1,w:453});
        y=viet(`Số: ${h.so}${h.cap?' · Ngày cấp: '+dmy(h.cap):''}${h.han?' · Hiệu lực đến: '+dmy(h.han):''}`,82,y,{size:11.5,w:453,color:'#333'})+8;if(y-y0<20)y=y0+20});
      viet(`Ngày lập: ${dmy(T0)} · Người lập: ${ME}`,60,790,{size:10.5,color:'#666'});
    }));
    for(const {l,h} of ds){
      const f=h.blob;
      if(f&&f.type==='application/pdf'){
        const src=await PDFDocument.load(await f.arrayBuffer(),{ignoreEncryption:true});
        (await doc.copyPages(src,src.getPageIndices())).forEach(p=>doc.addPage(p));
      }else if(f&&f.type.startsWith('image/')){
        let im;if(f.type==='image/jpeg')im=await doc.embedJpg(await f.arrayBuffer());
        else if(f.type==='image/png')im=await doc.embedPng(await f.arrayBuffer());
        else{const bm=await createImageBitmap(f),cv=document.createElement('canvas');cv.width=bm.width;cv.height=bm.height;cv.getContext('2d').drawImage(bm,0,0);
          im=await doc.embedPng(new Uint8Array(await (await new Promise(r=>cv.toBlob(r,'image/png'))).arrayBuffer()))}
        const pg=doc.addPage([595,842]),m=28,k=Math.min((595-2*m)/im.width,(842-2*m)/im.height),w=im.width*k,ht=im.height*k;
        pg.drawImage(im,{x:(595-w)/2,y:(842-ht)/2,width:w,height:ht});
      }else{
        await themAnhTrang(doc,await trangChu((c,viet)=>{
          c.strokeStyle='#bbb';c.setLineDash([6,4]);c.strokeRect(50,50,495,742);c.setLineDash([]);
          let y=viet(l.ten.toUpperCase(),70,300,{size:17,bold:1,align:'center',w:455});
          y=viet(`Số: ${h.so}`,70,y+10,{size:13,align:'center',w:455});
          if(h.cap||h.han)y=viet(`${h.cap?'Ngày cấp: '+dmy(h.cap):''}${h.cap&&h.han?' · ':''}${h.han?'Hiệu lực đến: '+dmy(h.han):''}`,70,y,{size:13,align:'center',w:455});
          y=viet(`${s.ten} – ${s.model}`,70,y+6,{size:12,align:'center',w:455,color:'#444'});
          viet(`Bản demo: giấy tờ mẫu chưa có file thật${h.file?' ('+h.file+')':''}. Khi tải file lên ở mục này, trang này được thay bằng file gốc.`,70,y+40,{size:11,align:'center',w:455,color:'#999'});
        }));
      }
    }
    const blob=new Blob([await doc.save()],{type:'application/pdf'}),ten=ma+'.pdf';
    let dl=null;try{dl=await Promise.race([claude.use('downloads'),new Promise(r=>setTimeout(()=>r(null),3000))])}catch(e){}
    if(dl){await dl.save({filename:ten,data:blob});toast(`Đã ghép ${ds.length} giấy tờ → ${ten}`)}
    else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=ten;document.body.appendChild(a);a.click();a.remove();toast(`Đã ghép ${ds.length} giấy tờ → ${ten}`)}
  }catch(e){toast('Chưa ghép được: '+(e&&e.message||e))}
  finally{btn.disabled=false;btn.textContent='📎 Ghép hồ sơ'}
}
