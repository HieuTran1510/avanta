/* ADC eWork chạy trên máy chủ AVANTA (VPS) – lớp nối, nạp ngay sau tai-khoan.js.
   1. Đăng nhập chung: máy chủ chèn window.EWORK_SSO = người đang đăng nhập AVANTA → bỏ màn đăng nhập riêng của eWork.
   2. Thay window.claude (chỉ có trong claude.ai):
      - 'mcp'    : đọc Google Sheet / tải file Drive (link chia sẻ "Bất kỳ ai có đường liên kết") qua /api/ework/drive
      - 'sample' : AI đọc chữ / ảnh qua /api/ework/ai (Gemini của công ty)
      - còn lại (tải file…) : báo "không có" để app dùng cách dự phòng sẵn có của trình duyệt. */
(function(){
  'use strict';
  var SSO=window.EWORK_SSO;
  if(SSO&&typeof TK!=='undefined'){
    var t=TK.find(function(x){return String(x.email).toLowerCase()===String(SSO.email||'').toLowerCase()});
    if(!t){t={id:900000+(+SSO.so||0),sdt:'',phong:SSO.phong||'',chuc:'',tt:'Hoạt động',last:0,tao:T0};TK.push(t)}
    Object.assign(t,{ten:SSO.ten,email:SSO.email||t.email||'',vt:SSO.vt,mk:'sso',tt:'Hoạt động'});
    // Chạy thật: không để tài khoản demo tạo vai trò hoặc giả danh người khác.
    TK.splice(0,TK.length,t);
    CUR=t;
    try{localStorage.setItem('ew-dn',t.id);localStorage.setItem('ew-cur',t.id)}catch(e){}
    // đăng xuất = đăng xuất AVANTA
    window.dangXuat=function(){location.href='/api/auth?action=dang-xuat'};
    function injectCustomerSSO(frame){
      try{frame.contentWindow.EWORK_SSO_PAGE=true;frame.contentWindow.EWORK_SSO=SSO;}catch(e){}
    }
    document.querySelectorAll('iframe.appf').forEach(injectCustomerSSO);
    document.addEventListener('load',function(e){if(e.target.matches&&e.target.matches('iframe.appf'))injectCustomerSSO(e.target)},true);
    window.eworkInjectFrame=injectCustomerSSO;
  }

  function loi(msg,code){var e=new Error(msg);e.code=code||'khong_ho_tro';return e}
  async function goi(url,opt){
    var r=await fetch(url,Object.assign({credentials:'same-origin'},opt||{}));
    var j=null;try{j=await r.json()}catch(e){}
    if(r.status===401||r.status===403)throw loi((j&&j.loi)||'Phiên đăng nhập đã hết – tải lại trang.','not_granted');
    if(!r.ok)throw loi((j&&(j.loi||j.error))||('Máy chủ trả lỗi '+r.status),r.status===429?'rate_limited':'loi_may_chu');
    return j;
  }

  var mcp={callTool:async function(server,tool,args){
    args=args||{};
    if(server==='Google Drive'&&tool==='get_file_metadata')return {};
    if(server==='Google Drive'&&tool==='download_file_content'){
      var mime=args.exportMimeType||'';
      var kieu=mime==='text/csv'?'csv':/wordprocessingml/.test(mime)?'docx':'file';
      return await goi('/api/ework/drive?id='+encodeURIComponent(args.fileId||'')+'&kieu='+kieu);
    }
    throw loi('Chức năng "'+tool+'" cần tài khoản dịch vụ Google trên máy chủ – liên hệ IT để bật.');
  }};

  function sangDataUrl(x){
    if(typeof x==='string')return Promise.resolve(x);
    return new Promise(function(ok,hong){var f=new FileReader();f.onload=function(){ok(f.result)};f.onerror=hong;f.readAsDataURL(x)});
  }
  var sample={
    limits:async function(){return {images:true}},
    json:async function(prompt,opt){
      var imgs=await Promise.all(((opt&&opt.images)||[]).slice(0,4).map(sangDataUrl));
      var j=await goi('/api/ework/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:String(prompt||''),images:imgs})});
      return j&&j.ket_qua;
    }
  };

  /* Quản trị hệ thống trong eWork nối dữ liệu thật AVANTA (chỉ khi có SSO).
     Thay trang Tài khoản / Vai trò & phân quyền / Phòng ban bản demo bằng bản thật
     gọi /api/auth: ds (danh sách), sua (sửa/khóa/duyệt/cấp quyền eWork), dang-ky (tạo),
     dat-mat-khau (đặt mật khẩu), xoa (xóa). Máy chủ vẫn kiểm tra quyền Admin. */
  var ewUsers=null;
  function ewEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function ewToast(m){if(typeof toast==='function')toast(m);else if(window.console)console.warn(m);}
  function ewLog(hd,dt){if(typeof ghiNK==='function'){try{ghiNK(hd,dt);}catch(e){}}}
  function ewVt(v){return {admin:'Admin',quan_ly:'Trưởng phòng',nhan_vien:'Nhân viên'}[v]||v||'';}
  function ewTt(t){return {hoat_dong:'Hoạt động',cho_duyet:'Chờ duyệt',khoa:'Khóa'}[t]||t||'';}
  function ewKq(u){var k=u&&u.kq_nv;if(Array.isArray(k))return k.join(', ');return String(k||'');}
  function ewLaSelf(u){return !!SSO&&String(u.email||'').toLowerCase()===String(SSO.email||'').toLowerCase();}
  function ewTim(id){return (ewUsers||[]).find(function(x){return String(x.id)===String(id);});}
  async function ewNapDs(){var d=await goi('/api/auth?action=ds');ewUsers=d.ds||[];return ewUsers;}
  function ewRows(q){
    q=String(q||'').toLowerCase();
    var ds=(ewUsers||[]).filter(function(u){return !q||(u.ten+' '+u.email+' '+ewKq(u)+' '+(u.cv_nv||'')).toLowerCase().indexOf(q)>=0;});
    return ds.map(function(u){
      var self=ewLaSelf(u),id=ewEsc(u.id);
      var acts='<button class="btn" onclick="__ewTkSua(\''+id+'\')">Sửa</button>';
      if(!self){
        if(u.trang_thai==='cho_duyet')acts+=' <button class="btn pri" onclick="__ewTkTrangThai(\''+id+'\',\'hoat_dong\')">Duyệt</button>';
        if(u.trang_thai==='hoat_dong')acts+=' <button class="btn" onclick="__ewTkTrangThai(\''+id+'\',\'khoa\')">Khóa</button>';
        else if(u.trang_thai==='khoa')acts+=' <button class="btn" onclick="__ewTkTrangThai(\''+id+'\',\'hoat_dong\')">Mở khóa</button>';
        acts+=' <button class="btn" onclick="__ewTkXoa(\''+id+'\')">Xóa</button>';
      }
      return '<tr><td><b>'+ewEsc(u.ten)+'</b>'+(self?' <span class="badge b-pri">Bạn</span>':'')+'<br><small>'+ewEsc(u.email)+'</small></td>'
        +'<td>'+ewEsc(u.sdt||'')+'</td><td>'+ewEsc(ewVt(u.vai_tro))+'</td>'
        +'<td>'+ewEsc(ewKq(u)||u.cv_nv||'')+'</td><td>'+ewEsc(ewTt(u.trang_thai))+'</td>'
        +'<td style="white-space:nowrap">'+acts+'</td></tr>';
    }).join('')||'<tr><td colspan="6" style="text-align:center;color:#6b7280">Không có tài khoản phù hợp</td></tr>';
  }
  function ewKhungDs(q){
    var dem=function(v){return (ewUsers||[]).filter(function(u){return u.vai_tro===v;}).length;};
    var cho=(ewUsers||[]).filter(function(u){return u.trang_thai==='cho_duyet';}).length;
    return '<div class="kpis">'
      +'<div class="kpi" style="border-left-color:#dc2626"><div>Admin</div><div>'+dem('admin')+'</div></div>'
      +'<div class="kpi" style="border-left-color:#d97706"><div>Trưởng phòng</div><div>'+dem('quan_ly')+'</div></div>'
      +'<div class="kpi" style="border-left-color:#2563eb"><div>Nhân viên</div><div>'+dem('nhan_vien')+'</div></div>'
      +'<div class="kpi" style="border-left-color:#16a34a"><div>Chờ duyệt</div><div>'+cho+'</div></div></div>'
      +'<div class="toolbar"><label class="inp" style="min-width:min(360px,100%)"><input placeholder="Tìm tên, email, tên NV bán hàng…" value="'+ewEsc(q||'')+'" oninput="__ewTkLoc(this.value)"></label></div>'
      +'<div class="tbl-wrap"><table><thead><tr><th>Tài khoản</th><th>SĐT</th><th>Vai trò</th><th>Tên NV bán hàng</th><th>Trạng thái</th><th></th></tr></thead><tbody id="ewTkRows">'+ewRows(q)+'</tbody></table></div>';
  }
  async function ewTaiDsLoad(){
    var box=document.getElementById('ewTkBody');if(!box)return;
    try{await ewNapDs();box.innerHTML=ewKhungDs(window.__ewTkQ||'');}
    catch(e){
      box.innerHTML='<div class="card" style="padding:20px">Chỉ Admin AVANTA mới quản lý tài khoản thật tại trang này.<br><span style="color:#6b7280">'+ewEsc(e.message||'')+'</span></div>';
      var b=document.querySelector('[onclick="__ewTkThem()"]');if(b)b.style.display='none';
    }
  }
  window.__ewTkLoc=function(q){window.__ewTkQ=q;var tb=document.getElementById('ewTkRows');if(tb)tb.innerHTML=ewRows(q);};
  function ewMoForm(u){
    var self=u?ewLaSelf(u):false;
    var dT=document.getElementById('dTitle'),dB=document.getElementById('dBody'),dS=document.getElementById('dSave');
    if(!dT||!dB||!dS||typeof openDrawer!=='function')return;
    var val=function(id){var e=document.getElementById(id);return e?String(e.value||'').trim():'';};
    var fld=function(label,inner){return '<div class="fld"><label>'+label+'</label>'+inner+'</div>';};
    var inp=function(id,v,ty,ph){return '<input id="'+id+'" type="'+(ty||'text')+'" value="'+ewEsc(v||'')+'" placeholder="'+ewEsc(ph||'')+'">';};
    var sel=function(id,opts,cur,dis){return '<select id="'+id+'"'+(dis?' disabled':'')+'>'+opts.map(function(o){return '<option value="'+o[0]+'"'+(o[0]===cur?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select>';};
    var ewCards='<div class="vtpick">'+[['admin','Admin','#dc2626','Quản trị hệ thống: tạo / khóa tài khoản, phân quyền. Toàn quyền dữ liệu.'],['quan_ly','Trưởng phòng','#d97706','Xem và xử lý dữ liệu của phòng mình; giao việc, duyệt cấp phòng.'],['nhan_vien','Nhân viên','#2563eb','Làm việc trên dữ liệu của mình: khách hàng phụ trách, báo giá, hợp đồng, nhật ký; gửi duyệt lên Trưởng phòng.']].map(function(r){var cur=u?u.vai_tro:'nhan_vien';return '<label class="vtc"><input type="radio" name="ewf_vt_r" value="'+r[0]+'"'+(r[0]===cur?' checked':'')+(self?' disabled':'')+'><span><b style="color:'+r[2]+'">'+r[1]+'</b><br><small>'+r[3]+'</small></span></label>';}).join('')+'</div>'+(self?'<small>Không tự đổi vai trò của chính mình.</small>':'');
    dT.textContent=u?'Sửa tài khoản':'Tạo tài khoản';
    dB.innerHTML=fld('Họ và tên *',inp('ewf_ten',u&&u.ten))
      +fld('Email *',inp('ewf_email',u&&u.email,'email'))
      +fld('Số điện thoại',inp('ewf_sdt',u&&u.sdt,'tel'))
      +fld('Vai trò *',ewCards)
      +fld('Trạng thái',sel('ewf_tt',[['hoat_dong','Hoạt động'],['cho_duyet','Chờ duyệt'],['khoa','Khóa']],u?u.trang_thai:'hoat_dong',false))
      +fld('Tên nhân viên bán hàng',inp('ewf_kq',u?ewKq(u):'','text','Chọn hoặc gõ tên giống hệt trong sheet bán hàng, VD: Kim Anh'))
      +fld(u?'Mật khẩu mới (để trống nếu giữ nguyên)':'Mật khẩu (tối thiểu 8 ký tự) *',inp('ewf_pw','','password'));
    var ewfKq=document.getElementById('ewf_kq');
    if(ewfKq){
      ewfKq.setAttribute('list','ewKqList');
      var ewDl=document.createElement('datalist');ewDl.id='ewKqList';dB.appendChild(ewDl);
      goi('/api/auth?action=khach-nv').then(function(d){
        var names={};
        ((d&&d.ds)||[]).forEach(function(k){String((k&&k.nv)||'').split(/[,;\/]+/).forEach(function(n){n=n.trim();if(n)names[n]=1;});});
        Object.keys(names).sort(function(a,b){return a.localeCompare(b,'vi');}).forEach(function(n){var o=document.createElement('option');o.value=n;ewDl.appendChild(o);});
      }).catch(function(){});
    }
    dS.onclick=async function(){
      dS.disabled=true;
      try{
        var ten=val('ewf_ten'),email=val('ewf_email'),pw=val('ewf_pw');
        if(!ten||email.indexOf('@')<0)throw new Error('Cần họ tên và email hợp lệ.');
        if(pw&&pw.length<8)throw new Error('Mật khẩu tối thiểu 8 ký tự.');
        if(!u&&!pw)throw new Error('Mật khẩu tối thiểu 8 ký tự.');
        var vt=(u&&self)?u.vai_tro:((document.querySelector('input[name="ewf_vt_r"]:checked')||{}).value||(u?u.vai_tro:'nhan_vien')),tt=val('ewf_tt');
        var body={ten:ten,email:email,sdt:val('ewf_sdt'),vai_tro:vt,trang_thai:tt,kq_nv:val('ewf_kq')};
        var id;
        if(u){
          id=u.id;
          await goi('/api/auth?action=sua',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({id:id},body))});
        }else{
          await goi('/api/auth?action=dang-ky',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ten:ten,email:email,sdt:body.sdt,mat_khau:pw,ngon_ngu:'vi',vai_tro:'nhan_vien',tabs:[]})});
          var ds2=await ewNapDs(),found=null;
          for(var i=0;i<ds2.length;i++){if(String(ds2[i].email||'').toLowerCase()===email.toLowerCase())found=ds2[i];}
          if(!found)throw new Error('Đã tạo nhưng chưa tìm thấy tài khoản trong danh sách.');
          id=found.id;
          await goi('/api/auth?action=sua',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({id:id},body))});
        }
        if(pw)await goi('/api/auth?action=dat-mat-khau',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,mat_khau:pw})});
        if(typeof closeDrawer==='function')closeDrawer();
        ewLog(u?'Sửa tài khoản':'Tạo tài khoản',ten+' <'+email+'>');
        ewToast('Đã lưu tài khoản');
        ewTaiDsLoad();
      }catch(e){ewToast(e.message||'Lưu tài khoản thất bại');}
      finally{dS.disabled=false;}
    };
    openDrawer();
  }
  window.__ewTkThem=function(){ewMoForm(null);};
  window.__ewTkSua=function(id){var u=ewTim(id);if(u)ewMoForm(u);};
  window.__ewTkTrangThai=async function(id,tt){
    try{
      await goi('/api/auth?action=sua',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id,trang_thai:tt})});
      var u=ewTim(id);ewLog(tt==='khoa'?'Khóa tài khoản':'Mở khóa / duyệt tài khoản',u?u.ten||u.email:String(id));
      ewToast('Đã cập nhật trạng thái');ewTaiDsLoad();
    }catch(e){ewToast(e.message||'Không cập nhật được');}
  };
  window.__ewTkXoa=async function(id){
    var u=ewTim(id);
    if(!confirm('Xóa tài khoản '+(u?(u.ten||u.email):'')+'? Hành động này không hoàn tác được.'))return;
    try{
      await goi('/api/auth?action=xoa',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:id})});
      ewLog('Xóa tài khoản',u?u.ten||u.email:String(id));
      ewToast('Đã xóa tài khoản');ewTaiDsLoad();
    }catch(e){ewToast(e.message||'Không xóa được');}
  };
  function ewThongBaoLoi(box,e){
    box.innerHTML='<div class="card" style="padding:20px">Chỉ Admin AVANTA mới xem được trang này.<br><span style="color:#6b7280">'+ewEsc(e&&e.message||'')+'</span></div>';
  }
  async function ewPhanQuyenLoad(){
    var box=document.getElementById('ewPQBody');if(!box)return;
    try{
      var ds=await ewNapDs();
      var card=function(vt,ten,mo,mau){var n=ds.filter(function(u){return u.vai_tro===vt;}).length;
        return '<div class="card" style="border-top:3px solid '+mau+'"><div style="display:flex;gap:10px;align-items:center"><b style="color:'+mau+'">'+ten+'</b><span style="margin-left:auto">'+n+' người</span></div><p style="color:#6b7280;font-size:12.5px;line-height:1.5">'+mo+'</p></div>';};
      var rows=ds.map(function(u){return '<tr><td><b>'+ewEsc(u.ten)+'</b><br><small>'+ewEsc(u.email)+'</small></td><td>'+ewEsc(ewVt(u.vai_tro))+'</td><td>'+ewEsc(ewTt(u.trang_thai))+'</td></tr>';}).join('');
      box.innerHTML='<div class="vtgrid">'
        +card('admin','Admin','Toàn quyền hệ thống, gồm quản lý tài khoản.','#dc2626')
        +card('quan_ly','Trưởng phòng','Quản lý phòng kinh doanh; trong eWork đóng vai trò Trưởng phòng.','#d97706')
        +card('nhan_vien','Nhân viên','Làm việc trên dữ liệu của mình; lọc khách của tôi theo Tên nhân viên bán hàng ở tab Tài khoản.','#2563eb')
        +'</div><div class="card" style="margin-top:14px"><h3 style="margin-bottom:8px">Tài khoản theo vai trò</h3>'
        +'<p style="color:#6b7280;font-size:12.5px;line-height:1.6;margin:0 0 10px">Mọi tài khoản AVANTA đã đăng nhập đều vào được eWork. Phạm vi dữ liệu trong eWork tính theo vai trò: Admin toàn quyền, Trưởng phòng xem cả phòng, Nhân viên chỉ thấy khách của mình theo Tên nhân viên bán hàng ở tab Tài khoản. Ma trận phân quyền bản demo trước đây không còn áp dụng.</p>'
        +'<div class="tbl-wrap"><table><thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Trạng thái</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
    }catch(e){ewThongBaoLoi(box,e);}
  }
  async function ewPhongLoad(){
    var box=document.getElementById('ewPhongBody');if(!box)return;
    try{
      var ds=await ewNapDs();
      var nhom=function(vt,ten){var list=ds.filter(function(u){return u.vai_tro===vt;});
        return '<div class="card"><div style="display:flex;gap:10px;align-items:center"><b>'+ten+'</b><span class="badge b-pri">'+list.length+' người</span></div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">'
        +(list.map(function(u){return '<span class="badge" title="'+ewEsc(u.email)+'">'+ewEsc(u.ten)+(ewKq(u)?' · '+ewEsc(ewKq(u)):'')+'</span>';}).join('')||'<span style="color:#6b7280">Chưa có ai</span>')+'</div></div>';};
      box.innerHTML='<p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0 0 14px">AVANTA không có khái niệm phòng ban riêng: phân nhóm theo vai trò hệ thống. Tên nhân viên bán hàng sửa ở tab Tài khoản dùng để lọc khách của tôi trong eWork.</p><div class="vtgrid">'
        +nhom('admin','Admin')+nhom('quan_ly','Trưởng phòng')+nhom('nhan_vien','Nhân viên')+'</div>';
    }catch(e){ewThongBaoLoi(box,e);}
  }
  if(SSO){
    window.pgCongTac=function(){var host=document.createElement('div');host.id='ewCtHost';host.style.cssText='padding:20px 30px 32px;min-height:calc(100vh - 110px);background:#eef0f4;color:#1f2433;font:13px Inter,system-ui,-apple-system,"Segoe UI",sans-serif';host.innerHTML='<div style="display:flex;gap:10px;align-items:center;margin-bottom:14px"><h1 style="font-size:20px;margin:0">Tờ trình công tác</h1><span id="ewCtCount" style="color:#737b8d">Mẫu FOM318 · đang tải</span><span style="flex:1"></span><button id="ewCtNew" style="border:0;border-radius:7px;padding:9px 13px;background:#3d4fe0;color:white;font-weight:600;cursor:pointer">＋ Lập tờ trình</button></div><div id="ewCtKpis" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:12px"></div><label style="display:flex;max-width:650px;align-items:center;gap:8px;background:white;border:1px solid #e0e3eb;border-radius:7px;padding:10px 12px;margin-bottom:12px">⌕ <input id="ewCtSearch" placeholder="Tìm số tờ trình, địa điểm, người tham gia, mục đích…" style="border:0;outline:0;flex:1"></label><div id="ewCtFilters" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px"></div><div style="background:white;border:1px solid #e5e7ee;border-radius:10px;overflow:auto"><table style="width:100%;border-collapse:collapse;min-width:900px"><thead><tr style="background:#f5f6fa;text-align:left"><th style="padding:11px">Số tờ trình</th><th>Thời gian</th><th style="text-align:right">Số ngày</th><th>Địa điểm</th><th>Người phụ trách</th><th>Thành phần</th><th style="text-align:right">Kinh phí dự kiến (đ)</th><th>Trạng thái</th></tr></thead><tbody id="ewCtRows"><tr><td colspan="8" style="padding:28px;text-align:center;color:#737b8d">Đang tải dữ liệu…</td></tr></tbody></table></div><div id="ewCtDetail" style="display:none"></div>';
      var data=null,filter=0,query='',detailId=null;function esc(s){return ewEsc(s)}function money(n){return (+n||0).toLocaleString('vi-VN')}function dmy(s){return s?s.split('-').reverse().join('/'):'—'}function days(a,b){return a&&b?Math.round((new Date(b)-new Date(a))/864e5)+1:0}function total(k){return ['ve','ks','an','tk','khac'].reduce(function(n,x){return n+(+((k||{})[x])||0)},0)}function api(fn,args){return fetch('/api/nhat-ky-sheet',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({fn:fn,args:args||[]})}).then(function(r){return r.json().then(function(j){if(!r.ok||!j.ok)throw Error(j.error||j.loi||('HTTP '+r.status));return j.data})})}function status(r){return ({'T\u1eeb ch\u1ed1i':'B\u1ecb tr\u1ea3 l\u1ea1i','Ch\u1edd TCKT duy\u1ec7t':'Ch\u1edd duy\u1ec7t','Ch\u1edd BG\u0110 ph\u00ea duy\u1ec7t':'Ch\u1edd duy\u1ec7t'})[r.trangThai]||r.trangThai}function badge(r){return status(r)==='Ch\u1edd duy\u1ec7t'?'Ch\u1edd '+(['','Tr\u01b0\u1edfng BP','TCKT','Gi\u00e1m \u0111\u1ed1c'][r.buoc]||'duy\u1ec7t'):r.trangThai||''}function visible(r){var s=status(r);return filter===0||filter===1&&s==='Nh\u00e1p'||filter===2&&s==='Ch\u1edd duy\u1ec7t'&&r.buoc===1||filter===3&&s==='Ch\u1edd duy\u1ec7t'&&r.buoc===2||filter===4&&s==='Ch\u1edd duy\u1ec7t'&&r.buoc===3||filter===5&&['\u0110\u00e3 duy\u1ec7t','\u0110\u00e3 quy\u1ebft to\u00e1n'].includes(s)||filter===6&&s==='B\u1ecb tr\u1ea3 l\u1ea1i'}function draw(){var rows=data.rows||[],today=data.homNay||new Date().toISOString().slice(0,10),month=today.slice(0,7),wait=rows.filter(function(r){return r.trangThai==='Chờ duyệt'}).length,going=rows.filter(function(r){return r.trangThai==='Đã duyệt'&&r.tu<=today&&r.den>=today}).length,approved=rows.filter(function(r){return r.trangThai==='Đã duyệt'}).reduce(function(n,r){return n+total(r.kinhPhi)},0);host.querySelector('#ewCtCount').textContent='Mẫu FOM318 · '+rows.length+' tờ trình';host.querySelector('#ewCtKpis').innerHTML=[['Tờ trình tháng này',rows.filter(function(r){return (r.tu||r.lapNgay||'').slice(0,7)===month}).length,'#3d4fe0'],['Đang chờ duyệt',wait,'#f59e0b'],['Đang đi công tác',going,'#16a34a'],['Kinh phí đã duyệt',money(approved)+' đ','#ef4444']].map(function(x){return '<div style="background:white;border:1px solid #e7e9ef;border-left:4px solid '+x[2]+';border-radius:12px;padding:14px 16px;min-height:72px"><div>'+x[0]+'</div><b style="display:block;font-size:22px;margin-top:3px">'+x[1]+'</b></div>'}).join('');var labels=['Tất cả','Nháp','Chờ Trưởng BP duyệt','Chờ TCKT duyệt','Chờ Giám đốc duyệt','Đã duyệt','Bị trả lại'];host.querySelector('#ewCtFilters').innerHTML=labels.map(function(t,i){var n=rows.filter(function(r){var f=filter;filter=i;var ok=visible(r);filter=f;return ok}).length;return '<button data-f="'+i+'" style="border:1px solid '+(filter===i?'#3d4fe0':'#e5e7ee')+';border-radius:20px;padding:7px 13px;background:'+(filter===i?'#3d4fe0':'white')+';color:'+(filter===i?'white':'#252a38')+';cursor:pointer">'+t+' <b>'+n+'</b></button>'}).join('');var out=rows.filter(visible).filter(function(r){return !query||[r.id,r.diaDiem,r.nguoiLap,r.phuTrach,r.mucDich].concat((r.thanhPhan||[]).map(function(p){return p.ten})).join(' ').toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))}).sort(function(a,b){return String(b.id).localeCompare(String(a.id))});host.querySelector('#ewCtRows').innerHTML=out.length?out.map(function(r){return '<tr style="border-top:1px solid #e8eaf0"><td style="padding:11px"><a href="#" data-id="'+esc(r.id)+'" style="color:#3d4fe0">'+esc(r.id)+'</a></td><td>'+dmy(r.tu)+' – '+dmy(r.den)+'</td><td style="text-align:right">'+days(r.tu,r.den)+'</td><td>'+esc(r.diaDiem)+'</td><td>'+esc(r.phuTrach)+'</td><td>'+((r.thanhPhan||[]).map(function(p){return esc(p.ten)}).join(', '))+'</td><td style="text-align:right">'+money(total(r.kinhPhi))+'</td><td>'+esc(badge(r))+'</td></tr>'}).join(''):'<tr><td colspan="8" style="padding:28px;text-align:center;color:#737b8d">Chưa có tờ trình phù hợp.</td></tr>'}
      function mount(){host.querySelector('#ewCtSearch').oninput=function(e){query=e.target.value;draw()};host.querySelector('#ewCtFilters').onclick=function(e){var b=e.target.closest('[data-f]');if(b){filter=+b.dataset.f;draw()}};host.querySelector('#ewCtRows').onclick=function(e){var a=e.target.closest('[data-id]');if(a){e.preventDefault();detailId=a.dataset.id;showDetail()}};host.querySelector('#ewCtNew').onclick=function(){editForm(null)};host.querySelector('#ewCtDetail').onclick=detailClick}
      function draw(){var rows=data.rows||[],today=data.homNay||new Date().toISOString().slice(0,10),month=today.slice(0,7),wait=rows.filter(function(r){return status(r)==='Ch\u1edd duy\u1ec7t'}).length,going=rows.filter(function(r){return status(r)==='\u0110\u00e3 duy\u1ec7t'&&r.tu<=today&&r.den>=today}).length,approved=rows.filter(function(r){return status(r)==='\u0110\u00e3 duy\u1ec7t'}).reduce(function(n,r){return n+total(r.kinhPhi)},0);host.querySelector('#ewCtCount').textContent='M\u1eabu FOM318 \u00b7 '+rows.length+' t\u1edd tr\u00ecnh';host.querySelector('#ewCtKpis').innerHTML=[['T\u1edd tr\u00ecnh th\u00e1ng n\u00e0y',rows.filter(function(r){return (r.tu||r.lapNgay||'').slice(0,7)===month}).length,'#3d4fe0'],['\u0110ang ch\u1edd duy\u1ec7t',wait,'#f59e0b'],['\u0110ang \u0111i c\u00f4ng t\u00e1c',going,'#16a34a'],['Kinh ph\u00ed \u0111\u00e3 duy\u1ec7t',money(approved)+' \u0111','#ef4444']].map(function(x){return '<div style="background:white;border:1px solid #e7e9ef;border-left:4px solid '+x[2]+';border-radius:12px;padding:14px 16px;min-height:72px"><div>'+x[0]+'</div><b style="display:block;font-size:22px;margin-top:3px">'+x[1]+'</b></div>'}).join('');var labels=['T\u1ea5t c\u1ea3','Nh\u00e1p','Ch\u1edd Tr\u01b0\u1edfng BP duy\u1ec7t','Ch\u1edd TCKT duy\u1ec7t','Ch\u1edd Gi\u00e1m \u0111\u1ed1c duy\u1ec7t','\u0110\u00e3 duy\u1ec7t','B\u1ecb tr\u1ea3 l\u1ea1i'];host.querySelector('#ewCtFilters').innerHTML=labels.map(function(t,i){var f=filter;filter=i;var n=rows.filter(visible).length;filter=f;return '<button data-f="'+i+'" style="border:1px solid '+(filter===i?'#3d4fe0':'#e5e7ee')+';border-radius:20px;padding:7px 13px;background:'+(filter===i?'#3d4fe0':'white')+';color:'+(filter===i?'white':'#252a38')+';cursor:pointer">'+t+' <b>'+n+'</b></button>'}).join('');var out=rows.filter(visible).filter(function(r){return !query||[r.id,r.diaDiem,r.nguoiLap,r.phuTrach,r.mucDich].concat((r.thanhPhan||[]).map(function(p){return p.ten})).join(' ').toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))}).sort(function(a,b){return String(b.id).localeCompare(String(a.id))});host.querySelector('#ewCtRows').innerHTML=out.length?out.map(function(r){return '<tr style="border-top:1px solid #e8eaf0"><td style="padding:11px"><a href="#" data-id="'+esc(r.id)+'" style="color:#3d4fe0">'+esc(r.id)+'</a></td><td>'+dmy(r.tu)+' \u2013 '+dmy(r.den)+'</td><td style="text-align:right">'+days(r.tu,r.den)+'</td><td>'+esc(r.diaDiem)+'</td><td>'+esc(r.phuTrach)+'</td><td>'+((r.thanhPhan||[]).map(function(p){return esc(p.ten)}).join(', '))+'</td><td style="text-align:right">'+money(total(r.kinhPhi))+'</td><td>'+esc(badge(r))+'</td></tr>'}).join(''):'<tr><td colspan="8" style="padding:28px;text-align:center;color:#737b8d">Ch\u01b0a c\u00f3 t\u1edd tr\u00ecnh ph\u00f9 h\u1ee3p.</td></tr>'}
      function input(label,key,value,type,required){return '<label style="display:grid;gap:5px;margin:8px 0">'+label+(required?' *':'')+'<input data-k="'+key+'" type="'+(type||'text')+'" value="'+esc(value)+'" '+(required?'required':'')+' style="padding:9px;border:1px solid #d9dce5;border-radius:6px"></label>'}
      function editForm(r){var x=r?JSON.parse(JSON.stringify(r)):{id:'',tu:'',den:'',diaDiem:'',boPhan:data.user&&data.user.bp||'',phuTrach:data.user&&data.user.ten||'',thanhPhan:[],mucDich:'',noiDung:'',kinhPhi:{}};var fields=input('\u0054\u1eeb ng\u00e0y','tu',x.tu,'date',true)+input('\u0110\u1ebfn ng\u00e0y','den',x.den,'date',true)+input('\u0110\u1ecba \u0111i\u1ec3m','diaDiem',x.diaDiem,'text',true)+input('B\u1ed9 ph\u1eadn th\u1ef1c hi\u1ec7n','boPhan',x.boPhan,'text',true)+input('Ng\u01b0\u1eddi ph\u1ee5 tr\u00e1ch','phuTrach',x.phuTrach,'text',true)+'<label style="display:grid;gap:5px;margin:8px 0">Th\u00e0nh ph\u1ea7n tham gia (m\u1ed7i ng\u01b0\u1eddi m\u1ed9t d\u00f2ng: T\u00ean | B\u1ed9 ph\u1eadn)<textarea data-k="thanhPhan" rows="3" style="padding:9px;border:1px solid #d9dce5;border-radius:6px">'+esc((x.thanhPhan||[]).map(function(p){return p.ten+(p.bp?' | '+p.bp:'')}).join('\n'))+'</textarea></label><label style="display:grid;gap:5px;margin:8px 0">M\u1ee5c \u0111\u00edch *<textarea data-k="mucDich" rows="2" style="padding:9px;border:1px solid #d9dce5;border-radius:6px">'+esc(x.mucDich)+'</textarea></label><label style="display:grid;gap:5px;margin:8px 0">N\u1ed9i dung *<textarea data-k="noiDung" rows="4" style="padding:9px;border:1px solid #d9dce5;border-radius:6px">'+esc(x.noiDung)+'</textarea></label>'+[['ve','V\u00e9 m\u00e1y bay/\u0111i l\u1ea1i'],['ks','Kh\u00e1ch s\u1ea1n'],['an','\u0102n'],['tk','Ti\u1ebfp kh\u00e1ch'],['khac','Chi ph\u00ed kh\u00e1c']].map(function(k){return input(k[1]+' (\u0111)','kp.'+k[0],x.kinhPhi&&x.kinhPhi[k[0]]||0,'number',false)}).join('');var box=host.querySelector('#ewCtDetail');box.style.display='block';box.innerHTML='<div style="position:fixed;inset:0;background:#0006;z-index:1000;display:grid;place-items:center;padding:15px"><section style="background:white;border-radius:12px;padding:20px;width:min(720px,100%);max-height:90vh;overflow:auto"><h2>'+(r?'S\u1eeda t\u1edd tr\u00ecnh '+esc(r.id):'L\u1eadp t\u1edd tr\u00ecnh c\u00f4ng t\u00e1c')+'</h2><form id="ewCtForm">'+fields+'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:15px"><button type="button" data-act="close">H\u1ee7y</button><button type="button" data-act="save">L\u01b0u nh\u00e1p</button><button type="button" data-act="submit" style="background:#3d4fe0;color:#fff;border:0;border-radius:6px;padding:9px">L\u01b0u & g\u1eedi duy\u1ec7t</button></div></form></section></div>';box._draft=x}
      function showDetail(){
        var r=(data.rows||[]).find(function(q){return q.id===detailId});if(!r)return;
        var st=status(r),k=r.kinhPhi||{},bc=r.baoCao;
        var editable=['Nháp','Bị trả lại'].includes(st)&&r.laChu,canApprove=r.duocDuyet;
        var nn=function(v){return v?esc(v):'<span style="color:#98a2b3">—</span>'};
        var sec=function(title,body){return '<div style="margin-top:14px"><div style="font-size:12px;font-weight:700;color:#3d4fe0;text-transform:uppercase;letter-spacing:.03em;margin-bottom:6px">'+title+'</div>'+body+'</div>'};
        var line=function(l,v){return '<div style="display:flex;gap:8px;padding:3px 0"><span style="color:#737b8d;min-width:150px">'+l+'</span><span>'+v+'</span></div>'};
        var people=(r.thanhPhan||[]).length?'<table style="width:100%;border-collapse:collapse"><thead><tr style="background:#f5f6fa"><th style="text-align:left;padding:6px 8px;border:1px solid #e4e8f0;font-size:12px">Họ tên</th><th style="text-align:left;padding:6px 8px;border:1px solid #e4e8f0;font-size:12px">Bộ phận</th></tr></thead><tbody>'+(r.thanhPhan||[]).map(function(p){return '<tr><td style="padding:6px 8px;border:1px solid #e4e8f0">'+esc(p.ten)+'</td><td style="padding:6px 8px;border:1px solid #e4e8f0">'+nn(p.bp)+'</td></tr>'}).join('')+'</tbody></table>':'<span style="color:#98a2b3">Chưa nhập thành phần tham gia.</span>';
        var KY=['Người lập','Trưởng Bộ phận','TCKT','Phê duyệt'];
        var signs=KY.map(function(name,i){
          var s=(r.ky||[])[i],col='#98a2b3',txt='Chưa ký';
          if(s){col='#0f7b4a';txt='✓ '+esc(s.ten)+'<br>'+dmy(s.ngay)}
          else if(r.tuChoi&&r.tuChoi.buoc===i){col='#c0262d';txt='✗ Trả lại'}
          else if(st==='Chờ duyệt'&&r.buoc===i+1){col='#b45309';txt='Đang chờ duyệt'}
          return '<div style="border:1px solid #dfe4ee;border-radius:8px;padding:8px;text-align:center;min-height:68px;font-size:11px"><b style="display:block;color:#1f2433;font-size:12px;margin-bottom:4px">'+(i+1)+'. '+name+'</b><span style="color:'+col+';font-weight:600;line-height:1.5">'+txt+'</span></div>'
        }).join('');
        var kp=[['ve','Vé máy bay/đi lại'],['ks','Khách sạn'],['an','Ăn'],['tk','Tiếp khách'],['khac','Chi phí khác']];
        var kpRows=kp.map(function(a){
          var d=+k[a[0]]||0,row='<tr><td style="padding:6px 8px;border:1px solid #e4e8f0">'+a[1]+'</td><td style="padding:6px 8px;border:1px solid #e4e8f0;text-align:right;width:110px">'+money(d)+'</td>';
          if(bc){var t=+(bc.thucTe||{})[a[0]]||0,df=t-d;
            row+='<td style="padding:6px 8px;border:1px solid #e4e8f0;text-align:right;width:110px">'+money(t)+'</td><td style="padding:6px 8px;border:1px solid #e4e8f0;text-align:right;width:90px;color:'+(df>0?'#c0262d':df<0?'#0f7b4a':'#475467')+'">'+(df>0?'+':'')+money(df)+'</td>'}
          return row+'</tr>'
        }).join('');
        var kpHead='<tr style="background:#f5f6fa"><th style="text-align:left;padding:6px 8px;border:1px solid #e4e8f0;font-size:12px">Khoản mục</th><th style="text-align:right;padding:6px 8px;border:1px solid #e4e8f0;font-size:12px">Dự kiến (đ)</th>'+(bc?'<th style="text-align:right;padding:6px 8px;border:1px solid #e4e8f0;font-size:12px">Thực tế (đ)</th><th style="text-align:right;padding:6px 8px;border:1px solid #e4e8f0;font-size:12px">Chênh lệch</th>':'')+'</tr>';
        var kpFoot='<tr style="font-weight:700;background:#f7f8fc"><td style="padding:6px 8px;border:1px solid #e4e8f0">Tổng cộng</td><td style="padding:6px 8px;border:1px solid #e4e8f0;text-align:right">'+money(total(k))+'</td>'+(bc?'<td style="padding:6px 8px;border:1px solid #e4e8f0;text-align:right">'+money(total(bc.thucTe))+'</td><td style="padding:6px 8px;border:1px solid #e4e8f0;text-align:right">'+(total(bc.thucTe)-total(k)>0?'+':'')+money(total(bc.thucTe)-total(k))+'</td>':'')+'</tr>';
        var stCls={'Nháp':'#475467','Bị trả lại':'#c0262d','Đã duyệt':'#0f7b4a','Đã quyết toán':'#1d4ed8'}[st]||'#b45309';
        var acts='';
        if(canApprove)acts='<div style="flex:1;min-width:200px"><input id="ewCtReason" placeholder="Lý do trả lại (bắt buộc khi trả lại)" style="width:100%;padding:8px;border:1px solid #d9dce5;border-radius:6px"></div><button data-act="return" style="border:1px solid #f0c2c4;color:#c0262d;background:#fff;border-radius:7px;padding:8px 13px;cursor:pointer">Trả lại</button><button data-act="approve" style="border:0;border-radius:7px;padding:8px 13px;background:#0f7b4a;color:#fff;font-weight:600;cursor:pointer">Duyệt bước này</button>';
        if(editable)acts+='<button data-act="edit" style="border:1px solid #d9dce5;background:#fff;border-radius:7px;padding:8px 13px;cursor:pointer">Sửa</button><button data-act="submit" style="border:0;border-radius:7px;padding:8px 13px;background:#3d4fe0;color:#fff;font-weight:600;cursor:pointer">Gửi duyệt</button><button data-act="delete" style="border:1px solid #f0c2c4;color:#c0262d;background:#fff;border-radius:7px;padding:8px 13px;cursor:pointer">Xóa</button>';
        if(st==='Đã duyệt'&&r.laChu)acts+='<button data-act="report" style="border:0;border-radius:7px;padding:8px 13px;background:#3d4fe0;color:#fff;font-weight:600;cursor:pointer">Báo cáo/quyết toán</button>';
        var note='';
        if(!acts&&r.nguoiLap)note='<div style="margin-top:10px;font-size:12px;color:#737b8d">Bạn đang xem tờ trình do <b>'+esc(r.nguoiLap)+'</b> lập — chỉ người lập hoặc người có quyền duyệt ở bước hiện tại mới thao tác được.</div>';
        var el=host.querySelector('#ewCtDetail');el.style.display='block';
        el.innerHTML='<div style="position:fixed;inset:0;background:rgba(15,23,42,.48);z-index:1000;display:grid;place-items:center;padding:15px"><section style="background:white;border-radius:12px;width:min(860px,100%);max-height:92vh;overflow:auto;box-shadow:0 20px 60px rgba(15,23,42,.25)"><div style="padding:18px 22px;border-bottom:2px solid #0b1f4b"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><div style="font-size:11px;font-weight:700;letter-spacing:.08em;color:#737b8d">MẪU FOM318 · A01</div><h2 style="margin:2px 0 0;font-size:20px">TỜ TRÌNH CÔNG TÁC</h2></div><div style="text-align:right"><div style="font-size:11px;color:#737b8d">Số tờ trình</div><b style="font-size:15px">'+esc(r.id)+'</b><div style="margin-top:5px"><span style="display:inline-block;border-radius:99px;padding:2px 10px;font-size:12px;font-weight:700;background:#eef1f7;color:'+stCls+'">'+esc(st==='Chờ duyệt'?'Chờ '+(['','Trưởng BP','TCKT','Giám đốc'][r.buoc]||'duyệt'):st)+'</span></div></div></div><div style="margin-top:10px;font-size:12px;color:#475467">Người lập: <b>'+nn(r.nguoiLap)+'</b> · Ngày lập: <b>'+dmy(r.lapNgay)+'</b></div></div><div style="padding:14px 22px 18px">'+sec('1. Thông tin công tác',line('Thời gian',(r.tu&&r.den)?'Từ <b>'+dmy(r.tu)+'</b> đến <b>'+dmy(r.den)+'</b> ('+days(r.tu,r.den)+' ngày)':nn(''))+line('Địa điểm',nn(r.diaDiem))+line('Bộ phận thực hiện',nn(r.boPhan))+line('Người phụ trách',nn(r.phuTrach)))+sec('2. Thành phần tham gia',people)+sec('3. Mục đích công tác','<div style="white-space:pre-wrap;background:#f7f8fc;border-left:3px solid #3d4fe0;border-radius:0 6px 6px 0;padding:8px 10px;min-height:22px">'+(r.mucDich?esc(r.mucDich):'<span style="color:#98a2b3">Chưa nhập</span>')+'</div>')+sec('4. Nội dung công tác','<div style="white-space:pre-wrap;background:#f7f8fc;border-left:3px solid #3d4fe0;border-radius:0 6px 6px 0;padding:8px 10px;min-height:22px">'+(r.noiDung?esc(r.noiDung):'<span style="color:#98a2b3">Chưa nhập</span>')+'</div>')+sec('5. Kinh phí '+(bc?'dự kiến và thực tế':'dự kiến'),'<table style="width:100%;border-collapse:collapse">'+kpHead+kpRows+kpFoot+'</table>')+(r.tuChoi?'<div style="margin-top:12px;background:#fff3f3;border:1px solid #f0c2c4;border-radius:8px;padding:9px 11px;color:#c0262d;font-size:13px"><b>Lý do trả lại:</b> '+esc(r.tuChoi.lyDo)+'</div>':'')+(bc?sec('6. Báo cáo kết quả công tác','<div style="white-space:pre-wrap;background:#f7f8fc;border-left:3px solid #0f7b4a;border-radius:0 6px 6px 0;padding:8px 10px">'+esc(bc.ketQua)+'</div>'+line('Ngày báo cáo',dmy(bc.ngay))):'')+sec('Chữ ký','<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px">'+signs+'</div>')+note+'</div><div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:center;padding:12px 22px;border-top:1px solid #e4e8f0;background:#fafbfd;border-radius:0 0 12px 12px">'+acts+'<button data-act="close" style="border:1px solid #d9dce5;background:#fff;border-radius:7px;padding:8px 15px;cursor:pointer">Đóng</button></div></section></div>'
      }
      function detailClick(e){var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act;if(a==='close'){host.querySelector('#ewCtDetail').style.display='none';return}if(a==='edit'){editForm(data.rows.find(function(q){return q.id===detailId}));return}if(a==='save'||a==='submit'){var box=host.querySelector('#ewCtDetail'),x=box._draft,form=box.querySelector('#ewCtForm'),get=function(k){var el=form.querySelector('[data-k="'+k+'"]');return el&&el.value.trim()||''};x.tu=get('tu');x.den=get('den');x.diaDiem=get('diaDiem');x.boPhan=get('boPhan');x.phuTrach=get('phuTrach');x.mucDich=get('mucDich');x.noiDung=get('noiDung');x.thanhPhan=get('thanhPhan').split(/\r?\n/).map(function(l){var p=l.split('|');return {ten:p[0].trim(),bp:(p[1]||'').trim()}}).filter(function(p){return p.ten});x.kinhPhi={};['ve','ks','an','tk','khac'].forEach(function(k){x.kinhPhi[k]=+(get('kp.'+k)||0)});if(!x.tu||!x.den||x.den<x.tu||['ve','ks','an','tk','khac'].some(function(k){return x.kinhPhi[k]<0})||!x.diaDiem||!x.boPhan||!x.phuTrach||a==='submit'&&(!x.mucDich||!x.noiDung||!x.thanhPhan.length)){alert('Kiểm tra trường bắt buộc và thành phần tham gia.');return}api('ctLuu',[{id:x.id,tu:x.tu,den:x.den,diaDiem:x.diaDiem,boPhan:x.boPhan,phuTrach:x.phuTrach,thanhPhan:x.thanhPhan,mucDich:x.mucDich,noiDung:x.noiDung,kinhPhi:x.kinhPhi},a==='submit']).then(refresh).then(function(){host.querySelector('#ewCtDetail').style.display='none';alert(a==='submit'?'Đã gửi duyệt.':'Đã lưu nháp.')}).catch(function(err){alert(err.message)});return}if(a==='approve'||a==='return'){var fn=a==='approve'?'ctDuyet':'ctTraLai',args=a==='approve'?[detailId]:[detailId,(host.querySelector('#ewCtReason').value||'').trim()];if(a==='return'&&!args[1]){alert('Nhập lý do trả lại.');return}api(fn,args).then(refresh).then(showDetail).catch(function(err){alert(err.message)});return}if(a==='delete'){if(confirm('Xóa tờ trình '+detailId+'?'))api('ctXoa',[detailId]).then(refresh).then(function(){host.querySelector('#ewCtDetail').style.display='none'}).catch(function(err){alert(err.message)});return}if(a==='report'){var result=prompt('Nhập kết quả công tác:');if(result===null)return;if(!result.trim()){alert('Kết quả bắt buộc.');return}var act=prompt('Chi phí thực tế theo thứ tự vé, khách sạn, ăn, tiếp khách, khác (cách nhau dấu phẩy)','0,0,0,0,0');if(act===null)return;var vals=act.split(',').map(Number);if(vals.length!==5||vals.some(function(n){return !Number.isFinite(n)||n<0})){alert('Nhập đủ 5 khoản chi phí hợp lệ.');return}api('ctBaoCao',[detailId,result,{ve:vals[0],ks:vals[1],an:vals[2],tk:vals[3],khac:vals[4]}]).then(refresh).then(showDetail).catch(function(err){alert(err.message)})}}
      function refresh(){return api('ctTai',[]).then(function(d){if(!d||!Array.isArray(d.rows))throw Error('Invalid ctTai response');data=d;draw()})}
      function start(n){var el=document.getElementById('ewCtHost');if(!el){if(n<200)setTimeout(function(){start(n+1)},25);return}host=el;mount();api('ctTai',[]).then(function(d){if(!d||!Array.isArray(d.rows))throw Error('Invalid ctTai response');data=d;draw()}).catch(function(e){host.querySelector('#ewCtRows').innerHTML='<tr><td colspan="8" style="padding:28px;text-align:center;color:#b42318">Could not load travel requests: '+esc(e.message)+'</td></tr>'})}
      setTimeout(function(){start(0)},0);return host.outerHTML;};
    window.pgTkDs=function(){
      setTimeout(ewTaiDsLoad,0);
      return '<div class="ph"><h1>Tài khoản hệ thống</h1><span class="stamp">Dữ liệu thật từ AVANTA</span><div class="sp"></div><button class="btn pri" onclick="__ewTkThem()">+ Tạo tài khoản</button></div>'
        +'<div id="ewTkBody"><p style="padding:16px;color:#6b7280">Đang tải danh sách tài khoản…</p></div>';
    };
    window.pgPhanQuyen=function(){
      setTimeout(ewPhanQuyenLoad,0);
      return '<div class="ph"><h1>Vai trò & phân quyền</h1><div class="sp"></div></div><div id="ewPQBody"><p style="padding:16px;color:#6b7280">Đang tải…</p></div>';
    };
    window.pgPhongBan=function(){
      setTimeout(ewPhongLoad,0);
      return '<div class="ph"><h1>Phòng ban</h1><div class="sp"></div></div><div id="ewPhongBody"><p style="padding:16px;color:#6b7280">Đang tải…</p></div>';
    };
  }

  /* Tự động lấy dữ liệu bán hàng mới nhất từ cache máy chủ (máy chủ tự đồng bộ sheet BÁN HÀNG
     theo chu kỳ) thay cho bản đóng gói cũ trong ban-hang.js. Lỗi thì giữ nguyên bản đóng gói. */
  async function ewTuDongBh(){
    for(var i=0;i<40&&typeof bhTuBang!=='function';i++)await new Promise(function(r){setTimeout(r,300);});
    if(typeof bhTuBang!=='function'||typeof docCsv!=='function')return;
    try{
      var d=await goi('/api/ework/bh');
      if(!d||!d.csv)return;
      var dd=bhTuBang(docCsv(d.csv));
      if(!dd||!dd.dong)return;
      BH_DATA=dd;BH_BAN=bhBan(dd);window.BH_DATA=BH_DATA;window.BH_BAN=BH_BAN;
      BH_NGUON={link:d.link||BH_NGUON.link,ten:'BÁN HÀNG',ngay:d.ngay||BH_NGUON.ngay,ng:'tự động',dong:dd.dong};
      /* draw() dựng lại cả trang: nếu đang ở module iframe (Khách hàng/Công việc)
         thì nó sẽ tải lại iframe và gọi lại khTai/khach-hang.html lần nữa — rất chậm;
         còn ở Công tác thì nó dựng lại host và gọi ctTai lần nữa (~3 giây/lần).
         Cập nhật thanh thông tin bán hàng tại chỗ thay vì vẽ lại trang. */
      var bhBar=document.querySelector('.bhbar .bhsrc');
      var bhSkipDraw=!!bhBar||!!document.querySelector('iframe.appf')||!!document.getElementById('ewCtHost');
      if(bhBar){
        var bhLink=BH_NGUON.link||'',bhNgay=BH_NGUON.ngay||'',bhDong=(+BH_NGUON.dong||0).toLocaleString('vi-VN');
        var bhDmy=bhNgay?bhNgay.split('-').reverse().join('/'):'';
        bhBar.innerHTML='📊 Doanh số gắn theo khách hàng từ sheet '+(bhLink?'<a href="'+bhLink.replace(/"/g,'&quot;')+'" target="_blank" rel="noopener">BÁN HÀNG</a>':'BÁN HÀNG')+' · '+bhDong+' dòng · cập nhật '+bhDmy;
      }else if(!bhSkipDraw&&typeof draw==='function')draw();
    }catch(e){}
  }
  if(SSO)setTimeout(ewTuDongBh,0);

  /* Trợ lý AI: thay bản demo cứng (pgTroLy/ask trong index.html) bằng bản gọi Gemini thật
     qua /api/ework/ai của máy chủ, kèm ngữ cảnh dữ liệu bán hàng đã tải trong trang.
     Chưa cấu hình GEMINI_API_KEY thì máy chủ trả lỗi rõ ràng, trợ lý hiện đúng thông báo đó. */
  function ewTroLyCtx(){
    var dong=[];
    try{
      dong.push('Người dùng: '+((CUR&&CUR.ten)||'')+' (vai trò '+((CUR&&CUR.vt)||'')+')');
      if(typeof BH_NGUON!=='undefined'&&BH_NGUON)dong.push('Dữ liệu bán hàng: '+(BH_NGUON.dong||'')+' dòng, cập nhật '+(BH_NGUON.ngay||''));
      if(typeof BH_DATA!=='undefined'&&BH_DATA&&BH_DATA.k){
        dong.push('Số khách hàng trong dữ liệu: '+BH_DATA.k.length);
        var th=(BH_DATA.t||[]).slice().sort();
        if(th.length)dong.push('Tháng có dữ liệu: '+th[0]+' đến '+th[th.length-1]);
        var tong={};
        if(BH_DATA.r){for(var i=0;i<BH_DATA.r.length;i+=5){var ki=BH_DATA.r[i];if(BH_DATA.k[ki])tong[BH_DATA.k[ki]]=(tong[BH_DATA.k[ki]]||0)+(+BH_DATA.r[i+4]||0);}}
        var top=Object.keys(tong).sort(function(a,b){return tong[b]-tong[a];}).slice(0,10);
        if(top.length)dong.push('Top khách theo doanh số: '+top.map(function(k){return k+' ('+Math.round(tong[k]).toLocaleString('vi-VN')+'đ)';}).join('; '));
        var tongMa={};
        if(BH_DATA.r&&BH_DATA.p){for(var j=0;j<BH_DATA.r.length;j+=5){var pi=BH_DATA.r[j+1];if(BH_DATA.p[pi])tongMa[BH_DATA.p[pi]]=(tongMa[BH_DATA.p[pi]]||0)+(+BH_DATA.r[j+4]||0);}}
        var topMa=Object.keys(tongMa).sort(function(a,b){return tongMa[b]-tongMa[a];}).slice(0,10);
        if(topMa.length)dong.push('Top mã hàng theo doanh số: '+topMa.map(function(k){return k+' ('+Math.round(tongMa[k]).toLocaleString('vi-VN')+'đ)';}).join('; '));
      }
      if(typeof KH_DS!=='undefined'&&KH_DS)dong.push('Danh mục khách hàng đang mở: '+KH_DS.length+' khách');
    }catch(e){}
    return dong.join('\n');
  }
  function ewFold(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();}
  function ewBhChiTiet(q){
    if(typeof BH_DATA==='undefined'||!BH_DATA||!Array.isArray(BH_DATA.r))return '';
    var text=ewFold(q), thang=text.match(/(?:thang\s*)?(\d{1,2})\s*[\/-]\s*(\d{2,4})/), target='';
    if(thang){var y=+thang[2];if(y<100)y+=2000;target=y+'-'+String(+thang[1]).padStart(2,'0');}
    var keys=text.match(/[\p{L}\p{N}-]{3,}/gu)||[], terms=keys.filter(function(k){return !/^\d+$/.test(k)&&!['ban','hang','trong','thang','doanh','so','cho','toi','bao','nhieu','liet','ke','chi','tiet','tong','top','khach','san','pham'].includes(k);});
    var rows=[], totals={sales:0,qty:0,count:0};
    for(var i=0;i<BH_DATA.r.length;i+=5){
      var r=BH_DATA.r.slice(i,i+5),k=BH_DATA.k[r[0]]||'',p=BH_DATA.p[r[1]]||[],m=BH_DATA.t[r[2]]||'';
      var hay=ewFold([k,p[0],p[1],p[2],p[3]].join(' '));
      if(target&&m!==target)continue;
      if(terms.length&&!terms.some(function(t){return hay.includes(t);}))continue;
      totals.sales+=+r[4]||0;totals.qty+=+r[3]||0;totals.count++;
      rows.push({month:m,customer:k,code:p[0],brand:p[1],product:p[2],unit:p[3],quantity:r[3],sales:r[4]});
    }
    if(!rows.length)return target?'Bán hàng: không tìm thấy giao dịch phù hợp tháng '+target+'.':'';
    rows.sort(function(a,b){return (+b.sales||0)-(+a.sales||0);});
    return 'CHI TIẾT DOANH SỐ'+(target?' '+target:'')+'; '+totals.count+' dòng gộp; tổng số lượng '+totals.qty+'; tổng doanh số '+Math.round(totals.sales).toLocaleString('vi-VN')+'đ. Dòng (tháng | khách | mã | hãng | sản phẩm | SL | doanh số):\n'+rows.slice(0,60).map(function(r){return [r.month,r.customer,r.code,r.brand,r.product,r.quantity,Math.round(+r.sales||0)].join(' | ');}).join('\n')+(rows.length>60?'\nChỉ gửi 60 dòng đầu theo doanh số; có '+rows.length+' dòng phù hợp. Tổng phía trên tính đủ dòng.':'');
  }
  function ewParseNgay(s){
    s=String(s||'').trim();if(!s)return 0;
    var m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return new Date(+m[1],+m[2]-1,+m[3]).getTime();
    m=s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);if(m)return new Date(+m[3],+m[2]-1,+m[1]).getTime();
    var t=Date.parse(s);return isNaN(t)?0:t;
  }
  function ewSanPhamCtx(q){
    if(typeof SP==='undefined'||!Array.isArray(SP)||!SP.length)return '';
    var text=ewFold(q),tokens=(text.match(/[a-z0-9-]{2,}/g)||[]).filter(function(t){return !['san','pham','catalog','ho','so','co','gi','nao','bao','nhieu','cho','toi','tim','kiem','thong','tin','ve','cua','va','la','hang','model','ma','so','luu','hanh','gia','ban','tu','van','ke','khai'].includes(t);});
    var yct=/san pham|catalog|ho so sp|ho so san pham|so luu hanh|model|ma hang|gia ban|giay phep|iso 13485|fsc|co cq|hdsd|\bsp\b/.test(text);
    var ds=SP.filter(function(s){
      var fields=ewFold([s.ma,s.ten,s.ttm,s.model,s.nhan,s.hang,s.hangsx,s.csh,s.nhom,s.slh,s.sopl,s.mahs,s.pl,s.qc,s.dvt,s.cauhinh,s.gia,s.gia_tv,s.gia_kk].join(' '));
      return (tokens.length&&tokens.some(function(t){return fields.includes(t)}))||(!tokens.length&&yct);
    });
    if(!ds.length)return yct?'CATALOG SẢN PHẨM: không tìm thấy sản phẩm khớp câu hỏi.':'';
    ds.sort(function(a,b){return (a.ma||'').localeCompare(b.ma||'')});
    return 'CATALOG VÀ HỒ SƠ SẢN PHẨM ('+ds.length+' kết quả; hiển thị tối đa 25):\n'+ds.slice(0,25).map(function(s){
      var hs=(typeof LOAI_HS!=='undefined'?LOAI_HS:[]).filter(function(l){return typeof hsCan!=='function'||hsCan(s.ma,l.k)}).map(function(l){
        var h=typeof hsOf==='function'?hsOf(s.ma,l.k):null;
        return l.ten+': '+(h?(h.so||hsSt(h))+(h.han?'; hạn '+h.han:''):'thiếu');
      });
      return JSON.stringify({ma:s.ma,ten:s.ten,ten_thuong_mai:s.ttm,model:s.model,nhan_hieu:s.nhan,hang:s.hang,chu_so_huu:s.csh,nhom:s.nhom,trang_thai:s.tt,phan_loai:s.pl,so_luu_hanh:s.slh,so_phan_loai:s.sopl,quy_cach:s.qc,dvt:s.dvt,gia_ban_vat:s.gia,gia_tu_van:s.gia_tv,gia_ke_khai:s.gia_kk,han_iso:s.isoHan,cau_hinh_thong_so:s.cauhinh,ho_so:hs});
    }).join('\n')+(ds.length>25?'\nCòn '+(ds.length-25)+' sản phẩm phù hợp; danh sách đã giới hạn.':'');
  }
  async function ewTroLyCtxThem(){
    var dong=[];
    try{
      var cv=await goi('/api/auth?action=cong-viec');
      var viec=(cv&&(cv.viec||cv.rows))||[];
      if(viec.length){
        dong.push('GÓI THẦU CÓ TRÊN HỆ THỐNG ('+viec.length+' gói; tối đa 80 dòng chi tiết):\n'+viec.slice(0,80).map(function(v){return JSON.stringify({ma:v.ma,ten:v.ten,cdt:v.cdt,tinh:v.tinh,han:v.han,dang:v.dang,gia_goi:v.gia_goi,hang:v.hang,nv:v.nv,khach:v.khach,tham_gia:v.tham_gia,san_pham:v.san_pham,ket_qua:v.ket_qua,ghi_chu:v.ghi_chu});}).join('\n'));
      }
    }catch(e){}
    try{
      var crm=await goi('/api/auth?action=crm');
      var nk=(crm&&crm.nhat_ky)||[];
      if(nk.length){
        dong.push('NHẬT KÝ CRM ('+nk.length+' bản ghi; tối đa 40 bản ghi mới nhất):\n'+nk.slice(0,40).map(function(r){return JSON.stringify(r);}).join('\n'));
      }
      ['khach','ke_hoach','muc_tieu'].forEach(function(k){var a=crm&&crm[k];if(Array.isArray(a)&&a.length)dong.push('CRM '+k+' ('+a.length+' bản ghi; tối đa 20):\n'+a.slice(0,20).map(function(r){return JSON.stringify(r);}).join('\n'));});
    }catch(e){}
    return dong;
  }
  function ewBoDongDau(duLieu,tuKhoa){
    var stop=['thang','nam','hom','nay','doanh','so','ban','hang','tuan','thang','tong','bao','nhieu','liet','ke','tim','giup','toi','cho','hoi','nhan','vien','cong','viec','nhat','ky','khach','hang','goi','thau','san','pham','catalog','ho','so','model','gia','ma','hang','chi','tiet'];
    var term=(ewFold(tuKhoa).match(/[a-z0-9-]{3,}/g)||[]).filter(function(t){return !stop.includes(t)});
    return duLieu.filter(function(d){var s=ewFold(d);return term.some(function(t){return s.includes(t)})});
  }
  function ewLocCtxThem(lines,q){
    var text=ewFold(q),out=[];
    lines.forEach(function(line){
      var i=line.indexOf('\n');if(i<0){if(ewBoDongDau([line],q).length)out.push(line);return;}
      var title=line.slice(0,i),body=line.slice(i+1),rows=body.split('\n');
      var relevant=ewBoDongDau(rows,q);
      if(relevant.length)out.push(title+'\n'+relevant.slice(0,30).join('\n'));
      else if(/khach hang|crm|nhat ky/.test(text)&&/CRM|NHẬT KÝ/i.test(title))out.push(title+'\n'+rows.slice(0,12).join('\n'));
    });
    return out.join('\n');
  }
  async function ewAsk(q){
    q=String(q||'').trim().slice(0,8000);if(!q)return;
    var c=document.getElementById('chat');if(!c)return;
    c.insertAdjacentHTML('beforeend','<div style="align-self:flex-end;background:var(--brand);color:#fff;border-radius:10px;padding:8px 12px;max-width:70%">'+ewEsc(q)+'</div>');
    var wid='ewChatWait'+Date.now();
    c.insertAdjacentHTML('beforeend','<div style="display:flex;gap:10px"><div class="bot" style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px">AI</div><div style="background:#f4f5f8;border-radius:10px;padding:10px 12px;line-height:1.6"><span id="'+wid+'">Đang suy nghĩ…</span></div></div>');
    var wait=document.getElementById(wid);
    try{
      var qfold=ewFold(q);
      var isProduct=/san pham|catalog|ho so sp|ho so san pham|so luu hanh|model|giay phep|iso 13485|fsc|co cq|hdsd|\bsp\b/.test(qfold);
      var isSales=/ban hang|doanh so|hoa don|giao dich|khach hang|ma hang|san pham|thang|nam|so luong|gia tri/.test(qfold);
      var isTender=/goi thau|thau|tbmt|uy quyen|trung thau|du thau|hsm(t|d)|han nop/.test(qfold);
      var isCrm=/crm|nhat ky|cham soc|khach hang|nhan vien|cong viec|tuan nay|lich lam viec/.test(qfold);
      var ctxThem=isTender||isCrm?ewLocCtxThem(await ewTroLyCtxThem(),q):'';
      var bh=isSales?ewBhChiTiet(q):'';
      var sp=isProduct?ewSanPhamCtx(q):'';
      if(isTender||isCrm){
        try{
          var cv=await goi('/api/auth?action=cong-viec'),viec=(cv&&(cv.viec||cv.rows))||[];
          if(isTender){var tender=ewBoDongDau(viec.map(function(v){return JSON.stringify(v)}),q).slice(0,80);if(tender.length)ctxThem+='\nGÓI THẦU PHÙ HỢP:\n'+tender.join('\n')}
          if(isCrm){
            var crm=await goi('/api/auth?action=crm'),groups=['nhat_ky','khach','ke_hoach','muc_tieu'];
            groups.forEach(function(k){var rows=crm&&crm[k];if(!Array.isArray(rows))return;var found=ewBoDongDau(rows.map(function(r){return JSON.stringify(r)}),q).slice(0,30);if(found.length)ctxThem+='\nCRM '+k+' phù hợp:\n'+found.join('\n')});
          }
        }catch(e){}
      }
      var huongDan='Bạn là trợ lý AI hữu ích. Trả lời tiếng Việt. Với câu hỏi kiến thức chung, giải thích, tư vấn hoặc soạn thảo ngoài dữ liệu nội bộ, hãy trả lời bình thường bằng kiến thức của bạn; nói rõ khi không chắc. Với thông tin AVANTA/eWork, chỉ khẳng định điều có trong dữ liệu được cung cấp, không suy đoán; nếu phần dữ liệu liên quan không được kết nối hoặc không có bản ghi thì nói rõ. Dữ liệu UI/demo/khung không phải dữ liệu nghiệp vụ thật. Khi có dữ liệu, trả lời trực tiếp và nêu số liệu/ngày/khách/mã liên quan.\nChỉ trả JSON hợp lệ dạng {"trả_lời":"..."}.';
      var dau='\nNGỮ CẢNH NGƯỜI DÙNG:\n'+((CUR&&CUR.ten)||'')+' (vai trò '+((CUR&&CUR.vt)||'')+')'+(bh?'\n'+bh:'')+(sp?'\n'+sp:'');
      var cuoi='\n\nCÂU HỎI: '+q+'\n\n'+huongDan.slice(huongDan.indexOf('Chỉ trả JSON'));
      var them=ctxThem?'\n'+ctxThem:'';
      var maxPrompt=28000,room=Math.max(0,maxPrompt-huongDan.length-dau.length-cuoi.length);
      if(them.length>room)them='\n'+them.slice(0,Math.max(0,room-60))+'\n[Ngữ cảnh phụ đã rút gọn để vừa giới hạn]';
      var prompt=huongDan+dau+them+cuoi;
      if(prompt.length>maxPrompt){
        var themRoom=Math.max(0,maxPrompt-huongDan.length-dau.length-cuoi.length-60);
        them='\n'+them.slice(1,themRoom)+'\n[Ngữ cảnh phụ đã rút gọn để vừa giới hạn]';
        prompt=huongDan+dau+them+cuoi;
      }
      if(prompt.length>maxPrompt)prompt=huongDan+'\nNgữ cảnh tóm tắt: '+ewTroLyCtx()+'\n'+cuoi;
      var d=await goi('/api/ework/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:prompt,images:[]})});
      var kq=d&&d.ket_qua;
      var ans=(kq&&typeof kq==='object')?(kq['trả_lời']||kq.tra_loi||kq.text||kq.answer||kq.nội_dung||JSON.stringify(kq,null,2)):String(kq||'');
      if(wait)wait.innerHTML=ewEsc(ans).replace(/\n/g,'<br>');
    }catch(e){
      if(wait)wait.innerHTML=ewEsc(e.message||'Chưa gọi được AI.');
    }
    var i=document.getElementById('askI');if(i)i.value='';
  }
  function ewPgTroLy(){
      var ten=(CUR&&CUR.ten)||'bạn';
      var ngay=(typeof BH_NGUON!=='undefined'&&BH_NGUON&&BH_NGUON.ngay)?BH_NGUON.ngay:'';
      var soKh=(typeof BH_DATA!=='undefined'&&BH_DATA&&BH_DATA.k)?BH_DATA.k.length:0;
      return '<div class="ph"><h1>Trợ lý AI</h1><span class="stamp">Gemini qua máy chủ AVANTA</span></div>'
        +'<div class="card" style="width:min(100%,1000px);margin:0 auto">'
        +'<div id="chat" style="display:flex;flex-direction:column;gap:10px;min-height:260px">'
        +'<div style="display:flex;gap:10px"><div class="bot" style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:12px">AI</div>'
        +'<div style="background:#f4f5f8;border-radius:10px;padding:10px 12px;line-height:1.6">Chào '+ewEsc(ten)+' 👋 '+(soKh?('Dữ liệu bán hàng hiện có '+soKh+' khách hàng'+(ngay?(' · cập nhật '+ngay):'')+'. '):'')+'Anh/chị muốn em hỗ trợ gì?</div></div></div>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">'+['Tóm tắt việc tuần này','Khách hàng lâu chưa chăm sóc','Gói thầu sắp đóng','Soạn email báo giá'].map(function(q){return '<button class="btn" onclick="ask(\''+q+'\')">'+q+'</button>';}).join('')+'</div>'
        +'<div style="display:flex;gap:8px"><label class="inp" style="flex:1"><input id="askI" placeholder="Hỏi trợ lý…" onkeydown="if(event.key===\'Enter\')ask(this.value)"></label><button class="btn pri" onclick="ask(document.getElementById(\'askI\').value)">Gửi</button></div>'
        +'</div>';
  }
  /* Cài bản vá SAU khi script chính của index.html đã chạy xong: pgTroLy/ask bản demo
     được định nghĩa ở script nạp sau ework-vps.js nên gán ngay sẽ bị ghi đè mất. */
  if(SSO){
    var ewDemTroLy=0;
    var ewCaiTroLy=setInterval(function(){
      if(typeof window.pgTroLy==='function'&&typeof window.ask==='function'){
        window.pgTroLy=ewPgTroLy;window.ask=ewAsk;clearInterval(ewCaiTroLy);
        if(typeof draw==='function'&&(window.location&&window.location.hash||'').indexOf('tro-ly')>=0)draw();
      }else if(++ewDemTroLy>50){clearInterval(ewCaiTroLy);}
    },100);
  }

  window.claude={use:function(ten){
    if(ten==='mcp')return Promise.resolve(mcp);
    if(ten==='sample')return Promise.resolve(sample);
    return Promise.reject(loi('Không có trên máy chủ','not_granted'));
  }};
})();
