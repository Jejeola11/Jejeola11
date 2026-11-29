(() => {
 const select=document.querySelector('#courseCountry');
 const badge=document.querySelector('#courseCountryCode');
 const status=document.querySelector('#courseCheckoutStatus');
 const prices=document.querySelectorAll('#riaHeroPrice,[data-course-price]');
 const links=[...document.querySelectorAll('a[href*="buy=influencer"]')].map(a=>[a,a.getAttribute('href')]);
 if(!select || !status)return;
 let internationalUrl='',detected='';
 const previous=()=>{try{return sessionStorage.getItem('fuse_course_country')}catch{return null}};
 select.value=Array.from(select.options).some(o=>o.value===previous())?previous():'NG';
 function render(){
  if(badge)badge.textContent=select.value==='OTHER'?'INTL':select.value;
  const nigeria=select.value==='NG';
  prices.forEach(el=>el.textContent=nigeria?'₦15,000':'$17');
  for(const [a,local] of links){
   const href=nigeria?local:internationalUrl;
   if(href){a.setAttribute('href',href);a.removeAttribute('aria-disabled')}
   else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}
  }
  status.hidden=nigeria||!!internationalUrl;
  status.textContent=status.hidden?'':'International checkout will open once the Nestuge link is ready.';
 }
 select.addEventListener('change',()=>{try{sessionStorage.setItem('fuse_course_country',select.value)}catch{} render()});
 render();
 fetch('/api/influencer-checkout-config',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(config=>{
  if(!config)return;
  internationalUrl=config.internationalUrl||'';
  detected=config.country||'';
  if(!previous()&&detected)select.value=Array.from(select.options).some(o=>o.value===detected)?detected:'OTHER';
  render();
 }).catch(()=>{});
})();