(() => {
 const menu=document.querySelector('#courseCountryMenu');
 const options=[...document.querySelectorAll('[data-course-country]')];
 const supported=country=>options.some(button=>button.dataset.courseCountry===country);
 const badge=document.querySelector('#courseCountryCode');
 const amounts=document.querySelectorAll('#riaHeroPrice,[data-course-price]');
 const pricing=window.FuseAcademyPrices;
 const orderLinks=[...document.querySelectorAll('a[href^="https://wa.me/"][class]')].filter(a=>a.matches('.ria-primary,.promise-course-button,.access-button,.sticky-button,.final-button'));
 const links=orderLinks.map(a=>[a,a.href]);
 if(!menu)return;
 const previous=()=>{try{return sessionStorage.getItem('fuse_course_country')}catch{return null}};
 let country=supported(previous())?previous():'NG';
 function render(){
  if(badge)badge.textContent=country==='OTHER'?'INTL':country;
  for(const button of options)button.setAttribute('aria-pressed',String(button.dataset.courseCountry===country));
  const sale=pricing.saleActive();
  const price=pricing.naira(pricing.amount('influencer'));
  amounts.forEach(el=>el.textContent=sale||country==='NG'?price:'$17');
  for(const [link,original] of links){
   if(!sale){link.href=original;continue;}
   const url=new URL(original);
   const message=url.searchParams.get('text')||'Hi Director Ria, I’d like to buy the Viral AI Influencer course.';
   url.searchParams.set('text',message+' I’m joining at the December sale price of '+price+'.');
   link.href=url.href;
  }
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
