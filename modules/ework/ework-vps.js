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

  window.claude={use:function(ten){
    if(ten==='mcp')return Promise.resolve(mcp);
    if(ten==='sample')return Promise.resolve(sample);
    return Promise.reject(loi('Không có trên máy chủ','not_granted'));
  }};
})();
