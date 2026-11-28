/* ============================================================
   tabs.js – bộ đăng ký tab dùng chung cho các module mở rộng.
   Cách thêm module mới sau này:
   1) Viết file mới, ví dụ vattu.js, gọi:
        DM.addTab({id:'vattu', label:'Vật tư', onShow:function(el){ ...vẽ nội dung vào el... }});
   2) Thêm một cặp "file_trước:vattu.js" vào danh sách trong build.sh
      (build.sh tự chèn thẻ <script> vào index.html theo thứ tự).
   Dùng được các biến chung của web: Store.client() (Supabase), ME, toast(), esc(), iso(), fmt().
   ============================================================ */
(function(){
  if(window.DM)return;
  var nav=document.querySelector('nav'),main=document.querySelector('main');
  if(!nav||!main)return;
  var reg={},orig=window.setView;
  function allSections(){return Array.prototype.filter.call(main.children,function(e){return e.tagName==='SECTION'})}
  window.DM={
    addTab:function(o){
      var sec=document.createElement('section');sec.id='dm-'+o.id;sec.style.display='none';main.appendChild(sec);
      var b=document.createElement('button');b.type='button';b.dataset.v=o.id;b.textContent=o.label;
      b.onclick=function(){window.setView(o.id)};nav.appendChild(b);
      reg[o.id]={sec:sec,o:o};
      if(o.onInit)o.onInit(sec);
      return sec;
    }
  };
  window.setView=function(v){
    var t=reg[v];
    if(t){
      allSections().forEach(function(s){s.style.display=s===t.sec?'':'none'});
      document.querySelectorAll('nav button').forEach(function(b){b.classList.toggle('on',b.dataset.v===v)});
      try{view=v}catch(e){}
      if(t.o.onShow)t.o.onShow(t.sec);
    }else{
      Object.keys(reg).forEach(function(k){reg[k].sec.style.display='none'});
      orig(v);
    }
  };
})();
