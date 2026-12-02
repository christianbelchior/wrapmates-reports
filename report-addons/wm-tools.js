/* WM-TOOLS (2 Dec 2026, Christian): quick replies, reminders, client search (Ctrl+K) and the team panel.
   - "Replies" on the client sheet: ready messages filled in with the client's name; copy, or open WhatsApp / email.
     Templates are shared in the "reply_templates" collection (anyone can edit them; the built-in ones are the default).
   - "Remind me" on the client sheet: the client comes back at the top of the page on that day (collection "reminders":
     {client, for, by, due, note, status:'open'|'done', at}). The WrapMates Reports desktop app reads window.WMREMIND to alert.
   - Search: Ctrl+K (or the Search button) finds a client on this page and opens the card.
   - Team panel (Christian's view only): clients, new enquiries and waiting per person, open hand-overs and reminders.
   Keep this script on every publish. */
(function(){try{
var ME=window.WM_VIEW_NAME||'Christian';
var P=window.WM_PEOPLE||{christian:'Christian',mark:'Mark',lincoln:'Lincoln',alessandro:'Alessandro'};
var DB=null;
function mk(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
function btn(cls,txt,fn){var b=mk('button',cls,txt);b.type='button';b.addEventListener('click',function(e){e.stopPropagation();e.preventDefault();fn(b,e);});return b;}
function t(s){var d=new Date(s);if(isNaN(d))return '';function p(n){return (n<10?'0':'')+n;}return p(d.getDate())+'/'+p(d.getMonth()+1)+' '+p(d.getHours())+':'+p(d.getMinutes());}
function day(s){var d=new Date(s);if(isNaN(d))return '';var n=new Date(),tm=new Date(n.getFullYear(),n.getMonth(),n.getDate()+1);
  if(d.toDateString()===n.toDateString())return 'today';if(d.toDateString()===tm.toDateString())return 'tomorrow';
  return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]+' '+t(s).slice(0,5);}
function nid(p){return p+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function rdJ(id){var e=document.getElementById(id);if(!e)return null;try{return JSON.parse(e.textContent);}catch(x){return null;}}
function items(D){var out=[];if(!D||!D.people)return out;D.people.forEach(function(p){(p.sections||[]).forEach(function(s){(s.items||[]).forEach(function(it){if(it&&it.client)out.push({it:it,sec:String(s.title||'')});});});});return out;}
function cardOf(c){var f=null;items(rdJ('report-data')).forEach(function(x){if(!f&&x.it.client===c)f=x.it;});
  if(!f)['report-data-mark','report-data-alessandro'].forEach(function(id){items(rdJ(id)).forEach(function(x){if(!f&&x.it.client===c)f=x.it;});});return f||{client:c};}
function str(v){if(v==null)return '';if(typeof v==='string')return v;if(typeof v==='object')return String(v.txt||v.text||v.value||v.number||v.email||'');return String(v);}
function phoneOf(it){var raw=str(it.phone)||str(it.whatsapp)||str(it.mobile);var d=raw.replace(/[^\d]/g,'');if(!d)return '';if(d.indexOf('00')===0)d=d.slice(2);else if(d[0]==='0')d='44'+d.slice(1);return d.length>=10?d:'';}
function emailOf(it){var e=str(it.email);var m=/[\w.+-]+@[\w-]+\.[\w.-]+/.exec(e);return m?m[0]:'';}
function firstOf(it){var c=str(it.contact)||'';c=c.replace(/\(.*?\)/g,'').trim();var f=c.split(/\s+/)[0]||'';if(!/^[A-Za-z][A-Za-z'’-]+$/.test(f))return 'there';return f.charAt(0).toUpperCase()+f.slice(1);}
function openCard(c){var hit=null;Array.prototype.forEach.call(document.querySelectorAll('.client[data-client]'),function(e){if(!hit&&e.dataset.client===c&&!e.closest('.sheet')&&!e.closest('.wm-tl'))hit=e;});
  if(hit){hit.scrollIntoView({block:'center'});hit.click();return true;}return false;}
function isDone(c){try{return !!(window.WMDONE&&window.WMDONE.is(c));}catch(e){return false;}}

/* ================= 1. Quick replies ================= */
var DEF=[
 {id:'tpl_frost',order:1,title:'Window frosting: ask for sizes',text:'Hi {first},\n\nThank you for getting in touch with WrapMates. To quote your window frosting, could you send the width and height of each glass panel (in mm) and a photo of the glass? If you would like a logo, a pattern or a gap at eye level, just let me know.\n\nKind regards,\n{me}\nWrapMates'},
 {id:'tpl_van',order:2,title:'Van wrap: ask for details',text:'Hi {first},\n\nThank you for your enquiry. To prepare your quote, could you send:\n- the make, model and year of the van (and the registration if you have it)\n- a photo of each side and the rear\n- your logo, if you have one\n- what you would like: full wrap, part wrap or graphics only\n\nKind regards,\n{me}\nWrapMates'},
 {id:'tpl_photos',order:3,title:'Ask for photos',text:'Hi {first},\n\nCould you send a few photos so we can check everything before we go ahead? A clear photo of each side works best.\n\nThank you,\n{me}\nWrapMates'},
 {id:'tpl_follow',order:4,title:'Follow up a quote',text:'Hi {first},\n\nI just wanted to check you received our quote and whether you have any questions. We are happy to adjust anything to suit you.\n\nKind regards,\n{me}\nWrapMates'},
 {id:'tpl_book',order:5,title:'Book the installation',text:'Hi {first},\n\nGreat news: we are ready to book your installation. Which days work best for you this week or next? Please also confirm the address where the work will be done.\n\nKind regards,\n{me}\nWrapMates'},
 {id:'tpl_balance',order:6,title:'Balance due',text:'Hi {first},\n\nThank you again for choosing WrapMates. This is a friendly reminder that the remaining balance for your job is now due. Please let me know if you need the invoice again.\n\nKind regards,\n{me}\nWrapMates'}
];
var TPL={};try{TPL=JSON.parse(localStorage.getItem('wm-tpl')||'{}')||{};}catch(e){TPL={};}
function tpls(){var M={};DEF.forEach(function(d){M[d.id]=d;});Object.keys(TPL).forEach(function(id){M[id]=Object.assign({},M[id]||{},TPL[id],{id:id});});
  return Object.keys(M).map(function(k){return M[k];}).filter(function(x){return !x.deleted&&x.title;}).sort(function(a,b){return (a.order||99)-(b.order||99)||String(a.title).localeCompare(String(b.title));});}
function fill(text,it){var co=str(it.company)||'';return String(text||'').replace(/\{first\}/g,firstOf(it)).replace(/\{me\}/g,ME).replace(/\{company\}/g,co||it.client||'').replace(/\{client\}/g,it.client||'');}
function saveTpl(id,v){TPL[id]=Object.assign({},TPL[id]||{},v);try{localStorage.setItem('wm-tpl',JSON.stringify(TPL));}catch(e){}
  if(!DB)return Promise.reject(new Error('offline'));return Promise.resolve(DB.collection('reply_templates').doc(id).set(Object.assign({},TPL[id],{by:ME,at:new Date().toISOString()})));}
function replyPanel(client){var it=cardOf(client),panel=mk('div','wm-tl-p');panel.hidden=true;
  var head=mk('div','wm-tl-pl','Reply to '+client);panel.appendChild(head);
  var ch=mk('div','wm-tl-ch');panel.appendChild(ch);
  var ta=mk('textarea','wm-tl-ta');ta.rows=8;ta.placeholder='Choose a message above, then edit it here if you need to.';panel.appendChild(ta);
  var row=mk('div','wm-tl-a'),st=mk('span','wm-tl-m');
  var ph=phoneOf(it),em=emailOf(it);
  row.appendChild(btn('wm-tl-b go','Copy',function(){if(!ta.value)return;(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(ta.value):Promise.reject()).then(function(){st.textContent='Copied. Paste it in WhatsApp or the email.';},function(){ta.select();st.textContent='Press Ctrl+C to copy.';});}));
  if(ph)row.appendChild(btn('wm-tl-b','WhatsApp',function(){if(!ta.value)return;window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(ta.value),'_blank','noopener');}));
  if(em)row.appendChild(btn('wm-tl-b','Email',function(){if(!ta.value)return;window.open('mailto:'+encodeURIComponent(em)+'?subject='+encodeURIComponent('WrapMates')+'&body='+encodeURIComponent(ta.value),'_blank');}));
  row.appendChild(btn('wm-tl-b','Edit messages',function(){edit.hidden=!edit.hidden;if(!edit.hidden)paintEdit();}));
  row.appendChild(st);panel.appendChild(row);
  var edit=mk('div','wm-tl-ed');edit.hidden=true;panel.appendChild(edit);
  function paintCh(){ch.textContent='';tpls().forEach(function(x){ch.appendChild(btn('wm-tl-o',x.title,function(b){Array.prototype.forEach.call(ch.children,function(y){y.classList.toggle('on',y===b);});ta.value=fill(x.text,it);st.textContent='';}));});}
  function paintEdit(){edit.textContent='';edit.appendChild(mk('div','wm-tl-pl','Edit the messages (shared with the whole team). Use {first} for the client\'s first name and {me} for your name.'));
    tpls().concat([{id:'',title:'',text:'',order:99}]).forEach(function(x){var r=mk('div','wm-tl-er');var ti=mk('input','wm-tl-in');ti.value=x.title||'';ti.placeholder=x.id?'Title':'New message: title';
      var tx=mk('textarea','wm-tl-ta');tx.rows=4;tx.value=x.text||'';tx.placeholder='Message';var s2=mk('span','wm-tl-m');var a=mk('div','wm-tl-a');
      a.appendChild(btn('wm-tl-b go',x.id?'Save':'Add',function(b){if(!ti.value.trim()||!tx.value.trim()){s2.textContent='Write a title and a message.';return;}b.disabled=true;var id=x.id||nid('tpl_');
        saveTpl(id,{title:ti.value.trim(),text:tx.value,order:x.order||99,deleted:false}).then(function(){s2.textContent='Saved.';paintCh();if(!x.id)paintEdit();},function(){s2.textContent='Saved on this computer only (offline).';paintCh();}).then(function(){b.disabled=false;});}));
      if(x.id)a.appendChild(btn('wm-tl-b','Delete',function(b){if(!confirm('Delete the message "'+x.title+'" for everyone?'))return;b.disabled=true;saveTpl(x.id,{deleted:true,title:x.title}).catch(function(){}).then(function(){paintCh();paintEdit();});}));
      a.appendChild(s2);r.appendChild(ti);r.appendChild(tx);r.appendChild(a);edit.appendChild(r);});}
  panel.__paint=paintCh;paintCh();return panel;}

/* ================= 3. Reminders ================= */
var REM={};try{REM=JSON.parse(localStorage.getItem('wm-rem')||'{}')||{};}catch(e){REM={};}
function rems(){return Object.keys(REM).map(function(id){var v=REM[id]||{};v.id=id;return v;});}
function dueMe(){var now=Date.now();return rems().filter(function(r){return r['for']===ME&&r.status!=='done'&&(Date.parse(r.due)||0)<=now;}).sort(function(a,b){return String(a.due).localeCompare(String(b.due));});}
function soonMe(){var now=Date.now();return rems().filter(function(r){return r['for']===ME&&r.status!=='done'&&(Date.parse(r.due)||0)>now;}).sort(function(a,b){return String(a.due).localeCompare(String(b.due));});}
function remOf(c){return rems().filter(function(r){return r.client===c&&r.status!=='done';});}
window.WMREMIND={me:ME,dueMe:dueMe,soonMe:soonMe,remOf:remOf};
function writeRem(id,v,merge){REM[id]=Object.assign({},REM[id]||{},v);try{localStorage.setItem('wm-rem',JSON.stringify(REM));}catch(e){}paint();
  if(!DB)return Promise.reject(new Error('offline'));var ref=DB.collection('reminders').doc(id);return Promise.resolve(merge?ref.update(v):ref.set(v));}
function at9(days){var d=new Date();d.setDate(d.getDate()+days);d.setHours(9,0,0,0);return d;}
function remPanel(client){var panel=mk('div','wm-tl-p');panel.hidden=true;panel.appendChild(mk('div','wm-tl-pl','Remind me about '+client+':'));
  var when=null,ch=mk('div','wm-tl-ch');
  [['In 2 hours',function(){return new Date(Date.now()+2*3600e3);}],['Tomorrow',function(){return at9(1);}],['In 2 days',function(){return at9(2);}],['In 3 days',function(){return at9(3);}],['Next week',function(){return at9(7);}]].forEach(function(o){
    ch.appendChild(btn('wm-tl-o',o[0],function(b){when=o[1]();dt.value='';Array.prototype.forEach.call(ch.children,function(y){y.classList.toggle('on',y===b);});upd();}));});
  var dt=mk('input','wm-tl-in');dt.type='date';dt.title='Or choose a day';dt.addEventListener('change',function(){if(dt.value){var p=dt.value.split('-');when=new Date(+p[0],+p[1]-1,+p[2],9,0,0);Array.prototype.forEach.call(ch.children,function(y){y.classList.remove('on');});upd();}});ch.appendChild(dt);
  panel.appendChild(ch);var nt=mk('input','wm-tl-in wide');nt.placeholder='What to do then? (optional, e.g. chase the quote)';panel.appendChild(nt);
  var row=mk('div','wm-tl-a'),st=mk('span','wm-tl-m'),go=btn('wm-tl-b go','Set reminder',function(){if(!when)return;go.disabled=true;
    writeRem(nid('r_'),{client:client,'for':ME,by:ME,due:when.toISOString(),note:nt.value.slice(0,500),status:'open',at:new Date().toISOString()},false)
      .then(function(){st.textContent='Done. '+client+' comes back at the top '+day(when.toISOString())+'.';},function(){st.textContent='Saved on this computer only (offline).';})
      .then(function(){when=null;nt.value='';dt.value='';Array.prototype.forEach.call(ch.children,function(y){y.classList&&y.classList.remove('on');});upd();cur();setTimeout(function(){panel.hidden=true;st.textContent='';},2500);});});
  row.appendChild(go);row.appendChild(st);panel.appendChild(row);var now=mk('div','wm-tl-now');panel.appendChild(now);
  function upd(){go.disabled=!when;go.textContent=when?'Remind me '+day(when.toISOString())+(when.getHours()!==9||when.getMinutes()?' at '+t(when.toISOString()).slice(6):''):'Choose when first';}
  function cur(){var o=remOf(client);now.textContent=o.length?o.map(function(r){return 'Reminder for '+r['for']+' '+day(r.due)+(r.note?': '+r.note:'');}).join('\n'):'';}
  panel.__paint=cur;upd();cur();return panel;}

/* ================= the bar and the boxes at the top of the page ================= */
var bar=null,remBox=null,team=null;
function place(){var pp=document.getElementById('people');if(!pp||!pp.parentNode)return false;
  if(!bar||!bar.isConnected){bar=mk('div','wm-tl-bar');bar.id='wm-tl-bar';
    var sb=btn('wm-tl-sb','',function(){openSearch();});sb.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
    sb.appendChild(mk('span',null,'Search clients'));sb.appendChild(mk('kbd',null,'Ctrl K'));bar.appendChild(sb);
    if(ME==='Christian')bar.appendChild(btn('wm-tl-sb','Team',function(b){var on=team.hidden;team.hidden=!on;b.setAttribute('aria-pressed',String(on));try{localStorage.setItem('wm-team-open',on?'1':'0');}catch(e){}if(on)paintTeam();}));
    pp.parentNode.insertBefore(bar,(document.getElementById('wm-ho')&&document.getElementById('wm-ho').parentNode===pp.parentNode)?document.getElementById('wm-ho'):pp);}
  if(!remBox||!remBox.isConnected){remBox=mk('section','wm-tl-rem');remBox.setAttribute('aria-live','polite');bar.parentNode.insertBefore(remBox,bar.nextSibling);}
  if(ME==='Christian'&&(!team||!team.isConnected)){team=mk('section','wm-tl-team');var open=false;try{open=localStorage.getItem('wm-team-open')==='1';}catch(e){}team.hidden=!open;bar.parentNode.insertBefore(team,bar.nextSibling);
    var tb=bar.querySelectorAll('.wm-tl-sb')[1];if(tb)tb.setAttribute('aria-pressed',String(open));}
  return true;}
function paintRem(){if(!place())return;var d=dueMe(),s=soonMe();remBox.textContent='';remBox.hidden=!d.length;if(!d.length)return;
  remBox.appendChild(mk('h3',null,'Reminders ('+d.length+')'));
  d.forEach(function(r){var row=mk('div','wm-tl-r');var top=mk('div','wm-tl-t');var m=mk('span','wm-tl-m');
    top.appendChild(btn('wm-tl-c',r.client,function(){if(!openCard(r.client))m.textContent='This client is not on this page any more.';}));top.appendChild(mk('span','wm-tl-w','set '+t(r.at)+' for '+day(r.due)));row.appendChild(top);
    if(r.note)row.appendChild(mk('p','wm-tl-n',r.note));var a=mk('div','wm-tl-a');
    a.appendChild(btn('wm-tl-b go','Done',function(b){b.disabled=true;writeRem(r.id,{status:'done',done_at:new Date().toISOString()},true).catch(function(){});}));
    a.appendChild(btn('wm-tl-b','Tomorrow again',function(b){b.disabled=true;writeRem(r.id,{due:at9(1).toISOString()},true).catch(function(){});}));
    a.appendChild(m);row.appendChild(a);remBox.appendChild(row);});}

/* ================= 2. Team panel (Christian) ================= */
function paintTeam(){if(!team||team.hidden)return;team.textContent='';team.appendChild(mk('h3',null,'Team today'));
  var blocks=[['Christian',rdJ('report-data')],['Mark and Lincoln',rdJ('report-data-mark')],['Alessandro',rdJ('report-data-alessandro')]];
  var H=window.WMHANDOFF&&window.WMHANDOFF.all?window.WMHANDOFF.all():[];var grid=mk('div','wm-tl-grid');
  blocks.forEach(function(b){var L=items(b[1]).filter(function(x){return !isDone(x.it.client);}),seen={},n=0,nw=0,wt=0,bad=0,old=null;
    L.forEach(function(x){var it=x.it;if(seen[it.client])return;seen[it.client]=1;n++;if(/^new enquir/i.test(x.sec))nw++;var w=typeof it.waiting==='string'?it.waiting:'';
      if(w&&w!=='waiting_on_client'){wt++;var m=/(\d{1,2})\/(\d{1,2})/.exec(w);if(m){var dd=new Date(new Date().getFullYear(),+m[2]-1,+m[1]);if(dd>new Date())dd.setFullYear(dd.getFullYear()-1);if(!old||dd<old.d)old={d:dd,c:it.client,w:w};}}
      if(it.wait_level==='bad')bad++;});
    var names=b[0]==='Mark and Lincoln'?['Mark','Lincoln']:[b[0]];
    var ho=H.filter(function(h){return h.status!=='done'&&names.indexOf(h.to)>=0;}),rm=rems().filter(function(r){return r.status!=='done'&&names.indexOf(r['for'])>=0&&(Date.parse(r.due)||0)<=Date.now();});
    var c=mk('div','wm-tl-card');c.appendChild(mk('b',null,b[0]));
    if(!b[1]){c.appendChild(mk('p','wm-tl-w','No list yet.'));grid.appendChild(c);return;}
    var ul=mk('ul');[[n,'clients on the list'],[nw,'new enquiries'],[wt,'waiting on us'],[bad,'waiting too long'],[ho.length,'passed to them, not done'],[rm.length,'reminders due']].forEach(function(r){var li=mk('li'+'',r[0]&&(r[1]==='waiting too long'||r[1]==='passed to them, not done')?'hot':null);li.appendChild(mk('strong',null,String(r[0])));li.appendChild(document.createTextNode(' '+r[1]));ul.appendChild(li);});c.appendChild(ul);
    if(old)c.appendChild(mk('p','wm-tl-w','Waiting longest: '+old.c+' ('+old.w+')'));
    if(ho.length)c.appendChild(mk('p','wm-tl-w','Not done yet: '+ho.slice(0,4).map(function(h){return h.client+' ('+h.to+', '+t(h.at).slice(0,5)+')';}).join(', ')));
    var view=b[0]==='Christian'?'christian':b[0]==='Alessandro'?'alessandro':'mark';if(view!=='christian'){var a=mk('a','wm-tl-lk','Open '+(view==='mark'?'Mark\'s':'Alessandro\'s')+' page');a.href='#'+view;c.appendChild(a);}
    grid.appendChild(c);});
  team.appendChild(grid);}

/* ================= 4. Search (Ctrl+K) ================= */
var sOv=null;
function openSearch(){if(sOv){sOv.hidden=false;sOv.querySelector('input').select();sOv.querySelector('input').focus();if(window.__wmSearchRun)window.__wmSearchRun();return;}
  sOv=mk('div','wm-tl-sov');sOv.setAttribute('role','dialog');sOv.setAttribute('aria-label','Search clients');
  var bx=mk('div','wm-tl-sbx'),inp=mk('input','wm-tl-sin');inp.type='search';inp.placeholder='Type a client, person, company, phone or email…';inp.setAttribute('aria-label','Search clients');
  var ul=mk('ul','wm-tl-sres');ul.setAttribute('role','listbox');var hint=mk('div','wm-tl-shint','Enter opens the card · Esc closes');bx.appendChild(inp);bx.appendChild(ul);bx.appendChild(hint);sOv.appendChild(bx);document.body.appendChild(sOv);
  sOv.addEventListener('mousedown',function(e){if(e.target===sOv)closeS();});
  inp.addEventListener('input',run);inp.addEventListener('keydown',function(e){var L=ul.children,i=Array.prototype.findIndex.call(L,function(x){return x.classList.contains('on');});
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!L.length)return;if(i>=0)L[i].classList.remove('on');i=e.key==='ArrowDown'?Math.min(L.length-1,i+1):Math.max(0,i-1);L[i].classList.add('on');L[i].scrollIntoView({block:'nearest'});}
    else if(e.key==='Enter'){e.preventDefault();var x=L[i>=0?i:0];if(x)x.click();}
    else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeS();}});
  function run(){var q=inp.value.trim().toLowerCase(),qd=q.replace(/[^\d]/g,'');ul.textContent='';var seen={},res=[];
    var onPage={};Array.prototype.forEach.call(document.querySelectorAll('.client[data-client]'),function(e){if(!e.closest('.sheet'))onPage[e.dataset.client]=1;});
    items(rdJ('report-data')).forEach(function(x){var it=x.it;if(seen[it.client])return;seen[it.client]=1;
      var hay=[it.client,str(it.contact),str(it.company),str(it.email),str(it.title)].join(' ').toLowerCase(),ph=(str(it.phone)).replace(/[^\d]/g,'');
      var sc=!q?1:it.client.toLowerCase().indexOf(q)===0?4:it.client.toLowerCase().indexOf(q)>=0?3:hay.indexOf(q)>=0?2:(qd.length>=4&&ph.indexOf(qd.replace(/^44/,'0'))>=0||qd.length>=4&&ph.indexOf(qd)>=0)?2:0;
      if(sc&&onPage[it.client])res.push({it:it,sec:x.sec,sc:sc});});
    res.sort(function(a,b){return b.sc-a.sc||a.it.client.localeCompare(b.it.client);});
    res.slice(0,30).forEach(function(r,i){var li=mk('li','wm-tl-sr'+(i===0?' on':''));li.setAttribute('role','option');li.appendChild(mk('b',null,r.it.client));
      var sub=[str(r.it.contact),r.sec,isDone(r.it.client)?'done':''].filter(Boolean).join(' · ');if(sub)li.appendChild(mk('span',null,sub));
      li.addEventListener('click',function(){closeS();setTimeout(function(){openCard(r.it.client);},30);});ul.appendChild(li);});
    if(!res.length)ul.appendChild(mk('li','wm-tl-sno',q?'No client on this page matches "'+inp.value.trim()+'". Old clients: use the search in the page menu.':'No clients on this page.'));}
  window.__wmSearchRun=run;run();inp.focus();}
function closeS(){if(sOv)sOv.hidden=true;}
window.__wmOpenSearch=function(){openSearch();return true;};
document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==='k'||e.key==='K')){e.preventDefault();e.stopPropagation();openSearch();}},true);

/* ================= buttons on the client sheet ================= */
function enhance(sh){if(!sh||sh.__wmTl)return;var n=0;(function tryIt(){if(!sh.isConnected)return;var dn=sh.querySelector('.wx-done[data-client]');
  if(!dn){if(++n<40)setTimeout(tryIt,150);return;}if(sh.__wmTl)return;sh.__wmTl=true;var client=dn.dataset.client;if(!client)return;
  var acts=dn.parentNode,rp=replyPanel(client),mp=remPanel(client);
  var rb=btn('wm-tl-pass','Replies',function(){rp.hidden=!rp.hidden;mp.hidden=true;}),mb=btn('wm-tl-pass','Remind me',function(){mp.hidden=!mp.hidden;rp.hidden=true;});
  acts.insertBefore(rb,dn.nextSibling);acts.insertBefore(mb,rb.nextSibling);
  acts.parentNode.insertBefore(mp,acts.nextSibling);acts.parentNode.insertBefore(rp,acts.nextSibling);
  sh.__wmTlPaint=function(){if(rp.__paint)rp.__paint();if(mp.__paint)mp.__paint();};})();}

function paint(){paintRem();paintTeam();Array.prototype.forEach.call(document.querySelectorAll('.sheet'),function(s){if(s.__wmTlPaint)s.__wmTlPaint();});}
window.WMREMIND.paint=paint;

var css='.wm-tl-bar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}'+
'.wm-tl-sb{display:inline-flex;align-items:center;gap:8px;font:inherit;font-size:13px;font-weight:600;border:1px solid #D1D5DB;border-radius:999px;padding:6px 14px;background:#fff;color:#0E1634;cursor:pointer}'+
'.wm-tl-sb:hover{border-color:#F68720}.wm-tl-sb[aria-pressed=true]{background:#0E1634;color:#fff;border-color:#0E1634}.wm-tl-sb kbd{font:inherit;font-size:11px;font-weight:600;color:#6b7280;border:1px solid #E5E7EB;border-radius:6px;padding:0 5px}'+
'.wm-tl-sb:focus-visible,.wm-tl-b:focus-visible,.wm-tl-o:focus-visible,.wm-tl-pass:focus-visible,.wm-tl-c:focus-visible{outline:2px solid #F68720;outline-offset:2px}'+
'.wm-tl-rem,.wm-tl-team{margin:0 0 14px;padding:12px 14px;border-radius:14px;background:#F2EEFB;border:1px solid #C9B2F0}.wm-tl-rem[hidden],.wm-tl-team[hidden]{display:none}'+
'.wm-tl-team{background:#F4F6FB;border-color:#D5DBEA}.wm-tl-rem h3,.wm-tl-team h3{margin:0 0 8px;font-size:14px;font-weight:600;color:#0E1634}'+
'.wm-tl-r{padding:8px 10px;margin:6px 0;border-radius:10px;background:#fff;border:1px solid #E2D8F5}.wm-tl-t{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}'+
'.wm-tl-c{all:unset;cursor:pointer;font-weight:600;color:#0E1634;text-decoration:underline;text-underline-offset:2px}.wm-tl-w{font-size:12.5px;color:#6b7280;margin:4px 0 0}'+
'.wm-tl-n{margin:5px 0 0;white-space:pre-wrap;font-size:13.5px;color:#111827}.wm-tl-a{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:7px}.wm-tl-m{font-size:12.5px;color:#B45309}'+
'.wm-tl-b{font:inherit;font-size:12.5px;font-weight:600;border:1px solid #D1D5DB;border-radius:999px;padding:4px 12px;background:#fff;color:#0E1634;cursor:pointer}.wm-tl-b.go{background:#F68720;border-color:#F68720}.wm-tl-b:disabled{opacity:.6;cursor:default}'+
'.wm-tl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}.wm-tl-card{background:#fff;border:1px solid #E5E7EB;border-radius:12px;padding:10px 12px}'+
'.wm-tl-card b{font-size:14px;color:#0E1634}.wm-tl-card ul{list-style:none;margin:6px 0 0;padding:0;font-size:13px;color:#374151}.wm-tl-card li{padding:1px 0}.wm-tl-card li strong{display:inline-block;min-width:24px;color:#0E1634}.wm-tl-card li.hot strong{color:#C2410C}'+
'.wm-tl-lk{display:inline-block;margin-top:6px;font-size:12.5px;font-weight:600;color:#C2410C}'+
'.wm-tl-pass{font:inherit;font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:4px 12px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;margin-left:6px}.wm-tl-pass:hover{background:rgba(255,255,255,.2)}'+
'.wm-tl-p{margin:8px 0 4px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#E9ECF5;font-size:13px}.wm-tl-p[hidden],.wm-tl-ed[hidden]{display:none}'+
'.wm-tl-pl{font-weight:600;margin-bottom:6px}.wm-tl-ch{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px}'+
'.wm-tl-o{font:inherit;font-size:12.5px;font-weight:600;border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:4px 12px;background:transparent;color:#fff;cursor:pointer}.wm-tl-o.on{background:#F68720;border-color:#F68720;color:#0E1634}'+
'.wm-tl-ta,.wm-tl-in{box-sizing:border-box;font:inherit;font-size:13px;padding:7px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.3);background:rgba(14,22,52,.6);color:#fff}.wm-tl-ta{width:100%;resize:vertical}.wm-tl-in.wide{width:100%}'+
'.wm-tl-in[type=date]{color-scheme:dark;padding:4px 8px}'+
'.wm-tl-p .wm-tl-b{border-color:rgba(255,255,255,.3);background:transparent;color:#fff}.wm-tl-p .wm-tl-b.go{background:#F68720;border-color:#F68720;color:#0E1634}.wm-tl-p .wm-tl-m{color:#F6C48F}'+
'.wm-tl-now{margin-top:6px;font-size:12px;color:#F6C48F;white-space:pre-wrap}.wm-tl-now:empty{display:none}'+
'.wm-tl-ed{margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.2)}.wm-tl-er{display:grid;gap:5px;margin:0 0 12px}'+
'.wm-tl-sov{position:fixed;inset:0;z-index:2147483000;background:rgba(14,22,52,.45);display:flex;align-items:flex-start;justify-content:center;padding-top:10vh}.wm-tl-sov[hidden]{display:none}'+
'.wm-tl-sbx{width:min(640px,92vw);background:#fff;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.3);overflow:hidden;font-family:inherit}'+
'.wm-tl-sin{width:100%;box-sizing:border-box;border:0;border-bottom:1px solid #E5E7EB;padding:14px 16px;font:inherit;font-size:16px;outline:none}'+
'.wm-tl-sres{list-style:none;margin:0;padding:6px;max-height:55vh;overflow:auto}.wm-tl-sr{display:flex;flex-direction:column;gap:1px;padding:8px 10px;border-radius:8px;cursor:pointer}'+
'.wm-tl-sr b{font-size:14px;color:#0E1634}.wm-tl-sr span{font-size:12.5px;color:#6b7280}.wm-tl-sr.on,.wm-tl-sr:hover{background:#FFF1E3}.wm-tl-sno{padding:10px;color:#6b7280;font-size:13px}'+
'.wm-tl-shint{padding:7px 14px;border-top:1px solid #E5E7EB;font-size:11.5px;color:#6b7280}';
var st=document.createElement('style');st.id='wm-tl-css';st.textContent=css;(document.head||document.documentElement).appendChild(st);

function hook(){if(!(window.claude&&claude.use))return false;claude.use('db').then(function(db){if(!db)return;DB=db;
  try{db.collection('reminders').onSnapshot(function(q){var M={};q.docs.forEach(function(d){var v=d.data()||{};if(v.client&&v['for'])M[d.id]=v;});REM=M;try{localStorage.setItem('wm-rem',JSON.stringify(REM));}catch(e){}paint();},function(){});}catch(e){}
  try{db.collection('reply_templates').onSnapshot(function(q){var M={};q.docs.forEach(function(d){M[d.id]=d.data()||{};});TPL=M;try{localStorage.setItem('wm-tpl',JSON.stringify(TPL));}catch(e){}paint();},function(){});}catch(e){}},function(){});return true;}
if(!hook()){var hn=0,ht=setInterval(function(){if(hook()||++hn>40)clearInterval(ht);},250);}
try{new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType!==1)return;if(n.classList&&n.classList.contains('sheet'))enhance(n);else if(n.querySelector&&n.querySelector('.wx-done[data-client]')){var s=n.closest&&n.closest('.sheet');if(s)enhance(s);}});});}).observe(document.body,{childList:true,subtree:true});}catch(e){}
setInterval(function(){if(!document.hidden)paintRem();},60000); /* reminders fall due while the page is open */
function start(){place();paint();Array.prototype.forEach.call(document.querySelectorAll('.sheet'),enhance);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else setTimeout(start,0);
}catch(e){try{console.error('wm-tools',e);}catch(_){}}})();
