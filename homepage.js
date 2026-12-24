const rooms = {
  "corporate": {
    "name": "Corporate & Technology",
    "url": "#office-chapter",
    "text": "Scroll into the office",
    "alt": "Aerial view of the timber-and-glass office among oaks, with the Cal Ergonomics truck parked on the driveway."
  },
  "healthcare": {
    "name": "Healthcare",
    "url": "#space-room",
    "text": "Explore the clinic",
    "alt": "Guest seating near the entrance of a healthcare reception area."
  },
  "labs": {
    "name": "Laboratories & Technical / ESD",
    "url": "#space-room",
    "text": "Explore the lab",
    "alt": "A technical workbench seen from the entrance to a laboratory."
  },
  "education": {
    "name": "Education",
    "url": "#space-room",
    "text": "Explore the classroom",
    "alt": "Mobile tables and seating in a contemporary classroom."
  },
  "esd": {
    "name": "Electronics & ESD",
    "url": "#space-room",
    "text": "Explore the ESD lab",
    "alt": "ESD workbenches with device rails and lab stools in an electronics lab."
  },
  "government": {
    "name": "Government",
    "url": "#space-room",
    "text": "Explore the civic office",
    "alt": "Lobby benches, a public counter and panel workstations in a municipal office."
  },
  "publicspaces": {
    "name": "Public spaces & hospitality",
    "url": "#space-room",
    "text": "Explore the lobby",
    "alt": "A curved modular sofa, ottomans and café tables in a hotel lobby lounge."
  }
};
const hero = document.querySelector('#hero-image');
const exploreLink = document.querySelector('#explore');
const roomButtons = [...document.querySelectorAll('.choice')];
const directory = document.querySelector('#directory');
function choose(slug) {
  const room = rooms[slug];
  if (!room) return;
  for (const button of roomButtons) button.setAttribute('aria-pressed', String(button.dataset.space === slug));
  hero.alt = room.alt;
  // Spaces with a Kling film open on its first frame (assets/<slug>-room.webp).
  const filmed=slug!=='corporate';
  const base=slug==='corporate'?'tech-office-film-v19/entrance':'assets/'+slug+(filmed?'-room':'');
  // Same address as spaces/space-data.js uses for the room, so the picture is fetched once.
  const full=base+'.webp'+(filmed?(/^(healthcare|labs|education)$/.test(slug)?'?v=3':'?v=1'):'');
  hero.srcset = filmed?'':base+'-small.webp 1080w, '+full+' 3840w';
  document.querySelector('#phone-cover').srcset = filmed?'assets/'+slug+'-film-phone.webp?v='+(/^(healthcare|labs|education)$/.test(slug)?'p1':slug==='government'?'1':'2'):base+'-small.webp';
  hero.src = full;
  exploreLink.href = room.url;
  const chapter=document.querySelector('#office-chapter');
  if(chapter.dataset.activeSpace!==slug){
    chapter.dataset.activeSpace=slug;
    document.querySelector('#chapter-products').hidden=slug!=='corporate';
    chapter.scrollIntoView({block:'start',behavior:'instant'});
    chapter.dispatchEvent(new Event('spacechange'));
  }
  exploreLink.firstChild.textContent = room.text+' ';
  document.querySelector('#esd').hidden = slug !== 'labs';
  document.querySelector('#selection-status').textContent = room.name+' selected.';
  document.querySelector('#chapter-title > span').textContent = room.name;
  closeSpaceMenu(false);
}
const spaceToggle = document.querySelector('#space-picker');
const spaceOptions = document.querySelector('#space-options');
function openSpaceMenu() {
  spaceOptions.hidden = false;
  spaceToggle.setAttribute('aria-expanded','true');
  (roomButtons.find(button => button.getAttribute('aria-pressed') === 'true') || roomButtons[0]).focus();
}
function closeSpaceMenu(returnFocus = true) {
  if (spaceOptions.hidden) return;
  spaceOptions.hidden = true;
  spaceToggle.setAttribute('aria-expanded','false');
  if (returnFocus) spaceToggle.focus();
}
spaceToggle.addEventListener('click',()=>spaceOptions.hidden ? openSpaceMenu() : closeSpaceMenu());
spaceToggle.addEventListener('keydown',event=>{
  if (event.key === 'ArrowDown' && spaceOptions.hidden) { event.preventDefault(); openSpaceMenu(); }
});
spaceOptions.addEventListener('keydown',event=>{
  if (event.key === 'Escape') { event.preventDefault(); closeSpaceMenu(); }
});
document.addEventListener('click',event=>{
  if (!event.target.closest('.space-menu')) closeSpaceMenu(false);
});
spaceOptions.querySelector('[data-directory]').addEventListener('click',()=>closeSpaceMenu(false));
for (const [index,button] of roomButtons.entries()) {
  button.addEventListener('click',()=>{ choose(button.dataset.space); spaceToggle.focus(); });
  button.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    let next = (index+(back ? -1 : 1)+roomButtons.length)%roomButtons.length;
    if (event.key === 'Home') next=0;
    if (event.key === 'End') next=roomButtons.length-1;
    roomButtons[next].focus();
  });
}
for (const opener of document.querySelectorAll('[data-directory]')) {
  opener.addEventListener('click',()=>{
    const mode = opener.dataset.directory;
    directory.querySelector('#directory-title').textContent =
      mode === 'all' ? 'Explore Cal Ergonomics' : mode === 'spaces' ? 'All spaces' : 'Manufacturers';
    for(const section of directory.querySelectorAll('[data-list]')){
      section.hidden = mode !== 'all' && section.dataset.list !== mode;
      section.querySelector('h3').hidden = mode !== 'all';
    }
    directory.showModal();
  });
}
document.querySelector('#close').addEventListener('click',()=>directory.close());
directory.addEventListener('click',event=>{
  if(event.target !== directory) return;
  const r=directory.getBoundingClientRect();
  if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) directory.close();
});

// Deep links: index.html?space=healthcare opens that space (used by the
// spaces page, the directory and shared links).
{
  const requested = new URLSearchParams(location.search).get('space');
  if (requested && rooms[requested] && requested !== 'corporate') {
    const pick = () => { choose(requested); if (location.hash) document.querySelector(location.hash)?.scrollIntoView({block:'start'}); };
    if (document.readyState === 'complete') pick(); else addEventListener('load', pick, {once:true});
  }
}
// Phones: the floating board button stays out of the scroll film, where it
// would sit on top of the film's own buttons and captions.
(() => {
  const film = document.getElementById('office-chapter');
  if (!film || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([entry]) => document.body.toggleAttribute('data-board-film', entry.isIntersecting), {rootMargin: '0px 0px -25% 0px'}).observe(film);
})();
