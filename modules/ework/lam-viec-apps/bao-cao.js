/* Mục Báo cáo – số liệu thật:
   bán hàng (ban-hang.js: BH_BAN), Kế hoạch 2027 (ke-hoach.js: KHH_DATA), danh mục (SP), báo giá / TSKT (BGS, TSK).
   Nhân viên (vai trò nv) chỉ thấy khách của mình. */
const bcF={nhom:'nv',den:0,nam:'',gt:'ds',rr:'',nv:'',q:'',hieu:'',sx:'',n:60};
const bcSo=n=>n==null||isNaN(n)?'':Math.round(n).toLocaleString('vi-VN');
const bcTy=n=>(n/1e9).toLocaleString('vi-VN',{maximumFractionDigits:2});
const bcPt=(a,b)=>b?Math.round(a/b*100):null;
const bcToi=()=>typeof CUR!=='undefined'&&CUR&&CUR.vt==='nv'?CUR.ten:'';
const bcNvDuocGiao=()=>bcToi()?new Set(KH_DS.filter(c=>c.nv===bcToi()).map(c=>bhChuan(c.ten))):null;
/* khách (tên chuẩn hoá) → NV phụ trách: danh sách KH↔NV, thiếu thì NV bán nhiều nhất trong sheet bán hàng */
function bcNvMap(){if(bcNvMap.c&&bcNvMap.d===BH_DATA)return bcNvMap.c;const m={};
  try{bhKhNv(BH_DATA).forEach(o=>{if(o.nv)m[bhChuan(o.ten)]=o.nv})}catch(e){}
  (typeof KH_DS!=='undefined'?KH_DS:[]).forEach(o=>{if(Array.isArray(o))o[1].forEach(k=>m[bhChuan(k)]=o[0]);else if(o&&o.nv)m[bhChuan(o.ten)]=o.nv});
  bcNvMap.d=BH_DATA;return bcNvMap.c=m}
const bcTenKh=k=>{if(!bcTenKh.m||bcTenKh.d!==BH_DATA){bcTenKh.m={};bcTenKh.d=BH_DATA;BH_DATA.k.forEach(t=>bcTenKh.m[bhChuan(t)]=t)}return bcTenKh.m[k]||k};
const bcThangs=()=>[...BH_DATA.t].sort();
const bcThangMoi=()=>bcThangs().slice(-1)[0]||T0.slice(0,7);
const bcNams=()=>[...new Set(bcThangs().map(t=>t.slice(0,4)))].sort();
const bcHieu=(th,ma)=>typeof tqHieu==='function'?tqHieu(th,ma):(th||'Chưa phân loại');
const bcTenTM=t=>{t=String(t||'');const m=t.match(/\[([^\[\]]+)\]/);return (m?m[1]:t).trim()};
const bcSp=ma=>{const s=(typeof SP!=='undefined'?SP:[]).find(x=>x.ma===ma||x.model===ma);return s||null};
/* dòng bán hàng phẳng: {k, nv, ma, h, t, sl, ds} – chỉ khách được phép xem */
function bcDong(){const toi=bcToi(),nvm=bcNvMap(),R=[],allowed=bcNvDuocGiao();
  Object.entries(typeof BH_BAN!=='undefined'?BH_BAN:{}).forEach(([k,o])=>{const nv=nvm[k]||'Chưa phân công';if(allowed&&!allowed.has(k))return;
    Object.entries(o).forEach(([ma,x])=>{const h=bcHieu(x.th,ma);Object.entries(x.m).forEach(([t,[sl,ds]])=>R.push({k,nv,ma,h,t,sl,ds,sp:x.sp}))})});
  return R}
const bcKey=(r,nh)=>nh==='nv'?r.nv:nh==='kh'?r.k:nh==='hieu'?r.h:r.ma;
const bcNhan=(k,nh)=>nh==='kh'?bcTenKh(k):k;
const BC_NHOM=[['nv','Nhân viên'],['kh','Khách hàng'],['hieu','Thương hiệu'],['ma','Mã hàng']];
const bcSel=(k,ops,v,w)=>`<select class="sel"${w?` style="min-width:${w}px"`:''} onchange="bcF.${k}=this.value;bcF.n=60;draw()">${ops.map(([a,b])=>`<option value="${escH(a)}"${String(a)===String(v)?' selected':''}>${escH(b)}</option>`).join('')}</select>`;
const bcTim=ph=>`<label class="inp" style="flex:1;min-width:220px">${svg('search',15)}<input id="bcQ" placeholder="${ph}" value="${escH(bcF.q)}" oninput="bcF.q=this.value;bcF.n=60;draw(true)"></label>`;
const bcNvSel=()=>bcToi()?'':bcSel('nv',[['','NV: Tất cả'],...[...new Set(Object.values(bcNvMap()))].sort((a,b)=>a.localeCompare(b,'vi')).map(n=>[n,n])],bcF.nv);
const bcThanh=(p,mau)=>p==null?'<span class="gts">–</span>':`<div class="bcbar"><i style="width:${Math.min(p,100)}%;background:${mau||(p>=100?'#16a34a':p>=80?'#f59e0b':'#ef4444')}"></i><b>${p}%</b></div>`;
const bcThem=(n,tong)=>tong>n?`<div class="gtsum" style="text-align:center;margin-top:10px"><button class="btn" onclick="bcF.n+=100;draw()">Xem thêm (${tong-n})</button></div>`:'';
const bcNguon=()=>`<span class="stamp">Bán hàng: ${bcThangs().length?`T${+bcThangs()[0].slice(5)}–T${+bcThangMoi().slice(5)}/${bcThangMoi().slice(0,4)}`:'chưa có'} · cập nhật ${typeof BH_NGUON!=='undefined'?dmy(BH_NGUON.ngay):''}${bcToi()?' · khách của '+escH(bcToi()):''}</span>`;
const bcHead=(tit,phai)=>`<div class="ph"><h1>Báo cáo</h1><span class="stamp">${tit}</span>${bcNguon()}<div class="sp"></div>${phai||''}<button class="btn" onclick="bcXuat()">${svg('dl',15)} Xuất Excel</button></div>`;
let BC_XUAT=null; // [tên file, các dòng] của báo cáo đang xem
function bcXuat(){if(!BC_XUAT){toast('Không có dữ liệu để xuất');return}gtCsv(BC_XUAT[1],BC_XUAT[0])}

/* ===== 1. Thực hiện kế hoạch ===== */
function bcKeHoach(){const nam='2027',namTr=String(nam-1),toi=bcToi(),nh=bcF.nhom==='kh'||bcF.nhom==='hieu'||bcF.nhom==='ma'?bcF.nhom:'nv';
  const thMoi=bcThangMoi(),denMd=thMoi.startsWith(nam)?+thMoi.slice(5):12,den=+bcF.den||denMd;
  const allowed=bcNvDuocGiao(),kh=(typeof KHH_DATA!=='undefined'?KHH_DATA:[]).filter(r=>(!allowed||allowed.has(bhChuan(r[0])))&&(!bcF.nv||r[3]===bcF.nv));
  const g={},o=k=>g[k]||(g[k]={k,kn:0,klk:0,gt:0,th:0,ds:0,tr:0,trlk:0,dsTr:0,n:0});
  const thangKh=r=>{const t=(r[6]||[]).map(Number);return t.some(Boolean)?t:Array(12).fill((+r[4]||0)/12)};
  const keyKh=r=>nh==='nv'?r[3]:nh==='kh'?bhChuan(r[0]):nh==='hieu'?r[2]:r[1];
  kh.forEach(r=>{const x=o(keyKh(r)),t=thangKh(r),gia=typeof khGia==='function'?khGia(r).g:0;x.kn+=+r[4]||0;x.klk+=t.slice(0,den).reduce((a,b)=>a+b,0);x.gt+=(+r[4]||0)*gia;x.n++});
  const cap={};kh.forEach(r=>cap[bhChuan(r[0])+'|'+r[1]]=r); // chỉ tính thực hiện của cặp khách–mã có trong kế hoạch
  bcDong().forEach(d=>{const r=cap[d.k+'|'+d.ma];if(!r)return;const m=+d.t.slice(5),key=keyKh(r);if(!g[key])return;const x=g[key];
    if(d.t.startsWith(nam)&&m<=den){x.th+=d.sl;x.ds+=d.ds}
    if(d.t.startsWith(namTr)){x.tr+=d.sl;if(m<=den){x.trlk+=d.sl;x.dsTr+=d.ds}}});
  const q=noD(bcF.q.trim());
  let rows=Object.values(g).filter(x=>!q||noD(bcNhan(x.k,nh)).includes(q)).sort((a,b)=>b.gt-a.gt||b.kn-a.kn);
  const T=rows.reduce((s,x)=>{['kn','klk','gt','th','ds','tr','trlk','dsTr'].forEach(k=>s[k]+=x[k]);return s},{kn:0,klk:0,gt:0,th:0,ds:0,tr:0,trlk:0,dsTr:0});
  const coTH=T.th>0,tenNh=BC_NHOM.find(x=>x[0]===nh)[1];
  BC_XUAT=[`Bao cao thuc hien ke hoach ${nam} - T${den}.csv`,[[tenNh,'Kế hoạch năm (SL)',`Kế hoạch lũy kế T1–T${den}`,`Thực hiện lũy kế T1–T${den}`,'% đạt lũy kế','% đạt năm',`Doanh số thực hiện (đ)`,`Giá trị kế hoạch năm (đ)`,`SL ${namTr} cùng kỳ`,`SL ${namTr} cả năm`],
    ...rows.map(x=>[bcNhan(x.k,nh),Math.round(x.kn),Math.round(x.klk),Math.round(x.th),bcPt(x.th,x.klk)??'',bcPt(x.th,x.kn)??'',Math.round(x.ds),Math.round(x.gt),Math.round(x.trlk),Math.round(x.tr)])]];
  const sh=rows.slice(0,bcF.n);
  return bcHead(`Thực hiện kế hoạch ${nam}`)+`
  ${coTH?'':`<div class="bcnote">Chưa có số bán năm ${nam}. Báo cáo tự chạy khi sheet BÁN HÀNG có dữ liệu ${nam}; trong lúc chờ, cột <b>${namTr} cùng kỳ</b> cho biết mức đã bán năm trước để so với kế hoạch.</div>`}
  <div class="kpis">
    <div class="kpi"><div>Kế hoạch năm ${nam} (SL)</div><div class="n">${bcSo(T.kn)}</div><div class="gts">Giá trị ≈ ${bcTy(T.gt)} tỷ đ</div></div>
    <div class="kpi warn"><div>Kế hoạch lũy kế T1–T${den}</div><div class="n">${bcSo(T.klk)}</div></div>
    <div class="kpi ok"><div>Thực hiện lũy kế T1–T${den}</div><div class="n">${bcSo(T.th)}</div><div class="gts">${bcPt(T.th,T.klk)??0}% kế hoạch lũy kế · ${bcTy(T.ds)} tỷ đ</div></div>
    <div class="kpi"><div>${namTr} cùng kỳ T1–T${den} (SL)</div><div class="n">${bcSo(T.trlk)}</div><div class="gts">Kế hoạch cao hơn ${namTr} ${T.trlk?Math.round((T.klk/T.trlk-1)*100):0}%</div></div>
  </div>
  <div class="toolbar">${bcTim('Tìm '+tenNh.toLowerCase()+'…')}
    ${bcSel('nhom',BC_NHOM.map(([k,l])=>[k,'Xem theo: '+l]),nh)}${bcNvSel()}
    ${bcSel('den',Array.from({length:12},(_,i)=>[String(i+1),`Lũy kế đến T${i+1}`]),String(den))}</div>
  <div class="tbl-wrap gtl bcl"><table><colgroup><col><col style="width:10%"><col style="width:10%"><col style="width:10%"><col style="width:12%"><col style="width:8%"><col style="width:12%"><col style="width:12%"><col style="width:9%"></colgroup>
    <thead><tr><th>${tenNh}</th><th class="r">KH năm</th><th class="r">KH lũy kế</th><th class="r">TH lũy kế</th><th>% đạt lũy kế</th><th class="r">% năm</th><th class="r">Doanh số TH (đ)</th><th class="r">Giá trị KH năm (đ)</th><th class="r">${namTr} cùng kỳ</th></tr></thead><tbody>${
    sh.map(x=>`<tr><td><b>${escH(bcNhan(x.k,nh))}</b>${nh!=='ma'?`<div class="gts">${x.n} dòng kế hoạch</div>`:`<div class="gts">${escH((bcSp(x.k)||{}).ttm||'')}</div>`}</td><td class="r">${bcSo(x.kn)}</td><td class="r">${bcSo(x.klk)}</td><td class="r"><b>${bcSo(x.th)}</b></td><td>${bcThanh(bcPt(x.th,x.klk))}</td><td class="r">${bcPt(x.th,x.kn)??0}%</td><td class="r">${bcSo(x.ds)}</td><td class="r">${bcSo(x.gt)}</td><td class="r">${bcSo(x.trlk)}</td></tr>`).join('')
    ||`<tr><td colspan="9" class="gts" style="text-align:center;padding:24px">Không có dòng kế hoạch nào</td></tr>`}</tbody>
    ${rows.length?`<tfoot><tr><td><b>Tổng cộng</b></td><td class="r"><b>${bcSo(T.kn)}</b></td><td class="r"><b>${bcSo(T.klk)}</b></td><td class="r"><b>${bcSo(T.th)}</b></td><td>${bcThanh(bcPt(T.th,T.klk))}</td><td class="r">${bcPt(T.th,T.kn)??0}%</td><td class="r"><b>${bcSo(T.ds)}</b></td><td class="r"><b>${bcSo(T.gt)}</b></td><td class="r"><b>${bcSo(T.trlk)}</b></td></tr></tfoot>`:''}</table></div>${bcThem(sh.length,rows.length)}
  <p class="gts" style="margin-top:8px">Kế hoạch lũy kế: theo phân bổ tháng trong sheet KẾ HOẠCH 2027, chưa phân bổ thì chia đều 12 tháng. Thực hiện chỉ tính các cặp khách – mã có trong kế hoạch. Giá trị kế hoạch = mục tiêu × giá (cách tính như tab Kế hoạch 2027).</p>`}

/* ===== 2. Doanh số theo tháng ===== */
function bcThang(){const nams=bcNams(),nam=nams.includes(bcF.nam)?bcF.nam:nams.slice(-1)[0]||T0.slice(0,4),nh=bcF.nhom,sl=bcF.gt==='sl';
  const ms=bcThangs().filter(t=>t.startsWith(nam)),g={},tong={};
  bcDong().forEach(d=>{if(!d.t.startsWith(nam)||(bcF.nv&&d.nv!==bcF.nv)||(bcF.hieu&&d.h!==bcF.hieu))return;const k=bcKey(d,nh),x=g[k]||(g[k]={k,m:{},t:0,nv:d.nv});const v=sl?d.sl:d.ds;x.m[d.t]=(x.m[d.t]||0)+v;x.t+=v;tong[d.t]=(tong[d.t]||0)+v});
  const q=noD(bcF.q.trim());let rows=Object.values(g).filter(x=>Object.values(x.m).some(Boolean)&&(!q||noD(bcNhan(x.k,nh)).includes(q))).sort((a,b)=>b.t-a.t);
  const TT=rows.reduce((s,x)=>s+x.t,0),n3=ms.slice(-3),p3=ms.slice(-6,-3),sum=(x,a)=>a.reduce((s,t)=>s+(x.m[t]||0),0);
  const xh=x=>{const a=sum(x,n3),b=sum(x,p3);return b?Math.round((a/b-1)*100):a?null:0};
  const tenNh=BC_NHOM.find(x=>x[0]===nh)[1],hieus=[...new Set(bcDong().map(d=>d.h))].sort();
  BC_XUAT=[`Bao cao ${sl?'san luong':'doanh so'} theo thang ${nam}.csv`,[[tenNh,...ms.map(t=>'T'+(+t.slice(5))),'Tổng','Tỷ trọng %','3 tháng gần nhất so với 3 tháng trước %'],...rows.map(x=>[bcNhan(x.k,nh),...ms.map(t=>Math.round(x.m[t]||0)),Math.round(x.t),TT?Math.round(x.t/TT*1000)/10:'',xh(x)??''])]];
  const sh=rows.slice(0,bcF.n),mx=Math.max(1,...sh.flatMap(x=>ms.map(t=>x.m[t]||0)));
  const o=v=>{const a=v/mx;return v?`background:rgba(61,79,224,${(0.06+a*0.38).toFixed(2)})`:''};
  return bcHead(`${sl?'Sản lượng':'Doanh số'} theo tháng – năm ${nam}`)+`
  <div class="kpis">
    <div class="kpi"><div>Tổng ${sl?'sản lượng':'doanh số'} ${nam}</div><div class="n">${sl?bcSo(TT):bcTy(TT)+' <small>tỷ đ</small>'}</div></div>
    <div class="kpi ok"><div>Tháng cao nhất</div><div class="n">${(()=>{const b=ms.reduce((a,t)=>(tong[t]||0)>(tong[a]||0)?t:a,ms[0]);return b?'T'+(+b.slice(5))+` <small>${sl?bcSo(tong[b]):bcTy(tong[b])+' tỷ'}</small>`:'–'})()}</div></div>
    <div class="kpi warn"><div>3 tháng gần nhất so với 3 tháng trước</div><div class="n">${(()=>{const a=n3.reduce((s,t)=>s+(tong[t]||0),0),b=p3.reduce((s,t)=>s+(tong[t]||0),0);return b?(a>=b?'+':'')+Math.round((a/b-1)*100)+'%':'–'})()}</div></div>
    <div class="kpi"><div>Số ${tenNh.toLowerCase()} có phát sinh</div><div class="n">${rows.length}</div></div></div>
  <div class="toolbar">${bcTim('Tìm '+tenNh.toLowerCase()+'…')}
    ${bcSel('nhom',BC_NHOM.map(([k,l])=>[k,'Xem theo: '+l]),nh)}${bcNvSel()}
    ${bcSel('hieu',[['','Thương hiệu: Tất cả'],...hieus.map(h=>[h,h])],bcF.hieu)}
    ${bcSel('gt',[['ds','Doanh số (đ)'],['sl','Sản lượng (SL)']],bcF.gt)}${nams.length>1?bcSel('nam',nams.map(n=>[n,'Năm '+n]),nam):''}</div>
  <div class="tbl-wrap bcm"><table><thead><tr><th class="bcst">${tenNh}</th>${ms.map(t=>`<th class="r">T${+t.slice(5)}</th>`).join('')}<th class="r">Tổng</th><th class="r">Tỷ trọng</th><th class="r" title="3 tháng gần nhất so với 3 tháng trước">Xu hướng</th></tr></thead><tbody>${
    sh.map(x=>{const v=xh(x);return `<tr><td class="bcst"><b>${escH(bcNhan(x.k,nh))}</b>${nh==='kh'?`<div class="gts">${escH(x.nv)}</div>`:''}</td>${ms.map(t=>`<td class="r" style="${o(x.m[t]||0)}">${x.m[t]?(sl?bcSo(x.m[t]):bcSo(x.m[t]/1e6)):''}</td>`).join('')}<td class="r"><b>${sl?bcSo(x.t):bcSo(x.t/1e6)}</b></td><td class="r">${TT?(x.t/TT*100).toLocaleString('vi-VN',{maximumFractionDigits:1}):0}%</td><td class="r">${v==null?'<span class="badge b-pri">mới</span>':`<b style="color:${v>=0?'#15803d':'#b91c1c'}">${v>=0?'+':''}${v}%</b>`}</td></tr>`}).join('')}</tbody>
    <tfoot><tr><td class="bcst"><b>Tổng cộng</b></td>${ms.map(t=>`<td class="r"><b>${sl?bcSo(tong[t]):bcSo((tong[t]||0)/1e6)}</b></td>`).join('')}<td class="r"><b>${sl?bcSo(TT):bcSo(TT/1e6)}</b></td><td class="r">100%</td><td></td></tr></tfoot></table></div>${bcThem(sh.length,rows.length)}
  <p class="gts" style="margin-top:8px">${sl?'Đơn vị: số lượng (test/cái…)':'Đơn vị: triệu đồng (Xuất Excel ra đủ số đồng)'} · ô càng đậm giá trị càng lớn · Xu hướng = 3 tháng gần nhất so với 3 tháng trước đó.</p>`}

/* ===== 3. Khách hàng rủi ro ===== */
const bcThangLui=(t,n)=>{let[y,m]=t.split('-').map(Number);m-=n;while(m<1){m+=12;y--}return y+'-'+String(m).padStart(2,'0')};
function bcRuiRo(){const moi=bcThangMoi(),g={};
  bcDong().forEach(d=>{if(bcF.nv&&d.nv!==bcF.nv)return;const x=g[d.k]||(g[d.k]={k:d.k,nv:d.nv,m:{},cuoi:'',nam:0});x.m[d.t]=(x.m[d.t]||0)+d.ds;if(d.ds>0&&d.t>x.cuoi)x.cuoi=d.t;if(d.t.startsWith(moi.slice(0,4)))x.nam+=d.ds});
  const n3=[0,1,2].map(i=>bcThangLui(moi,i)),p3=[3,4,5].map(i=>bcThangLui(moi,i)),s=(x,a)=>a.reduce((t,m)=>t+(x.m[m]||0),0);
  const kh27=new Set((typeof KHH_DATA!=='undefined'?KHH_DATA:[]).map(r=>bhChuan(r[0])));
  const all=Object.values(g).filter(x=>x.cuoi).map(x=>{const a=s(x,n3),b=s(x,p3),gap=(()=>{const[y1,m1]=moi.split('-').map(Number),[y2,m2]=x.cuoi.split('-').map(Number);return (y1-y2)*12+m1-m2})();
    const ch=b?Math.round((a/b-1)*100):null,co=[];if(gap>=2)co.push(['ngung',`Không mua ${gap} tháng`,'b-bad']);if(ch!=null&&ch<=-30&&gap<2)co.push(['giam',`Giảm ${-ch}%`,'b-warn']);
    return Object.assign(x,{a,b,gap,ch,co,kh27:kh27.has(x.k),rui:co.length>0})});
  const q=noD(bcF.q.trim());
  let rows=all.filter(x=>x.rui&&(!bcF.rr||x.co.some(c=>c[0]===bcF.rr))&&(!q||noD(bcTenKh(x.k)+' '+x.nv).includes(q)));
  rows.sort(bcF.sx==='gap'?(a,b)=>b.gap-a.gap||b.nam-a.nam:(a,b)=>b.nam-a.nam);
  const ng=all.filter(x=>x.co.some(c=>c[0]==='ngung')),gi=all.filter(x=>x.co.some(c=>c[0]==='giam')),mat=rows.reduce((t,x)=>t+Math.max(0,x.b-x.a),0);
  BC_XUAT=[`Bao cao khach hang rui ro ${moi}.csv`,[['Khách hàng','NV phụ trách','Cảnh báo','Tháng mua gần nhất','Số tháng không mua',`Doanh số 3 tháng gần nhất (${n3.slice(-1)[0]}→${n3[0]})`,`Doanh số 3 tháng trước (${p3.slice(-1)[0]}→${p3[0]})`,'Thay đổi %',`Doanh số năm ${moi.slice(0,4)}`,'Có trong KH 2027'],
    ...rows.map(x=>[bcTenKh(x.k),x.nv,x.co.map(c=>c[1]).join('; '),x.cuoi,x.gap,Math.round(x.a),Math.round(x.b),x.ch??'',Math.round(x.nam),x.kh27?'Có':'Không'])]];
  const sh=rows.slice(0,bcF.n);
  return bcHead('Khách hàng rủi ro')+`
  <div class="kpis">
    <div class="kpi bad"><div>Không mua từ 2 tháng trở lên</div><div class="n">${ng.length}</div><div class="gts">tính đến T${+moi.slice(5)}/${moi.slice(0,4)}</div></div>
    <div class="kpi warn"><div>Doanh số giảm ≥ 30%</div><div class="n">${gi.length}</div><div class="gts">3 tháng gần nhất so với 3 tháng trước</div></div>
    <div class="kpi"><div>Doanh số hụt so với 3 tháng trước</div><div class="n">${bcTy(mat)} <small>tỷ đ</small></div></div>
    <div class="kpi ok"><div>Trong đó có kế hoạch 2027</div><div class="n">${rows.filter(x=>x.kh27).length}</div></div></div>
  <div class="toolbar">${bcTim('Tìm khách hàng, nhân viên…')}${bcNvSel()}
    ${bcSel('rr',[['','Cảnh báo: Tất cả'],['ngung','Không mua ≥ 2 tháng'],['giam','Giảm ≥ 30%']],bcF.rr)}
    ${bcSel('sx',[['','Sắp xếp: Doanh số năm'],['gap','Sắp xếp: Lâu không mua nhất']],bcF.sx)}</div>
  <div class="tbl-wrap gtl bcl"><table><colgroup><col><col style="width:13%"><col style="width:14%"><col style="width:9%"><col style="width:12%"><col style="width:12%"><col style="width:9%"><col style="width:12%"></colgroup>
    <thead><tr><th>Khách hàng</th><th>NV phụ trách</th><th>Cảnh báo</th><th class="c">Mua gần nhất</th><th class="r">DS 3 tháng gần nhất</th><th class="r">DS 3 tháng trước</th><th class="r">Thay đổi</th><th class="r">DS năm ${moi.slice(0,4)}</th></tr></thead><tbody>${
    sh.map(x=>`<tr><td><b>${escH(bcTenKh(x.k))}</b>${x.kh27?' <span class="badge b-pri" title="Khách có trong Kế hoạch 2027">KH 2027</span>':''}</td><td>${escH(x.nv)}</td><td>${x.co.map(c=>`<span class="badge ${c[2]}">${c[1]}</span>`).join(' ')}</td><td class="c">T${+x.cuoi.slice(5)}/${x.cuoi.slice(2,4)}</td><td class="r">${bcSo(x.a)}</td><td class="r">${bcSo(x.b)}</td><td class="r">${x.ch==null?'–':`<b style="color:${x.ch>=0?'#15803d':'#b91c1c'}">${x.ch>=0?'+':''}${x.ch}%</b>`}</td><td class="r"><b>${bcSo(x.nam)}</b></td></tr>`).join('')
    ||`<tr><td colspan="8" class="gts" style="text-align:center;padding:24px">Không có khách hàng rủi ro</td></tr>`}</tbody></table></div>${bcThem(sh.length,rows.length)}
  <p class="gts" style="margin-top:8px">Mốc tính: tháng có dữ liệu bán hàng mới nhất (T${+moi.slice(5)}/${moi.slice(0,4)}). "Không mua" = không có doanh số dương từ tháng mua gần nhất đến nay. "Giảm" chỉ xét khách vẫn đang mua.</p>`}

/* ===== 4. Giá thực thu ===== */
function bcGia(){const nam=bcThangMoi().slice(0,4),g={};
  bcDong().forEach(d=>{if(!d.t.startsWith(nam)||(bcF.nv&&d.nv!==bcF.nv)||(bcF.hieu&&d.h!==bcF.hieu))return;const x=g[d.ma]||(g[d.ma]={ma:d.ma,h:d.h,sp:d.sp,sl:0,ds:0,kh:{}});x.sl+=d.sl;x.ds+=d.ds;const k=x.kh[d.k]||(x.kh[d.k]={sl:0,ds:0});k.sl+=d.sl;k.ds+=d.ds});
  const q=noD(bcF.q.trim()),hieus=[...new Set(bcDong().map(d=>d.h))].sort();
  let rows=Object.values(g).filter(x=>x.sl>0&&x.ds>0&&(!q||noD(x.ma+' '+x.sp).includes(q))).map(x=>{const s=bcSp(x.ma),ny=s?(s.gia_ban||s.gia||0):0,tb=x.ds/x.sl;
    const gk=Object.values(x.kh).filter(k=>k.sl>0&&k.ds>0).map(k=>k.ds/k.sl),duoi=ny?Object.values(x.kh).filter(k=>k.sl>0&&k.ds/k.sl<ny*0.97).length:0;
    return Object.assign(x,{ny,tb,min:Math.min(...gk),max:Math.max(...gk),nk:gk.length,duoi,ch:ny?Math.round((tb/ny-1)*100):null,ttm:s?s.ttm:''})});
  rows.sort(bcF.sx==='ch'?(a,b)=>(a.ch??999)-(b.ch??999):(a,b)=>b.ds-a.ds);
  const coNy=rows.filter(x=>x.ny),hut=coNy.reduce((t,x)=>t+Math.max(0,x.ny*x.sl-x.ds),0),tongNy=coNy.reduce((t,x)=>t+x.ny*x.sl,0);
  BC_XUAT=[`Bao cao gia thuc thu ${nam}.csv`,[['Mã hàng','Tên thương mại','Thương hiệu','SL bán','Doanh số (đ)','Giá niêm yết (VAT)','Giá thực thu bình quân','Chênh lệch %','Giá thấp nhất (theo khách)','Giá cao nhất (theo khách)','Số khách','Số khách mua dưới niêm yết'],
    ...rows.map(x=>[x.ma,x.ttm||bcTenTM(x.sp),x.h,Math.round(x.sl),Math.round(x.ds),x.ny||'',Math.round(x.tb),x.ch??'',Math.round(x.min),Math.round(x.max),x.nk,x.duoi])]];
  const sh=rows.slice(0,bcF.n);
  return bcHead(`Giá thực thu so với niêm yết – năm ${nam}`)+`
  <div class="kpis">
    <div class="kpi"><div>Mã hàng có bán</div><div class="n">${rows.length}</div><div class="gts">${coNy.length} mã có giá niêm yết trong danh mục</div></div>
    <div class="kpi ok"><div>Thực thu / niêm yết (mã có giá)</div><div class="n">${tongNy?Math.round((tongNy-hut)/tongNy*100):0}%</div></div>
    <div class="kpi bad"><div>Chênh so với niêm yết</div><div class="n">${bcTy(hut)} <small>tỷ đ</small></div><div class="gts">gồm chiết khấu, giá riêng, hàng tặng</div></div>
    <div class="kpi warn"><div>Lượt khách mua dưới niêm yết</div><div class="n">${rows.reduce((t,x)=>t+x.duoi,0)}</div></div></div>
  <div class="toolbar">${bcTim('Tìm mã hàng, tên…')}${bcNvSel()}${bcSel('hieu',[['','Thương hiệu: Tất cả'],...hieus.map(h=>[h,h])],bcF.hieu)}
    ${bcSel('sx',[['','Sắp xếp: Doanh số'],['ch','Sắp xếp: Chênh lệch nhiều nhất']],bcF.sx)}</div>
  <div class="tbl-wrap gtl bcl"><table><colgroup><col><col style="width:10%"><col style="width:9%"><col style="width:11%"><col style="width:10%"><col style="width:10%"><col style="width:8%"><col style="width:14%"><col style="width:8%"></colgroup>
    <thead><tr><th>Mã hàng</th><th>Thương hiệu</th><th class="r">SL bán</th><th class="r">Doanh số (đ)</th><th class="r">Niêm yết</th><th class="r">Thực thu TB</th><th class="r">Chênh</th><th class="r">Thấp nhất – cao nhất</th><th class="c">KH dưới NY</th></tr></thead><tbody>${
    sh.map(x=>`<tr><td><b>${escH(x.ma)}</b><div class="gts">${escH(x.ttm||bcTenTM(x.sp))}</div></td><td>${typeof tqChip==='function'?tqChip(x.h):escH(x.h)}</td><td class="r">${bcSo(x.sl)}</td><td class="r">${bcSo(x.ds)}</td><td class="r">${x.ny?bcSo(x.ny):'<span class="gts">chưa có</span>'}</td><td class="r"><b>${bcSo(x.tb)}</b></td><td class="r">${x.ch==null?'–':`<b style="color:${x.ch>=-3?'#15803d':x.ch>=-15?'#b45309':'#b91c1c'}">${x.ch>0?'+':''}${x.ch}%</b>`}</td><td class="r">${bcSo(x.min)} – ${bcSo(x.max)}</td><td class="c">${x.duoi?`<b class="tqbad">${x.duoi}</b>/${x.nk}`:`0/${x.nk}`}</td></tr>`).join('')}</tbody></table></div>${bcThem(sh.length,rows.length)}
  <p class="gts" style="margin-top:8px">Thực thu = doanh số ÷ số lượng trong sheet BÁN HÀNG (số lượng có thể gồm hàng tặng). Niêm yết = Giá bán (VAT) trong TSKT APP 2027. "KH dưới NY" = số khách có giá bình quân thấp hơn niêm yết quá 3%.</p>`}

/* ===== 5. Báo giá ===== */
function bcBaoGia(){const toi=bcToi(),ds=(typeof BGS!=='undefined'?BGS:[]).filter(b=>!toi||b.nl===toi),ts=(typeof TSK!=='undefined'?TSK:[]).filter(t=>!toi||t.nl===toi||t.nv===toi);
  const tien=b=>{try{return bgTien(b).c||0}catch(e){return 0}}; // đơn giá báo giá đã gồm VAT
  const g={};ds.forEach(b=>{const k=b.nl||'—',x=g[k]||(g[k]={k,n:0,gui:0,trung:0,truot:0,gt:0,gtTr:0});x.n++;if(b.st!=='Nháp'&&b.st!=='Chờ duyệt')x.gui++;if(b.st==='Trúng / ký HĐ'){x.trung++;x.gtTr+=tien(b)}if(b.st==='Không trúng')x.truot++;x.gt+=tien(b)});
  const rows=Object.values(g).sort((a,b)=>b.n-a.n),T=rows.reduce((s,x)=>{['n','gui','trung','truot','gt','gtTr'].forEach(k=>s[k]+=x[k]);return s},{n:0,gui:0,trung:0,truot:0,gt:0,gtTr:0});
  BC_XUAT=['Bao cao bao gia.csv',[['Người lập','Số báo giá','Đã gửi khách','Trúng / ký HĐ','Không trúng','Tỷ lệ trúng %','Giá trị báo giá (đ)','Giá trị trúng (đ)'],...rows.map(x=>[x.k,x.n,x.gui,x.trung,x.truot,bcPt(x.trung,x.trung+x.truot)??'',Math.round(x.gt),Math.round(x.gtTr)])]];
  return bcHead('Báo giá & TSKT')+`
  <div class="bcnote">Báo giá, TSKT đang lưu trên trình duyệt của máy này – báo cáo chỉ tính các báo giá tạo trên máy đang dùng (khi lên máy chủ sẽ tính toàn công ty).</div>
  <div class="kpis">
    <div class="kpi"><div>Báo giá</div><div class="n">${T.n}</div><div class="gts">${bcSo(T.gt)} đ</div></div>
    <div class="kpi ok"><div>Đã gửi khách</div><div class="n">${T.gui}</div></div>
    <div class="kpi warn"><div>Tỷ lệ trúng (trên số có kết quả)</div><div class="n">${bcPt(T.trung,T.trung+T.truot)??0}%</div><div class="gts">${T.trung} trúng · ${T.truot} không trúng</div></div>
    <div class="kpi"><div>Bảng TSKT</div><div class="n">${ts.length}</div><div class="gts">${ts.filter(t=>t.st==='Đã gửi').length} đã gửi khách</div></div></div>
  <div class="tbl-wrap gtl bcl"><table><thead><tr><th>Người lập</th><th class="r">Số báo giá</th><th class="r">Đã gửi</th><th class="r">Trúng / ký HĐ</th><th class="r">Không trúng</th><th>Tỷ lệ trúng</th><th class="r">Giá trị báo giá (đ)</th><th class="r">Giá trị trúng (đ)</th></tr></thead><tbody>${
    rows.map(x=>`<tr><td><b>${escH(x.k)}</b></td><td class="r">${x.n}</td><td class="r">${x.gui}</td><td class="r">${x.trung}</td><td class="r">${x.truot}</td><td>${bcThanh(bcPt(x.trung,x.trung+x.truot))}</td><td class="r">${bcSo(x.gt)}</td><td class="r">${bcSo(x.gtTr)}</td></tr>`).join('')
    ||`<tr><td colspan="8" class="gts" style="text-align:center;padding:24px">Chưa có báo giá nào – tạo ở mục <a href="#bao-gia">Báo giá</a></td></tr>`}</tbody></table></div>`}

function pgBaoCao(sub){if(typeof BH_DATA==='undefined')return '<div class="empty"><h2>Chưa có dữ liệu bán hàng</h2></div>';
  if(bcToi())bcF.nv='';
  return [bcKeHoach,bcThang,bcRuiRo,bcGia,bcBaoGia][sub||0]()}
