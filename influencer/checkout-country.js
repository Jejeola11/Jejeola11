(() => {
 const menu=document.querySelector('#courseCountryMenu');
 const options=[...document.querySelectorAll('[data-course-country]')];
 const supported=country=>options.some(button=>button.dataset.courseCountry===country);
 const badge=document.querySelector('#courseCountryCode');
 const status=document.querySelector('#courseCheckoutStatus');
 const prices=document.querySelectorAll('#riaHeroPrice,[data-course-price]');
 const links=[...document.querySelectorAll('a[href*="buy=influencer"]')].map(a=>[a,a.getAttribute('href')]);
 if(!menu || !status)return;
 let internationalUrl='',detected='';
 const previous=()=>{try{return sessionStorage.getItem('fuse_course_country')}catch{return null}};
 let country=supported(previous())?previous():'NG';
 function render(){
  if(badge)badge.textContent=country==='OTHER'?'INTL':country;
  for(const button of options)button.setAttribute('aria-pressed',String(button.dataset.courseCountry===country));
  const nigeria=country==='NG';
  prices.forEach(el=>el.textContent=nigeria?'₦15,000':'$17');
  for(const [a,local] of links){
   const href=nigeria?local:internationalUrl;
   if(href){a.setAttribute('href',href);a.removeAttribute('aria-disabled')}
   else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}
  }
  status.hidden=nigeria||!!internationalUrl;
  status.textContent=status.hidden?'':'International checkout will open once the Nestuge link is ready.';
 }
 for(const button of options)button.addEventListener('click',()=>{
  country=button.dataset.courseCountry;
  try{sessionStorage.setItem('fuse_course_country',country)}catch{}
  menu.open=false;
  menu.querySelector('summary').focus();
  render();
 });
 document.addEventListener('click',event=>{if(!menu.contains(event.target))menu.open=false;});
 menu.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}});
 render();
 fetch('/api/influencer-checkout-config',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(config=>{
  if(!config)return;
  internationalUrl=config.internationalUrl||'';
  detected=config.country||'';
  if(!previous()&&detected)country=supported(detected)?detected:'OTHER';
  render();
 }).catch(()=>{});
})();