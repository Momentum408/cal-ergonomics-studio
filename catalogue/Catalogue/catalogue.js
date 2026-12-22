'use strict';
const assetRoot = new URL('.', document.currentScript.src);
const $ = selector => document.querySelector(selector);
const journey = $('.journey');
const stage = $('.stage');
const lineup = $('.lineup');
const phoneGallery = matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px)');
const storyMore = $('.story-more');
storyMore.addEventListener('click', () => {
  storyMore.setAttribute('aria-expanded', String(storyMore.getAttribute('aria-expanded') !== 'true'));
});
const dialog = $('#inspector');
const tourDialog = $('#catalogue-tour');
const filmDialog = $('#chair-film');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const colors = ['#d1e2d9','#ecddbb','#cbdcd0','#e2d5cc','#cbd4d6'];
const familyPicker = $('#product-family');
const requestedFamily = new URLSearchParams(location.search).get('category');
const family = Object.hasOwn(furnitureCollections, requestedFamily) ? furnitureCollections[requestedFamily] : null;
const products = family ? family.products : chairCatalogue;
const itemDialog = $('#furniture-detail');
const cataloguePath = location.pathname;
familyPicker.value = family ? requestedFamily : 'chairs';
familyPicker.addEventListener('change', () => {
  // Product sections and manufacturers open their own scroll catalogs.
  if (familyPicker.value.includes('/')) { location.assign(new URL(familyPicker.value, location.href)); return; }
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.delete('category');
  if (familyPicker.value !== 'chairs') url.searchParams.set('category', familyPicker.value);
  location.assign(url);
});
if (family) {
  document.documentElement.classList.add('product-family');
  document.title = family.label+' catalogue · Cal Ergonomics';
  $('.catalogue-heading').textContent = family.label+' catalogue';
  journey.setAttribute('aria-label', family.maker+' '+family.label.toLowerCase()+' catalogue');
  $('#collection-nav').setAttribute('aria-label', 'Choose a product');
  $('.skip').textContent = 'Choose a product';
  $('.scene').setAttribute('aria-label', family.label+' collection');
  $('#previous').setAttribute('aria-label', 'Previous product');
  $('#next').setAttribute('aria-label', 'Next product');
  $('#open-photos').textContent = 'View product details';
  for (const id of ['categories', 'rotate-chair', 'open-detail', 'source']) $('#'+id).hidden = true;
  $('#nav-model').href = cataloguePath+'#truly/tour';
  $('.collection-brand').textContent = family.maker;
  $('footer span').textContent = 'Product photography by '+family.maker;
}
let collection = products.slice();
let active = -1;
let filter = 'All';
let scrollFrame = 0;
let staticPosition = 0;
let navTarget = null;
let inspected = null;
let partIndex = 0;
let photoIndex = 0;
let opener = null;
let tourOpener = null;
let touringChair = null;
let tourParentURL = null;
let tourClosing = false;
const configurations=new Map();
const stills=new Map();
const dollar=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
let viewer=null,paused=false,live=true;
function configuration(chair){
  if(configurations.has(chair.slug))return configurations.get(chair.slug);
  let saved;
  try{saved=JSON.parse(sessionStorage.getItem('cal-chair-v1-'+chair.slug));}catch{}
  if(handoff&&chair.slug===HANDOFF_SLUG)return fromProductPage(chair,saved);
  const shared=sharedConfig();
  if(shared?.ref){const r=parseReference(chair,shared.ref);if(r&&!r.left){saved={codes:r.codes,quantity:shared.q};sharedOpened={slug:chair.slug,unit:null,quantity:shared.q,version:'reference '+shared.ref};}}
  else if(shared&&shared.s===chair.slug){saved={codes:shared.c,quantity:shared.q};sharedOpened={slug:chair.slug,unit:shared.u,quantity:shared.q,version:shared.p};}
  const indices=chair.parts.map((group,i)=>{
    const c=saved?.codes?.[i];let idx=group.options.findIndex(o=>o.code===c);
    // links made before an option's id changed may carry OM's ordering code instead (e.g. TB133-1, TB133-3)
    if(idx<0&&c)idx=group.options.findIndex(o=>o.order&&String(o.order).toUpperCase()===String(c).toUpperCase());return idx>=0?idx:chair.defaults[i];
  });
  const quantity=Number.isInteger(saved?.quantity)&&saved.quantity>=1&&saved.quantity<=9999?saved.quantity:1;
  const cfg={indices,quantity,issues:saved?.issues||{}};configurations.set(chair.slug,cfg);
  // a restored session may hold a combination that is no longer valid: repair it the same way as a click
  if(saved&&!saved.handoff){const fixes=resolveConflicts(chair,-1);if(fixes.length&&sharedOpened&&sharedOpened.slug===chair.slug)sharedOpened.repairs=fixes;}
  return cfg;
}
// A configuration sent from the product page (handoff.js). It is applied exactly as picked: what the studio doesn't have stays
// listed as an issue, and a combination OM doesn't offer shows as a conflict. The chair that was here before can be brought back.
const HANDOFF_SLUG='truly';
let handoff=family?null:calHandoff.read(location.search),beforeHandoff=null;
if(handoff)history.replaceState(history.state,'',location.pathname+location.hash);
function fromProductPage(chair,saved){
  const {indices,issues}=calHandoff.toStudio(chair,handoff);
  const cfg={indices,issues,quantity:handoff.qty||1,handoff:true};configurations.set(chair.slug,cfg);
  const codes=indices.map((n,i)=>chair.parts[i].options[n].code);
  if(saved?.codes&&saved.codes.join()!==codes.join())beforeHandoff=saved;
  studioContext={room:handoff.room,line:handoff.line,model:handoff.model,opts:handoff.opts};
  try{sessionStorage.setItem('cal-studio-context',JSON.stringify(studioContext));}catch{}
  handoff=null;persist(chair);return cfg;
}
let studioContext=(()=>{
  let kept=null;try{kept=JSON.parse(sessionStorage.getItem('cal-studio-context'))||null;}catch{}
  const p=new URLSearchParams(location.search);
  if(p.get('cfg')||p.get('ref'))return {room:p.get('room')||'',line:p.get('line')||''};
  // a board line is only updated by the visit that opened it
  if(kept&&performance.getEntriesByType('navigation')[0]?.type==='navigate')kept.line='';
  return kept;
})();
const openIssues=chair=>Object.values(configuration(chair).issues||{});
function issueText(chair,x){
  return x.model?x.code+' isn\u2019t in 3D Studio. The chair shown is '+modelCode(chair)+', for reference only.'
    :x.group+' '+x.code+' isn\u2019t in 3D Studio, so it isn\u2019t shown here.';
}
// the way back: the same model, options, quantity and room on the product page
function productPageURL(chair){
  const cfg=configuration(chair),list=selection(chair),issues=cfg.issues||{},studio={},opts={};
  list.forEach((o,i)=>{const key=chair.parts[i].key,std=o.index===chair.defaults[i];if(!issues[key]&&(o.applies!==false||!std))studio[key]=o.code+(std?'*':'');});
  for(const x of Object.values(issues))if(!x.model)opts[x.group]=x.code;
  return '../products/'+chair.slug+'/index.html?'+calHandoff.write({model:issues.mechanism?.model?issues.mechanism.code:modelCode(chair,list),opts,studio,qty:cfg.quantity,room:$('#board-space').value,line:studioContext?.line})+'#builder';
}
function renderHandoff(chair){
  boardRooms();
  const box=$('#handoff'),back=$('#back-to-product'),cfg=configuration(chair),issues=Object.entries(cfg.issues||{});
  back.hidden=chair.slug!==HANDOFF_SLUG;if(!back.hidden)back.href=productPageURL(chair);
  box.replaceChildren();box.hidden=!issues.length&&!beforeHandoff;if(box.hidden)return;
  for(const [key,x] of issues){
    const p=document.createElement('p'),i=chair.parts.findIndex(q=>q.key===key),b=document.createElement('button');
    p.textContent=issueText(chair,x)+' ';b.type='button';
    b.textContent=i<0?'Leave it out':x.model?'Use '+modelCode(chair)+' instead':'Use '+shortLabel(chair.parts[i].options[cfg.indices[i]])+' instead';
    b.onclick=()=>{delete cfg.issues[key];persist(chair);renderQuote();$('#quote-heading').focus({preventScroll:true});};p.append(b);
    const a=document.createElement('a');a.href=productPageURL(chair);a.textContent='Keep '+x.code+' on the product page';p.append(' ',a);box.append(p);
  }
  if(beforeHandoff){
    const p=document.createElement('p'),b=document.createElement('button');p.textContent='This is the chair from the product page. ';b.type='button';b.textContent='Go back to my earlier 3D chair';
    b.onclick=()=>{const old=beforeHandoff;beforeHandoff=null;configurations.delete(chair.slug);try{sessionStorage.setItem('cal-chair-v1-'+chair.slug,JSON.stringify(old));}catch{}
      $('#quantity').value=configuration(chair).quantity;choosePart(partIndex);renderQuote();showMode(true);};p.append(b);box.append(p);
  }
}
let sharedOpened=null,sharedRead=false,sharedCache=null;
function sharedConfig(){
  if(sharedRead)return sharedCache;sharedRead=true;
  const params=new URLSearchParams(location.search),raw=params.get('cfg'),ref=params.get('ref');
  if(!raw&&ref){const q=+params.get('qty');sharedCache={ref,q:Number.isInteger(q)&&q>=1&&q<=9999?q:1};history.replaceState(history.state,'',location.pathname+location.hash);return sharedCache;}
  if(!raw)return null;
  try{const j=JSON.parse(decodeURIComponent(escape(atob(raw.replace(/-/g,'+').replace(/_/g,'/')))));if(+params.get('qty'))j.q=+params.get('qty');if(j&&j.v===1&&typeof j.s==='string'&&Array.isArray(j.c))sharedCache={s:j.s,c:j.c.map(String),q:Number.isInteger(j.q)&&j.q>=1&&j.q<=9999?j.q:1,u:Number(j.u)||null,p:String(j.p||'')};}catch{}
  history.replaceState(history.state,'',location.pathname+location.hash);
  return sharedCache;
}
const PUBLIC_BASE=/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname)?'https://momentum408.github.io/cal-ergonomics-studio':location.origin;
function shareURL(chair){
  const list=selection(chair),qty=configuration(chair).quantity,unit=list.reduce((s,o)=>s+o.upcharge,chair.basePrice);
  const j={v:1,s:chair.slug,c:list.map(o=>o.code),q:qty,u:unit,p:chair.priceVersion||'OM 2026 list'};
  const b=btoa(unescape(encodeURIComponent(JSON.stringify(j)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return PUBLIC_BASE+location.pathname+'?cfg='+b+'#'+chair.slug+'/inspect';
}
function refURL(chair){
  // short restore link from the printed configuration reference (also typed into ?ref= by hand)
  return PUBLIC_BASE+location.pathname+'?ref='+encodeURIComponent(nomenclature(chair,selection(chair)))+'&qty='+configuration(chair).quantity+'#'+chair.slug+'/inspect';
}
function specMeta(){
  const g=id=>(document.getElementById(id)?.value||'').trim(),sel=document.getElementById('board-space'),room=sel&&sel.value?sel.options[sel.selectedIndex].textContent:'';
  return {project:g('spec-project'),room,tag:g('spec-tag')};
}
function qrSVG(text){try{if(!window.qrcode)return '';const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:2,margin:0,scalable:true});}catch{return '';}}
function unitWith(chair,indices){
  const cfg=configuration(chair),keep=cfg.indices.slice();cfg.indices.splice(0,cfg.indices.length,...indices);
  const u=selection(chair).reduce((s,o)=>s+o.upcharge,chair.basePrice);cfg.indices.splice(0,cfg.indices.length,...keep);return u;
}
function selection(chair){
  const list=configuration(chair).indices.map((index,i)=>({...chair.parts[i].options[index],index,group:chair.parts[i].key}));
  const codes=chosenCodes(list);
  list.forEach((o,i)=>{
    const part=chair.parts[i];
    o.applies=partApplies(part,codes);
    if(part.priceBy&&o.prices){const price=o.prices[codes[part.priceBy]];o.offered=price!=null;o.upcharge=price??0;}
    if(!o.applies)o.upcharge=0;
  });
  return list;
}
function chosenCodes(list){return Object.fromEntries(list.filter(o=>o.group).map(o=>[o.group,o.code]));}
// Configuration reference -> options, so a printed or emailed reference can be typed back in (?ref=TY64a8-TYS-…)
function parseReference(chair,ref){
  if(!chair.modelCode||!chair.nomenclature)return null;
  ref=String(ref||'').trim().toUpperCase().replace(/\s+/g,'');const m=chair.modelCode.match(/^(.*)\{(\w+)\}(.*)$/);if(!m||!ref)return null;
  const mi=chair.parts.findIndex(p=>p.key===m[2]),codes=chair.defaults.map((n,i)=>chair.parts[i].options[n].code);
  const fits=(rest,t)=>rest===t||rest.startsWith(t+'-');
  const mo=chair.parts[mi].options.map(o=>[o,(m[1]+o.code+m[3]).toUpperCase()]).sort((a,b)=>b[1].length-a[1].length).find(([,t])=>fits(ref,t));
  if(!mo)return null;codes[mi]=mo[0].code;let rest=ref.slice(mo[1].length+1);
  for(const key of chair.nomenclature){
    const i=chair.parts.findIndex(p=>p.key===key);if(i<0||!rest)continue;
    if(!partApplies(chair.parts[i],Object.fromEntries(chair.parts.map((p,k)=>[p.key,codes[k]]))))continue;
    const hit=chair.parts[i].options.map(o=>[o,String(o.order??o.code).toUpperCase()]).filter(([,t])=>t).sort((a,b)=>b[1].length-a[1].length).find(([,t])=>fits(rest,t));
    if(hit){codes[i]=hit[0].code;rest=rest.slice(hit[1].length+1);}
  }
  return {codes,left:rest};
}
function partApplies(part,codes){return !part.when||Object.entries(part.when).every(([key,allowed])=>allowed.includes(codes[key]));}
function modelCode(chair,list=selection(chair)){
  if(!chair.modelCode)return chair.model;
  const codes=chosenCodes(list);
  return chair.modelCode.replace(/\{(\w+)\}/g,(_,key)=>codes[key]??'');
}
function nomenclature(chair,list){
  if(!chair.nomenclature)return '';
  const codes=chosenCodes(list),applies=Object.fromEntries(list.map(o=>[o.group,o.applies]));
  const byGroup=Object.fromEntries(list.map(o=>[o.group,o]));
  return [modelCode(chair,list),...chair.nomenclature.map(k=>byGroup[k]).filter(o=>o&&o.applies).map(o=>o.order??o.code).filter(Boolean)].join('-');
}
function conflicts(chair,list){
  const codes=chosenCodes(list),notes=[];
  list.forEach((o,i)=>{
    for(const [key,banned] of Object.entries(o.excludes||{})){
      if(banned.includes(codes[key])){const other=list.find(x=>x.group===key);notes.push(o.label+' is not offered with '+other.label+'.');}
    }
    if(o.applies&&o.offered===false){const by=list.find(x=>x.group===chair.parts[i].priceBy);notes.push(o.label+' is not offered as a '+by.label+' fabric.');}
  });
  return notes;
}
function persist(chair){
  const cfg=configuration(chair);
  try{sessionStorage.setItem('cal-chair-v1-'+chair.slug,JSON.stringify({codes:selection(chair).map(o=>o.code),quantity:cfg.quantity,issues:cfg.issues,handoff:cfg.handoff}));}catch{}
}
function mountModel(host,chair){
  viewer??=ChairOrbit.createViewer(assetRoot);
  return viewer.mount(host,chair,selection(chair));
}
function setPaused(value){
  paused=value;
  document.documentElement.classList.toggle('gallery-paused',paused);
  $('#gallery-orbit').hidden=!paused;lineup.hidden=paused;
  $('#rotate-chair').textContent=paused?'Resume scrolling':'Rotate in 3D';
  $('#rotate-chair').setAttribute('aria-pressed',String(paused));
  if(paused)mountModel($('#gallery-orbit'),collection[active]);else if(!dialog.open)viewer?.detach();
}
function keepPose(chair){
  if(!viewer?.panel.dataset.rendered?.startsWith(chair.slug+' '))return;
  const image=viewer.snapshot();if(!image)return;
  const img=lineup.querySelector('[data-model="'+chair.slug+'"] img');
  if(img)img.src=image;stills.set(chair.slug,image);
}
const designFilm=$('#design-film'),motionControl=$('#design-motion');
const portraitChair = matchMedia('(max-width: 900px) and (orientation: portrait)');
const wideChairPoster = designFilm.poster;
function selectChairPoster() {
  designFilm.poster = portraitChair.matches ? designFilm.dataset.phonePoster : wideChairPoster;
}
selectChairPoster();
portraitChair.addEventListener('change', () => { selectChairPoster(); syncDesignFilm(); });
let designInView=false, designMotion=!reduce.matches;
function paintMotionControl(){
  motionControl.textContent=designFilm.paused?'Play background film':'Pause background film';
}
function syncDesignFilm(){
  const onCanvas=false; // one chair in the configurator: the studio film plays in the showroom, not behind the model
  designFilm.hidden=!onCanvas;motionControl.hidden=!onCanvas;
  if(onCanvas&&designInView&&!document.hidden&&designMotion){
    const src = portraitChair.matches ? designFilm.dataset.phoneSrc : designFilm.dataset.src;
    if(designFilm.getAttribute('src') !== src) designFilm.src=src;
    if(designFilm.paused)designFilm.play().catch(paintMotionControl);
  }else designFilm.pause();
  paintMotionControl();
}
motionControl.onclick=()=>{designMotion=designFilm.paused;syncDesignFilm();};
for(const event of ['play','pause'])designFilm.addEventListener(event,paintMotionControl);
new IntersectionObserver(entries=>{designInView=entries[0].isIntersecting;syncDesignFilm();}).observe($('.object-view'));
document.addEventListener('visibilitychange',syncDesignFilm);
reduce.addEventListener('change',()=>{designMotion=!reduce.matches;syncDesignFilm();});
function showMode(model){
  live=model;
  $('#detail-orbit').hidden=!model;$('.photo-floor').hidden=model;$('#views').hidden=model;
  $('#live-mode').setAttribute('aria-pressed',String(model));$('#photos-mode').setAttribute('aria-pressed',String(!model));
  $('#cad-note').textContent=model?(inspected.slug==='truly'?'Truly. visualization model built from OM\u2019s own 3D CAD. Options, fabrics and prices are taken from OM\u2019s online configurator data and July 2026 price list; confirm codes on OM\u2019s order worksheet.':'OM CAD with illustrative finishes and fittings.'):'OM reference photography shows the pictured factory configuration.';if(model&&inspected.slug==='truly'&&chosenCodes(selection(inspected)).seatFabric==='COM')$('#cad-note').textContent+=' Seat shown in a neutral illustrative weave (COM, customer\u2019s own material).';
  $('#lift-demo').hidden=!(model&&inspected.slug==='truly');
  syncDesignFilm();
  if(model)mountModel($('#detail-orbit'),inspected);
}
// Specifications and OM's own files (CAD, Revit, certificates), each fact tagged with the OM document it comes from.
function renderResources(chair){
  const sec=$('#resources');if(sec.dataset.slug===chair.slug)return;sec.dataset.slug=chair.slug;sec.hidden=!chair.specs&&!chair.resources;if(sec.hidden)return;
  const dl=$('#spec-facts');dl.replaceChildren();
  (chair.specs||[]).forEach(([k,v,src])=>{const d=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd'),s=document.createElement('small');dt.textContent=k;dd.textContent=v;s.textContent=src;dd.append(s);d.append(dt,dd);dl.append(d);});
  const box=$('#resource-links');box.replaceChildren();const groups=new Map();
  (chair.resources||[]).forEach(r=>{if(!groups.has(r[0]))groups.set(r[0],[]);groups.get(r[0]).push(r);});
  for(const [g,list] of groups){const d=document.createElement('div'),h=document.createElement('h4'),ul=document.createElement('ul');h.textContent=g;
    list.forEach(([,label,url,kind])=>{const li=document.createElement('li'),a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=label;const k=document.createElement('span');k.textContent=kind;a.append(' ',k);li.append(a);ul.append(li);});d.append(h,ul);box.append(d);}
  const note=$('#resources-note');note.replaceChildren('Files open from OM Seating\u2019s site; links checked '+(chair.resourcesChecked||'')+'. ');
  if(chair.resourcesPage){const a=document.createElement('a');a.href=chair.resourcesPage;a.target='_blank';a.rel='noopener';a.textContent='All '+chair.name+' resources at OM \u2197';note.append(a);}
}
function renderQuote(){markInactiveTabs();renderHandoff(inspected);renderChangeLog();queueMicrotask(()=>['#quote-lines','#unit-price','#shared-note','#quote-warning','#change-log','#sample-name','#part-note','#spec-facts','.inspect-heading'].forEach(q=>noBreakCodes(document.querySelector(q))));
  renderResources(inspected);
  const selected=selection(inspected),qty=configuration(inspected).quantity;
  const unit=selected.reduce((sum,o)=>sum+o.upcharge,inspected.basePrice);
  const code=modelCode(inspected,selected),spec=nomenclature(inspected,selected),notes=[...openIssues(inspected).map(x=>issueText(inspected,x)),...conflicts(inspected,selected)];
  $('#detail-title').textContent=inspected.name+' '+code;
  $('#spec-line').hidden=!spec;$('#spec-code').textContent=notes.length?(openIssues(inspected).length?'Needs your choice: see the note above':'Not orderable: resolve the conflict below'):'Configuration reference '+spec;$('#share-spec').hidden=!!notes.length;
  $('#copy-spec').hidden=!!notes.length;$('#print-spec').hidden=!!notes.length;$('#request-quote').hidden=!!notes.length;$('#board-add').hidden=!!notes.length||!BOARD_IDS[inspected.slug];boardRooms();renderBoardButton();$('#request-quote').href=quoteMail(inspected);
  $('#sticky-price').textContent=notes.length?(openIssues(inspected).length?'Needs your choice':'Not orderable: resolve the conflict'):dollar.format(unit)+' each \u00b7 '+qty+(qty>1?' chairs \u00b7 ':' chair \u00b7 ')+dollar.format(unit*qty)+' list';
  $('#quote-bar-total').textContent=notes.length?(openIssues(inspected).length?'Needs your choice':'Not orderable'):dollar.format(selected.reduce((s,o)=>s+o.upcharge,inspected.basePrice)*qty)+' list \u00b7 '+qty+(qty>1?' chairs':' chair');
  const lines=$('#quote-lines');lines.replaceChildren();
  function row(what,amount,part){const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=what;dd.textContent=amount;div.append(dt,dd);if(part!=null){const ed=document.createElement('button');ed.type='button';ed.className='edit-line';ed.textContent='Edit';ed.setAttribute('aria-label','Edit '+inspected.parts[part].label);ed.onclick=()=>{choosePart(part);const t=$('.part-tabs [data-part="'+part+'"]');$('.components').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});t?.focus({preventScroll:true});};dt.append(' ',ed);}lines.append(div);}
  // OM prices model and mechanism together (e.g. TY64a8 $1,040), so the control is folded into the first line
  const mech=inspected.modelCode?selected.find(o=>o.group==='mechanism'):null;
  row(inspected.modelCode?'Model & mechanism · '+code:inspected.model+' base',dollar.format(inspected.basePrice+(mech?mech.upcharge:0)));
  selected.forEach((o,i)=>{if(o.applies!==false)row(inspected.parts[i].label+' · '+optLabel(o,selected),o===mech?'In model price':o.upcharge?(o.upcharge>0?'+':'\u2212')+dollar.format(Math.abs(o.upcharge)):(o.priceNote||'Included'),i);});
  if(spec){row('Configuration reference (verify on OM\u2019s order worksheet)',spec);lines.lastElementChild.classList.add('code-row');}
  const sn=$('#shared-note');
  if(sharedOpened&&sharedOpened.slug===inspected.slug){const now=unit;sn.hidden=false;sn.textContent='Shared configuration \u00b7 '+inspected.manufacturer+' '+inspected.name+' '+code+' \u00b7 '+qty+(qty>1?' chairs':' chair')+' \u00b7 Estimated list '+dollar.format(now*qty)+' \u00b7 Based on '+(inspected.priceVersion||'OM 2026 list pricing')+'.'+(sharedOpened.unit&&sharedOpened.unit!==now?' List price changed since it was shared: was '+dollar.format(sharedOpened.unit)+' each, now '+dollar.format(now)+'.':'')+' Restored: every option and the quantity'+(sharedOpened.unit?', checked against the price when it was shared':'')+'. Not included: the sender\u2019s project name, tag and substitution history.'+(sharedOpened.repairs?' This link held a combination that is no longer orderable, so it was changed: '+sharedOpened.repairs.join(' '):'');}else sn.hidden=true;
  const warn=$('#quote-warning');
  warn.textContent=notes.join(' ');warn.hidden=!notes.length;
  $('#quote-total').classList.toggle('void',!!notes.length);
  $('#quote-total').textContent=dollar.format(unit*qty);$('#unit-price').textContent=dollar.format(unit)+' per chair × '+qty;
  $('#quote-basis').textContent=inspected.priceBasis||'OM 2026 list pricing. Dealer discounts, freight, installation and tax are excluded.';$('#price-sheet').href=inspected.priceSheet;
}
function optionPrice(chair,part,option){
  if(!part.priceBy||!option.prices)return option.upcharge;
  let by=chosenCodes(selection(chair))[part.priceBy];
  const allowed=part.when?.[part.priceBy];
  if(allowed&&!allowed.includes(by))by=allowed[0];
  return option.prices[by]??null;
}
function optLabel(o,list,brief=false){
  const b=list.find(x=>x.group==='base')?.code||'',pol=b.endsWith('P');
  if(o.group==='cylinder'&&o.code==='PKG')return 'Included with base package: '+(b.startsWith('XS')?'4" black (4HD)':pol?'5" chrome (5CTY)':'5" black (5BTY)');
  if(o.group==='yoke'&&o.code==='PKG')return 'Included with base package: '+(pol?'Polished Aluminum (PLH)':'Black Powdercoat (BLK)');
  // what the code means, on the spec itself: arm adjustments and finish, base package contents, COM terms
  const what=t=>t?t.replace(/^[0-9A-Z ]+:\s*/,'').replace(/^./,c=>c.toUpperCase()):'';
  if(brief)return o.label;
  if(o.group==='arms'&&o.note)return o.label+' \u2014 '+what(o.note);
  if(o.group==='base'&&o.note)return o.label+' \u2014 '+o.note;
  if(o.code==='COM'&&o.note)return o.label+' \u2014 '+o.note.replace(/\s*The 3D model.*$/,'');
  return o.label;
}
function specText(chair){
  const list=selection(chair),qty=configuration(chair).quantity,unit=list.reduce((s,o)=>s+o.upcharge,chair.basePrice);
  const meta=specMeta(),mt=[['Project',meta.project],['Project room',meta.room],['Tag',meta.tag]].filter(x=>x[1]).map(([k,v])=>k+': '+v);
  const lines=[chair.manufacturer.toUpperCase(),chair.name+' '+modelCode(chair,list),...(mt.length?['',...mt]:[]),'','CONFIGURATION REFERENCE',nomenclature(chair,list)];
  const pad=t=>t.length<22?t+' '.repeat(22-t.length):t+'  ';
  const inModel=o=>chair.modelCode&&o.group==='mechanism';
  const item=(o,i)=>pad(chair.parts[i].label)+optLabel(o,list)+(inModel(o)?' (in model price)':o.upcharge?' ('+(o.upcharge>0?'+':'\u2212')+dollar.format(Math.abs(o.upcharge))+')':'');
  if(chair.modelCode){const m=list.find(o=>o.group==='mechanism');lines.push('',pad('Model & mechanism')+modelCode(chair,list)+'  '+dollar.format(chair.basePrice+(m?m.upcharge:0)));}
  const groups=chair.specGroups||[['Options',chair.parts.map(p=>p.key)]];const used=new Set();
  groups.forEach(([title,keys])=>{const rows=[];keys.forEach(k=>{const i=chair.parts.findIndex(p=>p.key===k);if(i<0||used.has(i))return;used.add(i);if(list[i].applies!==false)rows.push(item(list[i],i));});if(rows.length)lines.push('',title.toUpperCase(),...rows);});
  const rest=[];list.forEach((o,i)=>{if(!used.has(i)&&o.applies!==false)rest.push(item(o,i));});if(rest.length)lines.push('','OTHER',...rest);
  lines.push('','LIST ESTIMATE',pad('Unit list')+dollar.format(unit),pad('Quantity')+qty,pad('Extended list')+dollar.format(unit*qty),'',chair.priceBasis,...(hasTB133(list)?[TB133_NOTE]:[]),...(list.some(o=>o.code==='COM')?['Customer-supplied (COM) material and its handling are not included.']:[]),...((changeLogs[logKey(chair)]||[]).filter(e=>!e.undone).length?['Compatibility substitutions you accepted: '+changeLogs[logKey(chair)].filter(e=>!e.undone).map(e=>e.list.join(' ')).join(' ')]:[]),'Verify ordering codes against OM\u2019s order worksheet before ordering.','','Configuration link: '+shareURL(chair),'Short link (from the reference): '+refURL(chair));
  return lines.join('\n');
}
// phone bottom bar follows the reader: customize first, then the estimate, then the dealer request
const barModes={customize:'Customize options \u2193',estimate:'Review estimate \u2193',request:'Request dealer quote \u2192'};
function setBarMode(m){const b=$('#quote-bar');if(b.dataset.mode===m)return;b.dataset.mode=m;$('#quote-bar-action').textContent=barModes[m];}
function syncBar(){const H=innerHeight,c=$('.components').getBoundingClientRect().top,q=$('#quote-heading').getBoundingClientRect().top;
  const d=document.querySelector('dialog[open]'),end=d&&d.scrollTop+d.clientHeight>=d.scrollHeight-4;setBarMode(q<H*.45||(end&&q<H*.8)?'request':c<H*.6?'estimate':'customize');}
document.addEventListener('scroll',syncBar,{capture:true,passive:true});
// phone: the sticky product header shrinks to the title once the reader scrolls into the options
const compactHead=()=>{const d=document.querySelector('dialog[open]');if(!d)return;const h=d.querySelector('.inspect-heading');if(h)h.classList.toggle('compact',matchMedia('(max-width: 760px)').matches&&d.scrollTop>140);};
document.addEventListener('scroll',compactHead,{capture:true,passive:true});addEventListener('resize',syncBar);
$('#quote-bar').onclick=()=>{
  const mode=$('#quote-bar').dataset.mode;
  if(mode==='request'){if(!$('#request-quote').hidden)location.href=$('#request-quote').href;return;}
  if(mode==='customize'){const c=$('.components');c.style.scrollMarginTop=($('.inspect-heading').offsetHeight+8)+'px';c.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});$('.part-tabs button')?.focus({preventScroll:true});return;}
  $('#quote-details').open=true;const h=$('#quote-heading');h.style.scrollMarginTop=($('.inspect-heading').offsetHeight+16)+'px';h.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});h.focus({preventScroll:true});
};
const TB133_NOTE='OM offers TB133 only where permitted. Confirm project requirements and local restrictions with Cal Ergonomics before ordering.',hasTB133=list=>list.some(o=>/TB133/.test(o.order||''));
function printHTML(chair){
  // Letter document: product, configuration by group with each option's list price, then qty, unit and extension, and a clickable link back to this exact chair.
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  const list=selection(chair),qty=configuration(chair).quantity,unit=list.reduce((s,o)=>s+o.upcharge,chair.basePrice),code=modelCode(chair,list),link=shareURL(chair),short=refURL(chair),qr=qrSVG(short),meta=specMeta();
  const mrow=[['Project',meta.project],['Project room',meta.room],['Tag',meta.tag]].filter(x=>x[1]).map(([k,v])=>'<span><b>'+k+'</b>'+esc(v)+'</span>').join('');
  const log=(changeLogs[logKey(chair)]||[]).filter(e=>!e.undone);
  const today=new Date().toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'}),money=n=>(n<0?'\u2212':'')+dollar.format(Math.abs(n));
  const groups=chair.specGroups||[['Options',chair.parts.map(p=>p.key)]],used=new Set();let rows='';
  const line=(o,i)=>'<tr><td>'+esc(chair.parts[i].label)+'</td><td>'+esc(optLabel(o,list))+'</td><td class="n">'+(o.upcharge?(o.upcharge>0?'+':'')+money(o.upcharge):'\u2014')+'</td></tr>';
  groups.forEach(([title,keys])=>{let r='';keys.forEach(k=>{const i=chair.parts.findIndex(p=>p.key===k);if(i<0||used.has(i))return;used.add(i);if(list[i].applies!==false)r+=line(list[i],i);});if(r)rows+='<tr class="g"><th colspan="3">'+esc(title)+'</th></tr>'+r;});
  let rest='';list.forEach((o,i)=>{if(!used.has(i)&&o.applies!==false)rest+=line(o,i);});if(rest)rows+='<tr class="g"><th colspan="3">Other</th></tr>'+rest;
  const notes=[chair.priceBasis,hasTB133(list)?TB133_NOTE:'',list.some(o=>o.code==='COM')?'Customer-supplied (COM) material and its handling are not included.':'',log.length?'Compatibility substitutions you accepted: '+log.map(e=>e.list.join(' ')).join(' '):'','Verify the configuration reference against OM\u2019s order worksheet before ordering.'].filter(Boolean);
  const hy=t=>esc(t).replace(/-/g,'-<wbr>');
  return '<!doctype html><html><head><meta charset="utf-8"><title>'+esc(chair.name+' '+code+' specification')+'</title><style>@page{size:letter;margin:.42in .5in}body{font:9.2pt/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2a24;margin:0}'+
  'header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5pt solid #19392d;padding-bottom:6pt;margin-bottom:10pt}header p{margin:0;font-size:8.5pt;letter-spacing:.08em;text-transform:uppercase;color:#4c6a55}header h1{margin:1pt 0 0;font-size:15pt}header span{font-size:8.5pt;color:#555;text-align:right}'+
  '.ref{font:9pt ui-monospace,Menlo,Consolas,monospace;margin:0 0 8pt;overflow-wrap:normal}.meta{display:flex;gap:14pt;margin:-4pt 0 8pt;font-size:9pt}.meta b{font:600 7.5pt system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4c6a55;margin-right:4pt}.end{display:flex;gap:16pt;align-items:flex-start;margin-top:9pt;break-inside:avoid}.end .tot{width:40%;margin:0;flex:none}.restore{display:flex;gap:9pt;align-items:flex-start;flex:1;min-width:0}.restore svg{width:.95in;height:.95in;flex:none}.restore p{margin:0 0 3pt;font-size:8.6pt}.restore code{font:8pt ui-monospace,Menlo,Consolas,monospace}.ref b{font:600 7.5pt system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4c6a55;display:block}'+
  'table{width:100%;border-collapse:collapse}td,th{padding:1.9pt 4pt;border-bottom:.5pt solid #dde2d8;text-align:left;vertical-align:top}td:first-child{color:#4a564d;width:21%}.n{text-align:right;white-space:nowrap;width:14%}tr.g th{font-size:7.5pt;letter-spacing:.06em;text-transform:uppercase;color:#19392d;border-bottom:.75pt solid #9aa79c;padding-top:7pt}'+
  '.tot{margin-top:9pt;break-inside:avoid}.tot td{border:0;padding:2pt 4pt}.tot tr:last-child td{border-top:1pt solid #19392d;font-weight:700;font-size:11pt;padding-top:4pt}'+
  '.notes{margin:9pt 0 0;padding:0 0 0 12pt;font-size:8.3pt;color:#4a564d}.link{margin:8pt 0 0;font-size:9pt}.link a{color:#19392d;font-weight:600}footer{margin-top:8pt;padding-top:5pt;border-top:.75pt solid #999;font-size:8pt;color:#555;break-inside:avoid}</style></head><body>'+
  '<header><div><p>Cal Ergonomics \u00b7 Specification &amp; list estimate</p><h1>'+esc(chair.manufacturer+' '+chair.name+' '+code)+'</h1></div><span>'+esc(today)+'<br>'+qty+(qty>1?' chairs':' chair')+'</span></header>'+
  (mrow?'<p class="meta">'+mrow+'</p>':'')+'<p class="ref"><b>Configuration reference</b>'+hy(nomenclature(chair,list))+'</p>'+
  '<table><tr><td>Model &amp; mechanism</td><td>'+esc(code)+' frame and control</td><td class="n">'+money(chair.basePrice+(list.find(o=>o.group==='mechanism')?.upcharge||0))+'</td></tr>'+rows.replace(/(<tr><td>Control<\/td><td>[^<]*<\/td><td class="n">)[^<]*(<\/td><\/tr>)/,'$1incl.$2')+'</table>'+
  '<div class="end">'+'<div class="restore">'+qr+'<div><p class="link" style="margin:0 0 3pt">Reopen this exact configuration online: <a href="'+esc(link)+'">'+esc(chair.name+' '+code+' \u00b7 '+qty+(qty>1?' chairs':' chair')+' \u00b7 '+money(unit*qty))+'</a></p><p>'+(qr?'Scan the code, or open':'Or open')+' <a href="'+esc(short)+'">'+esc(short.replace(/^https?:\/\//,'').replace(/\?.*$/,''))+'</a> and add <code>?ref='+hy(nomenclature(chair,list))+'&amp;qty='+qty+'</code> to restore this chair and quantity.</p><p>This sheet covers one line. For a whole project, share the project board link.</p></div></div>'+
  '<table class="tot"><tr><td>Unit list</td><td class="n">'+money(unit)+'</td></tr><tr><td>Quantity</td><td class="n">'+qty+'</td></tr><tr><td>Extended list</td><td class="n">'+money(unit*qty)+'</td></tr></table>'+
  '</div>'+'<ul class="notes">'+notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>'+
  '<footer>Cal Ergonomics \u00b7 21730 Stevens Creek Blvd, Suite 103, Cupertino, CA 95014 \u00b7 (408) 253-0985 \u00b7 support@omcal.com. Public list estimate, not a quotation.</footer></body></html>';
}
function quoteMail(chair){
  const list=selection(chair),code=modelCode(chair,list),qty=configuration(chair).quantity;
  const subject='Dealer quote request: '+chair.manufacturer+' '+chair.name+' '+code+' \u00d7 '+qty;
  const body='Hello Cal Ergonomics,\n\nPlease quote the configuration below.\n\nProject / company: '+(specMeta().project||'')+'\nDelivery location:\nTimeline:\n\n'+specText(chair);
  return 'mailto:support@omcal.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}
// Project board handoff: the configured chair (codes, quantity, prices, date, link) becomes its own board line.
const BOARD_KEY='cal-project-board-v1',BOARD_IDS={truly:'truly'};
function boardRooms(){
  const sel=$('#board-space');if(sel.options.length||!window.calSpaces)return;
  for(const [key,sp] of Object.entries(window.calSpaces)){const o=document.createElement('option');o.value=key;o.textContent=sp.name;sel.append(o);}
  const none=document.createElement('option');none.value='';none.textContent='No room yet';sel.append(none);
  if(studioContext)sel.value=window.calSpaces[studioContext.room]?studioContext.room:'';
}
function boardCfg(chair){
  const list=selection(chair),unit=list.reduce((s,o)=>s+o.upcharge,chair.basePrice);
  // headline: back and its finish first, then every other choice that differs from the standard chair
  const idx=configuration(chair).indices,lead=chair.boardLead||['back','polyback','backFabric','seatFabric'],at=k=>chair.parts.findIndex(p=>p.key===k);
  const head=lead.map(at).filter(i=>i>=0&&list[i].applies!==false).map(i=>shortLabel(list[i]).split(',')[0].split(' \u00b7 ')[0]);
  list.forEach((o,i)=>{if(!lead.includes(chair.parts[i].key)&&o.applies!==false&&idx[i]!==chair.defaults[i])head.push(shortLabel(o));});
  return {spec:nomenclature(chair,list),title:chair.name+' '+modelCode(chair,list),head:head.join(' \u00b7 '),opts:list.map((o,i)=>o.applies===false?null:[chair.parts[i].label,optLabel(o,list,true)]).filter(Boolean),unit,pv:chair.priceVersion||'OM 2026 list pricing',at:new Date().toISOString().slice(0,10),link:shareURL(chair)};
}
// a small picture of this exact configuration from the 3D view, so two Truly lines don't share one photo
async function boardThumb(){
  try{const src=viewer?.snapshot?.();if(!src)return '';const im=new Image();im.src=src;await im.decode();
    // crop to the chair: bounding box of non-transparent pixels, with a little margin
    const t=document.createElement('canvas');t.width=im.width;t.height=im.height;const tg=t.getContext('2d');tg.drawImage(im,0,0);const d=tg.getImageData(0,0,t.width,t.height).data;
    const bg=[d[0],d[1],d[2],d[3]],off=i=>bg[3]<16?d[i+3]>90:Math.abs(d[i]-bg[0])+Math.abs(d[i+1]-bg[1])+Math.abs(d[i+2]-bg[2])>36;
    let x0=t.width,y0=t.height,x1=0,y1=0;for(let y=0;y<t.height;y+=2)for(let x=0;x<t.width;x+=2){if(off((y*t.width+x)*4)){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
    if(x1<=x0){x0=0;y0=0;x1=t.width;y1=t.height;}const side=Math.max(x1-x0,y1-y0)*1.08,cx=(x0+x1)/2,cy=(y0+y1)/2;
    const c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,160,160);
    g.drawImage(t,cx-side/2,cy-side/2,side,side,0,0,160,160);return c.toDataURL('image/jpeg',.82);}catch{return '';}
}
async function boardAdd(){
  const id=BOARD_IDS[inspected.slug];if(!id)return;const thumb=await boardThumb();
  let items=[];try{items=JSON.parse(localStorage.getItem(BOARD_KEY))||[];}catch{}
  const space=$('#board-space').value,sp=window.calSpaces?.[space],zone=sp?.groups?.find(g=>(g.products||[]).includes(id))?.zone||'';
  const cfg=boardCfg(inspected),qty=configuration(inspected).quantity;if(thumb)cfg.thumb=thumb;
  const old=items.findIndex(x=>studioContext?.line&&x.id+'|'+(x.space||'')+'|'+(x.cfg?.spec||'')===studioContext.line);
  // opened from a board line: that line is updated in place, with its note, instead of being counted twice
  if(old>=0){const [was]=items.splice(old,1),same=items.find(x=>x.id===id&&(x.space||'')===space&&x.cfg?.spec===cfg.spec);
    if(same)same.qty+=qty;else items.splice(old,0,{...was,space,zone:was.space===space?was.zone:zone,qty,cfg});
    studioContext.line='';renderBoardButton();try{localStorage.setItem(BOARD_KEY,JSON.stringify(items));sessionStorage.setItem('cal-studio-context',JSON.stringify(studioContext));}catch{}
    return boardSaid('Your board line is updated');}
  const found=items.find(x=>x.id===id&&(x.space||'')===space&&x.cfg?.spec===cfg.spec);
  const tag=specMeta().tag;if(found)found.qty+=qty;else items.push({id,space,zone,qty,note:tag?'Tag: '+tag:'',cfg});
  try{localStorage.setItem(BOARD_KEY,JSON.stringify(items));}catch{}
  boardSaid(found?'Added '+qty+' more to the existing line':'Added as a new line');
}
function renderBoardButton(){$('#board-add-btn').textContent=studioContext?.line?'Update this line on my project board':'Add this configuration to project board';}
function boardSaid(message){
  dispatchEvent(new Event('cal:board'));const st=$('#board-status');st.replaceChildren(message+' \u00b7 ');
  const a=document.createElement('a');a.href='../index.html#project-board';a.textContent='Open project board';st.append(a);
}
$('#board-add-btn').onclick=boardAdd;
// project name is shared with the project board; tag and room travel on the spec, email and board line
(()=>{const pj=$('#spec-project'),tg=$('#spec-tag');if(!pj)return;try{pj.value=localStorage.getItem(BOARD_KEY+'-name')||'';tg.value=sessionStorage.getItem('cal-spec-tag')||'';}catch{}
  const sync=()=>{if(inspected)renderHandoff(inspected);try{localStorage.setItem(BOARD_KEY+'-name',pj.value);sessionStorage.setItem('cal-spec-tag',tg.value);}catch{}if(inspected)$('#request-quote').href=quoteMail(inspected);};
  pj.addEventListener('input',()=>{sync();renderChangeLog();});tg.addEventListener('input',sync);$('#board-space').addEventListener('change',sync);})();
function showViewer(){
  if(!matchMedia('(max-width: 760px)').matches)return;const v=$('#detail-orbit');if(!v)return;const r=v.getBoundingClientRect(),top=$('.inspect-heading').getBoundingClientRect().bottom;
  if(r.top>=top-4&&r.bottom<=innerHeight)return;v.style.scrollMarginTop=($('.inspect-heading').offsetHeight+8)+'px';v.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
}
function turnView(target){
  if(!viewer?.getYaw)return;const from=viewer.getYaw();if(from==null)return;
  const d=((target-from)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI;if(Math.abs(d)<.05)return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){viewer.setYaw(target);return;}
  const t0=performance.now(),step=now=>{const k=Math.min(1,(now-t0)/900),e=k<.5?2*k*k:1-(-2*k+2)**2/2;viewer.setYaw(from+d*e);if(k<1)requestAnimationFrame(step);};requestAnimationFrame(step);
}
$('#print-spec').onclick=()=>{
  const frame=document.createElement('iframe');frame.style.cssText='position:fixed;width:0;height:0;border:0;right:0;bottom:0';document.body.append(frame);
  const doc=frame.contentDocument;doc.open();doc.write(printHTML(inspected));doc.close();
  frame.contentWindow.focus();frame.contentWindow.print();setTimeout(()=>frame.remove(),1000);
};
$('#copy-spec').onclick=async e=>{
  try{await navigator.clipboard.writeText(specText(inspected));e.target.textContent='Copied';}catch{e.target.textContent='Copy failed';}
  setTimeout(()=>{e.target.textContent='Copy specification';},1800);
};
$('#share-spec').onclick=async e=>{
  try{await navigator.clipboard.writeText(shareURL(inspected));e.target.textContent='Link copied';}catch{prompt('Copy this link',shareURL(inspected));}
  setTimeout(()=>{e.target.textContent='Share link';},1800);
};
function priceLabel(option,part=inspected?.parts[partIndex]){
  const up=part&&inspected?optionPrice(inspected,part,option):option.upcharge;
  if(up==null)return ' · Not offered';
  return up?(up>0?' +':' \u2212')+dollar.format(Math.abs(up)):' · '+(option.priceNote||'Included');
}
function matchGuestFeet(chair,group,index){
  if(chair.slug!=='om5active')return;
  const cfg=configuration(chair),finish=cfg.indices[2],foot=cfg.indices[3];
  const pairs=[[0,1],[4,5],[6,7]],pair=pairs.find(p=>p.includes(foot));
  if(!pair)return;
  if(group===2)cfg.indices[3]=pair[finish===0?0:1];
  if(group===3&&pair.indexOf(index)!==Number(finish!==0))cfg.indices[2]=pair.indexOf(index)===0?0:1;
}
$('#quantity').oninput=e=>{
  const n=e.target.valueAsNumber;
  if(Number.isInteger(n)&&n>=1&&n<=9999){configuration(inspected).quantity=n;persist(inspected);renderQuote();}
};
$('#quantity').onblur=e=>{e.target.value=configuration(inspected).quantity;};
$('#live-mode').onclick=()=>showMode(true);
$('#photos-mode').onclick=()=>showMode(false);
$('#rotate-chair').onclick=()=>{
  if(paused)keepPose(collection[active]);else go(active);
  setPaused(!paused);
  if(paused)viewer.panel.querySelector('canvas').focus({preventScroll:true});
};

function button(label, click, container) {
  const el=document.createElement('button');
  el.type='button';
  el.textContent=label;
  el.addEventListener('click',click);
  container.append(el);
  return el;
}
function photo(path) {return new URL(path,assetRoot).href;}
function yFor(position) {
  const start=scrollY+journey.getBoundingClientRect().top;
  const travel=journey.offsetHeight-stage.offsetHeight;
  return start + travel * position / Math.max(1,collection.length-1);
}
function showAt(position) {
  const index=Math.max(0,Math.min(collection.length-1,Math.round(position)));
  const width=lineup.clientWidth;
  for (const [i,item] of Array.from(lineup.children).entries()) {
    const offset=i-position;
    const away=Math.abs(offset);
    const scale=1-Math.min(away,1)*.47;
    const spacing = phoneGallery.matches ? 1 : (width < 540 ? .50 : .49);
    const x=offset*width*spacing;
    const sink=Math.min(away,1)*lineup.clientHeight*.09;
    item.style.transform='translate(-50%, -50%) translate('+x+'px,'+sink+'px) rotateY('+(-Math.max(-1,Math.min(1,offset))*10)+'deg) scale('+scale+')';
    item.style.zIndex=String(10-Math.round(away*3));
    item.style.visibility=away >= (phoneGallery.matches ? 1 : 1.54)?'hidden':'visible';
    item.tabIndex=i===index?0:-1;
  }
  if (active===index) return;
  active=index;
  storyMore.setAttribute('aria-expanded', 'false');
  const chair=collection[index];
  $('.maker-backdrop').textContent=chair.manufacturer;
  if (!family) $('#nav-model').href='#'+chair.slug+'/tour';
  $('#series').textContent=chair.name;
  $('#model').textContent=chair.model;
  $('#application').textContent=family ? family.label : chair.category+' seating';
  $('#summary').textContent=chair.description;
  $('#source').href=chair.source;
  $('#open-tour').hidden=!chair.tour;
  $('#count').textContent=(index+1)+' / '+collection.length;
  $('.line i').style.transform='scaleX('+((index+1)/collection.length)+')';
  $('.exhibit').style.setProperty('--tint',colors[products.indexOf(chair) % colors.length]);
  Array.from($('#collection-nav').children).forEach((item,i)=>item.setAttribute('aria-current',String(i===index)));
  if (family) {
    const rail = $('#collection-nav'), tab = rail.children[index];
    if (tab) {
      const item = tab.getBoundingClientRect(), bounds = rail.getBoundingClientRect();
      if (item.left < bounds.left) rail.scrollLeft += item.left - bounds.left;
      else if (item.right > bounds.right) rail.scrollLeft += item.right - bounds.right;
    }
  }
  $('#previous').disabled=index===0;
  $('#next').disabled=index===collection.length-1;
}
function scrollPosition() {
  if (reduce.matches || collection.length===1) return staticPosition;
  const bounds=journey.getBoundingClientRect();
  return Math.max(0,Math.min(1,-bounds.top/Math.max(1,bounds.height-stage.clientHeight)))*(collection.length-1);
}
function paint() {
  scrollFrame=0;
  if (!dialog.open && !tourDialog.open && !filmDialog.open && !itemDialog.open && !paused) {
    const position=scrollPosition();
    if(navTarget!==null && Math.abs(position-navTarget)<.008) navTarget=null;
    showAt(position);
  }
}
function schedule() {if (!scrollFrame) scrollFrame=requestAnimationFrame(paint);}
function go(index, animate=false) {
  if(paused){keepPose(collection[active]);setPaused(false);}
  const n=Math.max(0,Math.min(index,collection.length-1));
  staticPosition=n;
  navTarget=null;
  if(animate && !reduce.matches && collection.length>1 && Math.abs(scrollPosition()-n)>.01){
    navTarget=n;
    window.scrollTo({top:yFor(n),behavior:'smooth'});
    return;
  }
  if (!reduce.matches) window.scrollTo({top:yFor(n),behavior:'instant'});
  else if (!dialog.open && journey.getBoundingClientRect().bottom<stage.clientHeight) journey.scrollIntoView();
  showAt(n);
}
function buildCollection(category, slug) {
  if(paused){keepPose(collection[active]);setPaused(false);}
  filter=category;
  collection=products.filter(c=>category==='All'||category===c.category);
  active=-1;
  lineup.replaceChildren();
  const nav=$('#collection-nav');nav.replaceChildren();
  collection.forEach((c,i)=>{
    const card=button('',e=>{if(suppressClick)return;
      go(i);
      openItem(c,e.currentTarget);},lineup);
    card.className='runway-chair';card.dataset.model=c.slug;card.setAttribute('aria-label',(family ? 'View ' : 'Scroll OM photos of ')+c.name+' '+c.model);
    const img=new Image();img.alt=c.alt || c.name+' '+c.model+' by '+c.manufacturer;img.src=stills.get(c.slug)||photo(c.cutout);img.draggable=false;card.append(img);
    button(c.name,()=>go(i,true),nav);
  });
  for (const item of $('#categories').children) item.setAttribute('aria-pressed',String(item.textContent===category));
  journey.style.setProperty('--travel',(100+80*(collection.length-1))+'svh');
  document.documentElement.classList.toggle('static-mode',reduce.matches||collection.length===1);
  go(Math.max(0,collection.findIndex(c=>c.slug===slug)));
}
function openTour(chair,trigger,fromNavigation=false){
  if(!chair?.tour||tourDialog.open)return;
  tourOpener=trigger;touringChair=chair;tourClosing=false;
  if(!fromNavigation){
    // Finish any catalogue scroll before recording the return location.
    const parent=filmDialog.open?'photos':dialog.open?'inspect':'';
    if(!paused&&!parent)go(collection.indexOf(chair));
    const baseHash='#'+chair.slug+(parent?'/'+parent:'');
    if(location.hash!==baseHash)history.replaceState(history.state,'',baseHash);
    tourParentURL=filmDialog.open?null:location.href;
    if(filmDialog.open){
      history.replaceState({...history.state,photoOffset:filmScroll.scrollTop},'',baseHash);
      filmDialog.close();
    }
    history.pushState({chairTour:true,tourParent:parent},'','#'+chair.slug+'/tour');
  }
  const name=chair.name+' '+chair.model;
  $('#tour-title').textContent=name+' · Scroll tour';
  $('#tour-download').href=new URL(chair.tour.model,assetRoot);
  $('#tour-customize').href='#'+chair.slug+'/inspect';
  // the study is one filmed chair: say so when the reader's own configuration is a different model
  const own=chair.slug===HANDOFF_SLUG?configuration(chair):null,mine=own&&(own.issues?.mechanism?.model?own.issues.mechanism.code:modelCode(chair));
  $('#tour-note').hidden=!mine||mine===chair.model;$('#tour-note').textContent=mine?'This study shows '+chair.model+'. Your '+mine+' is kept under Customize chair.':'';
  const backLabel=dialog.open||history.state?.tourParent==='inspect'?'Back to configuration':history.state?.tourParent==='photos'?'Back to photos':'Back to catalogue';
  $('.tour-back-label').textContent='← '+backLabel;
  $('#close-tour').setAttribute('aria-label',backLabel);
  const savedOffset=history.state?.tourOffset;
  const frame=document.createElement('iframe');
  const url=new URL(chair.tour.viewer,assetRoot);url.searchParams.set('embed','catalogue');
  frame.title=name+' interactive chair tour';frame.src=url.href;
  frame.addEventListener('load',()=>{
    if(savedOffset&&frame.contentDocument?.scrollingElement)frame.contentDocument.scrollingElement.scrollTop=savedOffset;
    if(tourDialog.open&&document.activeElement===$('#close-tour'))frame.focus({preventScroll:true});
  },{once:true});
  $('#tour-host').replaceChildren(frame);
  tourDialog.showModal();syncDesignFilm();$('#close-tour').focus({preventScroll:true});
}
function dismissTour(restoreSelection=true){
  tourDialog.close();syncDesignFilm();
  $('#tour-host').replaceChildren();
  if(restoreSelection&&!paused&&!dialog.open)go(collection.indexOf(touringChair));
  tourOpener?.focus({preventScroll:true});
  tourParentURL=null;tourOpener=null;touringChair=null;tourClosing=false;schedule();
}
function returnFromTour(){
  if(!tourDialog.open||tourClosing)return;
  if(history.state?.chairTour){
    tourClosing=true;history.back();
  }else{
    history.replaceState(null,'','#'+collection[active].slug+(dialog.open?'/inspect':''));
    dismissTour();
  }
}
$('#open-tour').onclick=e=>openTour(collection[navTarget ?? active],e.currentTarget);
$('#detail-tour').onclick=e=>openTour(inspected,e.currentTarget);
$('#close-tour').onclick=returnFromTour;
tourDialog.addEventListener('cancel',e=>{e.preventDefault();returnFromTour();});
window.addEventListener('message',e=>{
  const frame=$('#tour-host iframe');
  if(frame&&e.source===frame.contentWindow&&e.data==='cal-chair-tour:close')returnFromTour();
});
const filmScroll=$('#film-scroll'), filmRange=$('#film-position');
let filmTrigger=null, mediaChair=null, seekFrame=0, shownPhoto=-1;
const photoFrame=$('#om-photo-frame');
function buildPhotoSequence(chair){
  photoFrame.dataset.model=chair.slug;
  const images=chair.photoSequence.map((frame,i)=>{
    const img=new Image();
    img.src=photo(frame.src);img.alt=chair.name+' '+chair.model+' · '+frame.label;
    const [left,top,width,height]=frame.placement;
    Object.assign(img.style,{left:left+'%',top:top+'%',width:width+'%',height:height+'%'});
    img.hidden=i!==0;
    return img;
  });
  photoFrame.replaceChildren(...images);shownPhoto=-1;
}
function syncPhoto(progress){
  const frames=mediaChair.photoSequence,index=Math.round(progress*(frames.length-1));
  const frame=frames[index];
  filmRange.value=index;
  if(index===shownPhoto)return;
  const img=photoFrame.children[index];
  // Hold the last crisp frame while a newly requested source decodes.
  if(!img.complete){
    img.onload=img.onerror=queueSeek;
    return;
  }
  $('#photo-error').hidden=Boolean(img.naturalWidth);
  if(!img.naturalWidth)return;
  for(const child of photoFrame.children)child.hidden=child!==img;
  shownPhoto=index;
  $('#film-caption').textContent=frame.label;
  $('#film-time').textContent=(index+1)+' / '+frames.length;
  filmRange.setAttribute('aria-valuetext',frame.label+', photo '+(index+1)+' of '+frames.length);
}

function filmProgress(){
  return Math.max(0,Math.min(1,filmScroll.scrollTop/Math.max(1,filmScroll.scrollHeight-filmScroll.clientHeight)));
}
function queueSeek(){
  if(seekFrame)return;
  seekFrame=requestAnimationFrame(()=>{
    seekFrame=0;
    if(filmDialog.open)syncPhoto(filmProgress());
  });
}
function showPhotos(chair,trigger){
  mediaChair=chair;filmTrigger=trigger;
  $('#film-title').textContent=chair.name+' '+chair.model;
  $('#film-model').href='#'+chair.slug+'/tour';
  $('#showroom-film').hidden=chair.slug!=='truly';
  $('#photo-error').hidden=true;
  filmScroll.setAttribute('aria-label','Scroll through '+chair.name+' product photographs');
  filmRange.max=chair.photoSequence.length-1;
  filmScroll.style.setProperty('--media-pages',1+(chair.photoSequence.length-1)*.72);
  $('#film-caption').textContent=chair.photoSequence[0].label;
  $('#film-time').textContent='1 / '+chair.photoSequence.length;
  buildPhotoSequence(chair);
  filmDialog.showModal();filmScroll.scrollTop=0;filmRange.value=0;
  filmScroll.focus({preventScroll:true});queueSeek();
}
function launchPhotos(chair,trigger){
  history.replaceState(history.state,'','#'+chair.slug);
  history.pushState({catalogueFilm:true},'','#'+chair.slug+'/photos');
  showPhotos(chair,trigger);
}
function closeFilm(){
  if(history.state?.catalogueFilm)history.back();
  else{
    history.replaceState(null,'','#'+mediaChair.slug);
    filmDialog.close();
    (filmTrigger?.isConnected?filmTrigger:$('#open-photos')).focus({preventScroll:true});
  }
}
let itemOpener = null;
function showItem(product, trigger) {
  itemOpener = trigger;
  $('#furniture-maker').textContent = product.manufacturer+' · '+family.label;
  $('#furniture-title').textContent = product.name;
  $('#furniture-model').textContent = product.model;
  $('#furniture-description').textContent = product.description;
  $('#furniture-photo').src = photo(product.cutout);
  $('#furniture-photo').alt = product.alt;
  const rows = product.specs.map(([label, value]) => {
    const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    row.append(dt, dd);
    return row;
  });
  $('#furniture-specs').replaceChildren(...rows);
  if (!itemDialog.open) itemDialog.showModal();
  itemDialog.scrollTop = 0;
  $('#close-furniture').focus({preventScroll:true});
}
function openItem(product, trigger) {
  if (!family) { launchPhotos(product, trigger); return; }
  history.replaceState(history.state,'','#'+product.slug);
  history.pushState({furnitureDetail:true},'','#'+product.slug+'/details');
  showItem(product, trigger);
}
function closeItem() {
  if (history.state?.furnitureDetail) { history.back(); return; }
  const key = location.hash.slice(1).split('/')[0];
  history.replaceState(null,'','#'+key);
  itemDialog.close();
}
$('#close-furniture').addEventListener('click', closeItem);
itemDialog.addEventListener('cancel', event => { event.preventDefault(); closeItem(); });
itemDialog.addEventListener('close', () => {
  (itemOpener?.isConnected ? itemOpener : $('#open-photos')).focus({preventScroll:true});
  schedule();
});
$('#open-photos').onclick=e=>openItem(collection[active],e.currentTarget);
$('#close-film').onclick=closeFilm;
filmDialog.addEventListener('cancel',e=>{e.preventDefault();closeFilm();});
filmScroll.addEventListener('scroll',queueSeek,{passive:true});
window.addEventListener('resize',()=>{if(filmDialog.open)queueSeek();});
filmRange.addEventListener('input',()=>{
  filmScroll.scrollTop=(filmScroll.scrollHeight-filmScroll.clientHeight)*Number(filmRange.value)/Number(filmRange.max);
  queueSeek();
});
function enterModelTour(e){
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  openTour(filmDialog.open ? mediaChair : collection[navTarget ?? active], e.currentTarget);
}
$('#film-model').onclick=enterModelTour;
if (!family) $('#nav-model').onclick=enterModelTour;
$('#tour-customize').onclick=e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(dialog.open||history.state?.tourParent==='inspect'){returnFromTour();return;}
  const tourOffset=$('#tour-host iframe').contentDocument?.scrollingElement?.scrollTop||0;
  history.replaceState({...history.state,tourOffset},'',location.href);
  history.pushState({fromChairTour:true},'',e.currentTarget.href);
  route();
};
function route(event) {
  if (family) {
    const [slug, mode] = location.hash.slice(1).split('/');
    const product = products.find(item => item.slug === slug);
    if (itemDialog.open && mode !== 'details') itemDialog.close();
    buildCollection('All', product?.slug);
    if (product && mode === 'details') showItem(product, $('#open-photos'));
    return;
  }
  if(filmDialog.open){
    filmDialog.close();
    if(location.hash==='#'+mediaChair.slug){
      (filmTrigger?.isConnected?filmTrigger:$('#open-photos')).focus({preventScroll:true});schedule();return;
    }
  }
  if(tourDialog.open){
    const returning=location.href===tourParentURL;
    dismissTour(returning);
    if(returning)return;
  }
  const [slug,mode]=location.hash.slice(1).toLowerCase().split('/');
  const chair=chairCatalogue.find(c=>c.slug===slug);
  if(chair?.slug==='truly'&&mode==='film'){
    location.replace($('#showroom-film').href);
    return;
  }
  if(mode==='tour'&&chair?.tour){
    const inPlace=collection[active]?.slug===chair.slug;
    if(dialog.open&&(!inPlace||history.state?.tourParent!=='inspect'))dialog.close();
    if(!inPlace)buildCollection('All',chair.slug);
    const previous=event?.oldURL?new URL(event.oldURL):null;
    const parentMounted=dialog.open||previous?.hash==='#'+chair.slug;
    tourParentURL=inPlace&&parentMounted?previous?.href:null;
    openTour(chair,dialog.open?$('#detail-tour'):$('#open-tour'),true);
    return;
  }
  if(dialog.open)dialog.close();
  buildCollection('All',chair?.slug);
  if(chair&&mode==='photos'){
    showPhotos(chair,$('#open-photos'));
    if(history.state?.photoOffset)filmScroll.scrollTop=history.state.photoOffset;
    if(event?.oldURL?.endsWith('/tour'))$('#film-model').focus({preventScroll:true});
  }
  if(chair&&mode==='inspect')openInspector(chair,$('#nav-model'));
}
for(const category of (family ? [] : ['All','Task','Collaborative','Conference'])){
  button(category,()=>{const slug=collection[active]?.slug;buildCollection(category,slug);},$('#categories'));
}
$('#previous').onclick=()=>go((navTarget??active)-1,true);
$('#next').onclick=()=>go((navTarget??active)+1,true);
for(const event of ['wheel','touchstart']) window.addEventListener(event,()=>{navTarget=null;},{passive:true});
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',schedule);
window.addEventListener('hashchange',route);
reduce.addEventListener('change',()=>buildCollection(filter,collection[active]?.slug));
stage.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('.orbit-panel')) return;
  if (e.key==='ArrowRight'||e.key==='ArrowLeft') {e.preventDefault();go((navTarget??active)+(e.key==='ArrowRight'?1:-1),true);}
});
let down=null,suppressClick=false;
lineup.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};suppressClick=false;});
lineup.addEventListener('pointercancel',()=>{down=null;});
lineup.addEventListener('pointerup',e=>{
  if(down){
    const dx=e.clientX-down.x,dy=e.clientY-down.y;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.35){suppressClick=true;go(active+(dx<0?1:-1),true);}
    down=null;
  }
});
function renderPhoto(i) {
  photoIndex=i;
  $('#detail-image').src=photo(inspected.images[i]);
  $('#detail-image').alt=inspected.name+' '+inspected.model+' · '+inspected.views[i];
  Array.from($('#views').children).forEach((el,n)=>el.setAttribute('aria-pressed',String(n===i)));
  $('#hotspots').hidden=i!==0;
}
// wrap order codes inside already-rendered text (itemised lines, sample name, notes) so they never split
const CODE_RE=/\(?[A-Z0-9]{2,}(?:-[A-Z0-9]+)+\)?/g;
function noBreakCodes(root){if(!root)return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];while(w.nextNode()){const n=w.currentNode;if(n.parentElement?.closest('.nowrap,script,style'))continue;CODE_RE.lastIndex=0;if(CODE_RE.test(n.nodeValue))nodes.push(n);}
  nodes.forEach(n=>{const f=document.createDocumentFragment();let last=0;n.nodeValue.replace(CODE_RE,(m,i)=>{f.append(n.nodeValue.slice(last,i));const sp=document.createElement('span');sp.className='nowrap';sp.textContent=m;f.append(sp);last=i+m.length;return m;});f.append(n.nodeValue.slice(last));n.replaceWith(f);});}
function describeSelection(index){queueMicrotask(()=>{noBreakCodes($("#sample-name"));noBreakCodes($("#part-note"));});
  const part=inspected.parts[partIndex],option=part.options[index];
  $('#sample').src=photo(option.image);$('#sample').alt=option.label+' from OM Seating';$('#sample-name').textContent=option.label;
  const facts=[option.grade,option.pattern&&option.pattern!==option.grade?option.pattern:null].filter(Boolean).join(' \u00b7 ');
  const applies=partApplies(part,chosenCodes(selection(inspected)));
  $('#part-note').textContent=[facts&&facts+'.',option.note||part.note,applies?'':part.whenNote].filter(Boolean).join(' ');
  $('.choices').querySelectorAll('button[data-index]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.index)===index)));
}
// short name for the second mention of a long option label: 'TB133 barrier, seat only (TB133-1)' -> 'TB133-1'
const shortLabel=o=>{const m=o.label.match(/\(([^()]+)\)$/);return m&&o.label.length>24?m[1]:o.label;};
function resolveConflicts(chair,changed){
  const cfg=configuration(chair),notes=[];
  for(let pass=0;pass<3;pass++){
    const list=selection(chair),codes=chosenCodes(list);
    let fixed=false;
    list.forEach((o,i)=>{
      for(const [key,banned] of Object.entries(o.excludes||{})){
        if(!banned.includes(codes[key]))continue;
        // keep the option just picked, change the other one
        const target=i===changed?chair.parts.findIndex(p=>p.key===key):i;
        const other=i===changed?key:o.group,part=chair.parts[target];
        const before=part.options[cfg.indices[target]];
        const blocked=(opt)=>target===i?(opt.excludes?.[key]||[]).includes(codes[key]):banned.includes(opt.code);
        const altIdx=before.alt?part.options.findIndex(x=>x.code===before.alt):-1;
        const pick=[...(altIdx>=0?[altIdx]:[]),chair.defaults[target],...part.options.keys()].find(n=>!blocked(part.options[n]));
        cfg.indices[target]=pick;fixed=true;
        notes.push(part.label+' is now '+part.options[pick].label+': '+shortLabel(i===changed?o:list.find(x=>x.group===key))+' can\u2019t be combined with '+shortLabel(before)+'.');
      }
    });
    // a fabric priced by another choice (Wrap/Jacket) must be offered for it: keep the pattern if possible
    selection(chair).forEach((o,i)=>{
      const part=chair.parts[i];
      if(!o.applies||o.offered!==false)return;
      const by=chosenCodes(selection(chair))[part.priceBy],ok=n=>part.options[n].prices?.[by]!=null;
      const keys=[...part.options.keys()];
      const pick=keys.find(n=>ok(n)&&part.options[n].color===o.color&&part.options[n].pattern===o.pattern)??keys.find(n=>ok(n)&&part.options[n].pattern===o.pattern)??(ok(chair.defaults[i])?chair.defaults[i]:keys.find(ok));
      if(pick==null)return;
      const byLabel=selection(chair).find(x=>x.group===part.priceBy).label;
      cfg.indices[i]=pick;fixed=true;
      notes.push(part.label+' is now '+part.options[pick].label+': '+shortLabel(o)+' isn\u2019t offered for '+byLabel+'.');
    });
    if(!fixed)break;
  }
  return notes;
}
let undoState=null;
// Session log of automatic changes, kept until the chair is closed, so a substitution can't go unnoticed after later edits.
const changeLogs=(()=>{try{return JSON.parse(sessionStorage.getItem('cal-change-log')||'{}')}catch{return {}}})();
// one history per chair and project, so substitutions made for one project never appear on another project's spec
function logKey(chair){return chair.slug+'|'+((document.getElementById('spec-project')?.value||'').trim().toLowerCase());}
function saveChangeLog(){try{sessionStorage.setItem('cal-change-log',JSON.stringify(changeLogs))}catch{}}
function logChanges(list,was,now,choice){
  const log=changeLogs[logKey(inspected)]??=[];log.push({at:new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}),list,was,now,choice});saveChangeLog();renderChangeLog();
}
function amendChangeLog(patch){const log=changeLogs[logKey(inspected)];if(!log||!log.length)return;Object.assign(log[log.length-1],patch);saveChangeLog();renderChangeLog();}
function renderChangeLog(){
  const box=$('#change-log'),log=changeLogs[inspected?logKey(inspected):'']||[];box.hidden=!log.length;if(!log.length)return;
  box.querySelector('summary').textContent='Compatibility substitutions this session ('+log.length+')';const ol=box.querySelector('ol');ol.replaceChildren();
  log.forEach(e=>{const li=document.createElement('li');li.textContent=e.at+' \u00b7 '+e.list.join(' ')+' Unit '+dollar.format(e.was)+' \u2192 '+dollar.format(e.now)+(e.undone?' Undone.':'.');ol.append(li);});
}
// A pick that needs other changes is never committed silently: the reader sees every orderable way to get it, priced against the
// current chair, and accepts one or keeps the current chair. Nothing changes (or is logged) until they accept.
function orderable(chair,ind,prev=null,remember=false){
  const cfg=configuration(chair),keep=cfg.indices.slice();
  // a fabric that was not in use (Polyback back) doesn't set the price of a new Jacket/Wrap: start from OM's standard textile unless asked to remember it
  let was=null;if(prev){cfg.indices.splice(0,cfg.indices.length,...prev);was=selection(chair);}
  cfg.indices.splice(0,cfg.indices.length,...ind);
  if(was&&!remember)selection(chair).forEach((o,i)=>{const part=chair.parts[i];if(part.priceBy&&o.applies&&was[i].applies===false)cfg.indices[i]=chair.defaults[i];});
  // a fabric priced by another choice (Wrap/Jacket) must be offered for it: keep the colour and pattern where possible
  selection(chair).forEach((o,i)=>{
    const part=chair.parts[i];if(!o.applies||o.offered!==false)return;
    const by=chosenCodes(selection(chair))[part.priceBy],ok=n=>part.options[n].prices?.[by]!=null,keys=[...part.options.keys()];
    const pick=keys.find(n=>ok(n)&&part.options[n].color===o.color&&part.options[n].pattern===o.pattern)??keys.find(n=>ok(n)&&part.options[n].pattern===o.pattern)??(ok(chair.defaults[i])?chair.defaults[i]:keys.find(ok));
    if(pick!=null)cfg.indices[i]=pick;
  });
  const good=!conflicts(chair,selection(chair)).length,out=cfg.indices.slice();cfg.indices.splice(0,cfg.indices.length,...keep);return good?out:null;
}
function waysToOrder(chair,prev,pi,idx){
  // smallest set of rule-linked components to change so the pick is orderable (one component, then two)
  const keyed=new Set();chair.parts.forEach((p,i)=>p.options.forEach(o=>{if(o.excludes){keyed.add(i);Object.keys(o.excludes).forEach(k=>keyed.add(chair.parts.findIndex(q=>q.key===k)));}}));
  const linked=[...keyed].filter(i=>i>=0&&i!==pi);
  const order=i=>{const p=chair.parts[i],cur=p.options[prev[i]],al=cur.alt?p.options.findIndex(x=>x.code===cur.alt):-1;return [...new Set([al,chair.defaults[i],...p.options.keys()])].filter(n=>n>=0&&n!==prev[i]);};
  const base=prev.slice();base[pi]=idx;const zr=orderable(chair,base,prev,true);if(zr&&zr.join()===base.join())return [zr];  // nothing to resolve: the reader's own earlier fabric stays
  const z=orderable(chair,base,prev);if(z||zr)return [z,zr].filter((r,k,a)=>r&&a.findIndex(x=>x&&x.join()===r.join())===k);
  const found=[],seen=new Set(),add=r=>{if(r&&!seen.has(r.join()))(seen.add(r.join()),found.push(r));};
  const both=t=>{add(orderable(chair,t,prev));add(orderable(chair,t,prev,true));};
  for(const i of linked)for(const n of order(i)){const t=base.slice();t[i]=n;both(t);}
  if(!found.length)for(let x=0;x<linked.length;x++)for(let y=x+1;y<linked.length;y++)for(const n of order(linked[x]))for(const m of order(linked[y])){const t=base.slice();t[linked[x]]=n;t[linked[y]]=m;both(t);}
  return found;
}
function describeDiff(chair,from,to){
  // every component that differs, with the full fabric name where the fabric sets the price
  const cfg=configuration(chair),keep=cfg.indices.slice();cfg.indices.splice(0,cfg.indices.length,...to);const now=selection(chair);cfg.indices.splice(0,cfg.indices.length,...from);const was=selection(chair);cfg.indices.splice(0,cfg.indices.length,...keep);
  const by=k=>chair.parts.findIndex(q=>q.key===k);
  return to.map((n,i)=>{const p=chair.parts[i],o=p.options[n];if(now[i].applies===false)return null;
    // a fabric whose price depends on a component that changed is named even when it stays the same
    if(n===from[i])return p.priceBy&&to[by(p.priceBy)]!==from[by(p.priceBy)]?{part:p.label,text:o.label+(was[i].applies===false?(n===chair.defaults[i]?'':' (previously selected)'):' (kept)')}:null;
    return {part:p.label,text:(p.priceBy?o.label:shortLabel(o))+(o.plain?' ('+o.plain+')':'')};}).filter(Boolean);
}
// order codes (THR, TB133-3, AR82-BLK) never split across lines
function codeText(el,text){String(text).split(/(\(?[A-Z0-9]{2,}(?:-[A-Z0-9]+)+\)?|\(?\b[A-Z]{2,}[0-9]*\b\)?)/).forEach((t,i)=>{if(!t)return;if(i%2){const s=document.createElement('span');s.className='nowrap';s.textContent=t;el.append(s);}else el.append(t);});return el;}
let pendingPick=null;
function clearPending(){pendingPick=null;document.querySelectorAll('.choices [data-pending]').forEach(e=>e.removeAttribute('data-pending'));}
function chooseOption(index){
  const chair=inspected,cfg=configuration(chair),prev=cfg.indices.slice(),pi=partIndex,part=chair.parts[pi],picked=part.options[index];
  const near=$('#choice-change');clearPending();
  if(cfg.issues?.[part.key]){delete cfg.issues[part.key];persist(chair);renderQuote();}  // picking this part settles what the studio couldn't show
  if(index===prev[pi]){near.hidden=true;near.replaceChildren();return;}           // repeated request: nothing to change, nothing to log
  const base=prev.slice();base[pi]=index;const ways=waysToOrder(chair,prev,pi,index);
  if(ways.length&&ways[0].join()===base.join()){commitChoice(base,prev,null,pi,index);return;}
  // a fabric that wasn't in use (Polyback back) simply starts from OM's standard textile for the new back: no conflict to resolve
  {cfg.indices.splice(0,cfg.indices.length,...prev);const was=selection(chair);
   const quiet=ways.find(w=>w.every((n,i)=>n===base[i]||(chair.parts[i].priceBy&&was[i].applies===false)));
   if(quiet&&quiet.join()!==base.join()){commitChoice(quiet,prev,null,pi,index);
     const info=quiet.map((n,i)=>n!==base[i]?chair.parts[i].label+': '+chair.parts[i].options[n].label+', OM\u2019s standard textile for '+shortLabel(picked)+'. You can change it under '+chair.parts[i].label+'.':null).filter(Boolean);
     near.replaceChildren();near.hidden=false;near.dataset.state='info';const t=document.createElement('p');codeText(t,info.join(' '));near.append(t);return;}}
  // reasons, from the rules the plain pick breaks
  cfg.indices.splice(0,cfg.indices.length,...base);let reasons=[...new Set(conflicts(chair,selection(chair)))];cfg.indices.splice(0,cfg.indices.length,...prev);
  {const was=selection(chair),dormant=chair.parts.map((p,i)=>p.priceBy&&was[i].applies===false?p.options[base[i]].label:null).filter(Boolean);
   const real=reasons.filter(r=>!dormant.some(l=>r.startsWith(l+' ')));if(real.length)reasons=real;}
  const choices=[];const push=(ind,kind)=>{if(ind&&!choices.some(c=>c.ind.join()===ind.join()))choices.push({ind,kind});};
  // every materially distinct orderable route, for the pick and for its own alternative (e.g. Jacket -> Wrap keeps THR).
  // Routes that remove something already specified (a fire barrier) come after routes that keep it; routes that only differ
  // by an equal-price colour of the same component (nameplate colours) count once, standard colour first.
  const drops=w=>w.filter((n,i)=>i!==pi&&n!==prev[i]&&chair.parts[i].options[n].code==='NONE'&&!chair.parts[i].priceBy).length;
  const nonStd=w=>w.filter((n,i)=>n!==chair.defaults[i]).length,cls=w=>w.map((n,i)=>n!==prev[i]&&!chair.parts[i].priceBy?i:'').join('.')+'|'+unitWith(chair,w);
  const reduces=w=>w.filter((n,i)=>{if(n===prev[i]||chair.parts[i].priceBy)return false;const o=chair.parts[i].options[n],v=chair.parts[i].options[prev[i]];return o.plain&&v.plain&&o.upcharge<v.upcharge;}).length;
  const rank=(list,kind)=>{const seen=new Set();list.map(w=>[w,drops(w)+reduces(w),unitWith(chair,w),nonStd(w)]).sort((x,y)=>x[1]-y[1]||x[2]-y[2]||x[3]-y[3]).forEach(([w])=>{const k=cls(w);if(seen.has(k))return;seen.add(k);push(w,kind);});};
  rank(ways,'keep');
  const altIdx=picked.alt?part.options.findIndex(x=>x.code===picked.alt):-1;
  if(altIdx>=0&&altIdx!==prev[pi])rank(waysToOrder(chair,prev,pi,altIdx),'alt');
  // everything that keeps what was specified comes first; routes that reduce, then remove, a specified barrier come last, in their own group
  {const loss=c=>drops(c.ind)?2:reduces(c.ind)?1:0;const kept=choices.filter(c=>!loss(c)),lost=choices.filter(c=>loss(c)).sort((x,y)=>loss(x)-loss(y)||unitWith(chair,x.ind)-unitWith(chair,y.ind));
   if(kept.length&&lost.length){lost.forEach(c=>c.kind='loses');choices.splice(0,choices.length,...kept,...lost);}}
  // say what each route keeps and what it replaces among the components the routes disagree on (e.g. "keeps THR" / "replaces THR")
  const touched=new Set();choices.forEach(c=>c.ind.forEach((n,i)=>{if(n!==prev[i]&&i!==pi&&!chair.parts[i].priceBy)touched.add(i);}));
  choices.forEach(c=>{const lab=i=>shortLabel(chair.parts[i].options[prev[i]]);c.keeps=[...touched].filter(i=>c.ind[i]===prev[i]&&chair.parts[i].options[prev[i]].code!=='NONE').map(lab);
    c.replaces=[...touched].filter(i=>c.ind[i]!==prev[i]&&chair.parts[i].options[prev[i]].code!=='NONE'&&prev[i]!==chair.defaults[i]).map(lab);
    // coverage flags: removing or reducing something already specified is shown as a warning, not as a normal substitution
    c.flags=c.ind.map((n,i)=>{if(n===prev[i]||chair.parts[i].priceBy)return null;const o=chair.parts[i].options[n],w=chair.parts[i].options[prev[i]];
      if(o.code==='NONE'&&w.code!=='NONE')return 'Removes the '+chair.parts[i].label.toLowerCase();
      if(o.plain&&w.plain&&o.upcharge<w.upcharge)return 'Reduces the '+chair.parts[i].label.toLowerCase()+': '+o.plain;return null;}).filter(Boolean);});
  pendingPick={pi,index};const tile=document.querySelector('.choices [data-index="'+index+'"]');if(tile)tile.dataset.pending='true';
  near.replaceChildren();near.hidden=false;near.dataset.state='pending';
  const head=document.createElement('b');codeText(head,part.label+': '+shortLabel(picked)+(reasons.length>1?' conflicts with '+reasons.length+' current choices':' conflicts with a current choice'));near.append(head);
  const ul=document.createElement('ul');ul.className='change-list';reasons.forEach(t=>{ul.append(codeText(document.createElement('li'),t));});near.append(ul);
  const was=unitWith(chair,prev),q=cfg.quantity||1;
  const box=document.createElement('span');box.className='change-choices';box.setAttribute('role','group');box.setAttribute('aria-label','Choose how to make it orderable');
  if(!choices.length){const t=document.createElement('p');t.textContent='No orderable combination includes this option. Your chair is unchanged.';near.append(t);}
  let group='';
  choices.forEach(c=>{
    if(c.kind!==group){group=c.kind;const h=document.createElement('span');h.className='cc-group';codeText(h,c.kind==='loses'?'Or give up coverage you specified':c.kind==='alt'?'Or use '+shortLabel(part.options[altIdx])+' instead':'Use '+shortLabel(picked));box.append(h);}
    const b=document.createElement('button');b.type='button';b.className='change-choice'+(c.flags.length?' reduces':'');
    const d=describeDiff(chair,prev,c.ind).sort((x,y)=>(y.part===part.label)-(x.part===part.label)),u=unitWith(chair,c.ind);c.text=d.map(x=>x.part+' \u2192 '+x.text).join('; ');
    const l1=document.createElement('span');l1.className='cc-what';codeText(l1,(c.kind==='alt'||(c.kind==='loses'&&c.ind[pi]!==index)?'Use instead: ':'Apply: ')+c.text+'.');
    const l3=document.createElement('span');l3.className='cc-keeps';codeText(l3,[c.keeps.length?'Keeps '+c.keeps.join(', '):'',c.replaces.length?'Replaces '+c.replaces.join(', '):''].filter(Boolean).join('. ')+(c.keeps.length||c.replaces.length?'.':''));
    const l2=document.createElement('span');l2.className='cc-price';l2.textContent=priceDelta(u,was,q);b.append(l1);if(l3.textContent)b.append(l3);
    c.flags.forEach(f=>{const t=document.createElement('span');t.className='cc-flag';t.textContent='\u26a0 '+f;b.append(t);});b.append(l2);
    b.onclick=()=>commitChoice(c.ind,prev,c.text,pi,c.ind[pi],c.keeps);box.append(b);});
  const k=document.createElement('button');k.type='button';k.className='undo-change';k.textContent='Keep current chair';k.onclick=()=>{clearPending();near.hidden=true;delete near.dataset.state;near.replaceChildren();choosePart(pi);$('.choices [data-index="'+prev[pi]+'"]')?.focus({preventScroll:true});};box.append(k);
  near.onkeydown=e=>{if(e.key==='Escape'&&near.dataset.state==='pending'){e.preventDefault();e.stopPropagation();k.click();}};
  near.append(box);near.querySelector('.change-choice,.undo-change').focus({preventScroll:true});
}
function priceDelta(u,was,q){const sg=n=>(n>0?'+':'\u2212')+dollar.format(Math.abs(n));return dollar.format(u)+' each, '+(u===was?'no price change':sg(u-was)+' each'+(q>1?', '+sg((u-was)*q)+' for '+q:''))+'; was '+dollar.format(was);}
function commitChoice(ind,prev,accepted,pi,index,keeps=[]){
  const chair=inspected,cfg=configuration(chair),near=$('#choice-change');clearPending();cfg.handoff=false;if(cfg.issues)delete cfg.issues[chair.parts[pi].key];
  cfg.indices.splice(0,cfg.indices.length,...ind);sharedOpened=null;
  const others=describeDiff(chair,prev,ind).filter(x=>x.part!==chair.parts[pi].label);
  near.replaceChildren();near.hidden=!accepted;delete near.dataset.state;undoState=accepted?prev:null;$('#quote-change').hidden=true;
  if(accepted){
    const was=unitWith(chair,prev),now=unitWith(chair,ind),q=cfg.quantity||1;
    const head=document.createElement('b');head.textContent='Changed at your request';near.append(head);
    // what was specified and is now replaced, and what the route keeps (THR), are said in words in the panel, the log, the PDF and the copied spec
    const lines=describeDiff(chair,prev,ind).map(x=>{const i=chair.parts.findIndex(p=>p.label===x.part),w=i>=0?chair.parts[i].options[prev[i]]:null;
      return x.part+' \u2192 '+x.text+(w&&i!==pi&&!chair.parts[i].priceBy&&ind[i]!==prev[i]&&w.code!=='NONE'&&prev[i]!==chair.defaults[i]?' (replaces '+shortLabel(w)+')':'');});
    if(keeps.length)lines.push('Kept: '+keeps.join(', '));
    const ul=document.createElement('ul');ul.className='change-list';lines.forEach(t=>{ul.append(codeText(document.createElement('li'),t));});near.append(ul,priceDelta(now,was,q)+' ');
    const u=document.createElement('button');u.type='button';u.className='undo-change';u.textContent='Undo';
    u.onclick=()=>{if(!undoState)return;cfg.indices.splice(0,cfg.indices.length,...undoState);undoState=null;near.hidden=true;near.replaceChildren();amendChangeLog({undone:true});persist(chair);choosePart(pi);renderQuote();showMode(true);};near.append(u);
    if(ind.join()!==prev.join())logChanges(lines.map(t=>t+'.'),was,now,others.length>0);
  }
  matchGuestFeet(chair,pi,index);persist(chair);
  choosePart(pi);describeSelection(cfg.indices[pi]);renderQuote();showMode(true);
  const key=chair.parts[pi].key,back=chosenCodes(selection(chair)).back,turned=chair.parts.findIndex(p=>p.key==='back');
  if(chair.slug==='truly'&&(key==='back'||key==='backFabric'||ind[turned]!==prev[turned])&&(back==='J'||back==='W')){setTimeout(()=>turnView(.51+2.55),60);showViewer();}
  else if(chair.slug==='truly'&&key==='back')setTimeout(()=>turnView(.51),60);
}
// a component that the current chair doesn't use (Back fabric with a Polyback back) can't be opened; its tab says why
function markInactiveTabs(){if(!inspected)return;const codes=chosenCodes(selection(inspected));
  document.querySelectorAll('.part-tabs [data-part]').forEach(el=>{const p=inspected.parts[el.dataset.part],off=!partApplies(p,codes);el.disabled=off;el.classList.toggle('inactive',off);
    if(off){el.title=p.whenNote||'Not used with the current choices';el.setAttribute('aria-label',p.label+', not used with the current choices');}else{el.removeAttribute('title');el.removeAttribute('aria-label');}});
  document.querySelectorAll('#hotspots [data-part]').forEach(el=>{el.hidden=!partApplies(inspected.parts[el.dataset.part],codes);});}
function choosePart(i) {
  if(inspected&&!partApplies(inspected.parts[i],chosenCodes(selection(inspected)))){const k=inspected.parts.findIndex(p=>p.key===inspected.parts[i].priceBy);if(k>=0)i=k;}
  partIndex=i;queueMicrotask(markInactiveTabs);
  const group=inspected.parts[i];
  for(const container of [$('.part-tabs'),$('#hotspots')]){
    container.querySelectorAll('[data-part]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.part)===i)));
    if(container.classList?.contains('part-tabs'))container.querySelector('[data-part="'+i+'"]')?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  $('#group-label').textContent=group.label;
  $('#part-note').textContent=group.note;
  const choices=$('.choices');choices.replaceChildren();
  const tiles=group.display!=='swatches'&&group.options.length>0&&group.options.every(o=>o.image);
  choices.classList.toggle('swatches',group.display==='swatches');choices.classList.toggle('tiles',tiles);
  const search=$('#option-search');$('#search-row').hidden=group.display!=='swatches';search.value='';$('#clear-search').hidden=true;$('#search-empty').hidden=true;
  search.oninput=()=>{
    const q=search.value.trim().toLowerCase();
    choices.querySelectorAll('button.swatch').forEach(el=>{const o=group.options[el.dataset.index];el.hidden=!!q&&![o.code,o.label,o.pattern,o.grade].join(' ').toLowerCase().includes(q);});
    choices.querySelectorAll('.swatch-head').forEach(h=>{let n=h.nextElementSibling,any=false;while(n&&!n.classList.contains('swatch-head')){if(!n.hidden)any=true;n=n.nextElementSibling;}h.hidden=!any;});
    const fd=choices.querySelector('details.unavailable');if(fd)fd.hidden=!!q&&![...fd.querySelectorAll('button.swatch')].some(e=>!e.hidden);$('#clear-search').hidden=!q;$('#search-empty').hidden=!q||!![...choices.querySelectorAll('button.swatch')].some(e=>!e.hidden);
  };
  const clear=()=>{search.value='';search.oninput();search.focus();};$('#clear-search').onclick=clear;$('#clear-search-2').onclick=clear;
  let heading='',fold=null;
  const avail=n=>optionPrice(inspected,group,group.options[n])!=null;
  let order=[...group.options.keys()];
  if(group.display==='swatches'&&group.priceBy){
    const off=order.filter(n=>!avail(n));order=order.filter(avail).concat(off);
    if(off.length){const by=selection(inspected).find(x=>x.group===group.priceBy)?.label||'';fold=document.createElement('details');fold.className='unavailable';const su=document.createElement('summary');su.textContent='Unavailable for '+by+' ('+off.length+')';fold.append(su);fold.dataset.first=off[0];}
  }
  order.map(n=>[group.options[n],n]).forEach(([o,n])=>{
    if(fold&&String(n)===fold.dataset.first){choices.append(fold);heading='';}
    const host=fold&&fold.isConnected?fold:choices;
    if(group.display==='swatches'){
      const head=[o.grade,o.pattern].filter(Boolean).join(' \u00b7 ');
      if(head!==heading){heading=head;const h=document.createElement('p');h.className='swatch-head';h.textContent=head+priceLabel(o);host.append(h);}
      const el=button('',()=>chooseOption(n),host);el.dataset.index=n;el.className='swatch';el.title=o.label+priceLabel(o);el.setAttribute('aria-label',o.label+priceLabel(o));
      const img=document.createElement('img');img.loading='lazy';img.alt='';img.src=photo(o.image);el.append(img);
      if(optionPrice(inspected,group,o)==null)el.disabled=true;
    }else if(tiles){
      // picture tile: the option drawing or photo, with its name and price under it
      const el=button('',()=>chooseOption(n),choices);el.dataset.index=n;el.className='tile';el.title=o.label+priceLabel(o);
      const img=document.createElement('img');img.loading='lazy';img.alt='';img.src=photo(o.image);img.onerror=()=>img.replaceWith(Object.assign(document.createElement('span'),{className:'tile-none',textContent:o.code}));
      const t=codeText(Object.assign(document.createElement('span'),{className:'tile-label'}),o.label);const pl=priceLabel(o).replace(/^ \u00b7 /,' ');const up=document.createElement('span');up.className='tile-up';up.textContent=pl;t.append(up);el.append(img,t);
    }else{
      const el=button(o.label+priceLabel(o),()=>chooseOption(n),choices);el.dataset.index=n;
    }
  });
  describeSelection(configuration(inspected).indices[i]);
  renderCompare(group);
}
// Control comparison: what each control adds or removes relative to the current one, with the list price change.
function renderCompare(group){
  $('#compare')?.remove();
  if(group.key!=='mechanism'||group.options.length<2)return;
  const feats=o=>(o.note||'').split(/\s*\u00b7\s*/).map(t=>t.replace(/\*.*$/,'').replace(/\s+Note:.*$/,'').trim()).filter(Boolean);
  const cur=group.options[configuration(inspected).indices[partIndex]],cf=new Set(feats(cur));
  const box=document.createElement('details');box.id='compare';box.open=!matchMedia('(max-width:760px)').matches;
  const sum=document.createElement('summary');sum.textContent='Compare controls with your '+cur.label;box.append(sum);
  const p=document.createElement('p');p.className='compare-key';p.textContent='Tilt tension sets how hard you push to recline. A tilt range limiter sets how far back the chair can go. A tilt lock holds the back at one angle. Prices are OM list changes from your current control.';box.append(p);
  const t=document.createElement('table');t.innerHTML='<thead><tr><th scope="col">Control</th><th scope="col">Adjustments</th><th scope="col">List change</th></tr></thead>';const tb=document.createElement('tbody');
  group.options.forEach((o,n)=>{const tr=document.createElement('tr');if(o===cur)tr.className='current';
    const th=document.createElement('th');th.scope='row';th.textContent=o.label+(o===cur?' (current)':'');
    const td=document.createElement('td');const f=feats(o);
    f.forEach(x=>{const sp=document.createElement('span');sp.textContent=x;if(o!==cur&&!cf.has(x)){sp.className='gain';sp.textContent='+ '+x;}td.append(sp);});
    if(o!==cur)[...cf].filter(x=>!f.includes(x)).forEach(x=>{const sp=document.createElement('span');sp.className='loss';sp.textContent='\u2212 '+x;td.append(sp);});
    const d=o.upcharge-cur.upcharge,tp=document.createElement('td');tp.textContent=o===cur?'\u2014':(d===0?'$0':(d>0?'+':'\u2212')+dollar.format(Math.abs(d)));
    if(o!==cur){const b=document.createElement('button');b.type='button';b.textContent='Choose';b.setAttribute('aria-label','Choose '+o.label);b.onclick=()=>{chooseOption(n);renderCompare(group);$('#compare summary')?.focus();};tp.append(' ',b);}
    tr.append(th,td,tp);tb.append(tr);});
  t.append(tb);box.append(t);$('#choices').after(box);
}
function openInspector(chair,trigger) {
  inspected=chair;opener=trigger;
  $('#quantity').value=configuration(chair).quantity;$('#quote-details').open=false;
  $('#detail-title').textContent=chair.name+' '+chair.model;
  $('#spec').href=chair.source;$('#film').hidden=chair.slug!=='truly';
  $('#detail-tour').hidden=!chair.tour;
  $('#blender-download').hidden=chair.slug!=='truly';
  const tabs=$('.part-tabs'),spots=$('#hotspots'),views=$('#views');
  tabs.replaceChildren();spots.replaceChildren();views.replaceChildren();
  // component tabs grouped into the same sections as the specification (Back, Seat, Adjustments, Base and mobility, Compliance)
  const groupOf={};(chair.specGroups||[]).forEach(([title,keys])=>keys.forEach(k=>groupOf[k]=title));
  const holders={};tabs.classList.toggle('grouped',!!chair.specGroups);
  chair.parts.forEach((part,i)=>{
    const g=groupOf[part.key]||(chair.specGroups?'Other':'');let host=tabs;
    if(g){if(!holders[g]){const box=document.createElement('div');box.className='tab-group';box.setAttribute('role','group');box.setAttribute('aria-label',g);const h=document.createElement('span');h.className='tab-group-label';h.textContent=g;box.append(h);tabs.append(box);holders[g]=box;}host=holders[g];}
    button(part.label,()=>choosePart(i),host).dataset.part=i;
    if(!part.point)return;
    const spot=button('+',()=>choosePart(i),spots);spot.dataset.part=i;
    spot.className='hotspot';spot.setAttribute('aria-label','Inspect '+part.label);spot.title=part.label;
    spot.style.left=part.point[0]*100+'%';spot.style.top=part.point[1]*100+'%';
  });
  chair.views.forEach((label,i)=>button(label,()=>renderPhoto(i),views));
  renderPhoto(0);choosePart(0);renderQuote();dialog.showModal();showMode(true);dialog.scrollTop=0;syncBar();$('#close-detail').focus({preventScroll:true});
}
$('#open-detail').onclick=e=>openInspector(collection[active],e.currentTarget);
$('#close-detail').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{
  if(e.target!==dialog) return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) dialog.close();
});
dialog.addEventListener('close',()=>{
  syncDesignFilm();
  if(dialog.open||filmDialog.open||tourDialog.open)return;
  if(location.hash.endsWith('/inspect')&&(history.state?.fromChairTour||history.state?.fromChairFilm)){
    history.back();return;
  }
  if(!paused&&collection[active]?.slug===inspected.slug)setPaused(true);
  else if(paused)mountModel($('#gallery-orbit'),collection[active]);else viewer?.detach();
  if(location.hash.endsWith('/inspect')&&!dialog.open) history.replaceState(null,'','#'+inspected.slug);
  opener?.focus({preventScroll:true});schedule();
});
route();
window.addEventListener('pageshow',schedule);

// Seat-height demo: raises seat, back and arms on the live model by an illustrative 3.5in stroke (not OM's full range)
let liftRaised=false;
$('#lift-demo').onclick=e=>{
  if(!viewer?.demoLift)return;
  const btn=e.currentTarget,stroke=3.5,label='Show seat height raised (illustrative)';
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
    liftRaised=!liftRaised;viewer.demoLift(liftRaised?stroke:0);
    btn.textContent=liftRaised?'Reset seat height':label;btn.setAttribute('aria-pressed',String(liftRaised));return;
  }
  const t0=performance.now(),dur=3200;
  btn.disabled=true;btn.textContent='Raising the seat\u2026';
  const step=now=>{
    const k=Math.min(1,(now-t0)/dur),x=k<.4?k/.4:k<.6?1:1-(k-.6)/.4,ease=x*x*(3-2*x);
    viewer.demoLift(stroke*ease);
    if(k>=.6&&btn.textContent.startsWith('Raising'))btn.textContent='Lowering the seat\u2026';
    if(k<1)requestAnimationFrame(step);else{viewer.demoLift(0);btn.disabled=false;btn.textContent=label;}
  };
  requestAnimationFrame(step);
};
