/* ============================================================
   tiendo.js – Module "Tiến độ" (mặt bằng, nhập liệu theo hàng, kế hoạch tuần)
   Dữ liệu: Supabase bảng td_tasks, td_khu, td_tang. Cần tabs.js nạp trước.
   ============================================================ */
(function(){
'use strict';
if(!window.DM||typeof Store==='undefined')return;
var MB_ORIGIN='https://tiendocdtdakmil.netlify.app',MB_URL=MB_ORIGIN+'/mb.html?embed=1';
var S={rows:[],khu:[],tang:[],ok:false,busy:false,sub:'nl',f:{tang:'',khu:'',st:'open',q:''},wk:0,wf:{p:'',tang:''},people:[],rt:false,mbReady:false,mbH:1500};
var sb=function(){return Store.client()};
var E=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var P2=function(n){return String(n).padStart(2,'0')};
var ISO=function(d){return d.getFullYear()+'-'+P2(d.getMonth()+1)+'-'+P2(d.getDate())};
var TODAYD=function(){var d=new Date();d.setHours(0,0,0,0);return d};
var D=function(s){return s?new Date(s+'T00:00:00'):null};
var DAYS=function(a,b){return Math.round((b-a)/864e5)};
var DM_=function(s){return s?s.slice(8,10)+'/'+s.slice(5,7):'—'};
var DMY=function(d){return P2(d.getDate())+'/'+P2(d.getMonth()+1)+'/'+d.getFullYear()};
var CL=function(v,a,b){return Math.max(a,Math.min(b,v))};
var $q=function(sel,root){return(root||document).querySelector(sel)};
var sec=null;

/* ---------- Tính toán ---------- */
function planPct(r,t){
  var a=D(r.tu_ngay),b=D(r.den_ngay);if(!a||!b)return 0;
  return CL((DAYS(a,t)+1)/(DAYS(a,b)+1),0,1)*100;
}
function stat(r,t){
  t=t||TODAYD();
  if(r.pct_tt>=100)return['ok','Hoàn thành'];
  var a=D(r.tu_ngay),b=D(r.den_ngay);
  if(b&&b<t)return['bad','Quá hạn'];
  if(a&&a>t)return['idle','Chưa đến hạn'];
  if(planPct(r,t)-r.pct_tt>=10)return['warn','Chậm'];
  return['run','Đang làm'];
}
function wavg(list){var W=0,A=0;list.forEach(function(r){var w=Math.max(1,DAYS(D(r.tu_ngay),D(r.den_ngay))+1);W+=w;A+=w*r.pct_tt});return W?A/W:0}
function weekStart(off){var d=TODAYD();d.setDate(d.getDate()-((d.getDay()+6)%7)+7*off);return d}
function addD(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x}

/* ---------- Dữ liệu ---------- */
async function loadAll(){
  S.busy=true;
  try{
    var r=await Promise.all([
      sb().from('td_tasks').select('*').order('thu_tu'),
      sb().from('td_khu').select('*'),
      sb().from('td_tang').select('*').order('thu_tu'),
      sb().from('dm_people').select('ten').order('ten')]);
    for(var i=0;i<3;i++)if(r[i].error)throw r[i].error;
    S.rows=r[0].data;S.khu=r[1].data;S.tang=r[2].data;S.people=(r[3].data||[]).map(function(x){return x.ten});
    S.ok=true;
    startRT();
  }catch(e){console.error(e);toast('Không tải được dữ liệu Tiến độ – kiểm tra mạng rồi thử lại')}
  S.busy=false;
}
function startRT(){
  if(S.rt)return;S.rt=true;
  sb().channel('td_rt').on('postgres_changes',{event:'*',schema:'public',table:'td_tasks'},function(p){
    if(p.eventType==='DELETE'){S.rows=S.rows.filter(function(r){return r.id!==p.old.id});renderSoon();postSoon();return}
    var n=p.new,i=S.rows.findIndex(function(r){return r.id===n.id});
    if(i<0)S.rows.push(n);else S.rows[i]=n;
    if(S.sub==='nl'&&i>=0){var tr=$q('tr[data-id="'+n.id+'"]',sec);if(tr){syncRow(tr,n);postSoon();return}}
    renderSoon();postSoon();
  }).on('postgres_changes',{event:'*',schema:'public',table:'td_khu'},function(p){reloadSmall()})
  .on('postgres_changes',{event:'*',schema:'public',table:'td_tang'},function(p){reloadSmall()}).subscribe();
}
async function reloadSmall(){
  var a=await sb().from('td_khu').select('*'),b=await sb().from('td_tang').select('*').order('thu_tu');
  if(!a.error)S.khu=a.data;if(!b.error)S.tang=b.data;postSoon();
}
var rsT=null;function renderSoon(){clearTimeout(rsT);rsT=setTimeout(function(){var a=document.activeElement;if(a&&sec.contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName))return;render()},350)}
async function saveRow(id,patch,tr){
  var r=S.rows.find(function(x){return x.id===id});if(!r)return;
  var old={};Object.keys(patch).forEach(function(k){old[k]=r[k]});
  Object.assign(r,patch);
  var mark=tr&&$q('.tdok',tr);if(mark){mark.textContent='…';mark.className='tdok'}
  var u=Object.assign({},patch,{cap_nhat_boi:ME});
  var res=await sb().from('td_tasks').update(u).eq('id',id).select().single();
  if(res.error){console.error(res.error);Object.assign(r,old);if(tr)syncRow(tr,r);if(mark){mark.textContent='✗ lỗi';mark.className='tdok bad'}toast('Lưu không được – thử lại');return}
  Object.assign(r,res.data);
  if(tr)syncRow(tr,r);
  if(mark){mark.textContent='✓ đã lưu';mark.className='tdok ok';setTimeout(function(){if(mark.textContent==='✓ đã lưu')mark.textContent=''},2500)}
  if(S.sub==='kh')renderSoon();
  postSoon();
}

/* ---------- Giao diện chung ---------- */
var CSS='\
.td-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}\
.td-sub{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.td-sub button{border-radius:20px;padding:7px 16px}.td-sub button.on{background:var(--pri-bg);border-color:var(--pri);font-weight:600}\
.td-bar .sp{flex:1}\
.td-tw{overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:12px;max-height:74vh}\
.td-tw table{min-width:1180px}.td-tw th{position:sticky;top:0;z-index:2;cursor:default;text-align:center}\
.td-tw td{padding:5px 6px;vertical-align:middle}.td-tw td.n,.td-tw th.n{text-align:center;white-space:nowrap}\
.td-tw tr.tdg td{background:var(--pri-bg);font-weight:600;padding:8px 10px;position:sticky;left:0}\
.td-tw tr.tdg small{font-weight:400;color:var(--mute);margin-left:10px}\
.td-tw tr.tdlate{background:rgba(214,69,61,.07)}\
.td-tw input[type=date],.td-tw input[type=text],.td-tw input[type=number]{width:100%;padding:5px 6px;font-size:13px}\
.td-tw input[type=number]{width:62px;text-align:center}\
.tdn{min-width:260px}.tdflag{display:inline-block;margin-left:6px;border:1px solid var(--s3);color:var(--s3);border-radius:4px;font-size:10.5px;padding:0 5px}\
.tdpct{display:flex;gap:4px;align-items:center;justify-content:center}.tdpct button{padding:4px 8px;font-size:13px}\
.tdpill{display:inline-block;border-radius:10px;padding:1px 9px;font-size:12px;color:#fff;white-space:nowrap}\
.tdpill.ok{background:var(--s4)}.tdpill.bad{background:var(--s3)}.tdpill.warn{background:var(--s2)}.tdpill.run{background:var(--s1)}.tdpill.idle{background:var(--s0)}\
.tdok{display:block;font-size:11px;min-height:14px;color:var(--mute)}.tdok.ok{color:var(--s4)}.tdok.bad{color:var(--s3)}\
.td-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}\
.td-sum div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px}.td-sum b{display:block;font-size:24px;line-height:1.15}.td-sum span{color:var(--mute);font-size:12px}\
.td-h{margin:16px 0 6px;font-size:15px}.td-h small{color:var(--mute);font-weight:400;margin-left:8px}\
.td-ifr{width:100%;border:1px solid var(--line);border-radius:12px;background:var(--card);display:block}\
.td-moc{margin-top:14px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px}.td-moc summary{cursor:pointer;font-weight:600}\
.td-mg{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:8px 16px;margin-top:10px}.td-mg label{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:13px}\
.td-mg input{width:140px}\
.td-wk{display:flex;align-items:center;gap:8px}.td-wk b{min-width:190px;text-align:center}\
.td-flt{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;align-items:center}\
.td-empty{padding:22px;text-align:center;color:var(--mute)}\
#td-print{display:none}\
.td-ov{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}\
.td-md{background:var(--card);color:var(--ink);border-radius:14px;padding:18px 20px;max-width:560px;width:100%;max-height:92vh;overflow:auto}.td-md h2{margin:0 0 12px;font-size:17px}\
.td-fg{display:grid;grid-template-columns:1fr 1fr;gap:10px}.td-fg label{display:flex;flex-direction:column;gap:3px;font-size:13px}.td-fg .full{grid-column:1/-1}.td-fg input,.td-fg select{width:100%}\
.td-mf{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}\
@media(max-width:560px){.td-fg{grid-template-columns:1fr}}\
@media print{body.tdp>*:not(#td-print){display:none!important}body.tdp #td-print{display:block}body.tdp{background:#fff;color:#111}\
#td-print h1{font-size:26px;margin:0 0 2mm;color:#12337A}#td-print .sub{color:#4a5865;margin-bottom:5mm;font-size:14px}\
#td-print h2{font-size:16px;margin:6mm 0 2mm}\
#td-print table{width:100%;min-width:0;table-layout:fixed;border:.3mm solid #c3ccd4;font-size:13px}\
#td-print th{background:#eef1f4;font-size:12px;color:#333;text-align:center;padding:1.6mm}#td-print td{padding:1.4mm 1.6mm;border-bottom:.2mm solid #d9dee3;word-break:break-word}\
#td-print td.n{text-align:center}#td-print thead{display:table-header-group}#td-print tr{break-inside:avoid}\
#td-print .pill{display:inline-block;border:.3mm solid;border-radius:10px;padding:0 2mm;font-size:11px;white-space:nowrap}\
#td-print .ok{color:#2B8A55}#td-print .bad{color:#C23B2B}#td-print .warn{color:#C98A12}#td-print .run{color:#1D5FD1}#td-print .idle{color:#6c7a87}}';

function init(el){
  sec=el;
  var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  el.addEventListener('change',onChange);el.addEventListener('click',onClick);el.addEventListener('input',onInput);
  window.addEventListener('message',onMsg);
  Store.subscribe(function(){if(ME&&!S.ok&&!S.busy)loadAll().then(function(){if(isShown())render()})});
}
function isShown(){return sec&&sec.style.display!=='none'}
async function show(){
  if(!S.ok&&!S.busy)await loadAll();
  render();
}
function render(){
  if(!sec)return;
  if(!ME){sec.innerHTML='<div class="td-empty">Hãy đăng nhập để xem tab Tiến độ.</div>';return}
  if(!S.ok){sec.innerHTML='<div class="td-empty">'+(S.busy?'Đang tải dữ liệu Tiến độ…':'Chưa tải được dữ liệu. <button id="tdRetry">Thử lại</button>')+'</div>';return}
  var tabs=[['mb','Mặt bằng'],['nl','Nhập liệu'],['kh','Kế hoạch tuần']];
  var h='<div class="td-sub" role="tablist">'+tabs.map(function(t){return'<button type="button" data-sub="'+t[0]+'" class="'+(S.sub===t[0]?'on':'')+'">'+t[1]+'</button>'}).join('')+'</div>';
  if(S.sub==='mb')h+=viewMB();else if(S.sub==='nl')h+=viewNL();else h+=viewKH();
  var keep=null;
  if(S.sub==='mb'){var old=$q('iframe.td-ifr',sec);if(old){keep=old}}
  var sc=$q('.td-tw',sec),top=sc?sc.scrollTop:0;
  sec.innerHTML=h;
  if(S.sub==='mb'){S.mbReady=false;var f=$q('iframe.td-ifr',sec);if(f){f.style.height=S.mbH+'px'}}
  else{var n=$q('.td-tw',sec);if(n&&sc)n.scrollTop=top}
}

/* ---------- Tab: Mặt bằng ---------- */
function viewMB(){
  return'<div class="td-bar"><button class="pri" type="button" data-act="mbprint" data-scope="cur">Xuất PDF A3 · trang đang xem</button><button type="button" data-act="mbprint" data-scope="all">Xuất PDF A3 · trọn bộ</button><span class="note">Mặt bằng tự cập nhật theo số liệu ở tab Nhập liệu.</span></div>'
   +'<iframe class="td-ifr" title="Tiến độ mặt bằng các tầng" src="'+MB_URL+'" loading="eager"></iframe>';
}
function mbData(){
  return{rep:ISO(TODAYD()),
    tasks:S.rows.map(function(r){return{f:r.tang,z:r.khu,n:r.dau_viec,s:r.tu_ngay,e:r.den_ngay,a:r.pct_tt,d:r.ngay_hoan_thanh}}),
    zones:S.khu.filter(function(k){return k.moc_khu}).map(function(k){return{f:k.tang,z:k.khu,d:k.moc_khu}}),
    floors:S.tang.filter(function(k){return k.moc_mep}).map(function(k){return{f:k.tang,d:k.moc_mep}})};
}
function mbWin(){var f=$q('iframe.td-ifr',sec);return f&&f.contentWindow}
function postMB(){var w=mbWin();if(w&&S.ok)w.postMessage({type:'td-data',data:mbData()},MB_ORIGIN)}
var pT=null;function postSoon(){if(S.sub!=='mb')return;clearTimeout(pT);pT=setTimeout(postMB,400)}
function onMsg(e){
  if(e.origin!==MB_ORIGIN)return;var m=e.data||{};
  if(m.type==='td-ready'){S.mbReady=true;postMB()}
  else if(m.type==='td-h'&&m.h>200){S.mbH=m.h;var f=$q('iframe.td-ifr',sec);if(f)f.style.height=m.h+'px'}
}

/* ---------- Tab: Nhập liệu ---------- */
function rowsFiltered(){
  var f=S.f,q=f.q.trim().toLowerCase();
  return S.rows.filter(function(r){
    if(f.tang&&r.tang!==f.tang)return false;
    if(f.khu&&r.khu!==f.khu)return false;
    if(q&&(r.dau_viec+' '+(r.ghi_chu||'')+' '+(r.phu_trach||'')).toLowerCase().indexOf(q)<0)return false;
    var s=stat(r)[0];
    if(f.st==='open')return r.pct_tt<100;
    if(f.st==='late')return s==='bad';
    if(f.st==='done')return r.pct_tt>=100;
    return true;
  });
}
function opts(list,sel,all){return(all?'<option value="">'+all+'</option>':'')+list.map(function(x){return'<option'+(x===sel?' selected':'')+'>'+E(x)+'</option>'}).join('')}
function viewNL(){
  var f=S.f,tangs=S.tang.map(function(t){return t.tang});
  var khus=[];S.rows.forEach(function(r){if((!f.tang||r.tang===f.tang)&&khus.indexOf(r.khu)<0)khus.push(r.khu)});
  var list=rowsFiltered(),t=TODAYD();
  var h='<div class="td-bar"><select data-flt="tang" aria-label="Tầng">'+opts(tangs,f.tang,'Tất cả tầng')+'</select>'
   +'<select data-flt="khu" aria-label="Khu">'+opts(khus,f.khu,'Tất cả khu')+'</select>'
   +'<select data-flt="st" aria-label="Hiển thị"><option value="open"'+(f.st==='open'?' selected':'')+'>Chưa hoàn thành</option><option value="late"'+(f.st==='late'?' selected':'')+'>Quá hạn</option><option value="done"'+(f.st==='done'?' selected':'')+'>Đã hoàn thành</option><option value="all"'+(f.st==='all'?' selected':'')+'>Tất cả</option></select>'
   +'<input type="search" data-flt="q" placeholder="Tìm đầu việc…" value="'+E(f.q)+'" aria-label="Tìm">'
   +'<span class="note">'+list.length+' đầu việc</span><span class="sp"></span>'
   +'<button class="pri" type="button" data-act="add">+ Thêm đầu việc</button><button type="button" data-act="csv" title="Tải bảng này về dạng Excel (CSV)">⬇ Tải Excel</button></div>';
  h+='<datalist id="td-people">'+S.people.map(function(p){return'<option>'+E(p)+'</option>'}).join('')+'</datalist>';
  if(!list.length)return h+'<div class="td-tw"><div class="td-empty">Không có đầu việc phù hợp bộ lọc.</div></div>'+mocBox();
  h+='<div class="td-tw"><table><thead><tr><th>Đầu việc</th><th>Từ ngày</th><th>Đến ngày</th><th class="n">% KH</th><th class="n">% thực tế</th><th>Ngày hoàn thành</th><th>Phụ trách</th><th>Ghi chú</th><th>Tình trạng</th></tr></thead><tbody>';
  var cur='';
  list.forEach(function(r){
    var g=r.tang+'|'+r.khu;
    if(g!==cur){cur=g;var grp=S.rows.filter(function(x){return x.tang===r.tang&&x.khu===r.khu}),k=S.khu.find(function(x){return x.tang===r.tang&&x.khu===r.khu});
      h+='<tr class="tdg"><td colspan="9">'+E(r.tang)+' · '+E(r.khu)+'<small>Mốc khu '+(k?DM_(k.moc_khu):'—')+' · Thực tế '+Math.round(wavg(grp))+'% · '+grp.length+' đầu việc</small></td></tr>'}
    h+=rowHtml(r,t);
  });
  return h+'</tbody></table></div>'+mocBox();
}
function rowHtml(r,t){
  var s=stat(r,t);
  return'<tr data-id="'+r.id+'" class="'+(s[0]==='bad'?'tdlate':'')+'"><td class="tdn">'+E(r.dau_viec)+(r.danh_dau_do?'<span class="tdflag">ĐỎ</span>':'')+(r.viec_mep?' <small class="note">MEP</small>':'')+'</td>'
   +'<td><input type="date" data-f="tu_ngay" value="'+E(r.tu_ngay||'')+'"></td><td><input type="date" data-f="den_ngay" value="'+E(r.den_ngay||'')+'"></td>'
   +'<td class="n" data-c="kh">'+Math.round(planPct(r,t))+'%</td>'
   +'<td><div class="tdpct"><input type="number" inputmode="numeric" min="0" max="100" step="5" data-f="pct_tt" value="'+r.pct_tt+'" aria-label="% thực tế"><button type="button" data-act="done" title="Đánh dấu hoàn thành hôm nay">✓</button></div></td>'
   +'<td><input type="date" data-f="ngay_hoan_thanh" value="'+E(r.ngay_hoan_thanh||'')+'"></td>'
   +'<td><input type="text" list="td-people" data-f="phu_trach" value="'+E(r.phu_trach||'')+'" placeholder="—"></td>'
   +'<td><input type="text" data-f="ghi_chu" value="'+E(r.ghi_chu||'')+'"></td>'
   +'<td class="n"><span class="tdpill '+s[0]+'" data-c="st">'+s[1]+'</span><span class="tdok"></span></td></tr>';
}
function syncRow(tr,r){
  var t=TODAYD(),s=stat(r,t),a=document.activeElement;
  tr.querySelectorAll('[data-f]').forEach(function(el){
    if(el===a)return;var v=r[el.dataset.f];el.value=v==null?'':v;
  });
  var kh=$q('[data-c=kh]',tr);if(kh)kh.textContent=Math.round(planPct(r,t))+'%';
  var p=$q('[data-c=st]',tr);if(p){p.className='tdpill '+s[0];p.textContent=s[1]}
  tr.classList.toggle('tdlate',s[0]==='bad');
}
function mocBox(){
  var h='<details class="td-moc"><summary>Mốc hoàn thành của khu và mốc MEP của tầng</summary><div class="note">Dùng để vẽ mốc trên mặt bằng và đường S-curve. Sửa ô nào, ô đó tự lưu.</div><div class="td-mg">';
  S.tang.forEach(function(t){h+='<label>MEP '+E(t.tang)+'<input type="date" data-moc="tang" data-k="'+E(t.tang)+'" value="'+E(t.moc_mep||'')+'"></label>'});
  S.khu.slice().sort(function(a,b){return(S.tang.findIndex(function(x){return x.tang===a.tang})-S.tang.findIndex(function(x){return x.tang===b.tang}))}).forEach(function(k){
    h+='<label>'+E(k.tang)+' · '+E(k.khu)+'<input type="date" data-moc="khu" data-k="'+E(k.tang)+'|'+E(k.khu)+'" value="'+E(k.moc_khu||'')+'"></label>'});
  return h+'</div></details>';
}

/* ---------- Tab: Kế hoạch tuần (tự link từ dữ liệu tiến độ) ---------- */
function weekGroups(ws){
  var we=addD(ws,6),t=TODAYD(),wsI=ISO(ws),weI=ISO(we),f=S.wf;
  var tre=[],xong=[],den=[],chay=[],xo=[];
  S.rows.forEach(function(r){
    if(f.tang&&r.tang!==f.tang)return;
    if(f.p==='__none'?!!r.phu_trach:(f.p&&r.phu_trach!==f.p))return;
    var done=r.pct_tt>=100,tu=r.tu_ngay||'',dn=r.den_ngay||'';
    if(done){if(r.ngay_hoan_thanh&&r.ngay_hoan_thanh>=wsI&&r.ngay_hoan_thanh<=weI)xo.push(r);return}
    if(dn&&dn<wsI)tre.push(r);
    else if(tu&&tu<=weI&&dn&&dn<=weI)den.push(r);
    else if(tu&&tu<=weI&&dn>weI)chay.push(r);
  });
  var by=function(a,b){return(a.den_ngay||'').localeCompare(b.den_ngay||'')||(a.thu_tu||0)-(b.thu_tu||0)};
  [tre,den,chay,xo].forEach(function(l){l.sort(by)});
  return{ws:ws,we:we,tre:tre,den:den,chay:chay,xo:xo};
}
function weekTable(list,t,ws){
  if(!list.length)return'<div class="td-tw"><div class="td-empty">Không có.</div></div>';
  var h='<div class="td-tw" style="max-height:none"><table><thead><tr><th>Tầng · Khu</th><th>Đầu việc</th><th class="n">Từ</th><th class="n">Đến</th><th class="n">% KH</th><th class="n">% thực tế</th><th>Ngày hoàn thành</th><th>Phụ trách</th><th>Tình trạng</th></tr></thead><tbody>';
  list.forEach(function(r){
    var s=stat(r,t);
    h+='<tr data-id="'+r.id+'" class="'+(s[0]==='bad'?'tdlate':'')+'"><td>'+E(r.tang)+'<br><small class="note">'+E(r.khu)+'</small></td><td class="tdn">'+E(r.dau_viec)+(r.danh_dau_do?'<span class="tdflag">ĐỎ</span>':'')+'</td>'
     +'<td class="n">'+DM_(r.tu_ngay)+'</td><td class="n">'+DM_(r.den_ngay)+'</td><td class="n" data-c="kh">'+Math.round(planPct(r,t))+'%</td>'
     +'<td><div class="tdpct"><input type="number" inputmode="numeric" min="0" max="100" step="5" data-f="pct_tt" value="'+r.pct_tt+'" aria-label="% thực tế"></div></td>'
     +'<td><input type="date" data-f="ngay_hoan_thanh" value="'+E(r.ngay_hoan_thanh||'')+'"></td>'
     +'<td><input type="text" list="td-people" data-f="phu_trach" value="'+E(r.phu_trach||'')+'" placeholder="—"></td>'
     +'<td class="n"><span class="tdpill '+s[0]+'" data-c="st">'+s[1]+'</span><span class="tdok"></span></td></tr>';
  });
  return h+'</tbody></table></div>';
}
function viewKH(){
  var g=weekGroups(weekStart(S.wk)),t=TODAYD(),tangs=S.tang.map(function(x){return x.tang});
  var todo=g.tre.length+g.den.length+g.chay.length,plan=todo+g.xo.length;
  var h='<div class="td-bar"><div class="td-wk"><button type="button" data-act="wk" data-d="-1" aria-label="Tuần trước">◀</button><b>Tuần '+P2(g.ws.getDate())+'/'+P2(g.ws.getMonth()+1)+' – '+DMY(g.we)+'</b><button type="button" data-act="wk" data-d="1" aria-label="Tuần sau">▶</button><button type="button" data-act="wk" data-d="0">Tuần này</button></div>'
   +'<select data-wf="tang" aria-label="Tầng">'+opts(tangs,S.wf.tang,'Tất cả tầng')+'</select>'
   +'<input type="text" list="td-people" data-wf="p" placeholder="Lọc theo phụ trách" value="'+E(S.wf.p==='__none'?'':S.wf.p)+'" aria-label="Phụ trách">'
   +'<span class="sp"></span><button class="pri" type="button" data-act="wkprint">Xuất PDF A3</button></div>';
  h+='<datalist id="td-people">'+S.people.map(function(p){return'<option>'+E(p)+'</option>'}).join('')+'</datalist>';
  h+='<div class="td-sum"><div><b>'+plan+'</b><span>Việc trong kế hoạch tuần</span></div><div><b>'+g.xo.length+'</b><span>Đã hoàn thành trong tuần</span></div><div><b style="color:var(--s3)">'+g.tre.length+'</b><span>Trễ từ trước, chưa xong</span></div><div><b>'+g.den.length+'</b><span>Đến hạn trong tuần</span></div></div>';
  h+='<div class="note">Danh sách tự lấy từ tab Nhập liệu: việc nào có ngày hoàn thành kế hoạch rơi vào tuần này, đang thi công qua tuần này, hoặc đã trễ mà chưa xong. Chỉ cần nhập Ngày hoàn thành ở đây, số liệu ở tab Nhập liệu và Mặt bằng cập nhật theo.</div>';
  h+='<h3 class="td-h">Trễ từ trước, chưa hoàn thành<small>'+g.tre.length+' việc</small></h3>'+weekTable(g.tre,t);
  h+='<h3 class="td-h">Đến hạn hoàn thành trong tuần<small>'+g.den.length+' việc</small></h3>'+weekTable(g.den,t);
  h+='<h3 class="td-h">Đang thi công, hạn sau tuần này<small>'+g.chay.length+' việc</small></h3>'+weekTable(g.chay,t);
  h+='<h3 class="td-h">Đã hoàn thành trong tuần<small>'+g.xo.length+' việc</small></h3>'+weekTable(g.xo,t);
  return h;
}

/* ---------- Sự kiện ---------- */
function onChange(e){
  var el=e.target,tr=el.closest('tr[data-id]');
  if(el.dataset.flt){
    var k=el.dataset.flt;S.f[k]=el.value;if(k==='tang')S.f.khu='';
    if(k!=='q')render();return;
  }
  if(el.dataset.wf){S.wf[el.dataset.wf]=el.value.trim();render();return}
  if(el.dataset.moc){saveMoc(el);return}
  if(tr&&el.dataset.f)fieldChange(tr,el);
}
function onInput(e){var el=e.target;if(el.dataset.flt==='q'){S.f.q=el.value;clearTimeout(onInput.t);onInput.t=setTimeout(function(){render();var q=$q('input[data-flt=q]',sec);if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},300)}}
function fieldChange(tr,el){
  var id=tr.dataset.id,f=el.dataset.f,r=S.rows.find(function(x){return x.id===id}),v=el.value,patch={};
  if(!r)return;
  if(f==='pct_tt'){var n=parseInt(v,10);if(isNaN(n))n=0;n=CL(Math.round(n),0,100);el.value=n;patch.pct_tt=n}
  else if(f==='tu_ngay'||f==='den_ngay'){
    if(!v){toast('Cần nhập ngày');el.value=r[f]||'';return}
    patch[f]=v;var tu=f==='tu_ngay'?v:r.tu_ngay,den=f==='den_ngay'?v:r.den_ngay;
    if(tu&&den&&tu>den){toast('Ngày bắt đầu đang sau ngày kết thúc – kiểm tra lại')}
  }
  else if(f==='ngay_hoan_thanh')patch.ngay_hoan_thanh=v||null;
  else patch[f]=v.trim()||null;
  if(patch[f]===r[f])return;
  saveRow(id,patch,tr);
}
async function saveMoc(el){
  var k=el.dataset.k,v=el.value||null,res;
  if(el.dataset.moc==='tang')res=await sb().from('td_tang').update({moc_mep:v}).eq('tang',k);
  else{var a=k.split('|');res=await sb().from('td_khu').update({moc_khu:v}).eq('tang',a[0]).eq('khu',a[1])}
  if(res.error){toast('Lưu mốc không được');return}
  var arr=el.dataset.moc==='tang'?S.tang:S.khu;
  var it=arr.find(function(x){return el.dataset.moc==='tang'?x.tang===k:(x.tang+'|'+x.khu)===k});
  if(it){if(el.dataset.moc==='tang')it.moc_mep=v;else it.moc_khu=v}
  toast('Đã lưu mốc');postSoon();
}
function onClick(e){
  var b=e.target.closest('[data-sub],[data-act],#tdRetry');if(!b)return;
  if(b.id==='tdRetry'){loadAll().then(render);return}
  if(b.dataset.sub){S.sub=b.dataset.sub;render();return}
  var a=b.dataset.act;
  if(a==='done'){var tr=b.closest('tr'),id=tr.dataset.id;saveRow(id,{ngay_hoan_thanh:ISO(TODAYD())},tr);return}
  if(a==='add'){addModal();return}
  if(a==='csv'){csv();return}
  if(a==='wk'){var d=+b.dataset.d;S.wk=d===0?0:S.wk+d;render();return}
  if(a==='wkprint'){printWeek();return}
  if(a==='mbprint'){var w=mbWin();if(w)w.postMessage({type:'td-print',scope:b.dataset.scope},MB_ORIGIN);else toast('Mặt bằng chưa tải xong');return}
  if(a==='del'){return}
}

/* ---------- Thêm đầu việc ---------- */
function addModal(){
  var tangs=S.tang.map(function(t){return t.tang}),f=S.f;
  var tg=f.tang||tangs[0];
  var ov=document.createElement('div');ov.className='td-ov';
  ov.innerHTML='<div class="td-md" role="dialog" aria-label="Thêm đầu việc"><h2>Thêm đầu việc mới</h2><div class="td-fg">'
   +'<label>Tầng<select id="tdaT">'+opts(tangs,tg)+'</select></label>'
   +'<label>Khu<input type="text" id="tdaK" list="tdaKl" value="'+E(f.khu||'')+'" placeholder="Chọn khu có sẵn hoặc gõ tên khu mới"></label><datalist id="tdaKl"></datalist>'
   +'<label class="full">Tên đầu việc<input type="text" id="tdaN"></label>'
   +'<label>Từ ngày<input type="date" id="tdaS"></label><label>Đến ngày<input type="date" id="tdaE"></label>'
   +'<label>Phụ trách<input type="text" id="tdaP" list="td-people"></label></div>'
   +'<p class="note">Đầu việc mới hiện ở Nhập liệu và Kế hoạch tuần. Trên bản vẽ mặt bằng chỉ tô màu các đầu việc đã có sẵn theo bản vẽ.</p>'
   +'<div class="td-mf"><button type="button" id="tdaX">Đóng</button><button type="button" class="pri" id="tdaOk">Thêm</button></div></div>';
  document.body.appendChild(ov);
  var close=function(){ov.remove()};
  var q=function(id){return ov.querySelector(id)};
  var fillK=function(){var t=q('#tdaT').value,l=[];S.rows.forEach(function(r){if(r.tang===t&&l.indexOf(r.khu)<0)l.push(r.khu)});q('#tdaKl').innerHTML=l.map(function(k){return'<option>'+E(k)+'</option>'}).join('')};
  fillK();q('#tdaT').onchange=fillK;q('#tdaX').onclick=close;
  ov.addEventListener('mousedown',function(e){if(e.target===ov)close()});
  q('#tdaN').focus();
  q('#tdaOk').onclick=async function(){
    var T=q('#tdaT').value,K=q('#tdaK').value.trim(),N=q('#tdaN').value.trim(),s=q('#tdaS').value,en=q('#tdaE').value,p=q('#tdaP').value.trim();
    if(!K||!N||!s||!en){toast('Cần nhập đủ khu, tên đầu việc, từ ngày và đến ngày');return}
    if(s>en){toast('Ngày bắt đầu đang sau ngày kết thúc');return}
    var mx=0;S.rows.forEach(function(r){if(r.tang===T&&r.khu===K&&r.thu_tu>mx)mx=r.thu_tu});
    if(!mx){S.rows.forEach(function(r){if(r.tang===T&&r.thu_tu>mx)mx=r.thu_tu});mx=mx?Math.ceil(mx/1000)*1000+1000:9000000}
    var res=await sb().from('td_tasks').insert({thu_tu:mx+1,tang:T,khu:K,dau_viec:N,tu_ngay:s,den_ngay:en,phu_trach:p||null,cap_nhat_boi:ME}).select().single();
    if(res.error){toast(res.error.code==='23505'?'Đầu việc này đã có trong khu':'Thêm không được – thử lại');return}
    S.rows.push(res.data);S.rows.sort(function(a,b){return(a.thu_tu||0)-(b.thu_tu||0)});
    var has=S.khu.some(function(k){return k.tang===T&&k.khu===K});
    if(!has){var r2=await sb().from('td_khu').insert({tang:T,khu:K,moc_khu:en});if(!r2.error)S.khu.push({tang:T,khu:K,moc_khu:en})}
    close();S.f.tang=T;S.f.khu=K;render();toast('Đã thêm đầu việc');postSoon();
  };
}

/* ---------- Tải Excel (CSV) ---------- */
function csv(){
  var q=function(v){v=v==null?'':String(v);return'"'+v.replace(/"/g,'""')+'"'};
  var head=['Tầng','Khu','Đầu việc','Từ ngày','Đến ngày','% thực tế','Ngày hoàn thành','Phụ trách','Việc MEP','Đánh dấu đỏ','Ghi chú'];
  var lines=[head.map(q).join(',')];
  rowsFiltered().forEach(function(r){lines.push([r.tang,r.khu,r.dau_viec,r.tu_ngay,r.den_ngay,r.pct_tt,r.ngay_hoan_thanh,r.phu_trach,r.viec_mep?'Có':'',r.danh_dau_do?'Đỏ':'',r.ghi_chu].map(q).join(','))});
  var blob=new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Tien-do-'+ISO(TODAYD())+'.csv';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500);
}

/* ---------- Xuất PDF A3: Kế hoạch tuần ---------- */
function printWeek(){
  var g=weekGroups(weekStart(S.wk)),t=TODAYD();
  var tbl=function(list){
    if(!list.length)return'<p>Không có.</p>';
    return'<table><colgroup><col style="width:13%"><col style="width:31%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:6%"><col style="width:9%"><col style="width:12%"><col style="width:14%"></colgroup><thead><tr><th>Tầng · Khu</th><th>Đầu việc</th><th>Từ</th><th>Đến</th><th>% KH</th><th>% TT</th><th>Hoàn thành</th><th>Phụ trách</th><th>Tình trạng</th></tr></thead><tbody>'
     +list.map(function(r){var s=stat(r,t);return'<tr><td>'+E(r.tang)+' · '+E(r.khu)+'</td><td>'+E(r.dau_viec)+'</td><td class="n">'+DM_(r.tu_ngay)+'</td><td class="n">'+DM_(r.den_ngay)+'</td><td class="n">'+Math.round(planPct(r,t))+'%</td><td class="n"><b>'+r.pct_tt+'%</b></td><td class="n">'+(r.ngay_hoan_thanh?DM_(r.ngay_hoan_thanh):'')+'</td><td>'+E(r.phu_trach||'')+'</td><td class="n"><span class="pill '+s[0]+'">'+s[1]+'</span></td></tr>'}).join('')+'</tbody></table>';
  };
  var box=document.getElementById('td-print');if(!box){box=document.createElement('div');box.id='td-print';document.body.appendChild(box)}
  box.innerHTML='<h1>KẾ HOẠCH TUẦN – TIẾN ĐỘ THI CÔNG</h1><div class="sub">Dự án Đắk Mil · Tuần '+DMY(g.ws)+' – '+DMY(g.we)+' · In ngày '+DMY(t)+'</div>'
   +'<h2>1. Trễ từ trước, chưa hoàn thành ('+g.tre.length+')</h2>'+tbl(g.tre)
   +'<h2>2. Đến hạn hoàn thành trong tuần ('+g.den.length+')</h2>'+tbl(g.den)
   +'<h2>3. Đang thi công, hạn sau tuần này ('+g.chay.length+')</h2>'+tbl(g.chay)
   +'<h2>4. Đã hoàn thành trong tuần ('+g.xo.length+')</h2>'+tbl(g.xo);
  var pg=document.createElement('style');pg.id='td-pg';pg.textContent='@page{size:A3 landscape;margin:12mm}';document.head.appendChild(pg);
  document.body.classList.add('tdp');
  var done=function(){document.body.classList.remove('tdp');box.innerHTML='';var p=document.getElementById('td-pg');if(p)p.remove();window.removeEventListener('afterprint',done)};
  window.addEventListener('afterprint',done);
  window.print();
}

DM.addTab({id:'td',label:'Tiến độ',onInit:init,onShow:show});
window.Tiendo={reload:function(){return loadAll().then(render)}};
})();
