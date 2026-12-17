/* ================= HOẠT ĐỘNG UQ THẦU – Gói thầu ủy quyền =================
   Dữ liệu: lam-viec-apps/goi-thau.json (lam_viec_tt.py làm gọn từ data/goi_thau.json – nguồn trang /goi-thau,
   tự cập nhật theo workflow cap-nhat-bao-gia). Chỉ gồm mặt hàng thuộc nhóm sản phẩm công ty đang phân phối.
   Dạng bảng theo dõi: mỗi gói 1 dòng, mở ra "Danh mục hàng hoá trong HSMT" để chọn tham gia / ký mã hiệu / kết quả.
   Lựa chọn lưu ở trình duyệt (localStorage 'ew-uq'). */
let GT=null,gtLoi='',gtDang=false;
const gtF={q:'',tinh:'',tt:'mo',uq:'',moi:false,sx:'han',nhom:new Set(),n:30};
const gtMo=new Set(),gtLc={};                 // gói đang mở rộng; bộ lọc cột của từng gói
let UQ=(()=>{try{return JSON.parse(localStorage.getItem('ew-uq')||'{}')}catch(e){return {}}})();
const uqLuu=()=>{try{localStorage.setItem('ew-uq',JSON.stringify(UQ))}catch(e){}};
const uqOf=ma=>UQ[ma]||(UQ[ma]={nv:'',kh:'',ktg:false,xoa:false,it:{}});
const uqRd=(ma,i)=>(((UQ[ma]||{}).it||{})[i])||{};
const uqIt=(ma,i)=>{const u=uqOf(ma);return u.it[i]||(u.it[i]={})};

/* ---- khớp mặt hàng HSMT với hàng của chúng ta (danh mục SP) theo nhóm ---- */
const GT_KHOP=[[/hiv/,/hiv/],[/hbsag|viem gan b/,/hbsag|hbv|hepatitis b/],[/hcv|viem gan c/,/hcv/],[/hav|hev/,/hav|hev|hepatitis a|hepatitis e/],
  [/dengue ns1/,/dengue.*(ns1|ag rapid)/],[/dengue igg/,/dengue igg|dengue igm|ig[gm]\/ig[gm].*dengue|dengue.*ig[gm]\/ig[gm]/],[/dengue duo/,/duo dengue|ns1\+igm/],[/dengue/,/dengue/],
  [/giang mai/,/syphilis|treponema/],[/cum ab\/covid|4in1/,/covid-19 \+ influenza/],[/cum a\/b/,/influenza|flu a/],[/covid/,/covid/],[/rsv/,/rsv/],[/adeno/,/adeno/],
  [/pylori/,/pylori/],[/ma tuy/,/morphine|opiates|drug|doa|methamphetamine/],[/hcg|thu thai/,/hcg/],[/rota|noro|mau an/,/rota|fob/],
  [/chlamydia|strep|lao|rubella/,/chlamydia|\btb\b|tuberculosis/],[/troponin/,/troponin/],[/ev71|tay chan mieng/,/enterovirus/],[/duong huyet/,/glucose|lancet/]];
// hãng có trong danh mục SP nhưng KHÔNG phải hàng công ty phân phối – loại khỏi khớp ký mã hiệu và thống kê trúng thầu
const HANG_NGOAI=/alltest|orient\s*gene/i;
const spTa=s=>!HANG_NGOAI.test(String(s.hang||'')+' '+String(s.hangsx||''));
const gtSpCache={};
function gtSpKhop(nhom){
  if(gtSpCache[nhom])return gtSpCache[nhom];
  const n=noD(nhom),k=GT_KHOP.find(([a])=>a.test(n));
  return gtSpCache[nhom]=k?(typeof SP!=='undefined'?SP:[]).filter(s=>s.nhom!=='Máy'&&spTa(s)&&k[1].test(noD([s.ttm,s.ten,s.model].join(' ')))):[];
}

function gtNap(){
  if(GT||gtDang)return;gtDang=true;
  fetch('lam-viec-apps/goi-thau.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(d=>{
    d.goi.forEach(p=>{p._f=noD([p.ma,p.ten,p.cdt,p.tinh].join(' '));p.hang_hoa.forEach(h=>h._f=noD([h.ten,h.ten_lo,h.ky_ma,h.hang,h.xuat_xu,h.tskt].join(' ')))});
    GT=d;
  }).catch(e=>gtLoi=String(e.message||e)).finally(()=>{gtDang=false;if(location.hash.startsWith('#uq-thau'))draw()});
}
const gtCon=h=>(new Date(String(h||'').replace(' ','T'))-new Date())/86400000;
const gtTien=n=>n==null||n===''?'':Number(n).toLocaleString('vi-VN');
const gtNgay=h=>{const m=String(h||'').match(/^(\d{4})-(\d\d)-(\d\d)(?: (\d\d:\d\d))?/);return m?`${m[3]}/${m[2]}/${m[1]}`:escH(h)};
const gtGio=h=>(String(h||'').match(/ (\d\d:\d\d)/)||[])[1]||'';
function gtLink(p,d){return d<=0?String(p.link||'').replace('stepCode=notify-contractor-step-1-tbmt','stepCode=notify-contractor-step-2-kqmt'):p.link}
const gtP=ma=>GT.goi.find(p=>p.ma===ma);
const gtJs=s=>escH(String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'"));

function gtLoc(){
  const q=noD(gtF.q.trim()),ws=q.split(/\s+/).filter(Boolean);
  const v=GT.goi.map(p=>{
    const d=gtCon(p.han),u=UQ[p.ma]||{};
    if(gtF.tt==='xoa'?!u.xoa:u.xoa)return null;
    if((gtF.tt==='mo'||gtF.tt==='dong')&&(gtF.tt==='mo')!==(d>0))return null;
    if(gtF.tt==='tg'&&!gtTg(p).n)return null;
    if(gtF.tinh&&p.tinh!==gtF.tinh)return null;
    if(gtF.uq&&p.uq.muc!==gtF.uq)return null;
    const moi=(new Date()-new Date(String(p.lan_dau).replace(' ','T')))/86400000<2;
    if(gtF.moi&&!moi)return null;
    let it=p.hang_hoa.filter(h=>!gtF.nhom.size||gtF.nhom.has(h.nhom));
    if(ws.length&&!ws.every(w=>p._f.includes(w)))it=it.filter(h=>ws.every(w=>h._f.includes(w)||p._f.includes(w)));
    return it.length?{p,it,d,moi}:null;
  }).filter(Boolean);
  const s=gtF.sx;
  v.sort(s==='moi'?(a,b)=>String(b.p.lan_dau).localeCompare(a.p.lan_dau):s==='gia'?(a,b)=>(b.p.gia_goi||0)-(a.p.gia_goi||0)
    :(a,b)=>(a.d>0)!==(b.d>0)?(a.d>0?-1:1):a.d>0?a.d-b.d:b.d-a.d);
  return v;
}
// số hạng mục chọn tham gia / không / có kết quả
function gtTg(p){const u=UQ[p.ma]||{it:{}},o={n:0,k:0,kq:0};p.hang_hoa.forEach((h,i)=>{const x=(u.it||{})[i]||{};if(x.chon==='Tham gia')o.n++;if(x.chon==='Không tham gia')o.k++;if(x.kq)o.kq++});return o}
function gtUq(u){
  if(!u||!u.muc)return'';
  const c=u.muc==='Có yêu cầu'?'b-bad':u.muc==='Không yêu cầu'?'b-ok':'b-mute';
  return `<span class="badge ${c}" title="${escH([u.nguon,u.trich].filter(Boolean).join(': '))}">GPBH: ${escH(u.muc)}</span>`;
}
function gtNvDs(){return [...new Set([...TK.map(t=>t.ten),...KH_DS.map(c=>c.nv).filter(n=>!/^(CSS|Đối tác)$/.test(n))])]}

/* ---- dòng gói thầu ---- */
function gtDong({p,it,d,moi}){
  const u=UQ[p.ma]||{it:{}},tg=gtTg(p),mo=gtMo.has(p.ma),q=gtJs(p.ma);
  const pha=d>0?'Đang chuẩn bị':tg.kq?'Đã có kết quả':'Chờ kết quả';
  const chon=u.ktg?'':tg.n?`Tham gia ${tg.n}/${p.hang_hoa.length}`:'Đang chọn...';
  const con=d<=0?'<span class="gtdg">Đã đóng thầu</span>':d<1?`<b class="gtdo">Còn ${Math.max(0,Math.round(d*24))} giờ</b>`:`<b class="${d<4?'gtdo':''}">Còn ${Math.floor(d)} ngày</b>`;
  return `<tr class="gtr${mo?' mo':''}" id="gt_${escH(p.ma)}">
    <td><a class="gtma" href="javascript:gtTat('${q}')">${mo?'▾':'▸'} ${escH(p.ma)}</a>${moi?'<div><span class="gtnew">Mới</span></div>':''}
      ${p.link?`<div><a class="gtmsc" href="${escH(gtLink(p,d))}" target="_blank" rel="noopener">muasamcong</a></div>`:''}</td>
    <td><div class="gtcdt">${escH(p.cdt)}</div><div class="gts">${escH(p.tinh)}</div></td>
    <td><div>${escH(p.ten)}</div><div class="gts">${escH(p.hinh_thuc)}</div><div style="margin-top:3px">${gtUq(p.uq)}</div></td>
    <td>${u.kh?escH(u.kh):'—'}</td>
    <td class="c"><div>${gtNgay(p.han)}</div><div class="gts">${gtGio(p.han)}</div>${con}</td>
    <td class="r">${p.gia_goi?gtTien(p.gia_goi)+' đ':'—'}</td>
    <td><div class="gtpha">${pha}</div>
      ${chon?`<button class="gtst${tg.n?' tg':' on'}" onclick="gtMoRa('${q}')">${chon}</button>`:''}
      <button class="gtst${u.ktg?' ktg':''}" onclick="gtKtg('${q}')">${u.ktg?'✕ Không tham gia':'Không tham gia'}</button></td>
    <td><select class="sel gtsel" onchange="uqOf('${q}').nv=this.value;uqLuu();draw()"><option value="">Chưa phân công</option>${gtNvDs().map(n=>`<option${u.nv===n?' selected':''}>${escH(n)}</option>`).join('')}</select></td>
    <td class="c gtact"><a href="javascript:gtMoRa('${q}')">Sửa</a><a href="javascript:gtXoa('${q}')" class="xo">${u.xoa?'Khôi phục':'Xoá'}</a></td></tr>
  ${mo?`<tr class="gtct"><td colspan="9">${gtChiTiet(p,it)}</td></tr>`:''}`;
}

/* ---- danh mục hàng hoá trong HSMT ---- */
const GT_COT=[['dvt','ĐVT'],['sl','SL mời thầu'],['chon','Chọn tham gia/không tham gia'],['kmh','Ký mã hiệu'],['kq','Kết quả'],['slt','SL trúng'],['slr','SL trượt']];
function gtGt(p,h,i,k){const x=uqRd(p.ma,i);return k==='dvt'?h.dvt||'':k==='sl'?gtTien(h.sl):k==='chon'?x.chon||'— Chưa chọn —':k==='kmh'?x.kmh||'':k==='kq'?x.kq||'':k==='slt'?gtTien(x.slt):k==='slr'?gtTien(x.slr):''}
function gtChiTiet(p,itLoc){
  const u=UQ[p.ma]||{it:{}},tg=gtTg(p),q=gtJs(p.ma),lc=gtLc[p.ma]||(gtLc[p.ma]={}),N=p.hang_hoa.length;
  const tt=u.ktg?'không tham gia':tg.n?`tham gia ${tg.n}/${N} hạng mục`:'chưa tham gia';
  const hien=new Set(itLoc);
  const rows=p.hang_hoa.map((h,i)=>({h,i})).filter(({h,i})=>hien.has(h)&&(!lc.ten||noD(h.ten+' '+h.nhom).includes(noD(lc.ten)))&&GT_COT.every(([k])=>!lc[k]||gtGt(p,h,i,k)===lc[k]));
  const loc=(k)=>{const vs=[...new Set(p.hang_hoa.map((h,i)=>gtGt(p,h,i,k)))].sort();
    return `<select class="sel gtlc" onchange="gtLc['${q}'].${k}=this.value;draw()"><option value="">▾ Tất cả</option>${vs.map(v=>`<option${lc[k]===v?' selected':''}>${escH(v)}</option>`).join('')}</select>`};
  return `<div class="gtd">
  <div class="gtdh"><h3>Danh mục hàng hoá trong HSMT (${N} hạng mục) · ${tt}</h3><div class="sp"></div>
    <label class="gts">Khách hàng</label><input class="gtkh" list="gtKhL" value="${escH(u.kh||'')}" placeholder="— Chọn khách hàng —" onchange="uqOf('${q}').kh=this.value.trim()">
    <button class="btn pri" onclick="gtLuu('${q}')">Lưu</button><button class="btn" onclick="gtLamUq('${q}')">Làm UQ</button></div>
  <div class="gtdb"><button class="btn" onclick="gtXuatGoi('${q}')">${svg('dl',14)} Thông tin chung · Xuất Excel</button><button class="btn" onclick="gtPdf('${q}')">Xuất PDF</button><button class="btn" onclick="gtTat('${q}')">Thu gọn</button>
    <span class="gts" style="margin-left:auto">Hạn: <b>${escH(p.han)}</b>${p.tg_hd?` · Thực hiện HĐ: <b>${escH(p.tg_hd)}</b>`:''}${p.uq&&p.uq.trich?` · GPBH: ${escH(p.uq.trich).slice(0,160)}`:''}</span></div>
  <div class="tbl-wrap gtb"><table><colgroup><col style="width:28%"><col style="width:6%"><col style="width:8%"><col style="width:13%"><col style="width:14%"><col style="width:8%"><col style="width:7%"><col style="width:7%"><col style="width:15%"></colgroup><thead><tr>
    <th>Hạng mục HSMT<div><input class="gtlc gtlct" placeholder="▾ Lọc..." value="${escH(lc.ten||'')}" onchange="gtLc['${q}'].ten=this.value;draw()"></div></th>
    ${GT_COT.map(([k,l])=>`<th>${l}<div>${loc(k)}</div></th>`).join('')}<th>Lý do</th></tr></thead><tbody>
    ${rows.map(({h,i})=>{const x=uqRd(p.ma,i),sp=gtSpKhop(h.nhom),b=`'${q}',${i}`;
      return `<tr class="${x.chon==='Tham gia'?'gtok':x.chon==='Không tham gia'?'gtko':''}">
      <td><div>${i+1}. ${escH(h.ten)}</div>${h.lo?`<div class="gts">Lô ${escH(h.lo)}${h.gia_lo?' · giá trần lô '+gtTien(h.gia_lo)+' đ':''}</div>`:''}
        ${sp.length?`<div class="gtkhop">Khớp hàng của chúng ta</div>`:`<div class="gts">Chưa có hàng khớp</div>`}
        ${h.tskt?`<div class="gtk" onclick="this.classList.toggle('mo')" title="Bấm để xem đủ thông số">${escH(h.tskt)}</div>`:''}</td>
      <td>${escH(h.dvt)}</td><td class="r">${gtTien(h.sl)}</td>
      <td><select class="sel gtsel" onchange="gtSetIt(${b},'chon',this.value)">${['','Tham gia','Không tham gia'].map(o=>`<option value="${o}"${(x.chon||'')===o?' selected':''}>${o||'— Chưa chọn —'}</option>`).join('')}</select></td>
      <td>${x.chon==='Tham gia'?`<select class="sel gtsel" onchange="gtSetIt(${b},'kmh',this.value)"><option value="">— Chọn ký mã hiệu —</option>${sp.map(s=>`<option value="${escH(s.ma)}"${x.kmh===s.ma?' selected':''}>${escH(s.ma)} – ${escH(s.ttm||s.ten)}</option>`).join('')}${x.kmh&&!sp.some(s=>s.ma===x.kmh)?`<option selected>${escH(x.kmh)}</option>`:''}</select>`:''}</td>
      <td>${x.chon==='Tham gia'?`<select class="sel gtsel" onchange="gtSetIt(${b},'kq',this.value)">${['','Trúng','Trượt','Hủy thầu'].map(o=>`<option value="${o}"${(x.kq||'')===o?' selected':''}>${o||'—'}</option>`).join('')}</select>`:''}</td>
      <td>${x.kq?`<input class="gtn" type="number" min="0" value="${x.slt??''}" onchange="gtSetIt(${b},'slt',this.value===''?'':+this.value)">`:''}</td>
      <td>${x.kq?`<input class="gtn" type="number" min="0" value="${x.slr??''}" onchange="gtSetIt(${b},'slr',this.value===''?'':+this.value)">`:''}</td>
      <td><textarea class="gtld" placeholder="Ghi chú..." oninput="uqIt('${q}',${i}).ld=this.value">${escH(x.ld||'')}</textarea></td></tr>`}).join('')||`<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:18px">Không có hạng mục khớp bộ lọc</td></tr>`}
  </tbody></table></div></div>`;
}
function gtSetIt(ma,i,k,v){const x=uqIt(ma,i);x[k]=v;
  if(k==='chon'){uqOf(ma).ktg=false;if(v==='Tham gia'&&!x.kmh){const sp=gtSpKhop(gtP(ma).hang_hoa[i].nhom);if(sp.length===1)x.kmh=sp[0].ma}}
  if(k==='kq'&&v==='Trúng'&&x.slt==null)x.slt=gtP(ma).hang_hoa[i].sl;
  if(k==='kq'&&v==='Trượt'&&x.slr==null)x.slr=gtP(ma).hang_hoa[i].sl;
  uqLuu();draw()}
function gtTat(ma){gtMo.has(ma)?gtMo.delete(ma):gtMo.add(ma);draw()}
function gtMoRa(ma){gtMo.add(ma);draw();const e=document.getElementById('gt_'+ma);e&&e.scrollIntoView({block:'start',behavior:'smooth'})}
function gtKtg(ma){const u=uqOf(ma);u.ktg=!u.ktg;if(u.ktg)Object.values(u.it).forEach(x=>{if(!x.chon)x.chon='Không tham gia'});uqLuu();draw()}
function gtXoa(ma){const u=uqOf(ma);if(!u.xoa&&!confirm('Xoá gói '+ma+' khỏi danh sách theo dõi?\n(Có thể khôi phục ở bộ lọc "Đã xoá")'))return;u.xoa=!u.xoa;gtMo.delete(ma);uqLuu();draw();toast(u.xoa?'Đã xoá gói '+ma:'Đã khôi phục gói '+ma)}
function gtLuu(ma){const e=document.querySelector(`#gt_${CSS.escape(ma)} + tr .gtkh`);if(e)uqOf(ma).kh=e.value.trim();uqLuu();draw();toast('Đã lưu gói '+ma)}
function gtSet(k,v){gtF[k]=v;gtF.n=30;draw()}
function gtNhom(g){gtF.nhom.has(g)?gtF.nhom.delete(g):gtF.nhom.add(g);gtF.n=30;draw()}
function gtCsv(R,ten){
  const csv='\ufeff'+R.map(r=>r.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=ten;a.click();
}
const GT_H=['STT','Hạng mục HSMT','Nhóm','Lô','ĐVT','SL mời thầu','Giá trần lô','Đơn giá ước tính','Chọn tham gia','Ký mã hiệu','Kết quả','SL trúng','SL trượt','Lý do','Thông số kỹ thuật'];
const gtHang=(p,h,i)=>{const x=uqRd(p.ma,i);return [i+1,h.ten,h.nhom,h.lo,h.dvt,h.sl,h.gia_lo,h.don_gia,x.chon||'',x.kmh||'',x.kq||'',x.slt??'',x.slr??'',x.ld||'',h.tskt]};
function gtXuatGoi(ma){const p=gtP(ma),u=UQ[ma]||{};
  gtCsv([['Mã TBMT',p.ma],['Tên gói thầu',p.ten],['Bên mời thầu',p.cdt],['Tỉnh/TP',p.tinh],['Hình thức',p.hinh_thuc],['Đóng thầu',p.han],['Giá gói thầu',p.gia_goi],['Thực hiện HĐ',p.tg_hd],
    ['Giấy phép bán hàng',p.uq.muc],['Khách hàng (UQ)',u.kh],['Người phụ trách',u.nv],['Link',p.link],[],GT_H,...p.hang_hoa.map((h,i)=>gtHang(p,h,i))],'goi-thau-'+p.ma+'.csv')}
function gtXuat(){
  const H=['Mã TBMT','Tên gói thầu','Bên mời thầu','Tỉnh','Đóng thầu','Giá gói','Giấy phép bán hàng','Khách hàng (UQ)','Người phụ trách',...GT_H,'Link'];
  const R=[H];gtLoc().forEach(({p,it})=>{const u=UQ[p.ma]||{};it.forEach(h=>{const i=p.hang_hoa.indexOf(h);R.push([p.ma,p.ten,p.cdt,p.tinh,p.han,p.gia_goi,p.uq.muc,u.kh,u.nv,...gtHang(p,h,i),p.link])})});
  gtCsv(R,'goi-thau-uy-quyen-'+T0+'.csv');
}
function gtPdf(ma){const p=gtP(ma),u=UQ[ma]||{};
  let el=document.getElementById('gtIn');if(!el){el=document.createElement('div');el.id='gtIn';document.body.appendChild(el)}
  el.innerHTML=`<h2>${escH(p.ten)}</h2><p>Mã TBMT: <b>${escH(p.ma)}</b> · Bên mời thầu: <b>${escH(p.cdt)}</b> (${escH(p.tinh)}) · Đóng thầu: <b>${escH(p.han)}</b> · Giá gói: <b>${gtTien(p.gia_goi)} đ</b></p>
  <p>Khách hàng (UQ): <b>${escH(u.kh||'—')}</b> · Người phụ trách: <b>${escH(u.nv||'—')}</b> · Giấy phép bán hàng: ${escH(p.uq.muc)}</p>
  <table><thead><tr>${['STT','Hạng mục HSMT','ĐVT','SL mời thầu','Chọn','Ký mã hiệu','Kết quả','SL trúng','SL trượt','Lý do'].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>
  ${p.hang_hoa.map((h,i)=>{const x=uqRd(p.ma,i);return `<tr><td>${i+1}</td><td>${escH(h.ten)}</td><td>${escH(h.dvt)}</td><td>${gtTien(h.sl)}</td><td>${escH(x.chon||'')}</td><td>${escH(x.kmh||'')}</td><td>${escH(x.kq||'')}</td><td>${gtTien(x.slt)}</td><td>${gtTien(x.slr)}</td><td>${escH(x.ld||'')}</td></tr>`}).join('')}</tbody></table>`;
  document.body.classList.add('gtin');setTimeout(()=>{window.print();document.body.classList.remove('gtin')},50);
}
function gtLamUq(ma){
  const p=gtP(ma),u=uqOf(ma),e=document.querySelector(`#gt_${CSS.escape(ma)} + tr .gtkh`);if(e)u.kh=e.value.trim();
  const ds=p.hang_hoa.map((h,i)=>({h,x:uqRd(ma,i),i})).filter(o=>o.x.chon==='Tham gia');
  if(!u.kh)return toast('Chọn khách hàng được ủy quyền trước khi làm UQ');
  if(!ds.length)return toast('Chưa có hạng mục nào chọn "Tham gia"');
  uqLuu();
  const txt=`THƯ ỦY QUYỀN / XÁC NHẬN CUNG CẤP HÀNG HÓA
Kính gửi: ${p.cdt}

Công ty chúng tôi xác nhận ủy quyền cho: ${u.kh}
được sử dụng hàng hóa do chúng tôi phân phối để tham dự gói thầu:
  - Tên gói thầu: ${p.ten}
  - Số TBMT: ${p.ma}
  - Thời điểm đóng thầu: ${p.han}

Danh mục hàng hóa:
${ds.map((o,k)=>{const s=spOf(o.x.kmh);return `${k+1}. ${o.h.ten}${o.h.lo?' (Lô '+o.h.lo+')':''} – SL: ${gtTien(o.h.sl)} ${o.h.dvt||''}
   Ký mã hiệu: ${o.x.kmh||'…'}${s.ten?' – '+(s.ttm||s.ten):''}${s.hang?' – '+s.hang:''}`}).join('\n')}

Chúng tôi cam kết cung cấp đủ hàng hóa, tài liệu kỹ thuật và dịch vụ hỗ trợ theo yêu cầu của hồ sơ mời thầu.
………, ngày ${T0.slice(8,10)} tháng ${T0.slice(5,7)} năm ${T0.slice(0,4)}`;
  $('#dTitle').textContent='Làm UQ – '+p.ma;
  $('#dBody').innerHTML=`<p class="gts">Bản nháp thư ủy quyền cho <b>${escH(u.kh)}</b> · ${ds.length} hạng mục tham gia. Sửa trực tiếp rồi sao chép.</p><textarea id="gtUqT" style="width:100%;height:60vh;font:13px/1.5 inherit">${escH(txt)}</textarea>`;
  $('#dSave').textContent='Sao chép';$('#dSave').onclick=()=>{const t=$('#gtUqT');t.select();(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).then(()=>toast('Đã sao chép thư ủy quyền'),()=>{document.execCommand('copy');toast('Đã sao chép thư ủy quyền')})};
  openDrawer();
}

/* đo chiều cao khối ghim (.gtstick) để hàng tiêu đề bảng ghim ngay dưới nó */
function gtStickFix(){const s=document.querySelector('.gtstick');if(!s){document.documentElement.style.removeProperty('--gtth');return}document.documentElement.style.setProperty('--gtth',(88+s.offsetHeight)+'px')}
addEventListener('resize',()=>setTimeout(gtStickFix,0));
function pgUqThau(sub){
  if(sub===1)return pgHsdt();
  if(sub===2)return pgKqThau();
  const head=`<div class="ph"><h1>Hoạt động UQ thầu</h1><span class="stamp">Gói thầu ủy quyền</span>${GT?`<span class="badge b-mute">Cập nhật ${escH(GT.cap_nhat)}</span>`:''}<div class="sp"></div>
    ${GT?`<button class="btn" onclick="gtXuat()">${svg('dl',15)} Xuất Excel</button>`:''}</div>`;
  if(!GT){gtNap();return head+`<div class="empty"><div class="ic">${svg('uq',34,1.6)}</div><h2>${gtLoi?'Không tải được dữ liệu gói thầu':'Đang tải gói thầu…'}</h2><p>${gtLoi?escH(gtLoi)+' – <a href="javascript:gtLoi=\'\';draw()">Thử lại</a>':'Lấy các gói thầu có mặt hàng thuộc sản phẩm công ty đang phân phối.'}</p></div>`}
  const all=GT.goi.filter(p=>!(UQ[p.ma]||{}).xoa).map(p=>({p,d:gtCon(p.han)})),mo=all.filter(x=>x.d>0);
  const v=gtLoc(),tinhs=[...new Set(GT.goi.map(p=>p.tinh).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  const cnt={};v.forEach(({p})=>p.hang_hoa.forEach(h=>cnt[h.nhom]=(cnt[h.nhom]||0)+1));
  if(gtF.nhom.size){cnt._=0;GT.goi.forEach(p=>p.hang_hoa.forEach(h=>{if(cnt[h.nhom]==null)cnt[h.nhom]=0}))}
  const opt=(k,arr,t)=>`<select class="sel" onchange="gtSet('${k}',this.value)"><option value="">${t}</option>${arr.map(([v,l])=>`<option value="${escH(v)}"${gtF[k]===v?' selected':''}>${escH(l)}</option>`).join('')}</select>`;
  const tgN=all.filter(x=>gtTg(x.p).n).length;
  setTimeout(gtStickFix,0);setTimeout(gtStickFix,300);
  return `<div class="gtstick">${head}<div class="kpis">
    <div class="kpi"><div>Gói đang mở thầu</div><div class="n">${mo.length}</div></div>
    <div class="kpi warn"><div>Sắp đóng thầu (7 ngày)</div><div class="n">${mo.filter(x=>x.d<=7).length}</div></div>
    <div class="kpi ok"><div>Gói đã chọn tham gia</div><div class="n">${tgN}</div></div>
    <div class="kpi bad"><div>Chưa phân công (đang mở)</div><div class="n">${mo.filter(x=>!(UQ[x.p.ma]||{}).nv).length}</div></div></div>
  <div class="toolbar"><label class="inp" style="flex:1;min-width:220px">${svg('search',15)}<input id="gtQ" value="${escH(gtF.q)}" placeholder="Tìm mã TBMT, tên gói, chủ đầu tư, mặt hàng, hãng…" oninput="gtF.q=this.value;gtF.n=30;clearTimeout(window._gtT);window._gtT=setTimeout(()=>{draw();const e=document.getElementById('gtQ');if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length)}},300)"></label>
    ${opt('tt',[['mo','Đang mở thầu'],['dong','Đã đóng thầu'],['tg','Đã chọn tham gia'],['xoa','Đã xoá']],'Trạng thái: Tất cả')}
    ${opt('tinh',tinhs.map(t=>[t,t]),'Tỉnh: Tất cả')}
    ${opt('uq',[['Có yêu cầu','Có yêu cầu'],['Không yêu cầu','Không yêu cầu'],['Không ghi rõ','Không ghi rõ']],'Giấy phép bán hàng: Tất cả')}
    <select class="sel" onchange="gtSet('sx',this.value)">${[['han','Sắp xếp: Hạn gần nhất'],['moi','Sắp xếp: Mới phát hiện'],['gia','Sắp xếp: Giá gói cao']].map(([k,l])=>`<option value="${k}"${gtF.sx===k?' selected':''}>${l}</option>`).join('')}</select>
    <label class="gtmoi"><input type="checkbox"${gtF.moi?' checked':''} onchange="gtSet('moi',this.checked)"> Chỉ gói mới (2 ngày)</label></div>
  <div class="gtsum">Tìm thấy <b>${v.length}</b> gói thầu · <b>${v.reduce((s,x)=>s+x.it.length,0)}</b> mặt hàng liên quan sản phẩm đang phân phối · bấm mã TBMT để mở danh mục hàng hoá</div></div>
  <datalist id="gtKhL">${[...new Set(KH_DS.map(c=>c.ten))].map(t=>`<option value="${escH(t)}">`).join('')}</datalist>
  ${v.length?`<div class="tbl-wrap gtl"><table><thead><tr><th style="width:130px">Mã TBMT</th><th style="width:15%">Bên mời thầu</th><th>Tên gói thầu</th><th style="width:11%">Hãng / đại lý ủy quyền</th><th class="c" style="width:105px">Đóng thầu</th><th class="r" style="width:140px">Giá gói thầu (đ)</th><th style="width:140px">Trạng thái</th><th style="width:150px">Người phụ trách</th><th style="width:90px"></th></tr></thead>
    <tbody>${v.slice(0,gtF.n).map(gtDong).join('')}</tbody></table></div>`:`<div class="empty"><h2>Không có gói thầu phù hợp</h2><p>Thử bỏ bớt bộ lọc.</p></div>`}
  ${v.length>gtF.n?`<div style="text-align:center;margin:12px 0 20px"><button class="btn" onclick="gtF.n+=30;draw()">Xem thêm ${Math.min(30,v.length-gtF.n)} gói (còn ${v.length-gtF.n})</button></div>`:''}`;
}
window.pgUqThau=pgUqThau;

/* ================= TAB HỒ SƠ DỰ THẦU =================
   Gồm các gói đã chọn "Tham gia" ít nhất 1 hạng mục ở tab Gói thầu ủy quyền.
   Công ty không dự thầu trực tiếp mà cấp ủy quyền cho công ty thương mại: mỗi hồ sơ gồm bảng giá dự thầu đề xuất, làm UQ, trạng thái cấp UQ.
   Lưu cùng UQ[ma].hs (localStorage 'ew-uq'). */
const HSDT_DOC=[
  {k:'don',t:'Đơn dự thầu'},
  {k:'uq',t:'Thư ủy quyền / xác nhận cung cấp hàng của hãng'},
  {k:'gpbh',t:'Giấy phép bán hàng',dk:p=>p.uq.muc!=='Không yêu cầu'},
  {k:'gia',t:'Bảng giá dự thầu'},
  {k:'tskt',t:'Bảng đáp ứng thông số kỹ thuật'},
  {k:'bl',t:'Bảo đảm dự thầu (bảo lãnh / đặt cọc)'},
  {k:'nl',t:'Hồ sơ năng lực (ĐKKD, BCTC, hợp đồng tương tự)'},
  {k:'cam',t:'Cam kết cung ứng, bảo hành'}
];
const HSDT_ST=['Chưa có','Đang làm','Đã có'];
const hsdOf=ma=>{const u=uqOf(ma);return u.hs||(u.hs={st:'Đang chuẩn bị',nop:'',gia:{},doc:{},bl:{},gc:''})};
const hsdRd=ma=>(UQ[ma]||{}).hs||{st:'Đang chuẩn bị',nop:'',gia:{},doc:{},bl:{},gc:''};
const hsdIt=p=>p.hang_hoa.map((h,i)=>({h,i,x:uqRd(p.ma,i)})).filter(o=>o.x.chon==='Tham gia');
const hsdDg=(p,o)=>{const g=hsdRd(p.ma).gia[o.i];return g!=null&&g!==''?+g:(o.x.kmh?spOf(o.x.kmh).gia||0:0)};
const hsdDocs=p=>HSDT_DOC.filter(d=>!d.dk||d.dk(p));
function hsdTien(p){
  const its=hsdIt(p),hs=hsdRd(p.ma),docs=hsdDocs(p);
  const dCo=docs.filter(d=>(hs.doc[d.k]||{}).st==='Đã có').length;
  const mas=[...new Set(its.map(o=>o.x.kmh).filter(Boolean))];
  const spOk=mas.filter(m=>typeof hsTrangThai==='function'&&['Đầy đủ','Sắp hết hạn'].includes(hsTrangThai(m))).length;
  const thieuKmh=its.filter(o=>!o.x.kmh).length;
  const tong=its.length,co=its.length-thieuKmh;
  return {its,docs,dCo,mas,spOk,thieuKmh,tong,co,pt:tong?Math.round(co/tong*100):0,gia:its.reduce((s,o)=>s+hsdDg(p,o)*(+o.h.sl||0),0)};
}
function hsdTT(p,d){const hs=hsdRd(p.ma);if(hs.st==='Đã cấp UQ'||hs.st==='Đã nộp')return['Đã cấp UQ','b-ok'];if(hs.st==='Không cấp UQ'||hs.st==='Không nộp')return['Không cấp UQ','b-mute'];return d<=0?['Quá hạn – chưa cấp UQ','b-bad']:['Đang chuẩn bị','b-warn']}
const hsdF={q:'',st:'',n:30};const hsdMo=new Set();
function hsdLoc(){
  const q=noD(hsdF.q.trim());
  return GT.goi.filter(p=>!(UQ[p.ma]||{}).xoa&&gtTg(p).n).map(p=>({p,d:gtCon(p.han)}))
    .filter(({p,d})=>(!q||p._f.includes(q)||noD((UQ[p.ma]||{}).kh||'').includes(q))&&(!hsdF.st||hsdTT(p,d)[0]===hsdF.st))
    .sort((a,b)=>(a.d>0)!==(b.d>0)?(a.d>0?-1:1):a.d>0?a.d-b.d:b.d-a.d);
}
function hsdSet(ma,k,v){const hs=hsdOf(ma);hs[k]=v;if(k==='st')hs.nop=v==='Đã cấp UQ'?(hs.nop||T0):'';uqLuu();draw();if(k==='st')toast(v==='Đã cấp UQ'?'Đã đánh dấu cấp UQ gói '+ma:'Đã cập nhật trạng thái '+ma)}
function hsdDoc(ma,k,f,v){const hs=hsdOf(ma);(hs.doc[k]||(hs.doc[k]={}))[f]=v;uqLuu();if(f==='st')draw()}
function hsdGia(ma,i,v){hsdOf(ma).gia[i]=v===''?'':+v;uqLuu();draw()}
function hsdBl(ma,f,v){hsdOf(ma).bl[f]=v;uqLuu()}
function hsdTat(ma){hsdMo.has(ma)?hsdMo.delete(ma):hsdMo.add(ma);draw()}
function hsdXuat(ma){const p=gtP(ma),t=hsdTien(p);
  gtCsv([['BẢNG GIÁ DỰ THẦU'],['Gói thầu',p.ten],['Mã TBMT',p.ma],['Bên mời thầu',p.cdt],['Nhà thầu (khách hàng UQ)',(UQ[ma]||{}).kh||''],[],
    ['STT','Hạng mục HSMT','Lô','Ký mã hiệu','Tên thương mại','Hãng – nước SX','Phân loại / Số lưu hành','ĐVT','Số lượng','Đơn giá ước tính HSMT','Đơn giá dự thầu','Thành tiền'],
    ...t.its.map((o,k)=>{const s=spOf(o.x.kmh);return[k+1,o.h.ten,o.h.lo,o.x.kmh||'',s.ttm||s.ten||'',s.hang||'',[s.pl,s.slh].filter(Boolean).join(' / '),o.h.dvt,o.h.sl,o.h.don_gia,hsdDg(p,o),hsdDg(p,o)*(+o.h.sl||0)]}),
    [],['','','','','','','','','','','Tổng cộng',t.gia]],'bang-gia-du-thau-'+ma+'.csv')}
function hsdIn(ma){const p=gtP(ma),t=hsdTien(p),hs=hsdRd(ma),u=UQ[ma]||{};
  let el=document.getElementById('gtIn');if(!el){el=document.createElement('div');el.id='gtIn';document.body.appendChild(el)}
  el.innerHTML=`<h2>Hồ sơ ủy quyền – ${escH(p.ten)}</h2><p>Mã TBMT: <b>${escH(p.ma)}</b> · Bên mời thầu: <b>${escH(p.cdt)}</b> · Đóng thầu: <b>${escH(p.han)}</b> · Nhà thầu: <b>${escH(u.kh||'—')}</b> · Phụ trách: <b>${escH(u.nv||'—')}</b> · Trạng thái: <b>${escH(hsdTT(p,gtCon(p.han))[0])}</b></p>
  <h3>Bảng giá dự thầu</h3><table><tr><th>STT</th><th>Hạng mục</th><th>Ký mã hiệu</th><th>ĐVT</th><th>SL</th><th>Đơn giá dự thầu</th><th>Thành tiền</th></tr>${t.its.map((o,k)=>`<tr><td>${k+1}</td><td>${escH(o.h.ten)}</td><td>${escH(o.x.kmh||'')}</td><td>${escH(o.h.dvt)}</td><td>${gtTien(o.h.sl)}</td><td>${gtTien(hsdDg(p,o))}</td><td>${gtTien(hsdDg(p,o)*(+o.h.sl||0))}</td></tr>`).join('')}<tr><td colspan="6"><b>Tổng cộng</b></td><td><b>${gtTien(t.gia)}</b></td></tr></table>`;
  document.body.classList.add('gtin');setTimeout(()=>{window.print();document.body.classList.remove('gtin')},50)}

function hsdDong({p,d}){
  const u=UQ[p.ma]||{},t=hsdTien(p),[tt,cls]=hsdTT(p,d),mo=hsdMo.has(p.ma),q=gtJs(p.ma),hs=hsdRd(p.ma);
  const con=d<=0?'<span class="gtdg">Đã đóng thầu</span>':d<1?`<b class="gtdo">Còn ${Math.max(0,Math.round(d*24))} giờ</b>`:`<b class="${d<4?'gtdo':''}">Còn ${Math.floor(d)} ngày</b>`;
  const mau=t.pt>=100?'#16a34a':t.pt>=50?'#f59e0b':'#dc2626';
  return `<tr class="gtr${mo?' mo':''}" id="hd_${escH(p.ma)}">
    <td><a class="gtma" href="javascript:hsdTat('${q}')">${mo?'▾':'▸'} ${escH(p.ma)}</a>${p.link?`<div><a class="gtmsc" href="${escH(gtLink(p,d))}" target="_blank" rel="noopener">muasamcong</a></div>`:''}</td>
    <td><div>${escH(p.ten)}</div><div class="gts gtcdt">${escH(p.cdt)} · ${escH(p.tinh)}</div></td>
    <td>${u.kh?escH(u.kh):'<span class="gtdo">Chưa chọn</span>'}</td>
    <td class="c"><div>${gtNgay(p.han)}</div><div class="gts">${gtGio(p.han)}</div>${hsdTT(p,d)[0]==='Đã cấp UQ'?'':con}</td>
    <td class="c"><b>${t.its.length}</b>/${p.hang_hoa.length}</td>
    <td class="r">${t.gia?gtTien(t.gia):'—'}</td>
    <td><div class="hdbar"><i style="width:${t.pt}%;background:${mau}"></i></div><div class="gts">Ký mã hiệu ${t.co}/${t.tong}</div></td>
    <td>${u.nv?escH(u.nv):'<span class="gts">Chưa phân công</span>'}</td>
    <td><span class="badge ${cls}">${tt}</span>${hs.nop?`<div class="gts">Cấp UQ ${dmy(hs.nop)}</div>`:''}</td></tr>
  ${mo?`<tr class="gtct"><td colspan="9">${hsdChiTiet(p,d,t)}</td></tr>`:''}`;
}
function hsdChiTiet(p,d,t){
  const q=gtJs(p.ma),hs=hsdRd(p.ma),u=UQ[p.ma]||{},bl=hs.bl||{};
  const lo={};t.its.forEach(o=>{if(o.h.gia_lo&&o.h.lo)lo[o.h.lo]=o.h.gia_lo});
  const spRow=m=>{const s=spOf(m),tt=typeof hsTrangThai==='function'?hsTrangThai(m):'';
    return `<tr><td><b>${escH(m)}</b> – ${escH(s.ttm||s.ten)}<div class="gts">${escH(s.hang)}</div></td><td><span class="badge ${(typeof HSTT_CLS!=='undefined'&&HSTT_CLS[tt])||'b-mute'}">${escH(tt||'—')}</span></td>
      <td>${LOAI_HS.filter(l=>hsCan(m,l.k)).map(l=>{const h=hsOf(m,l.k),st=hsSt(h);return h&&h.url?`<a class="hdtag" style="border-color:${HS_DOT[st]}" href="${escH(h.url)}" target="_blank" rel="noopener" title="${escH(l.ten)} – ${st}">${escH(l.ngan)} ↗</a>`:`<span class="hdtag" style="border-color:${HS_DOT[st]};${st==='Thiếu'?'color:var(--muted)':''}" title="${escH(l.ten)} – ${st}">${escH(l.ngan)}</span>`}).join('')}</td></tr>`};
  return `<div class="gtd">
  <div class="gtdh"><h3>Hồ sơ ủy quyền · ${escH(p.ma)} · ${t.its.length} hạng mục tham gia</h3><div class="sp"></div>
    <label class="gts">Trạng thái</label><select class="sel" onchange="hsdSet('${q}','st',this.value)">${['Đang chuẩn bị','Đã cấp UQ','Không cấp UQ'].map(o=>`<option${hsdTT(p,1)[0]===o?' selected':''}>${o}</option>`).join('')}</select>
    ${hsdTT(p,1)[0]==='Đã cấp UQ'?`<label class="gts">Ngày cấp UQ</label><input type="date" class="gtkh" style="min-width:0" value="${escH(hs.nop||'')}" onchange="hsdOf('${q}').nop=this.value;uqLuu();draw()">`:''}
    <button class="btn" onclick="gtLamUq('${q}')">Làm UQ</button><button class="btn" onclick="hsdXuat('${q}')">${svg('dl',14)} Bảng giá (Excel)</button><button class="btn" onclick="hsdIn('${q}')">In / PDF</button><button class="btn" onclick="hsdTat('${q}')">Thu gọn</button></div>
  <div class="gts" style="margin-bottom:10px">Nhà thầu (khách hàng UQ): <b>${escH(u.kh||'chưa chọn – chọn ở tab Gói thầu ủy quyền')}</b> · Phụ trách: <b>${escH(u.nv||'chưa phân công')}</b> · Đóng thầu: <b>${escH(p.han)}</b>${p.tg_hd?` · Thực hiện HĐ: <b>${escH(p.tg_hd)}</b>`:''} · ${gtUq(p.uq)}</div>
  <h4 style="margin:4px 0 6px">Bảng giá dự thầu (đề xuất cho công ty được ủy quyền)</h4>
  <div class="tbl-wrap gtb"><table><colgroup>${[4,24,18,6,8,11,12,11,6].map(w=>`<col style="width:${w}%">`).join('')}</colgroup><thead><tr><th>STT</th><th>Hạng mục HSMT</th><th>Ký mã hiệu – hãng</th><th>ĐVT</th><th class="r">Số lượng</th><th class="r">Đơn giá ước tính</th><th class="r">Đơn giá dự thầu</th><th class="r">Thành tiền</th><th class="r">So dự toán</th></tr></thead><tbody>
  ${t.its.map((o,k)=>{const s=spOf(o.x.kmh),dg=hsdDg(p,o),cl=o.h.don_gia&&dg?Math.round((dg/o.h.don_gia-1)*100):null;
    return `<tr><td>${k+1}</td><td>${escH(o.h.ten)}${o.h.lo?`<div class="gts">Lô ${escH(o.h.lo)}</div>`:''}</td><td>${o.x.kmh?`<b>${escH(o.x.kmh)}</b> – ${escH(s.ttm||s.ten)}<div class="gts">${escH(s.hang)}</div>`:'<span class="gtdo">Chưa chọn</span>'}</td>
      <td>${escH(o.h.dvt)}</td><td class="r">${gtTien(o.h.sl)}</td><td class="r">${gtTien(o.h.don_gia)}</td>
      <td class="r"><input class="gtn" style="width:100%;text-align:right" type="number" min="0" value="${dg||''}" onchange="hsdGia('${q}',${o.i},this.value)"></td>
      <td class="r"><b>${gtTien(dg*(+o.h.sl||0))}</b></td><td class="r ${cl>0?'gtdo':''}">${cl==null?'—':(cl>0?'+':'')+cl+'%'}</td></tr>`}).join('')}
  <tr><td colspan="7" class="r"><b>Tổng giá dự thầu</b>${Object.keys(lo).length?`<div class="gts">Giá trần các lô: ${gtTien(Object.values(lo).reduce((a,b)=>a+b,0))} đ</div>`:''}</td><td class="r"><b>${gtTien(t.gia)}</b></td><td></td></tr></tbody></table></div>
  <div style="margin-top:10px"><span class="gts">Ghi chú hồ sơ</span><textarea class="gtld" placeholder="Ghi chú..." oninput="hsdOf('${q}').gc=this.value;uqLuu()">${escH(hs.gc||'')}</textarea></div></div>`;
}
function pgHsdt(){
  const head=`<div class="ph"><h1>Hoạt động UQ thầu</h1><span class="stamp">Hồ sơ dự thầu</span><div class="sp"></div><a class="btn" href="#uq-thau">← Gói thầu ủy quyền</a></div>`;
  if(!GT){gtNap();return head+`<div class="empty"><div class="ic">${svg('uq',34,1.6)}</div><h2>${gtLoi?'Không tải được dữ liệu gói thầu':'Đang tải…'}</h2></div>`}
  const ds=GT.goi.filter(p=>!(UQ[p.ma]||{}).xoa&&gtTg(p).n).map(p=>({p,d:gtCon(p.han)})),v=hsdLoc();
  const st=x=>hsdTT(x.p,x.d)[0];
  setTimeout(gtStickFix,0);setTimeout(gtStickFix,300);
  return `<div class="gtstick">${head}<div class="kpis">
    <div class="kpi warn"><div>Đang chuẩn bị</div><div class="n">${ds.filter(x=>st(x)==='Đang chuẩn bị').length}</div></div>
    <div class="kpi bad"><div>Đóng thầu ≤ 3 ngày, chưa cấp UQ</div><div class="n">${ds.filter(x=>st(x)==='Đang chuẩn bị'&&x.d<=3).length}</div></div>
    <div class="kpi ok"><div>Đã cấp UQ</div><div class="n">${ds.filter(x=>st(x)==='Đã cấp UQ').length}</div></div>
    <div class="kpi"><div>Giá trị dự thầu (tỷ đ)</div><div class="n">${(ds.reduce((a,x)=>a+hsdTien(x.p).gia,0)/1e9).toLocaleString('vi-VN',{maximumFractionDigits:2})}</div></div></div>
  <div class="toolbar"><label class="inp" style="flex:1;min-width:220px">${svg('search',15)}<input id="hdQ" value="${escH(hsdF.q)}" placeholder="Tìm mã TBMT, gói thầu, bên mời thầu, khách hàng…" oninput="hsdF.q=this.value;clearTimeout(window._hdT);window._hdT=setTimeout(()=>{draw();const e=document.getElementById('hdQ');if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length)}},300)"></label>
    <select class="sel" onchange="hsdF.st=this.value;draw()"><option value="">Trạng thái: Tất cả</option>${['Đang chuẩn bị','Quá hạn – chưa cấp UQ','Đã cấp UQ','Không cấp UQ'].map(o=>`<option${hsdF.st===o?' selected':''}>${o}</option>`).join('')}</select></div></div>
  ${v.length?`<div class="tbl-wrap gtl"><table><thead><tr><th style="width:130px">Mã TBMT</th><th>Gói thầu / bên mời thầu</th><th style="width:14%">Nhà thầu (KH ủy quyền)</th><th class="c" style="width:100px">Đóng thầu</th><th class="c" style="width:80px">Hạng mục</th><th class="r" style="width:130px">Giá dự thầu (đ)</th><th style="width:120px">Chọn ký mã hiệu</th><th style="width:120px">Người phụ trách</th><th style="width:130px">Trạng thái</th></tr></thead>
    <tbody>${v.slice(0,hsdF.n).map(hsdDong).join('')}</tbody></table></div>
    ${v.length>hsdF.n?`<div style="text-align:center;margin:12px 0"><button class="btn" onclick="hsdF.n+=30;draw()">Xem thêm</button></div>`:''}`
  :`<div class="empty"><div class="ic">${svg('uq',34,1.6)}</div><h2>${ds.length?'Không có hồ sơ khớp bộ lọc':'Chưa có hồ sơ dự thầu'}</h2><p>${ds.length?'Thử bỏ bớt bộ lọc.':'Vào tab <a href="#uq-thau">Gói thầu ủy quyền</a>, mở gói thầu và chọn <b>Tham gia</b> cho hạng mục – gói sẽ tự xuất hiện ở đây.'}</p></div>`}`;
}

/* ================= TAB KẾT QUẢ THẦU =================
   (1) Kết quả các gói đã ủy quyền: trúng / trượt từng hạng mục (cùng dữ liệu với tab Gói thầu ủy quyền).
   (2) Hàng của chúng ta trúng thầu năm nay (toàn quốc): lam-viec-apps/tt-nam.json (kết quả trúng thầu thật, tự cập nhật),
       lọc theo hãng có trong danh mục SP, gom theo công ty trúng thầu – biết công ty nào đang thắng thầu bằng hàng mình. */
let TTN=null,ttnLoi='',ttnDang=false;
const kqF={v:'uq',q:'',st:'',hang:'',kh:'',nv:'',sx:'gt',n:40};const kqMo=new Set();
const kqKey=s=>noD(s).replace(/[^a-z0-9]/g,'').slice(0,12);
function kqHangTa(){if(kqHangTa.c)return kqHangTa.c;const m={};(typeof SP!=='undefined'?SP:[]).filter(spTa).forEach(s=>{const h=String(s.hang||'').split(/\s[–-]\s/)[0].trim();if(h)m[kqKey(h)]=h});return kqHangTa.c=m}
const kqSpKey=x=>noD(x).replace(/[^a-z0-9]/g,'');
function kqSp(km){if(!km)return null;if(!kqSp.m){kqSp.m={};(typeof SP!=='undefined'?SP:[]).forEach(s=>{[s.ma,s.model].forEach(k=>{const kk=kqSpKey(k);if(kk&&!kqSp.m[kk])kqSp.m[kk]=s})})}
  const k=kqSpKey(km);return kqSp.m[k]||kqSp.m[k.replace(/-?\d+$/,'')]||null}
function kqNapTT(){
  if(TTN||ttnDang)return;ttnDang=true;
  fetch('lam-viec-apps/tt-nam.json').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(d=>{
    const ta=kqHangTa(),kh={};KH_DS.forEach(c=>kh[noD(c.ten).replace(/\s+/g,' ').trim()]=c.nv);
    const g={};
    d.rows.forEach(r=>{const k=kqKey(r[3]);if(!ta[k])return;
      const nt=r[0]||'(không rõ)',o=g[nt]||(g[nt]={nt,hang:new Set(),cdt:new Set(),tinh:new Set(),rows:[],gt:0,ngay:'',nv:kh[noD(nt).replace(/\s+/g,' ').trim()]});
      o.hang.add(ta[k]);o.cdt.add(r[1]);if(r[2])o.tinh.add(r[2]);o.rows.push(r);o.gt+=(+r[6]||0)*(+r[7]||0);if(r[8]>o.ngay)o.ngay=r[8]});
    const ds=Object.values(g);ds.forEach(o=>{o._f=noD([o.nt,...o.cdt,...o.tinh,...o.hang].join(' '));o.rows.sort((a,b)=>String(b[8]).localeCompare(a[8]))});
    TTN={cap_nhat:d.cap_nhat,nam:d.nam,ds};
  }).catch(e=>ttnLoi=String(e.message||e)).finally(()=>{ttnDang=false;if(location.hash.startsWith('#uq-thau-t2'))draw()});
}
/* ---- (1) gói đã ủy quyền ---- */
function kqTong(p){const its=hsdIt(p),o={its,tr:0,tt:0,ch:0,gt:0};its.forEach(x=>{const k=x.x.kq;if(k==='Trúng'){o.tr++;o.gt+=(+x.x.slt||0)*hsdDg(p,x)}else if(k==='Trượt')o.tt++;else if(k!=='Hủy thầu')o.ch++});return o}
function kqTT(p,d){const t=kqTong(p);return t.ch&&d>0?['Chưa đóng thầu','b-mute']:t.ch?['Chờ kết quả','b-warn']:t.tr&&t.tt?['Trúng một phần','b-pri']:t.tr?['Trúng thầu','b-ok']:t.tt?['Trượt thầu','b-bad']:['Hủy thầu','b-mute']}
function kqDong({p,d}){
  const u=UQ[p.ma]||{},t=kqTong(p),[tt,cls]=kqTT(p,d),mo=kqMo.has(p.ma),q=gtJs(p.ma);
  return `<tr class="gtr${mo?' mo':''}" id="kq_${escH(p.ma)}">
    <td><a class="gtma" href="javascript:kqTat('${q}')">${mo?'▾':'▸'} ${escH(p.ma)}</a>${p.link?`<div><a class="gtmsc" href="${escH(gtLink(p,d))}" target="_blank" rel="noopener">${d<=0?'KQ muasamcong':'muasamcong'}</a></div>`:''}</td>
    <td><div>${escH(p.ten)}</div><div class="gts gtcdt">${escH(p.cdt)} · ${escH(p.tinh)}</div></td>
    <td>${u.kh?escH(u.kh):'—'}<div class="gts">${escH(u.nv||'')}</div></td>
    <td class="c">${gtNgay(p.han)}</td>
    <td class="c">${t.its.length}</td><td class="c" style="color:#15803d;font-weight:600">${t.tr||''}</td><td class="c" style="color:#b91c1c;font-weight:600">${t.tt||''}</td><td class="c">${t.ch||''}</td>
    <td class="r">${t.gt?gtTien(t.gt):'—'}</td><td><span class="badge ${cls}">${tt}</span></td></tr>
  ${mo?`<tr class="gtct"><td colspan="10">${kqChiTiet(p,t)}</td></tr>`:''}`;
}
function kqChiTiet(p,t){const q=gtJs(p.ma);
  return `<div class="gtd"><div class="gtdh"><h3>Kết quả · ${escH(p.ma)} · ${t.its.length} hạng mục tham gia</h3><div class="sp"></div>
    ${p.link?`<a class="btn" href="${escH(gtLink(p,0))}" target="_blank" rel="noopener">Xem biên bản / KQ trên muasamcong ↗</a>`:''}<button class="btn" onclick="kqTat('${q}')">Thu gọn</button></div>
  <div class="tbl-wrap gtb"><table><colgroup>${[4,22,16,8,11,8,8,9,14].map(w=>`<col style="width:${w}%">`).join('')}</colgroup><thead><tr><th>STT</th><th>Hạng mục HSMT</th><th>Ký mã hiệu</th><th class="r">SL mời thầu</th><th>Kết quả</th><th>SL trúng</th><th>SL trượt</th><th class="r">Giá trị trúng</th><th>Lý do</th></tr></thead><tbody>
  ${t.its.map((o,k)=>{const x=o.x,b=`'${q}',${o.i}`,s=spOf(x.kmh);
    return `<tr class="${x.kq==='Trúng'?'gtok':''}"><td>${k+1}</td><td>${escH(o.h.ten)}${o.h.lo?`<div class="gts">Lô ${escH(o.h.lo)}</div>`:''}</td><td>${x.kmh?`<b>${escH(x.kmh)}</b><div class="gts">${escH(s.ttm||s.ten)}</div>`:'—'}</td><td class="r">${gtTien(o.h.sl)}</td>
    <td><select class="sel gtsel" onchange="gtSetIt(${b},'kq',this.value)">${['','Trúng','Trượt','Hủy thầu'].map(v=>`<option value="${v}"${(x.kq||'')===v?' selected':''}>${v||'— Chờ KQ —'}</option>`).join('')}</select></td>
    <td><input class="gtn" type="number" min="0" value="${x.slt??''}" onchange="gtSetIt(${b},'slt',this.value===''?'':+this.value)"></td>
    <td><input class="gtn" type="number" min="0" value="${x.slr??''}" onchange="gtSetIt(${b},'slr',this.value===''?'':+this.value)"></td>
    <td class="r">${x.kq==='Trúng'?gtTien((+x.slt||0)*hsdDg(p,o)):''}</td>
    <td><textarea class="gtld" style="min-height:34px" placeholder="Lý do trượt, đơn vị trúng…" oninput="uqIt('${q}',${o.i}).ld=this.value;uqLuu()">${escH(x.ld||'')}</textarea></td></tr>`}).join('')}
  </tbody></table></div></div>`;
}
function kqTat(ma){kqMo.has(ma)?kqMo.delete(ma):kqMo.add(ma);draw()}
function kqXuatUq(){const R=[['Mã TBMT','Gói thầu','Bên mời thầu','Tỉnh','Đóng thầu','Nhà thầu (KH UQ)','Phụ trách','Hạng mục','Ký mã hiệu','SL mời thầu','Kết quả','SL trúng','SL trượt','Đơn giá dự thầu','Giá trị trúng','Lý do']];
  kqLocUq().forEach(({p})=>{const u=UQ[p.ma]||{};hsdIt(p).forEach(o=>R.push([p.ma,p.ten,p.cdt,p.tinh,p.han,u.kh||'',u.nv||'',o.h.ten,o.x.kmh||'',o.h.sl,o.x.kq||'',o.x.slt??'',o.x.slr??'',hsdDg(p,o),o.x.kq==='Trúng'?(+o.x.slt||0)*hsdDg(p,o):'',o.x.ld||'']))});
  gtCsv(R,'ket-qua-thau-uy-quyen-'+T0+'.csv')}
function kqLocUq(){const q=noD(kqF.q.trim());
  return GT.goi.filter(p=>!(UQ[p.ma]||{}).xoa&&gtTg(p).n&&(UQ[p.ma]||{}).hs?.st!=='Không cấp UQ').map(p=>({p,d:gtCon(p.han)}))
    .filter(({p,d})=>(!q||p._f.includes(q)||noD((UQ[p.ma]||{}).kh||'').includes(q))&&(!kqF.st||kqTT(p,d)[0]===kqF.st))
    .sort((a,b)=>String(b.p.han).localeCompare(a.p.han));
}
/* ---- (2) hàng của chúng ta trúng thầu ---- */
// chọn hãng: mỗi công ty chỉ giữ các dòng trúng thầu của hãng đó (giá trị, CSYT, tỉnh, ngày tính lại)
function kqDsHang(){const h=kqF.hang;if(!h)return TTN.ds;if(TTN._h&&TTN._h.k===h)return TTN._h.ds;const ta=kqHangTa();
  const ds=TTN.ds.filter(o=>o.hang.has(h)).map(o=>{const rows=o.rows.filter(r=>ta[kqKey(r[3])]===h);
    return {nt:o.nt,nv:o.nv,hang:new Set([h]),rows,cdt:new Set(rows.map(r=>r[1])),tinh:new Set(rows.map(r=>r[2]).filter(Boolean)),gt:rows.reduce((a,r)=>a+(+r[6]||0)*(+r[7]||0),0),ngay:rows.reduce((a,r)=>r[8]>a?r[8]:a,''),_f:o._f}});
  TTN._h={k:h,ds};return ds}
const kqNvDs=x=>String(x||'').split(/\s*[,;\/]\s*/).filter(Boolean);
const kqNvOk=o=>!kqF.nv||(kqF.nv==='-'?!o.nv:kqNvDs(o.nv).includes(kqF.nv));
function kqLocTT(){const q=noD(kqF.q.trim());
  const v=kqDsHang().filter(o=>(!q||o._f.includes(q))&&(!kqF.kh||(kqF.kh==='co')===!!o.nv)&&kqNvOk(o));
  return v.sort(kqF.sx==='moi'?(a,b)=>String(b.ngay).localeCompare(a.ngay):kqF.sx==='cs'?(a,b)=>b.cdt.size-a.cdt.size:(a,b)=>b.gt-a.gt);
}
function kqDongTT(o){const mo=kqMo.has('tt:'+o.nt),q=gtJs('tt:'+o.nt);
  return `<tr class="gtr${mo?' mo':''}"><td><a class="gtma" style="white-space:normal" href="javascript:kqTat('${q}')">${mo?'▾':'▸'} ${escH(o.nt)}</a></td>
    <td>${o.nv?`<span class="badge b-ok">Khách hàng</span><div class="gts">${escH(o.nv)}</div>`:'<span class="badge b-warn">Chưa là khách hàng</span>'}</td>
    <td>${[...o.hang].map(escH).join('<br>')}</td><td class="c">${o.cdt.size}</td><td class="c">${o.tinh.size}</td><td class="c">${o.rows.length}</td>
    <td class="r"><b>${gtTien(Math.round(o.gt))}</b></td><td class="c">${dmy(o.ngay)}</td></tr>
  ${mo?`<tr class="gtct"><td colspan="8"><div class="tbl-wrap gtb"><table><colgroup>${[12,19,8,11,18,7,8,8,9].map(w=>`<col style="width:${w}%">`).join('')}</colgroup><thead><tr><th>Mã TBMT</th><th>Cơ sở y tế (chủ đầu tư)</th><th>Tỉnh</th><th>Hãng</th><th>Mã sản phẩm</th><th class="r">SL</th><th class="r">Đơn giá</th><th>Thời gian HĐ</th><th class="c">Ngày</th></tr></thead><tbody>
    ${o.rows.slice(0,200).map(r=>{const sp=kqSp(r[10]),km=(r[10]||'').replace(/[^A-Za-z0-9]/g,'').length>=3&&!/không yêu cầu/i.test(r[10])?r[10]:'';return `<tr><td><b>${escH(r[9]||'')}</b></td><td>${escH(r[1])}</td><td>${escH(r[2])}</td><td>${escH(kqHangTa()[kqKey(r[3])])}</td>
      <td>${sp?`<b>${escH(sp.model||sp.ma)}</b><div class="gts">${escH(sp.ttm||sp.ten)}</div>`:km?`<b>${escH(km)}</b><div class="gts">${escH(r[5])}</div>`:`<span class="gts">${escH(r[5]||'—')}</span>`}</td>
      <td class="r">${gtTien(r[6])}</td><td class="r">${gtTien(Math.round(r[7]))}</td><td>${escH(r[11]||'')}</td><td class="c">${dmy(r[8])}</td></tr>`}).join('')}
    ${o.rows.length>200?`<tr><td colspan="9" class="gts">… còn ${o.rows.length-200} dòng – dùng Xuất Excel để xem đủ</td></tr>`:''}</tbody></table></div></td></tr>`:''}`;
}
function kqXuatTT(){const R=[['Nhà thầu trúng','Khách hàng của mình','NV phụ trách','Mã TBMT','Cơ sở y tế','Tỉnh','Hãng','Mã sản phẩm','Tên thương mại / nhãn','SL','Đơn giá','Thành tiền','Thời gian HĐ','Ngày']];
  kqLocTT().forEach(o=>o.rows.forEach(r=>R.push([o.nt,o.nv?'Có':'Chưa',o.nv||'',r[9]||'',r[1],r[2],kqHangTa()[kqKey(r[3])],(kqSp(r[10])||{}).model||r[10]||'',(kqSp(r[10])||{}).ttm||r[5],r[6],r[7],Math.round((+r[6]||0)*(+r[7]||0)),r[11]||'',r[8]])));
  gtCsv(R,'hang-cua-minh-trung-thau-'+(TTN.nam||'')+'.csv')}

function pgKqThau(){
  const seg=`<div class="seg" style="margin-left:8px"><button class="${kqF.v==='uq'?'on':''}" onclick="kqF.v='uq';kqF.q='';draw()">Gói đã ủy quyền</button><button class="${kqF.v==='tt'?'on':''}" onclick="kqF.v='tt';kqF.q='';draw()">Hàng của mình trúng thầu</button></div>`;
  const tim=(ph)=>`<label class="inp" style="flex:1;min-width:220px">${svg('search',15)}<input id="kqQ" value="${escH(kqF.q)}" placeholder="${ph}" oninput="kqF.q=this.value;kqF.n=40;clearTimeout(window._kqT);window._kqT=setTimeout(()=>{draw();const e=document.getElementById('kqQ');if(e){e.focus();e.setSelectionRange(e.value.length,e.value.length)}},300)"></label>`;
  if(kqF.v==='tt'){
    const head=`<div class="ph"><h1>Hoạt động UQ thầu</h1><span class="stamp">Kết quả thầu</span>${seg}<div class="sp"></div>${TTN?`<span class="badge b-mute">Cập nhật ${escH(TTN.cap_nhat)}</span><button class="btn" onclick="kqXuatTT()">${svg('dl',15)} Xuất Excel</button>`:''}</div>`;
    if(!TTN){kqNapTT();return head+`<div class="empty"><div class="ic">${svg('uq',34,1.6)}</div><h2>${ttnLoi?'Không tải được kết quả trúng thầu':'Đang tải kết quả trúng thầu…'}</h2><p>${escH(ttnLoi)}</p></div>`}
    const v=kqLocTT(),all=kqDsHang().filter(kqNvOk),hangs=[...new Set(TTN.ds.flatMap(o=>[...o.hang]))].sort();
    const gt=all.reduce((s,o)=>s+o.gt,0),csyt=new Set(all.flatMap(o=>[...o.cdt]));
    setTimeout(gtStickFix,0);setTimeout(gtStickFix,300);
    return `<div class="gtstick">${head}<div class="kpis">
      <div class="kpi"><div>Công ty trúng thầu bằng hàng của mình${kqF.nv?' – '+escH(kqF.nv==='-'?'chưa có NV':kqF.nv):''}</div><div class="n">${all.length}</div></div>
      <div class="kpi warn"><div>Trong đó chưa là khách hàng</div><div class="n">${all.filter(o=>!o.nv).length}</div></div>
      <div class="kpi ok"><div>Giá trị trúng năm ${escH(TTN.nam)}${kqF.hang?' – '+escH(kqF.hang.split(/[ ,]/)[0]+(kqF.hang.split(' ')[1]?' '+kqF.hang.split(' ')[1]:'')):''} (tỷ đ)</div><div class="n">${(gt/1e9).toLocaleString('vi-VN',{maximumFractionDigits:1})}</div></div>
      <div class="kpi"><div>Cơ sở y tế sử dụng</div><div class="n">${csyt.size}</div></div></div>
    <div class="toolbar">${tim('Tìm công ty trúng thầu, cơ sở y tế, tỉnh…')}
      <select class="sel" onchange="kqF.hang=this.value;draw()"><option value="">Hãng: Tất cả</option>${hangs.map(h=>`<option${kqF.hang===h?' selected':''}>${escH(h)}</option>`).join('')}</select>
      <select class="sel" onchange="kqF.kh=this.value;draw()">${[['','Khách hàng: Tất cả'],['co','Đã là khách hàng'],['chua','Chưa là khách hàng']].map(([k,l])=>`<option value="${k}"${kqF.kh===k?' selected':''}>${l}</option>`).join('')}</select>
      <select class="sel" onchange="kqF.nv=this.value;draw()"><option value="">NV phụ trách: Tất cả</option>${[...new Set(TTN.ds.flatMap(o=>kqNvDs(o.nv)))].sort((a,b)=>a.localeCompare(b,'vi')).map(n=>`<option${kqF.nv===n?' selected':''}>${escH(n)}</option>`).join('')}<option value="-"${kqF.nv==='-'?' selected':''}>Chưa có người phụ trách</option></select>
      <select class="sel" onchange="kqF.sx=this.value;draw()">${[['gt','Sắp xếp: Giá trị trúng'],['cs','Sắp xếp: Số cơ sở y tế'],['moi','Sắp xếp: Trúng gần nhất']].map(([k,l])=>`<option value="${k}"${kqF.sx===k?' selected':''}>${l}</option>`).join('')}</select></div>
    <div class="gtsum"><b>${v.length}</b> công ty · bấm tên để xem chi tiết cơ sở y tế, mặt hàng trúng</div></div>
    <div class="tbl-wrap gtl"><table><thead><tr><th>Công ty trúng thầu</th><th style="width:150px">Quan hệ</th><th style="width:20%">Hãng</th><th class="c" style="width:80px">Cơ sở y tế</th><th class="c" style="width:60px">Tỉnh</th><th class="c" style="width:80px">Mặt hàng</th><th class="r" style="width:140px">Giá trị trúng (đ)</th><th class="c" style="width:100px">Gần nhất</th></tr></thead>
      <tbody>${v.slice(0,kqF.n).map(kqDongTT).join('')}</tbody></table></div>
    ${v.length>kqF.n?`<div style="text-align:center;margin:12px 0"><button class="btn" onclick="kqF.n+=40;draw()">Xem thêm (còn ${v.length-kqF.n})</button></div>`:''}`;
  }
  const head=`<div class="ph"><h1>Hoạt động UQ thầu</h1><span class="stamp">Kết quả thầu</span>${seg}<div class="sp"></div>${GT?`<button class="btn" onclick="kqXuatUq()">${svg('dl',15)} Xuất Excel</button>`:''}</div>`;
  if(!GT){gtNap();return head+`<div class="empty"><div class="ic">${svg('uq',34,1.6)}</div><h2>${gtLoi?'Không tải được dữ liệu gói thầu':'Đang tải…'}</h2></div>`}
  const v=kqLocUq(),all=GT.goi.filter(p=>!(UQ[p.ma]||{}).xoa&&gtTg(p).n&&(UQ[p.ma]||{}).hs?.st!=='Không cấp UQ');
  let tr=0,tt=0,gt=0,cho=0;all.forEach(p=>{const t=kqTong(p);tr+=t.tr;tt+=t.tt;gt+=t.gt;if(kqTT(p,gtCon(p.han))[0]==='Chờ kết quả')cho++});
  setTimeout(gtStickFix,0);setTimeout(gtStickFix,300);
  return `<div class="gtstick">${head}<div class="kpis">
    <div class="kpi warn"><div>Gói chờ kết quả</div><div class="n">${cho}</div></div>
    <div class="kpi ok"><div>Hạng mục trúng</div><div class="n">${tr}</div></div>
    <div class="kpi bad"><div>Tỷ lệ trúng</div><div class="n">${tr+tt?Math.round(tr/(tr+tt)*100):0}%</div></div>
    <div class="kpi"><div>Giá trị trúng (đ)</div><div class="n">${gtTien(gt)}</div></div></div>
  <div class="toolbar">${tim('Tìm mã TBMT, gói thầu, bên mời thầu, khách hàng…')}
    <select class="sel" onchange="kqF.st=this.value;draw()"><option value="">Kết quả: Tất cả</option>${['Chưa đóng thầu','Chờ kết quả','Trúng thầu','Trúng một phần','Trượt thầu','Hủy thầu'].map(o=>`<option${kqF.st===o?' selected':''}>${o}</option>`).join('')}</select></div></div>
  ${v.length?`<div class="tbl-wrap gtl"><table><thead><tr><th style="width:130px">Mã TBMT</th><th>Gói thầu / bên mời thầu</th><th style="width:15%">Nhà thầu (KH ủy quyền)</th><th class="c" style="width:95px">Đóng thầu</th><th class="c" style="width:70px">Tham gia</th><th class="c" style="width:68px">Trúng</th><th class="c" style="width:68px">Trượt</th><th class="c" style="width:65px">Chờ KQ</th><th class="r" style="width:130px">Giá trị trúng (đ)</th><th style="width:130px">Kết quả</th></tr></thead>
    <tbody>${v.map(kqDong).join('')}</tbody></table></div>`
  :`<div class="empty"><div class="ic">${svg('uq',34,1.6)}</div><h2>${all.length?'Không có gói khớp bộ lọc':'Chưa có gói đã ủy quyền'}</h2><p>${all.length?'Thử bỏ bớt bộ lọc.':'Chọn <b>Tham gia</b> cho hạng mục ở tab <a href="#uq-thau">Gói thầu ủy quyền</a> – kết quả sẽ theo dõi ở đây. Xem thêm <a href="javascript:kqF.v=\'tt\';draw()">hàng của mình trúng thầu toàn quốc</a>.'}</p></div>`}`;
}
