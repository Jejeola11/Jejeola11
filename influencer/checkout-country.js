(() => {
 const menu=document.querySelector('#courseCountryMenu');
 const options=[...document.querySelectorAll('[data-course-country]')];
 const supported=country=>options.some(button=>button.dataset.courseCountry===country);
 const badge=document.querySelector('#courseCountryCode');
 const prices=document.querySelectorAll('#riaHeroPrice,[data-course-price]');
 if(!menu)return;
 const previous=()=>{try{return sessionStorage.getItem('fuse_course_country')}catch{return null}};
 let country=supported(previous())?previous():'NG';
 function render(){
  if(badge)badge.textContent=country==='OTHER'?'INTL':country;
  for(const button of options)button.setAttribute('aria-pressed',String(button.dataset.courseCountry===country));
  const nigeria=country==='NG';
  prices.forEach(el=>el.textContent=nigeria?'₦15,000':'$17');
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
  const detected=config.country||'';
  if(!previous()&&detected)country=supported(detected)?detected:'OTHER';
  render();
 }).catch(()=>{});
})();