/* Dữ liệu mẫu cho bản demo ADC eWork.
   Thay máy chủ Apps Script (Google Sheet) của app Nhật ký công việc + Quản lý khách hàng:
   chặn fetch tới script.google.com và data trúng thầu trên GitHub, trả dữ liệu giả lập trong bộ nhớ.
   Mọi thao tác (đăng nhập, lưu, sửa, xoá…) chạy thật trên giao diện nhưng không ghi vào Sheet. */
(function(){
  const pad=n=>String(n).padStart(2,'0');
  const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const ngay=k=>{const d=new Date();d.setDate(d.getDate()+k);return iso(d)};
  const homNay=ngay(0);
  const thang=k=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+k);return d.getFullYear()+'-'+pad(d.getMonth()+1)};
  const clone=o=>JSON.parse(JSON.stringify(o));
  // trong ADC eWork không có đăng nhập riêng ở từng module: luôn dùng tài khoản của app (thanh trên)
  try{localStorage.setItem('nk-token','demo');localStorage.setItem('nk-ma','kd05.adc@gmail.com')}catch(e){}

  const USER={ten:'Nguyễn Văn An',ma:'kd05',ql:true,vaiTro:'Trưởng nhóm KD'};
  // danh sách khách hàng thực tế (Google Sheet "3010 DANH SÁCH KHÁCH HÀNG - NHÂN VIÊN"): ưu tiên bản mới nhất ở trang ADC eWork
  const DS=(()=>{try{if(window.parent!==window&&Array.isArray(window.parent.KH_DS))return window.parent.KH_DS}catch(e){}return Array.isArray(window.KH_DS)?window.KH_DS:null})();
  const NV={kd05:'Nguyễn Văn An',kd07:'Trần Thị Lan',kd09:'Phạm Minh Hải'};

  /* ================= NHẬT KÝ CÔNG VIỆC ================= */
  const DM={
    ht:['Gặp trực tiếp','Điện thoại','Zalo','Email'],
    nhom:['Thầu','Công nợ','Chăm sóc KH','Thị trường/Đối thủ','Dự án','Đào tạo'],
    tt:['Chưa thực hiện','Đang thực hiện','Hoàn thành'],
    kq:['Đồng ý','Từ chối','Chờ xác nhận'],
    loai:{'Thầu':['DMSP','BG','UQ','Bổ sung HS','Kết quả'],'Công nợ':['Đối chiếu','Thu tiền'],'Chăm sóc KH':['Thăm hỏi','Bảo hành','Giới thiệu SP'],
      'Thị trường/Đối thủ':['Khảo sát','Giá đối thủ'],'Dự án':['Demo','Lắp đặt'],'Đào tạo':['Đào tạo SP']}
  };
  const KH_NK=['Bệnh viện Đa khoa tỉnh Nghệ An','Bệnh viện Bạch Mai','Bệnh viện Đa khoa Xanh Pôn','Trung tâm Y tế huyện Đông Anh',
    'Công ty TNHH TBYT Minh Phát','Công ty CP Dược – TBYT Hòa Bình','Bệnh viện Trung ương Huế','Bệnh viện Đa khoa tỉnh Thanh Hóa'];
  const MA_KH={'Bệnh viện Đa khoa tỉnh Nghệ An':'BVNA','Bệnh viện Bạch Mai':'BVBM','Bệnh viện Đa khoa Xanh Pôn':'BVXP','Trung tâm Y tế huyện Đông Anh':'TTDA',
    'Công ty TNHH TBYT Minh Phát':'MPH','Công ty CP Dược – TBYT Hòa Bình':'HBI','Bệnh viện Trung ương Huế':'BVHUE','Bệnh viện Đa khoa tỉnh Thanh Hóa':'BVTH'};
  const r=(stt,d,kh,lh,cv,ht,nhom,loai,ma,han,nd,tt,kq,gc,mnv)=>({stt,ngay:ngay(d),kh,lh,cv,ht,nhom,loai,ma,han:ngay(han),nd,tt,kq,gc,maNv:mnv,nv:NV[mnv]});
  let ROWS=[
    r(1,-40,'Bệnh viện Đa khoa tỉnh Nghệ An','Nguyễn Thị Hà','Trưởng khoa Dược','Gặp trực tiếp','Thầu','DMSP','BVNA-01',-33,'Gửi danh mục sản phẩm que thử đường huyết, HbA1c cho gói vật tư quý I.','Hoàn thành','Đồng ý','','kd05'),
    r(2,-30,'Bệnh viện Đa khoa tỉnh Nghệ An','Nguyễn Thị Hà','Trưởng khoa Dược','Email','Thầu','BG','BVNA-01',-25,'Gửi báo giá chính thức 12 mặt hàng, hiệu lực 90 ngày.','Hoàn thành','Đồng ý','','kd05'),
    r(3,-12,'Bệnh viện Đa khoa tỉnh Nghệ An','Lê Văn Tâm','Phòng VTYT','Điện thoại','Thầu','UQ','BVNA-01',2,'Xin thư ủy quyền hãng InTec cho gói thầu, chờ hãng ký.','Đang thực hiện','Chờ xác nhận','Hạn đóng thầu sắp tới','kd05'),
    r(4,-20,'Bệnh viện Bạch Mai','Trần Quốc Việt','Khoa Xét nghiệm','Gặp trực tiếp','Dự án','Demo','FS-205-001',-14,'Demo máy xét nghiệm sinh hóa bán tự động tại khoa.','Hoàn thành','Đồng ý','Khoa đánh giá tốt','kd07'),
    r(5,-6,'Bệnh viện Bạch Mai','Trần Quốc Việt','Khoa Xét nghiệm','Zalo','Chăm sóc KH','Giới thiệu SP','BVBM-CS-',5,'Giới thiệu dòng que thử nhanh CRP mới.','Đang thực hiện','Chờ xác nhận','','kd07'),
    r(6,-18,'Bệnh viện Đa khoa Xanh Pôn','Phạm Thu Hằng','Kế toán','Điện thoại','Công nợ','Đối chiếu','KH-BVXP',-10,'Đối chiếu công nợ HĐ-2026/118 đến hết tháng trước.','Hoàn thành','Đồng ý','','kd05'),
    r(7,-3,'Bệnh viện Đa khoa Xanh Pôn','Phạm Thu Hằng','Kế toán','Email','Công nợ','Thu tiền','KH-BVXP',4,'Đề nghị thanh toán đợt 2, còn 186 triệu.','Đang thực hiện','Chờ xác nhận','','kd05'),
    r(8,-9,'Trung tâm Y tế huyện Đông Anh','Đỗ Minh Khoa','Phó giám đốc','Gặp trực tiếp','Chăm sóc KH','Thăm hỏi','TTDA-CS-',-2,'Thăm khách, gửi báo giá máy đo đường huyết cho trạm y tế xã.','Đang thực hiện','Chờ xác nhận','Chưa phản hồi','kd09'),
    r(9,-25,'Công ty TNHH TBYT Minh Phát','Vũ Đức Long','Giám đốc','Gặp trực tiếp','Thị trường/Đối thủ','Giá đối thủ','HÃNG-001',-20,'Khảo sát giá que thử SD Bioline, Abbott tại đại lý.','Hoàn thành','Đồng ý','','kd09'),
    r(10,-1,'Công ty CP Dược – TBYT Hòa Bình','Ngô Thị Mai','Phụ trách mua hàng','Điện thoại','Chăm sóc KH','Giới thiệu SP','HBI-CS-',6,'Hẹn lịch giới thiệu bộ test nhanh Wondfo.','Chưa thực hiện','','','kd05'),
    r(11,-15,'Bệnh viện Trung ương Huế','Hoàng Văn Bình','Khoa Nội tiết','Gặp trực tiếp','Đào tạo','Đào tạo SP','EXC220-001',-15,'Đào tạo sử dụng máy đo đường huyết TaiDoc cho điều dưỡng.','Hoàn thành','Đồng ý','','kd07'),
    r(12,0,'Bệnh viện Đa khoa tỉnh Thanh Hóa','Lý Thanh Sơn','Phòng VTYT','Điện thoại','Thầu','Bổ sung HS','BVTH-01',3,'Bổ sung giấy phép lưu hành cho hồ sơ dự thầu máy thở.','Chưa thực hiện','','Gấp','kd05')
  ];
  let last=null;
  const ok=data=>({ok:true,data});
  const HIDE_LOGIN='<style>#lg,#login,.login{display:none!important}</style>';
  document.write(HIDE_LOGIN);
  const NK={
    dangNhap:(ma,pin)=>{if(!String(ma||'').trim())throw new Error('Nhập email');return{token:'demo'}},
    dangXuat:()=>true,
    taiDuLieu:()=>({user:USER,dm:DM,khach:(DS?[...new Set(DS.map(c=>c.ten))]:KH_NK).map(ten=>({ten})),rows:clone(ROWS)}),
    goiYMa:(t,nhom,kh)=>{const ab=MA_KH[kh]||String(kh||'').split(/\s+/).map(w=>w[0]||'').join('').toUpperCase().slice(0,4)||'KH';
      const tienTo=nhom==='Công nợ'?'KH-'+ab:ab+'-';const cung=ROWS.filter(x=>x.nhom===nhom&&x.kh===kh).map(x=>x.ma);
      const so=ROWS.filter(x=>String(x.ma).startsWith(tienTo)).length+1;
      return{cacMa:[...new Set(ROWS.filter(x=>x.nhom===nhom).map(x=>x.ma))],cungKhach:[...new Set(cung)].reverse(),tienTo,moi:nhom==='Công nợ'?tienTo:tienTo+pad(so)}},
    luu:(t,d)=>{const o=Object.assign({},d);if(!o.stt)o.stt=Math.max(0,...ROWS.map(x=>x.stt))+1;
      if(/-$/.test(o.ma||''))o.ma+=String(ROWS.filter(x=>String(x.ma).startsWith(o.ma)).length+1).padStart(3,'0');
      o.maNv=USER.ma;o.nv=USER.ten;const i=ROWS.findIndex(x=>x.stt===o.stt);if(i>=0)ROWS[i]=o;else ROWS.push(o);return clone(o)},
    capNhatTrangThai:(t,stt,tt,kq)=>{const o=ROWS.find(x=>x.stt===stt);o.tt=tt;o.kq=kq;return clone(o)},
    xoa:(t,stt)=>{const o=ROWS.find(x=>x.stt===stt);ROWS=ROWS.filter(x=>x.stt!==stt);last=o;return clone(o)},
    khoiPhuc:(t,o)=>{ROWS.push(o);return true}
  };

  /* ================= QUẢN LÝ KHÁCH HÀNG ================= */
  const KHACH_MAU=[
    {ten:'Công ty TNHH TBYT Minh Phát',ma:'MPH',nv:['Nguyễn Văn An']},
    {ten:'Công ty CP Dược – TBYT Hòa Bình',ma:'HBI',nv:['Nguyễn Văn An']},
    {ten:'Công ty TNHH Thương mại Y tế Sao Việt',ma:'SVI',nv:['Trần Thị Lan']},
    {ten:'Công ty CP Thiết bị Y tế Bắc Trung Bộ',ma:'BTB',nv:['Phạm Minh Hải','Nguyễn Văn An']},
    {ten:'Nhà thuốc Tâm An',ma:'',nv:['Trần Thị Lan']},
    {ten:'Phòng khám Đa khoa Hà Thành',ma:'',nv:['Nguyễn Văn An']},
    {ten:'Công ty TNHH Dược phẩm Ánh Dương',ma:'',nv:['Phạm Minh Hải']}
  ];
  // khách thật: gộp tên trùng, giữ thứ tự trong sheet; chưa có dữ liệu chi tiết (địa chỉ, đầu mối…) – nhân viên cập nhật dần
  const KHACH=DS?(()=>{const m=new Map();DS.forEach(c=>{const k=m.get(c.ten);if(k){if(c.nv&&!k.nv.includes(c.nv))k.nv.push(c.nv)}else m.set(c.ten,{ten:c.ten,ma:'',nv:c.nv?[c.nv]:[]})});return [...m.values()]})():KHACH_MAU;
  // doanh số thật (Google Sheet "BÁN HÀNG", ban-hang.js): ưu tiên bản mới nhất ở trang ADC eWork
  const BH=(()=>{try{if(window.parent!==window&&window.parent.BH_DATA)return {d:window.parent.BH_DATA,ban:window.parent.BH_BAN,kn:window.parent.bhKhNv,ch:window.parent.bhChuan}}catch(e){}
    return window.BH_DATA?{d:window.BH_DATA,ban:window.BH_BAN,kn:window.bhKhNv,ch:window.bhChuan}:null})();
  // khách có doanh số nhưng chưa có trong danh sách khách hàng – nhân viên: thêm vào, NV phụ trách = NV bán nhiều nhất
  if(BH&&DS){const co=new Set(KHACH.map(k=>BH.ch(k.ten)));BH.kn(BH.d).forEach(c=>{if(!co.has(BH.ch(c.ten))&&!/BẢO HÀNH/.test(c.ten)){KHACH.push({ten:c.ten,ma:'',nv:c.nv?[c.nv]:[]});co.add(BH.ch(c.ten))}})}
  const DS_NV=DS?[...new Set(DS.map(c=>c.nv).filter(Boolean))]:null;
  let seq=100;const id=()=>'r'+(++seq);
  const rec=(loai,khach,d,ls)=>({id:id(),loai,khach,d,ls:ls||[]});
  let REC=[
    rec('kh','Công ty TNHH TBYT Minh Phát',{diaChi:'45 Nguyễn Văn Cừ, Long Biên, Hà Nội',phanLoai:'A',kenh:'ETC+OTC',dauMoi:'Vũ Đức Long – Giám đốc',dt:'0912 345 678',nhom:'cu'},
      [{t:ngay(-60)+' 09:12',ai:'Nguyễn Văn An',ct:'Phân loại: “B” → “A”'}]),
    rec('kh','Công ty CP Dược – TBYT Hòa Bình',{diaChi:'12 Cù Chính Lan, TP Hòa Bình',phanLoai:'B',kenh:'OTC',dauMoi:'Ngô Thị Mai – Mua hàng',dt:'0983 222 111',nhom:'cu'}),
    rec('kh','Công ty TNHH Thương mại Y tế Sao Việt',{diaChi:'88 Lê Lợi, TP Vinh, Nghệ An',phanLoai:'A',kenh:'ETC',dauMoi:'Đặng Văn Hùng – PGĐ',dt:'0904 556 778',nhom:'cu'}),
    rec('kh','Công ty CP Thiết bị Y tế Bắc Trung Bộ',{diaChi:'21 Hùng Vương, TP Huế',phanLoai:'B',kenh:'ETC',dauMoi:'Trương Thị Nga – KD',dt:'0935 888 999',nhom:'moi'}),
    rec('kh','Nhà thuốc Tâm An',{diaChi:'5 Trần Phú, Hà Đông, Hà Nội',phanLoai:'C',kenh:'OTC',dauMoi:'Lê Thu Trang – Chủ nhà thuốc',dt:'0977 101 202',nhom:'moi'}),
    rec('kh','Phòng khám Đa khoa Hà Thành',{diaChi:'102 Giải Phóng, Hà Nội',phanLoai:'B',kenh:'ETC',dauMoi:'BS Nguyễn Hữu Phúc – Giám đốc',dt:'0243 868 6868',nhom:'tn',nguon:'Được giới thiệu',dienGiai:'Khách Minh Phát giới thiệu, đang dùng que thử Abbott.'}),
    rec('kh','Công ty TNHH Dược phẩm Ánh Dương',{diaChi:'9 Phan Chu Trinh, TP Thanh Hóa',phanLoai:'C',kenh:'OTC',dauMoi:'Hồ Văn Toàn – Giám đốc',dt:'0916 777 333',nhom:'tn',nguon:'Tự tìm kiếm',dienGiai:'Tìm qua danh sách nhà thầu trúng thầu tỉnh Thanh Hóa.'}),
    rec('db','Công ty TNHH TBYT Minh Phát',{ten:'Bệnh viện Đa khoa Đức Giang',tinh:'Hà Nội',kenh:'ETC'}),
    rec('db','Công ty TNHH TBYT Minh Phát',{ten:'Nhà thuốc Long Châu – Long Biên',tinh:'Hà Nội',kenh:'OTC'}),
    rec('db','Công ty CP Dược – TBYT Hòa Bình',{ten:'Trung tâm Y tế huyện Lương Sơn',tinh:'Hòa Bình',kenh:'ETC'}),
    rec('db','Công ty TNHH Thương mại Y tế Sao Việt',{ten:'Bệnh viện Đa khoa tỉnh Nghệ An',tinh:'Nghệ An',kenh:'ETC'}),
    rec('hh','Công ty TNHH TBYT Minh Phát',{th:'SD Bioline',sp:'Que thử đường huyết SD Codefree',sl:1200,ds:156000000}),
    rec('hh','Công ty TNHH TBYT Minh Phát',{th:'Abbott',sp:'Test nhanh HIV Determine',sl:300,ds:54000000}),
    rec('hh','Công ty TNHH Thương mại Y tế Sao Việt',{th:'Acon',sp:'Que thử nước tiểu 10 thông số',sl:800,ds:48000000}),
    rec('mt','Công ty TNHH TBYT Minh Phát',{th:'InTec',ma:'IT-HBA1C',sp:'Test HbA1c InTec',tu:thang(0).slice(0,4)+'-01',den:thang(0).slice(0,4)+'-12',sl:2400}),
    rec('mt','Công ty TNHH TBYT Minh Phát',{th:'TaiDoc',ma:'TD-4277',sp:'Máy đo đường huyết TaiDoc TD-4277',tu:thang(0).slice(0,4)+'-01',den:thang(0).slice(0,4)+'-12',sl:600}),
    rec('mt','Công ty TNHH Thương mại Y tế Sao Việt',{th:'Wondfo',ma:'WF-CRP',sp:'Test nhanh CRP Wondfo',tu:thang(0).slice(0,4)+'-01',den:thang(0).slice(0,4)+'-12',sl:1800}),
    rec('dx','Công ty TNHH TBYT Minh Phát',{ngay:ngay(-8),nd:'Đề nghị hỗ trợ giá que thử HbA1c cho gói thầu BV Đức Giang (đối thủ SD giảm 8%).',cap:'2',tt:'Đang xử lý'}),
    rec('dx','Công ty TNHH Thương mại Y tế Sao Việt',{ngay:ngay(-3),nd:'Xin bổ sung tài liệu kỹ thuật bản tiếng Việt cho Wondfo CRP.',cap:'1',tt:'Chờ xử lý'}),
    rec('dx','Công ty CP Dược – TBYT Hòa Bình',{ngay:ngay(-30),nd:'Giao hàng trễ 5 ngày đợt tháng trước.',cap:'3',tt:'Đã xử lý'}),
    rec('gd','Phòng khám Đa khoa Hà Thành',{ngay:ngay(-21),gd:'Tiếp xúc',nd:'Gặp BS Phúc, giới thiệu công ty và danh mục test nhanh.'}),
    rec('gd','Phòng khám Đa khoa Hà Thành',{ngay:ngay(-7),gd:'Lựa chọn nhóm sản phẩm mục tiêu',nd:'Chọn nhóm que thử đường huyết + HbA1c.'}),
    rec('gd','Công ty TNHH Dược phẩm Ánh Dương',{ngay:ngay(-10),gd:'Tiếp xúc',nd:'Gọi điện giới thiệu, hẹn gặp tại Thanh Hóa.'})
  ];
  // doanh số bán hàng theo mã, theo tháng (2 năm gần nhất)
  const SP={'IT-HBA1C':['InTec','Test HbA1c InTec',95000],'TD-4277':['TaiDoc','Máy đo đường huyết TaiDoc TD-4277',650000],
    'CTK-HIV':['CTK','Test nhanh HIV CTK',42000],'WF-CRP':['Wondfo','Test nhanh CRP Wondfo',38000]};
  const BAN_MA={'Công ty TNHH TBYT Minh Phát':['IT-HBA1C','TD-4277','CTK-HIV'],'Công ty CP Dược – TBYT Hòa Bình':['TD-4277','WF-CRP'],
    'Công ty TNHH Thương mại Y tế Sao Việt':['WF-CRP','IT-HBA1C'],'Công ty CP Thiết bị Y tế Bắc Trung Bộ':['CTK-HIV'],'Nhà thuốc Tâm An':['TD-4277']};
  const BAN={};let h=7;const BH_THAT=!!BH;if(BH)KHACH.forEach(k=>{const b=BH.ban[BH.ch(k.ten)];if(b)BAN[k.ten]=b});
  const rnd=()=>(h=(h*9301+49297)%233280)/233280;
  if(!BH_THAT)Object.entries(BAN_MA).forEach(([kh,mas])=>{BAN[kh]={};mas.forEach(ma=>{const [th,sp,gia]=SP[ma],m={},base=ma==='TD-4277'?40:180;
    for(let k=-23;k<=0;k++){const sl=Math.round(base*(0.5+rnd()));m[thang(k)]=[sl,sl*gia]}BAN[kh][ma]={th,sp,m}})});
  const NKKH=[
    {kh:'Công ty TNHH TBYT Minh Phát',ngay:ngay(-2),loai:'Gặp trực tiếp',lh:'Vũ Đức Long',nd:'Chốt đơn tháng: 300 test HbA1c, 40 máy TaiDoc.',nguoi:'Nguyễn Văn An'},
    {kh:'Công ty TNHH TBYT Minh Phát',ngay:ngay(-11),loai:'Điện thoại',lh:'Vũ Đức Long',nd:'Trao đổi giá thầu BV Đức Giang.',nguoi:'Nguyễn Văn An'},
    {kh:'Công ty CP Dược – TBYT Hòa Bình',ngay:ngay(-5),loai:'Zalo',lh:'Ngô Thị Mai',nd:'Gửi catalogue Wondfo CRP.',nguoi:'Nguyễn Văn An'},
    {kh:'Công ty TNHH Thương mại Y tế Sao Việt',ngay:ngay(-4),loai:'Gặp trực tiếp',lh:'Đặng Văn Hùng',nd:'Kế hoạch thầu BV Nghệ An quý I.',nguoi:'Trần Thị Lan'},
    {kh:'Phòng khám Đa khoa Hà Thành',ngay:ngay(-7),loai:'Gặp trực tiếp',lh:'BS Nguyễn Hữu Phúc',nd:'Khảo sát nhu cầu test nhanh của phòng khám.',nguoi:'Nguyễn Văn An'}
  ];
  const stamp=()=>{const d=new Date();return iso(d)+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
  const KHAPI={
    khTai:()=>({homNay,user:{ten:USER.ten,ql:true},nv:DS_NV||Object.values(NV),khach:clone(KHACH),ban:BAN,rec:clone(REC),nk:clone(NKKH)}),
    khLuu:(t,loai,khach,nv,rid,ghi)=>{let o=rid&&REC.find(x=>x.id===rid);
      if(o){Object.assign(o.d,nv);if(ghi)o.ls.push({t:stamp(),ai:USER.ten,ct:ghi})}
      else{if(loai==='kh'&&!KHACH.some(k=>k.ten===khach))KHACH.push({ten:khach,ma:'',nv:[nv.nv||USER.ten]});
        o=rec(loai,khach,Object.assign({nhom:loai==='kh'?'cu':undefined},nv));REC.push(o)}
      return clone(o)},
    dangXuat:()=>true
  };

  /* ================= kết quả trúng thầu (thay data/trung_thau.json) ================= */
  const COT=['nha_thau','cdt','tinh','hang_chuan','hang','nhan','sl','don_gia','ngay'];
  const TTJ={nam:thang(0).slice(0,4),cap_nhat:homNay,cot:COT,rows:[
    ['Công ty TNHH TBYT Minh Phát','Bệnh viện Đa khoa Hà Đông','Hà Nội','INTEC','InTec','Test HbA1c',2000,98000,ngay(-40)],
    ['Công ty TNHH TBYT Minh Phát','Bệnh viện Đa khoa Hà Đông','Hà Nội','SD BIOLINE','SD','Que thử đường huyết',5000,4200,ngay(-40)],
    ['Công ty TNHH TBYT Minh Phát','Trung tâm Y tế huyện Gia Lâm','Hà Nội','ABBOTT','Abbott','Test HIV',800,52000,ngay(-75)],
    ['LIÊN DANH CÔNG TY TNHH TBYT MINH PHÁT VÀ CÔNG TY TNHH THƯƠNG MẠI Y TẾ SAO VIỆT','Bệnh viện Đa khoa tỉnh Hà Tĩnh','Hà Tĩnh','WONDFO','Wondfo','Test CRP',1500,40000,ngay(-20)],
    ['Công ty TNHH Thương mại Y tế Sao Việt','Bệnh viện Đa khoa Thành phố Vinh','Nghệ An','CTK','Beijing Genesee','Test HIV',600,45000,ngay(-50)],
    ['Công ty CP Thiết bị Y tế Bắc Trung Bộ','Bệnh viện Trung ương Huế','Thừa Thiên Huế','TAIDOC','TaiDoc','Que thử đường huyết',8000,5200,ngay(-15)]
  ]};

  const ofetch=window.fetch?window.fetch.bind(window):null;
  const resp=o=>Promise.resolve(new Response(JSON.stringify(o),{headers:{'Content-Type':'application/json'}}));
  window.fetch=function(u,opt){
    const url=String(u&&u.url||u);
    if(/script\.google\.com/.test(url)){
      let b={};try{b=JSON.parse(opt&&opt.body||'{}')}catch(e){}
      const f=NK[b.fn]&&b.fn!=='dangXuat'?NK[b.fn]:KHAPI[b.fn]||NK[b.fn];
      return new Promise(res=>setTimeout(res,180)).then(()=>{
        if(!f)return resp({ok:false,error:'Bản demo chưa hỗ trợ: '+b.fn});
        try{return resp(ok(f(...(b.args||[]))))}catch(e){return resp({ok:false,error:e.message})}});
    }
    // kết quả trúng thầu thật năm hiện hành: tt-nam.json đi kèm app (lam_viec_tt.py tạo từ data/trung_thau.json + duong_huyet.json,
    // đã gộp cả đường huyết); không có thì thử link gốc, cuối cùng mới dùng dữ liệu mẫu
    if(/trung_thau\.json$/.test(url)){const goc=ofetch?ofetch(new URL('tt-nam.json',location.href).href).then(r=>{if(!r.ok)throw 0;return r}):Promise.reject();
      return goc.catch(()=>ofetch(u,opt).then(r=>{if(!r.ok)throw 0;return r})).catch(()=>resp(TTJ))}
    if(/duong_huyet\.json$/.test(url))return resp({cot:COT,rows:[]});
    return ofetch?ofetch(u,opt):Promise.reject(new Error('offline'));
  };
})();
