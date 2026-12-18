/* Trang Tổng quan – theo thiết kế: 7 ô thẻ tiêu đề xanh.
   Số liệu thật: Kế hoạch 2027 (ke-hoach.js), bán hàng (ban-hang.js), gói thầu UQ (uq-thau.js), công việc (TASKS). */
const tqF={ma:'',kh:'',th:'',ngay:''};
const tqSo=n=>n?Math.round(n).toLocaleString('vi-VN'):'–';
const tqNam=()=>T0.slice(0,4);
/* nhân viên đang đăng nhập (vai trò nv) chỉ thấy khách của mình */
const tqNvToi=()=>typeof CUR!=='undefined'&&CUR&&CUR.vt==='nv'?CUR.ten:'';
function tqKhCua(nv){if(!nv)return null;const S=new Set();(typeof KH_DS!=='undefined'?KH_DS:[]).forEach(o=>{if(Array.isArray(o)){if(o[0]===nv)o[1].forEach(k=>S.add(bhChuan(k)))}else if(o&&o.nv===nv)S.add(bhChuan(o.ten))});return S}
/* bán hàng gộp theo khách / mã trong 1 năm */
function tqBan(nam){const toi=tqKhCua(tqNvToi()),kh={},ma={};
  Object.entries(typeof BH_BAN!=='undefined'?BH_BAN:{}).forEach(([k,o])=>{if(toi&&!toi.has(k))return;
    Object.entries(o).forEach(([m,x])=>{let sl=0,ds=0;Object.entries(x.m).forEach(([t,[a,b]])=>{if(t.startsWith(nam)){sl+=a;ds+=b}});if(!sl&&!ds)return;
      const a=kh[k]||(kh[k]={ten:k,ds:0,ma:{}});a.ds+=ds;const am=a.ma[m]||(a.ma[m]={ma:m,th:x.th,sl:0,ds:0});am.sl+=sl;am.ds+=ds;
      const b=ma[m]||(ma[m]={ma:m,th:x.th,sp:x.sp,sl:0,ds:0});b.sl+=sl;b.ds+=ds})});
  return {kh,ma}}
const tqTenKh=k=>{const o=(typeof BH_DATA!=='undefined'?BH_DATA.k:[]).find(x=>bhChuan(x)===k);return o||k};
/* thương hiệu gọn từ tên hãng trong sheet bán hàng */
function tqHieu(th,ma){const s=noD(th||'');
  if(/genesee|ctk/.test(s))return'CTK';if(/intec/.test(s))return'Intec';if(/wondfo/.test(s))return /^W(141|35)-C/i.test(ma)?'Wondfo-Test':'Wondfo-HC';
  if(/taidoc|u-right|uright/.test(s)||/^U-RIGHT|^TD-/i.test(ma))return'TaiDoc';if(/rapidlab|biotec/.test(s))return'Rapidlabs';return th?th.replace(/,?\s*(co\.?,?\s*)?(ltd|inc|corporation)\.?$/i,'').trim():'Chưa phân loại'}
const TQ_MAU={CTK:['#fff4d6','#b45309'],Intec:['#d9f7ef','#0f766e'],'Wondfo-HC':['#e0edff','#1d4ed8'],'Wondfo-Test':['#ede9fe','#6d28d9'],TaiDoc:['#fde2e4','#be123c'],Rapidlabs:['#e0f2fe','#0369a1']};
const tqChip=h=>{const [b,c]=TQ_MAU[h]||['#eceef3','#4b5263'];return `<span class="tqchip" style="background:${b};color:${c}">${escH(h)}</span>`};
const tqThe=(ic,tit,phai,than,cls)=>`<div class="tqc ${cls||''}"><div class="tqh">${svg(ic,19,1.8)}<h3>${tit}</h3><div class="sp"></div>${phai||''}</div><div class="tqb">${than}</div></div>`;
const tqSel=(k,ops,v)=>`<select class="tqs" onchange="tqF.${k}=this.value;draw()">${ops.map(([a,b])=>`<option value="${escH(a)}"${a===v?' selected':''}>${escH(b)}</option>`).join('')}</select>`;
const tqRong=(n,t)=>`<tr><td colspan="${n}" class="tqe">${t}</td></tr>`;

/* 1. Mục tiêu bán hàng – Kế hoạch 2027 */
function tqMucTieu(){const KHN='2027',nv=tqNvToi(),ds=(typeof KHH_DATA!=='undefined'?KHH_DATA:[]).filter(r=>!nv||r[3]===nv);
  const g={};ds.forEach(r=>{const o=g[r[1]]||(g[r[1]]={ma:r[1],hang:r[2],mt:0});o.mt+=+r[4]||0});
  const tt=tqBan(KHN).ma,tr=tqBan(String(KHN-1)).ma;
  const hangs=[...new Set(Object.values(g).map(o=>o.hang))].sort();
  let rows=Object.values(g).filter(o=>!tqF.ma||o.hang===tqF.ma).sort((a,b)=>b.mt-a.mt);
  const than=`<div class="tqw"><table><colgroup><col style="width:46px"><col><col style="width:22%"><col style="width:17%"><col style="width:17%"><col style="width:15%"></colgroup>
    <thead><tr><th class="c">STT</th><th>Mã hàng</th><th class="c">Hãng sản xuất</th><th class="r">Mục tiêu ${KHN}</th><th class="r">Thực tế</th><th class="c">Kỳ vọng</th></tr></thead><tbody>${
    rows.map((o,i)=>{const t=(tt[o.ma]||{}).sl||0,p=o.mt?Math.round(t/o.mt*100):0,t1=(tr[o.ma]||{}).sl||0;
      return `<tr title="SL ${KHN-1}: ${tqSo(t1)}"><td class="c">${i+1}</td><td><b>${escH(o.ma)}</b></td><td class="c">${tqChip(o.hang)}</td><td class="r">${tqSo(o.mt)}</td>
      <td class="r">${t?`<span class="tqtt">${tqSo(t)}</span>`:'<span class="tqsub">chưa có</span>'}<div class="tqsub">${KHN-1}: ${tqSo(t1)}</div></td><td class="c"><div class="tqkv"><i style="width:${Math.min(p,100)}%"></i><b>${p}%</b></div></td></tr>`}).join('')||tqRong(6,'Chưa có kế hoạch')}</tbody></table></div>`;
  return tqThe('dash','Mục tiêu bán hàng',tqSel('ma',[['','Tất cả mã hàng'],...hangs.map(h=>[h,'Hãng: '+h])],tqF.ma),than)}

/* 2. Hoạt động ủy quyền thầu – theo công ty thương mại nhận UQ */
function tqUq(){
  if(typeof GT==='undefined')return tqThe('uq','Hoạt động ủy quyền thầu','',`<p class="tqe">Chưa có dữ liệu</p>`);
  if(!GT){if(!gtDang&&!gtLoi)gtNap();setTimeout(()=>{if(GT&&/^#?(tong-quan|$)/.test(location.hash.slice(1)||''))draw()},900);
    return tqThe('uq','Hoạt động ủy quyền thầu','<span class="tqn">Kỳ này</span>',`<p class="tqe">${gtLoi?'Không tải được gói thầu':'Đang tải gói thầu…'}</p>`)}
  const g={};GT.goi.forEach(p=>{const u=UQ[p.ma];if(!u||u.xoa||!u.kh)return;const o=g[u.kh]||(g[u.kh]={kh:u.kh,n:0,xong:0,dang:0,sap:0,trung:0});o.n++;
    const [st]=hsdTT(p,gtCon(p.han));const c=gtCon(p.han);if(st==='Đã cấp UQ')o.xong++;else if(st!=='Không cấp UQ'){o.dang++;if(c>=0&&c<=7)o.sap++}
    if(Object.values(u.it||{}).some(x=>x.kq==='Trúng'))o.trung++});
  const rows=Object.values(g).sort((a,b)=>b.n-a.n),z=n=>n||'–';
  const than=`<div class="tqw"><table><colgroup><col style="width:46px"><col><col style="width:10%"><col style="width:13%"><col style="width:12%"><col style="width:12%"><col style="width:9%"></colgroup>
    <thead><tr><th class="c">STT</th><th>Khách hàng</th><th class="c">Số gói</th><th class="c">Đã cấp UQ</th><th class="c">Chuẩn bị</th><th class="c" title="Chưa cấp UQ, đóng thầu trong 7 ngày">Sắp đóng</th><th class="c">Trúng</th></tr></thead><tbody>${
    rows.map((o,i)=>`<tr class="tqa" onclick="location.hash='uq-thau-t1'"><td class="c">${i+1}</td><td>${escH(o.kh)}</td><td class="c"><b>${o.n}</b></td><td class="c">${z(o.xong)}</td><td class="c">${z(o.dang)}</td><td class="c">${o.sap?`<span class="tqbad">${o.sap}</span>`:'–'}</td><td class="c">${o.trung?`<b class="tqok">${o.trung}</b>`:'–'}</td></tr>`).join('')
    ||tqRong(7,`Chưa gói nào được gán công ty nhận UQ – vào <a href="#uq-thau">Hoạt động UQ thầu</a>, nhập ô Khách hàng của gói`)}</tbody></table></div>`;
  return tqThe('uq','Hoạt động ủy quyền thầu',`<span class="tqn">${rows.reduce((s,o)=>s+o.n,0)} gói đang theo dõi</span>`,than)}

/* 3. Doanh số thực hiện theo khách hàng */
function tqDsKh(){const nam=tqNam(),{kh}=tqBan(nam),ds=Object.values(kh).sort((a,b)=>b.ds-a.ds);
  const sel=tqSel('kh',[['','Tất cả khách hàng'],...ds.map(o=>[o.ten,tqTenKh(o.ten)])],tqF.kh);
  let than;
  if(tqF.kh&&kh[tqF.kh]){const m=Object.values(kh[tqF.kh].ma).sort((a,b)=>b.ds-a.ds);
    than=`<div class="tqw"><table><colgroup><col style="width:46px"><col><col style="width:18%"><col style="width:16%"><col style="width:24%"></colgroup>
      <thead><tr><th class="c">STT</th><th>Mã hàng</th><th class="c">Thương hiệu</th><th class="r">SL</th><th class="r">Giá trị (đ)</th></tr></thead><tbody>${
      m.map((o,i)=>`<tr><td class="c">${i+1}</td><td><b>${escH(o.ma)}</b></td><td class="c">${tqChip(tqHieu(o.th,o.ma))}</td><td class="r">${tqSo(o.sl)}</td><td class="r">${tqSo(o.ds)}</td></tr>`).join('')}</tbody></table></div>`}
  else than=`<div class="tqw"><table><colgroup><col style="width:46px"><col><col style="width:26%"></colgroup>
      <thead><tr><th class="c">STT</th><th>Khách hàng</th><th class="r">Giá trị (đ)</th></tr></thead><tbody>${
      ds.map((o,i)=>`<tr class="tqa" onclick="tqF.kh='${gtJs(o.ten)}';draw()"><td class="c">${i+1}</td><td>${escH(tqTenKh(o.ten))}</td><td class="r">${tqSo(o.ds)}</td></tr>`).join('')||tqRong(3,'Chưa có doanh số')}</tbody></table></div>`;
  return tqThe('kh',`Doanh số thực hiện theo khách hàng <small>năm ${nam}</small>`,sel,than)}

/* 4. Doanh số theo thương hiệu */
function tqDsTh(){const nam=tqNam(),{ma}=tqBan(nam),all=Object.values(ma).map(o=>Object.assign({h:tqHieu(o.th,o.ma)},o));
  const tong={};all.forEach(o=>tong[o.h]=(tong[o.h]||0)+o.ds);const hs=Object.keys(tong).sort((a,b)=>tong[b]-tong[a]);
  const rows=all.filter(o=>!tqF.th||o.h===tqF.th).sort((a,b)=>b.ds-a.ds);
  const than=`<div class="tqw"><table><colgroup><col style="width:46px"><col style="width:24%"><col><col style="width:16%"><col style="width:24%"></colgroup>
    <thead><tr><th class="c">STT</th><th>Thương hiệu</th><th>Mã hàng</th><th class="r">SL</th><th class="r">Doanh số (đ)</th></tr></thead><tbody>${
    rows.map((o,i)=>`<tr title="${escH(o.sp||'')}"><td class="c">${i+1}</td><td>${tqChip(o.h)}</td><td><b>${escH(o.ma)}</b></td><td class="r">${tqSo(o.sl)}</td><td class="r">${tqSo(o.ds)}</td></tr>`).join('')||tqRong(5,'Chưa có doanh số')}</tbody></table></div>`;
  return tqThe('sp',`Doanh số theo thương hiệu <small>năm ${nam}</small>`,tqSel('th',[['','Tất cả thương hiệu'],...hs.map(h=>[h,`${h} · ${(tong[h]/1e9).toLocaleString('vi-VN',{maximumFractionDigits:1})} tỷ`])],tqF.th),than)}

/* công việc: loại + trạng thái */
const tqIso=d=>{const m=String(d||'').match(/(\d\d)\/(\d\d)\/(\d{4})/);return m?`${m[3]}-${m[2]}-${m[1]}`:''};
function tqLoai(t){const s=noD(t.t);return /thau|uy quyen|uq/.test(s)?'Ủy quyền thầu':/bao gia/.test(s)?'Báo giá':/hop dong|cong no|nghiem thu/.test(s)?'Hợp đồng':/cham soc|goi|demo|hen/.test(s)?'Chăm sóc KH':'Nội bộ'}
function tqTT(t){if(t.st==='done')return['Đã xong','tq-ok'];if(tqIso(t.due)<T0)return['Quá hạn','tq-bad'];return t.st==='doing'?['Đang thực hiện','tq-warn']:t.st==='review'?['Chờ duyệt','tq-vio']:['Chưa thực hiện','tq-blue']}

/* 5. Công việc cần xử lý */
function tqViec(){const ds=TASKS.filter(t=>t.st!=='done').sort((a,b)=>tqIso(a.due).localeCompare(tqIso(b.due)));
  const toi=tqNvToi(),kh=toi?tqKhCua(toi):null,visible=kh?ds.filter(t=>kh.has(bhChuan(t.kh))):ds;
  const than=`<div class="tqw"><table><colgroup><col style="width:34%"><col style="width:20%"><col style="width:18%"><col></colgroup>
    <thead><tr><th>Khách hàng</th><th>Loại công việc</th><th>Thời hạn</th><th>Trạng thái</th></tr></thead><tbody>${
    visible.map(t=>{const [n,c]=tqTT(t);return `<tr class="tqa" title="${escH(t.t)}" onclick="location.hash='cong-viec'"><td>${escH(t.kh==='—'?'Nội bộ':t.kh)}</td><td>${tqLoai(t)}</td><td>${t.due}</td><td><span class="tqst ${c}">${n}</span></td></tr>`}).join('')||tqRong(4,'Không có việc tồn')}</tbody></table></div>`;
  return tqThe('cv','Công việc cần xử lý','<span class="tqn">Giao bởi cấp trên · chọn dòng để mở phân hệ</span>',than)}

/* 6. Bảng tin nội bộ – lưu trên máy (localStorage), quản trị thêm / xoá */
let TQ_TIN=(()=>{try{const v=JSON.parse(localStorage.getItem('ew-tin')||'null');if(Array.isArray(v))return v}catch(e){}
  return [{loai:'Kế hoạch hàng',nd:'Kế hoạch bán hàng 2027',link:typeof KHH_NGUON!=='undefined'?KHH_NGUON.link:'',gc:''},
    {loai:'Điều chỉnh giá',nd:'Bảng giá – TSKT APP 2027',link:typeof SP_SHEET!=='undefined'?SP_SHEET:'',gc:'Giá bán (VAT)'},
    {loai:'Doanh số',nd:'Sheet BÁN HÀNG',link:typeof BH_SHEET!=='undefined'?BH_SHEET:'',gc:''},
    {loai:'Gói thầu',nd:'Gói thầu mới trên mua sắm công',link:'https://muasamcongadc.vercel.app/goi-thau',gc:''}]})();
const tqTinLuu=()=>{try{localStorage.setItem('ew-tin',JSON.stringify(TQ_TIN))}catch(e){}};
function tqTin(){const ad=laAdmin();
  const than=`<div class="tqw"><table><colgroup><col style="width:30%"><col><col style="width:22%">${ad?'<col style="width:44px">':''}</colgroup>
    <thead><tr><th>Loại thông tin</th><th>Nội dung (gắn link)</th><th>Ghi chú</th>${ad?'<th></th>':''}</tr></thead><tbody>${
    TQ_TIN.map((x,i)=>`<tr><td>${escH(x.loai)}</td><td>${x.link?`<a class="tqlk" href="${escH(x.link)}" target="_blank" rel="noopener">↗ ${escH(x.nd)}</a>`:escH(x.nd)}</td><td>${escH(x.gc||'–')}</td>${ad?`<td class="c"><button class="tqx" title="Xoá tin" onclick="tqTinXoa(${i})">✕</button></td>`:''}</tr>`).join('')||tqRong(ad?4:3,'Chưa có tin')}</tbody></table></div>`;
  return tqThe('bell','Bảng tin nội bộ',`<span class="tqn">Quản lý và thông tin cấp trên</span>${ad?`<button class="tqbtn" onclick="tqTinForm()">${svg('plus',14,2.2)} Thêm tin</button>`:''}`,than)}
function tqTinXoa(i){if(!confirm('Xoá tin “'+TQ_TIN[i].nd+'”?'))return;TQ_TIN.splice(i,1);tqTinLuu();draw()}
function tqTinForm(){$('#dTitle').textContent='Thêm tin nội bộ';
  $('#dBody').innerHTML=`<div class="fld"><label>Loại thông tin *</label><input id="tq_l" list="tqL"><datalist id="tqL">${['Kế hoạch hàng','Điều chỉnh giá','Thay đổi sản phẩm','Đào tạo sản phẩm','Chính sách bán hàng','Thông báo'].map(x=>`<option value="${x}">`).join('')}</datalist></div>
    <div class="fld"><label>Nội dung *</label><input id="tq_n"></div><div class="fld"><label>Link (Google Drive, Sheet…)</label><input id="tq_k" placeholder="https://"></div><div class="fld"><label>Ghi chú</label><input id="tq_g"></div>`;
  $('#dSave').onclick=()=>{const v=id=>$('#'+id).value.trim(),k=v('tq_k');if(!v('tq_l')||!v('tq_n')){toast('Nhập loại thông tin và nội dung');return}
    if(k&&!/^https?:\/\//i.test(k)){toast('Link phải bắt đầu bằng https://');return}
    TQ_TIN.unshift({loai:v('tq_l'),nd:v('tq_n'),link:k,gc:v('tq_g')});tqTinLuu();closeDrawer();toast('Đã thêm tin');draw()};
  openDrawer()}

/* 7. Nhật ký làm việc theo ngày */
const tqDoiNgay=n=>{const d=new Date((tqF.ngay||T0)+'T00:00:00');d.setDate(d.getDate()+n);tqF.ngay=d.toISOString().slice(0,10)===T0?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;draw()};
function tqNhatKy(){const ng=tqF.ngay||T0,ds=TASKS.filter(t=>tqIso(t.due)===ng),g={};
  ds.forEach(t=>{const k=(t.kh==='—'?'Nội bộ':t.kh)+'|'+tqLoai(t),o=g[k]||(g[k]={kh:t.kh==='—'?'Nội bộ':t.kh,loai:tqLoai(t),todo:0,doing:0,review:0,done:0});o[t.st]++});
  const z=n=>n||'–';
  const than=`<div class="tqw"><table><colgroup><col style="width:28%"><col style="width:20%"><col><col><col><col></colgroup>
    <thead><tr><th>Khách hàng</th><th>Loại công việc</th><th class="c"><span class="tqst tq-blue">Chưa thực hiện</span></th><th class="c"><span class="tqst tq-warn">Đang làm</span></th><th class="c"><span class="tqst tq-vio">Chờ duyệt</span></th><th class="c"><span class="tqst tq-ok">Đã xong</span></th></tr></thead><tbody>${
    Object.values(g).map(o=>`<tr class="tqa" onclick="location.hash='cong-viec'"><td>${escH(o.kh)}</td><td>${o.loai}</td><td class="c">${z(o.todo)}</td><td class="c">${z(o.doing)}</td><td class="c">${z(o.review)}</td><td class="c">${z(o.done)}</td></tr>`).join('')||tqRong(6,'Không có công việc đến hạn trong ngày')}</tbody></table></div>`;
  const nav=`<div class="tqnav"><button onclick="tqDoiNgay(-1)">‹</button><span>${ng===T0?'Hôm nay: ':''}${dmy(ng)}</span><button onclick="tqDoiNgay(1)">›</button></div><button class="tqbtn" onclick="openTask()">${svg('plus',14,2.2)} Thêm công việc</button>`;
  return tqThe('cal','Nhật ký làm việc',nav,than,'tqfull')}

function pgTongQuan(){
  return `<div class="ph"><h1>Tổng quan</h1><span class="stamp"><a href="javascript:route()" title="Làm mới">${svg('refresh',15)}</a>Doanh số cập nhật ${typeof BH_NGUON!=='undefined'?dmy(BH_NGUON.ngay):''}${tqNvToi()?' · khách hàng của '+escH(tqNvToi()):''}</span><div class="sp"></div>
    <a class="btn ai" href="#tro-ly">${svg('ai',15)} Phân tích với AI</a></div>
  <div class="tqg">${tqMucTieu()}${tqUq()}${tqDsKh()}${tqDsTh()}${tqViec()}${tqTin()}${tqNhatKy()}</div>`}
