const samples=[["1000293847","story","Modest streetwear","","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000293847.mp4","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000293847.jpg"],["1000149399","story","Resortwear editorial","","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000149399.mp4","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000149399.jpg"],["1000277869","story","Character-led fashion","","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000277869.mp4","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000277869.jpg"],["1000269333","story","Statement gown close-up","","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/portfolio/1000269333-c06547d1451f.mp4","/portfolio/media/hijab-look-poster.jpg"],["1000035070","story","Everyday modestwear","","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000035070.mp4","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000035070.jpg"],["1000269069","story","Modest fashion styling","","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000269069.mp4","https://pub-f4b13b406b604465ab1a6cbf282141ad.r2.dev/community/batch-3d7e29c09569/1000269069.jpg"]];
const rows = document.querySelector('#film-rows');
const episodes = [1,2,3,4].map(n=>[n,'series','Episode '+n,'','https://ria-pearls-secrets.vercel.app/'+n+'.mp4','https://ria-pearls-secrets.vercel.app/'+n+'.jpg']);
const player = document.querySelector('#work-player');
const video = player.querySelector('video');
let lastPreview;

function filmRow(name, films, series='') {
 const section=document.createElement('section');
 section.innerHTML='<div class="film-header"><h3></h3><button type="button">←</button><button type="button">→</button></div><div class="film-strip" tabindex="0" role="group"></div>';
 section.querySelector('h3').textContent=name;
 const grid=section.querySelector('.film-strip');
 grid.setAttribute('aria-label',series||name);
 if(series){
  const sub=document.createElement('p');
  sub.className='series-name';
  sub.textContent=series;
  grid.before(sub);
 }
 rows.append(section);
 const [prev,next]=section.querySelectorAll('button');
 for(const [btn,dir] of [[prev,-1],[next,1]]){
  btn.setAttribute('aria-label',(dir<0?'Previous ':'Next ')+name);
  btn.onclick=()=>grid.scrollBy({left:dir*(grid.firstElementChild.offsetWidth+14),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 function sync(){
  prev.disabled=grid.scrollLeft<2;
  next.disabled=grid.scrollLeft+grid.clientWidth>=grid.scrollWidth-2;
  prev.hidden=next.hidden=grid.scrollWidth<=grid.clientWidth;
 }
 grid.addEventListener('scroll',sync,{passive:true});
 new ResizeObserver(sync).observe(grid);
 for (const [, , title, , url, poster] of films) {
 const card = document.createElement('article');
 card.className = 'work-card';
 card.innerHTML = `<button type="button" class="work-preview" aria-haspopup="dialog">
  <img src="${poster}" alt="" loading="lazy" decoding="async">
  <span class="work-shade" aria-hidden="true"></span>
  <span class="work-play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3v18l15-9z"/></svg></span>
  <span class="work-label"></span>
 </button>`;
 const preview = card.querySelector('button');
 preview.querySelector('.work-label').textContent = title;
 preview.setAttribute('aria-label','Play '+title);
 preview.addEventListener('click', () => {
  lastPreview = preview;
  player.setAttribute('aria-label', title);
  video.poster = poster;
  video.src = url;
  player.showModal();
  hero.pause();
  video.play().catch(() => {});
 });
 grid.append(card);
 }
 sync();
}
filmRow('Brand Films',samples);
filmRow('Drama Series',episodes,'Pearls & Secrets');
player.addEventListener('close', () => {
 video.pause();
 video.removeAttribute('src');
 video.load();
 lastPreview?.focus({preventScroll:true});
 syncHero();
});
player.addEventListener('click', event => {
 if (event.target === player) {
  const box = player.getBoundingClientRect();
  if(event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) player.close();
 }
});
const hero = document.querySelector('#hero-video');
hero.muted = true;
function syncHero() {
 const rect = hero.getBoundingClientRect();
 if (!player.open && !document.hidden && rect.bottom > 0 && rect.top < innerHeight) hero.play().catch(() => {});
 else hero.pause();
}
if ('IntersectionObserver' in window) new IntersectionObserver(syncHero, {threshold:0.05}).observe(hero);
document.addEventListener('visibilitychange',syncHero);
syncHero();
