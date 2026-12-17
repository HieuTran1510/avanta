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
    CUR=t;
    try{localStorage.setItem('ew-dn',t.id);localStorage.setItem('ew-cur',t.id)}catch(e){}
    // đăng xuất = đăng xuất AVANTA
    window.dangXuat=function(){location.href='/api/auth?action=dang-xuat'};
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
  function ewCoEwork(u){return !!u&&(u.vai_tro==='admin'||(u.tabs||[]).indexOf('ework')>=0||['user','admin'].indexOf((u.module_roles||{}).ework)>=0);}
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
        +'<td>'+(ewCoEwork(u)?'<span class="badge b-ok">Đã cấp eWork</span>':'<span class="badge b-warn">Chưa cấp eWork</span>')+'</td>'
        +'<td>'+ewEsc(ewKq(u)||u.cv_nv||'')+'</td><td>'+ewEsc(ewTt(u.trang_thai))+'</td>'
        +'<td style="white-space:nowrap">'+acts+'</td></tr>';
    }).join('')||'<tr><td colspan="7" style="text-align:center;color:#6b7280">Không có tài khoản phù hợp</td></tr>';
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
      +'<div class="tbl-wrap"><table><thead><tr><th>Tài khoản</th><th>SĐT</th><th>Vai trò</th><th>Quyền eWork</th><th>Tên NV bán hàng</th><th>Trạng thái</th><th></th></tr></thead><tbody id="ewTkRows">'+ewRows(q)+'</tbody></table></div>';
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
    var quyenEw=u?((u.module_roles||{}).ework||(ewCoEwork(u)?'user':'none')):'none';
    var ewCards='<div class="vtpick">'+[['admin','Admin','#dc2626','Quản trị hệ thống: tạo / khóa tài khoản, phân quyền. Toàn quyền dữ liệu.'],['quan_ly','Trưởng phòng','#d97706','Xem và xử lý dữ liệu của phòng mình; giao việc, duyệt cấp phòng.'],['nhan_vien','Nhân viên','#2563eb','Làm việc trên dữ liệu của mình: khách hàng phụ trách, báo giá, hợp đồng, nhật ký; gửi duyệt lên Trưởng phòng.']].map(function(r){var cur=u?u.vai_tro:'nhan_vien';return '<label class="vtc"><input type="radio" name="ewf_vt_r" value="'+r[0]+'"'+(r[0]===cur?' checked':'')+(self?' disabled':'')+'><span><b style="color:'+r[2]+'">'+r[1]+'</b><br><small>'+r[3]+'</small></span></label>';}).join('')+'</div>'+(self?'<small>Không tự đổi vai trò của chính mình.</small>':'');
    dT.textContent=u?'Sửa tài khoản':'Tạo tài khoản';
    dB.innerHTML=fld('Họ và tên *',inp('ewf_ten',u&&u.ten))
      +fld('Email *',inp('ewf_email',u&&u.email,'email'))
      +fld('Số điện thoại',inp('ewf_sdt',u&&u.sdt,'tel'))
      +fld('Vai trò *',ewCards)
      +fld('Trạng thái',sel('ewf_tt',[['hoat_dong','Hoạt động'],['cho_duyet','Chờ duyệt'],['khoa','Khóa']],u?u.trang_thai:'hoat_dong',false))
      +fld('Quyền ADC eWork',sel('ewf_ew',[['none','Không truy cập'],['user','Được truy cập'],['admin','Quản lý (Trưởng phòng trong eWork)']],quyenEw,false))
      +fld('Tên nhân viên bán hàng',inp('ewf_kq',u?ewKq(u):'','text','Khớp tên trong sheet BÁN HÀNG để lọc khách của tôi'))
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
        var vt=(u&&self)?u.vai_tro:((document.querySelector('input[name="ewf_vt_r"]:checked')||{}).value||(u?u.vai_tro:'nhan_vien')),tt=val('ewf_tt'),quyen=val('ewf_ew');
        var roles=Object.assign({},(u&&u.module_roles)||{});
        if(quyen==='none')delete roles.ework;else roles.ework=quyen;
        var tabSet={};((u&&u.tabs)||[]).forEach(function(t){tabSet[t]=1;});
        if(quyen==='none')delete tabSet.ework;else tabSet.ework=1;
        var tabs=Object.keys(tabSet);
        var body={ten:ten,email:email,sdt:val('ewf_sdt'),vai_tro:vt,trang_thai:tt,tabs:tabs,module_roles:roles,kq_nv:val('ewf_kq')};
        var id;
        if(u){
          id=u.id;
          await goi('/api/auth?action=sua',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({id:id},body))});
        }else{
          await goi('/api/auth?action=dang-ky',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ten:ten,email:email,sdt:body.sdt,mat_khau:pw,ngon_ngu:'vi',vai_tro:'nhan_vien',tabs:tabs})});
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
      var rows=ds.map(function(u){return '<tr><td><b>'+ewEsc(u.ten)+'</b><br><small>'+ewEsc(u.email)+'</small></td><td>'+ewEsc(ewVt(u.vai_tro))+'</td><td>'+(ewCoEwork(u)?'<span class="badge b-ok">Đã cấp eWork</span>':'<span class="badge b-warn">Chưa cấp eWork</span>')+'</td><td>'+ewEsc(ewTt(u.trang_thai))+'</td></tr>';}).join('');
      box.innerHTML='<div class="vtgrid">'
        +card('admin','Admin','Toàn quyền hệ thống, gồm quản lý tài khoản.','#dc2626')
        +card('quan_ly','Trưởng phòng','Quản lý phòng kinh doanh; trong eWork đóng vai trò Trưởng phòng.','#d97706')
        +card('nhan_vien','Nhân viên','Làm việc trên dữ liệu của mình; muốn vào eWork phải được tick quyền ADC eWork ở tab Tài khoản.','#2563eb')
        +'</div><div class="card" style="margin-top:14px"><h3 style="margin-bottom:8px">Quyền ADC eWork theo tài khoản</h3>'
        +'<p style="color:#6b7280;font-size:12.5px;line-height:1.6;margin:0 0 10px">Quyền thật do AVANTA kiểm tra phía máy chủ theo vai trò + tick ADC eWork của từng tài khoản. Vào tab Tài khoản rồi Sửa để cấp hoặc thu hồi quyền. Ma trận phân quyền bản demo trước đây không còn áp dụng.</p>'
        +'<div class="tbl-wrap"><table><thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Quyền eWork</th><th>Trạng thái</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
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

  window.claude={use:function(ten){
    if(ten==='mcp')return Promise.resolve(mcp);
    if(ten==='sample')return Promise.resolve(sample);
    return Promise.reject(loi('Không có trên máy chủ','not_granted'));
  }};
})();
