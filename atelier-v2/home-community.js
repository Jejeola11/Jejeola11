(() => {
'use strict';
const gallery=document.getElementById('communityGallery');if(!gallery)return;
let selected=null;
const visible=new Set();
const previews=new Map();
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function syncPreviews(){
 for(const [video,preview] of previews){
  if(selected?.video===video)continue;
  if(document.hidden||selected||reducedMotion.matches||!visible.has(video)){
   video.pause();
   continue;
  }
  if(preview.failed||preview.pending||!video.paused)continue;
  if(!video.hasAttribute('src'))video.src=video.dataset.src;
  preview.pending=true;
  video.play().catch(error=>{
   if(error.name==='AbortError'||selected?.video===video)return;
   preview.failed=true;
   preview.status.textContent='Tap to play.';
  }).finally(()=>{preview.pending=false;});
 }
}
const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  if(isIntersecting)visible.add(target);
  else visible.delete(target);
 }
 syncPreviews();
},{threshold:.15}):null;
reducedMotion.addEventListener?.('change',syncPreviews);
function finish(message=''){
 if(!selected)return;
 const {video,button,close,status,timer}=selected;
 selected=null;clearTimeout(timer);
 video.pause();video.controls=false;video.muted=true;video.loop=true;
 if(message){previews.get(video).failed=true;video.removeAttribute('src');video.load();}
 button.hidden=false;close.hidden=true;status.textContent=message;
 syncPreviews();
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')finish();});
fetch('/start/community.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(rows=>{
for(const row of rows){
const figure=document.createElement('figure');figure.className='community-piece';
const inner=document.createElement('div');inner.className='community-piece-inner';
const media=document.createElement('div');media.className='community-media';
const video=document.createElement('video');video.dataset.src=row.url;video.poster=row.poster;video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='none';video.setAttribute('muted','');video.setAttribute('playsinline','');video.setAttribute('aria-label',row.title);
const caption=document.createElement('figcaption'),title=document.createElement('h3');title.textContent=row.title;caption.append(title);
const button=document.createElement('button');button.type='button';button.className='community-watch';button.setAttribute('aria-label','Watch '+row.title+' with sound');button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 11 7-11 7z"/></svg>';
const close=document.createElement('button');close.type='button';close.className='community-close';close.textContent='×';close.setAttribute('aria-label','Close video');close.hidden=true;
const status=document.createElement('span');status.className='media-state';status.setAttribute('role','status');
button.addEventListener('click',()=>{
 finish();
 const attempt={video,button,close,status,timer:null};selected=attempt;
 previews.get(video).failed=false;
 syncPreviews();
 status.textContent='Loading video…';
 button.hidden=true;close.hidden=false;
 video.controls=true;video.muted=false;
 if(!video.hasAttribute('src'))video.src=video.dataset.src;
 attempt.timer=setTimeout(()=>{if(selected===attempt)finish('Video took too long. Tap to retry.');},25000);
 video.play().then(()=>{
  if(selected!==attempt)return;
  clearTimeout(attempt.timer);status.textContent='';
 }).catch(()=>{if(selected===attempt)finish('Could not play. Tap to retry.');});
});
close.addEventListener('click',()=>finish());
video.addEventListener('ended',()=>{if(selected?.video===video)finish();});
video.addEventListener('error',()=>{if(selected?.video===video&&video.error)finish('Could not load. Tap to retry.');});
media.append(video,button,close,status);inner.append(media,caption);figure.append(inner);gallery.append(figure);
previews.set(video,{status,failed:false,pending:false});
observer?.observe(video);
}
}).catch(()=>{gallery.textContent='Community work could not load. Please refresh to try again.';});

document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();syncPreviews();});
})();
