(() => {
  'use strict';
// Browser fallback for native timeouts on older mobile browsers and webviews.
if(typeof window.AbortSignal?.timeout!=='function'&&typeof window.AbortController==='function'){
 const signalType=new window.AbortController().signal.constructor;
 Object.defineProperty(signalType,'timeout',{configurable:true,writable:true,value(milliseconds){
  const controller=new window.AbortController();
  const timer=setTimeout(()=>controller.abort(new DOMException('The request timed out.','TimeoutError')),milliseconds);
  controller.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  return controller.signal;
 }});
}

  // Older pages also receive the shared action gate without a page-entry redirect.
  if(!window.FuseExplore){
    let resolve,reject;const ready=new Promise((yes,no)=>{resolve=yes;reject=no});ready.catch(()=>{});
    window.FuseExplore={
      session:(...args)=>ready.then(api=>api.session(...args)),
      requireAccount:(...args)=>ready.then(api=>api.requireAccount(...args)),
      registerDraft:(...args)=>ready.then(api=>api.registerDraft(...args))
    };
    const existing=document.querySelector('script[data-fuse-explore]');
    const helper=existing||document.createElement('script');
    if(!existing)helper.src='/atelier-v2/explore-auth.js?v=1';
    helper.addEventListener('load',()=>resolve(window.FuseExplore),{once:true});
    helper.addEventListener('error',()=>reject(Error('Account options could not load. Please refresh.')),{once:true});
    if(!existing)document.head.append(helper);
  }

  if(['/atelier-v2/create.html','/atelier-v2/studio.html','/atelier-v2/clients.html','/atelier-v2/earn.html','/atelier-v2/profile.html','/atelier-v2/home.html'].includes(location.pathname))document.documentElement.style.setProperty('background','#00090b','important');
  const darkStyles=document.createElement('style');
  darkStyles.textContent='html:has(body[data-page="home"]),html:has(body[data-page="create"]),html:has(body[data-page="clients"]),html:has(body[data-page="earn"]),html:has(body[data-page="profile"]){background:#00090b!important}body[data-page="home"],body[data-page="create"],body[data-page="clients"],body[data-page="earn"],body[data-page="profile"],body[data-page="studio"],body[data-page="client"]{background:linear-gradient(145deg,#000709 0%,#001012 65%,#00191b 100%)!important;min-height:100svh}';
  document.head.append(darkStyles);
  const mobileStyles=document.createElement('link');
  mobileStyles.rel='stylesheet';
  mobileStyles.href='/atelier-v2/mobile-refinement.css?v=teal-1';
  document.head.append(mobileStyles);

  const navStyles=document.createElement('style');
  navStyles.id='fuse-unified-footer-v7';
  navStyles.textContent=`
    :root{--fuse-nav-chrome:linear-gradient(110deg,#FFE66A 0%,#DFFF4E 52%,#EEFFE0 100%)}
    body>.bottom,
    .bottom[aria-label="Fuse navigation"]{display:none!important}
    body .fuse-nav{
      position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:1000!important;
      display:grid!important;grid-template-columns:repeat(5,1fr)!important;align-items:center!important;
      height:calc(82px + env(safe-area-inset-bottom))!important;
      padding:6px max(8px,calc((100vw - 700px)/2)) calc(6px + env(safe-area-inset-bottom))!important;
      background:linear-gradient(105deg,#001012 0%,#00191b 64%,#1b4c52 100%)!important;
      border-top:1px solid rgba(49,84,86,.92)!important;
      backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
    }
    body .fuse-nav a{
      display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;
      gap:5px!important;min-width:0!important;height:100%!important;text-decoration:none!important;
      color:#a8b8b7!important;opacity:1!important;font-family:Montserrat,Arial,sans-serif!important;
      font-size:11px!important;font-weight:400!important;line-height:1!important;
    }
    body .fuse-nav svg{
      width:18px!important;height:18px!important;padding:0!important;border-radius:0!important;
      background:transparent!important;color:currentColor!important;box-shadow:none!important;
      fill:none!important;stroke:currentColor!important;stroke-width:1.7!important;
      stroke-linecap:round!important;stroke-linejoin:round!important;
    }
    body .fuse-nav a span{
      color:currentColor!important;background:none!important;-webkit-background-clip:border-box!important;
      background-clip:border-box!important;font-weight:400!important;white-space:nowrap!important;
    }
    body .fuse-nav a.nav-create{color:#a8b8b7!important}
    body .fuse-nav a.nav-create svg{
      width:52px!important;height:50px!important;padding:12px!important;border-radius:15px!important;
      background:var(--fuse-nav-chrome)!important;color:#001012!important;
      box-shadow:0 7px 18px rgba(223,255,78,.13),inset 0 1px 0 rgba(255,255,255,.7)!important;
      stroke-width:1.8!important;
    }
    body .fuse-nav a[aria-current="page"]:not(.nav-create){color:#DFFF4E!important}
    body .fuse-nav a[aria-current="page"]:not(.nav-create) svg{
      width:23px!important;height:23px!important;padding:0!important;border-radius:0!important;
      background:transparent!important;color:#DFFF4E!important;box-shadow:none!important;
    }
    body .fuse-nav a[aria-current="page"]:not(.nav-create) span,
    body .fuse-nav a.nav-create[aria-current="page"] span{
      background:var(--fuse-nav-chrome)!important;-webkit-background-clip:text!important;background-clip:text!important;
      color:transparent!important;font-weight:500!important;
    }
    @media(max-width:430px){
      body .fuse-nav{height:calc(80px + env(safe-area-inset-bottom))!important}
      body .fuse-nav a.nav-create svg{width:50px!important;height:48px!important;padding:11px!important;border-radius:14px!important}
    }
    body .fuse-program-top{
      height:72px!important;min-height:72px!important;padding:9px 28px!important;
      background:#001012!important;border-bottom:1px solid rgba(49,84,86,.45)!important;
      position:relative!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
    }
    body .fuse-program-top .program-logo{display:grid!important;place-items:center!important;width:50px!important;height:50px!important;border-radius:14px!important;overflow:hidden!important}
    body .fuse-program-top .program-logo img{display:block!important;width:50px!important;height:50px!important;object-fit:cover!important}
    body .fuse-program-top .program-actions{display:flex!important;align-items:center!important;gap:18px!important;height:100%!important}
    body .fuse-program-top .program-instagram{display:grid!important;place-items:center!important;width:34px!important;height:38px!important;color:#f2fffb!important}
    body .fuse-program-top .program-instagram svg{width:32px!important;height:32px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.7!important}
    body .fuse-program-top .program-pricing{position:relative!important;display:flex!important;align-items:center!important;gap:12px!important;height:44px!important;padding:0 17px!important;border-radius:13px!important;background:linear-gradient(145deg,#092c2e,#062125)!important;border:1px solid rgba(49,84,86,.36)!important;color:#f4faf9!important;font-size:18px!important;font-weight:500!important}
    body .fuse-program-top .program-pricing svg{width:21px!important;height:21px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.7!important}
    body .fuse-program-top .program-pricing small{position:absolute!important;left:50%!important;bottom:-15px!important;transform:translateX(-50%)!important;padding:4px 13px!important;border-radius:10px!important;background:linear-gradient(110deg,#FFE66A,#DFFF4E,#EEFFE0)!important;color:#001012!important;font-size:10px!important;font-weight:700!important;white-space:nowrap!important}
    body .fuse-program-top .program-close{width:32px!important;height:36px!important;border:0!important;background:transparent!important;color:#f4faf9!important;font-size:32px!important;font-weight:300!important;line-height:1!important;padding:0!important}
    @media(max-width:560px){
      body .fuse-program-top{height:64px!important;min-height:64px!important;padding:8px 20px!important}
      body .fuse-program-top .program-logo,body .fuse-program-top .program-logo img{width:44px!important;height:44px!important;border-radius:12px!important}
      body .fuse-program-top .program-actions{gap:18px!important}
      body .fuse-program-top .program-instagram{width:30px!important}
      body .fuse-program-top .program-instagram svg{width:28px!important;height:28px!important}
      body .fuse-program-top .program-pricing{height:38px!important;padding:0 12px!important;gap:6px!important;border-radius:11px!important;font-size:16px!important}
      body .fuse-program-top .program-pricing svg{width:23px!important;height:23px!important}
      body .fuse-program-top .program-pricing small{bottom:-10px!important;padding:2px 7px!important;font-size:9px!important;border-radius:6px!important}
      body .fuse-program-top .program-close{width:28px!important;height:34px!important;font-size:30px!important}
    }
  `;
  document.head.append(navStyles);

  const root='/atelier-v2/';
  const currentFile=(location.pathname.split('/').pop()||'home.html').toLowerCase();
  const tutorialPages=['free-prompts-workflows.html','free-ai-tutorial.html','ocean-eyes-halloween.html','realistic-images.html','create-first-ai-influencer.html','maya-day-1.html'];
  const isTutorialPage=tutorialPages.includes(currentFile);
  const uninterruptedCoursePage=window.FuseCourseFunnel?.isPublicPage(location.pathname,location.search)||isTutorialPage||currentFile==='learn.html'&&new URLSearchParams(location.search).has('buy');
  const paths={
    home:{path:'home.html',label:'Home'},
    academy:{path:'learn.html',label:'Academy'},
    create:{path:'studio.html',label:'Create'},
    client:{path:'clients.html',label:'Client'},
    earn:{path:'earn.html',label:'Earn'}
  };
  const icons={
    client:'M3 7h18v13H3z M8 7V4h8v3 M3 11h18',
    home:'M3 10 12 3 21 10v11h-6v-7H9v7H3z',
    academy:'m2 9 10-5 10 5-10 5z M5 11v7q7 5 14 0v-7',
    create:'M12 4v16 M4 12h16',
    earn:'M4 20h16 M5 17l4-5 3 3 6-8 M16 7h2v2'
  };

  const programHeader = ['earn.html','affiliate-dashboard.html','creator-submit.html','creator-admin.html','profile.html'].includes(currentFile);
  document.querySelectorAll('[data-fuse-header]').forEach(el=>{
    if(programHeader){
      el.innerHTML=`<header class="fuse-top fuse-program-top">
        <a class="program-logo" href="${root}home.html" aria-label="Fuse Atelier home"><img src="/atelier-v2/media/fuse-mark-palette.webp" alt="Fuse Atelier"></a>
        <div class="program-actions">
          <a class="program-instagram" href="https://www.tiktok.com/@director_ria" target="_blank" rel="noopener noreferrer" aria-label="Director Ria on TikTok">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v12a5 5 0 1 1-4-4.9V14a2 2 0 1 0 1 1V3h3c.4 2.4 2.1 4 5 4.4V10a9 9 0 0 1-5-2"/></svg>
          </a>
          <a class="program-pricing" href="/credits" aria-label="Open pricing">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 12 9-9h7l2 2v7l-9 9z"/><circle cx="16.5" cy="7.5" r="1"/></svg><span>Pricing</span><small>23% OFF</small>
          </a>
          <button class="program-close" type="button" aria-label="Go back">×</button>
        </div>
      </header>`;
      el.querySelector('.program-close').addEventListener('click',()=>{ if(currentFile==='affiliate-dashboard.html') location.href=root+'home.html'; else if(currentFile==='creator-submit.html') location.href=root+'affiliate-dashboard.html'; else if(history.length>1) history.back(); else location.href=root+'home.html'; });
    }else{
      el.innerHTML=`<header class="fuse-top"><a class="fuse-brand" href="${root}home.html">FUSE <span>ATELIER</span></a><div class="fuse-account"><a class="fuse-wallet" data-balance href="${root}profile.html">My credits</a><a class="fuse-avatar" aria-label="Open profile" href="${root}profile.html"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 22v-3a8 7 0 0 1 16 0v3"/></svg></a></div></header>`;
    }
  });

  document.querySelectorAll('.fuse-nav').forEach(n=>n.remove());
  const nav=document.createElement('nav');
  nav.className='fuse-nav';
  nav.setAttribute('aria-label','Main navigation');
  const matchedKey=Object.entries(paths).find(([,item])=>currentFile===item.path.toLowerCase())?.[0]||null;
  nav.innerHTML=Object.entries(paths).map(([key,item])=>{
    const active=matchedKey?key===matchedKey:document.body.dataset.page===key;
    return `<a class="nav-${key}" ${active?'aria-current="page"':''} href="${root+item.path}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg><span>${item.label}</span></a>`;
  }).join('');
  document.body.append(nav);

  const videos=[...document.querySelectorAll('video[data-preview]')];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const visible=new Set();
  function update(){
    const allowed=!reduce.matches&&!navigator.connection?.saveData&&!document.hidden;
    visible.forEach(v=>{
      if(allowed){
        if(!v.src&&v.dataset.src){v.src=v.dataset.src;v.load()}
        v.muted=true;v.play().catch(()=>{});
      }else v.pause();
    });
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(e=>{if(e.isIntersecting)visible.add(e.target);else{visible.delete(e.target);e.target.pause()}});
      update();
    },{threshold:.35});
    videos.forEach(v=>{v.muted=true;v.loop=true;v.playsInline=true;v.preload='metadata';observer.observe(v)});
  }
  document.addEventListener('visibilitychange',update);
  reduce.addEventListener?.('change',update);

  let pendingAuthSdk;
  function loadAuthSdk(){
    if(window.supabase?.createClient)return Promise.resolve();
    if(!pendingAuthSdk){
      pendingAuthSdk=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        const fail=()=>{
          clearTimeout(timer);
          script.remove();
          reject(Error('Sign-in could not load. Please try again.'));
        };
        const timer=setTimeout(fail,12000);
        script.src='/atelier-v2/vendor/supabase-2.45.4.js';
        script.onload=()=>{
          clearTimeout(timer);
          if(window.supabase?.createClient)resolve();
          else fail();
        };
        script.onerror=fail;
        document.head.append(script);
      }).catch(error=>{pendingAuthSdk=null;throw error;});
    }
    return pendingAuthSdk;
  }
  let authRefresh;
  let checkedAccessToken;
  async function currentSession(client){
    const {data,error}=await client.auth.getSession();
    if(error)throw error;
    const session=data.session;
    if(!session||session.access_token.length<7500||session.access_token===checkedAccessToken)return session;
    if(!authRefresh){
      authRefresh=client.auth.refreshSession().then(result=>{
        if(result.error)throw result.error;
        checkedAccessToken=result.data.session?.access_token;
        return result.data.session;
      }).finally(()=>{authRefresh=null;});
    }
    return authRefresh;
  }
  window.Fuse={
    root,
    requireAccount:options=>window.FuseExplore.requireAccount(options),
    async client(){
      await loadAuthSdk();
      return window.__fuseClient ||= window.supabase.createClient('https://rgbweaimkcndjznlazho.supabase.co','sb_publishable_S3IEOR8vkWkXEdGtx8fGjw_nH8c4fV3');
    },
    async session(){
      const sb=await this.client();
      const session=await currentSession(sb);
      if(!session)throw Error('Sign in to use your personal workspace.');
      return session;
    },
    async api(path,body){
      const client=await this.client();
      const session=await this.session();
      const remix=path==='remix-generate'||path==='remix-prompt';
      const timeoutMessage=path==='paystack-init'
        ?'Checkout did not open in time. If you already paid, check your credit balance before trying again.'
        :['generate','remix-generate','wavespeed-run'].includes(path)&&body&&!body.quote
          ?'Submission could not be confirmed. Check your Library before retrying.'
          :'The request took too long. Please try again.';
      const controller=new AbortController();
      const signal=controller.signal;
      const timer=setTimeout(()=>controller.abort(),body?70000:55000);
      let response;
      try{
      response=await fetch('/api/'+path,{method:body?'POST':'GET',credentials:'omit',headers:{authorization:'Bearer '+session.access_token,...(remix?{}:{apikey:client.supabaseKey}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:signal});
      }catch(error){
        if(signal.aborted)throw Error(timeoutMessage);
        throw error;
      }
      finally{clearTimeout(timer);}
      if(response.status===431)throw Error('Your sign-in token is too large. Sign out and back in, then retry.');
      if(response.status===504)throw Error(timeoutMessage);
      let data;
      try{data=await response.json()}catch{
        if(signal.aborted)throw Error(timeoutMessage);
        throw Error('The server did not respond correctly. Please try again.');
      }
      if(!response.ok)throw Error(data.error||'Request failed.');
      return data;
    },
    async balance(){
      const sb=await this.client();
      const session=await this.session();
      const{data,error}=await sb.from('fuse_credit_balances').select('credits').eq('id',session.user.id).single();
      if(error)throw error;
      document.querySelectorAll('[data-balance]').forEach(el=>el.textContent=`${data.credits} credits`);
      return data.credits;
    }
  };
  if(currentFile==='page-workspace.html'){
    const pageControls=document.createElement('script');
    pageControls.src='/atelier-v2/page-workspace-controls.js?v=design-v3';
    pageControls.async=false;
    document.body.append(pageControls);
  }

  if(['studio.html','learn.html','earn.html','clients.html','play.html','profile.html'].includes(currentFile)||isTutorialPage){
    const old=document.querySelector('.academy-top,.reference-header,[data-fuse-header],.fuse-top');
    document.getElementById('accountMenu')?.remove();document.getElementById('menuShade')?.remove();
    const wrap=document.createElement('div');wrap.className='reference-home shared-home-header';wrap.innerHTML="<header class=\"reference-header\"><a class=\"logo-link\" href=\"home.html\" aria-label=\"Fuse Atelier home\"><img src=\"media/fuse-mark-palette.webp\" width=\"40\" height=\"40\" alt=\"Fuse Atelier\"></a><div class=\"header-actions\"><a class=\"instagram-link\" href=\"https://www.tiktok.com/@director_ria\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"Director Ria on TikTok\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M14 3v12a5 5 0 1 1-4-4.9V14a2 2 0 1 0 1 1V3h3c.4 2.4 2.1 4 5 4.4V10a9 9 0 0 1-5-2\"/></svg></a><a class=\"pricing-link\" href=\"/credits\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"m3 12 9-9h7l2 2v7l-9 9z\"/><circle cx=\"16.5\" cy=\"7.5\" r=\"1\"/></svg><span>Pricing</span><small>FROM ₦1,250</small></a><button class=\"menu-toggle\" id=\"menuToggle\" aria-label=\"Open account menu\" aria-controls=\"accountMenu\" aria-expanded=\"false\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 5h18M3 12h18M3 19h18\"/></svg></button></div></header>\n<div id=\"menuShade\" hidden></div><section id=\"accountMenu\" class=\"account-menu\" aria-label=\"Account menu\" hidden><div class=\"menu-identity\"><img src=\"media/fuse-mark-palette.webp\" width=\"38\" height=\"38\" alt=\"\"><div><strong id=\"menuName\">Your account</strong><p id=\"menuCourses\">Loading courses…</p></div></div><div class=\"menu-credit\"><div><strong>Credits</strong><span id=\"menuCredits\">—</span></div><a href=\"/credits\">Top up ↗</a></div><nav aria-label=\"Account links\"><a href=\"profile.html\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 6 0 0 1 16 0v2\"/></svg>View profile <span>›</span></a><a href=\"library.html\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 5h7l2 3h9v13H3z\"/></svg>Library <span>›</span></a><a href=\"earn.html\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 20h16 M5 17l4-5 3 3 6-8 M16 7h2v2\"/></svg>Fuse Earn<span>›</span></a><a href=\"create.html\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M12 3v18M3 12h18\"/></svg>Fuse Create <span>›</span></a></nav><p id=\"menuStatus\" role=\"status\"></p></section>\n";

    const critical=document.createElement('style');critical.textContent=`
.shared-home-header{background:transparent!important;min-height:0!important;color:#fff}
.shared-home-header [hidden]{display:none!important}
.shared-home-header .reference-header{display:flex;align-items:center;justify-content:space-between;width:min(900px,calc(100% - 32px));height:66px;margin:auto;position:relative;z-index:40}
.shared-home-header .logo-link{display:flex;align-items:center}
.shared-home-header .logo-link img{width:36px;height:36px;object-fit:contain}
.shared-home-header .header-actions{display:flex;align-items:center;gap:14px}
.shared-home-header .header-actions svg{width:24px;height:24px;flex:none}
.shared-home-header .instagram-link,.shared-home-header .menu-toggle{display:grid;place-items:center;min-width:32px;min-height:44px}
.shared-home-header .menu-toggle{background:none;border:0;color:#fff;padding:0}
.shared-home-header .pricing-link{display:flex;align-items:center;gap:7px;position:relative;padding:8px 12px;border-radius:12px;background:linear-gradient(145deg,#092c2e,#062125);color:#fff;text-decoration:none;font-size:18px}
.shared-home-header .pricing-link small{position:absolute;left:50%;bottom:-10px;transform:translateX(-50%);white-space:nowrap;padding:2px 7px;border-radius:6px;background:linear-gradient(110deg,#FFE66A,#DFFF4E,#EEFFE0);color:#001012;font-size:10px;font-weight:700}
.shared-home-header .account-menu svg{width:17px;height:17px;flex:none}
`;document.head.append(critical);
    if(old)old.replaceWith(wrap);else document.body.prepend(wrap);
    for(const file of ['home-reference.css?v=hero-user-art-3','home-polish.css?v=compact-menu-9']){const l=document.createElement('link');l.rel='stylesheet';l.href=root+file;document.head.append(l)}
    const st=document.createElement('style');st.textContent='.shared-home-header{background:transparent!important;min-height:0!important}.shared-home-header .reference-header{width:min(900px,calc(100% - 32px));height:66px}.shared-home-header .account-menu{top:74px}';document.head.append(st);
    if(isTutorialPage){
      const list=currentFile==='free-prompts-workflows.html', back=wrap.querySelector('.logo-link');
      back.href=root+(list?'learn.html':'free-prompts-workflows.html');
      back.setAttribute('aria-label',list?'Back to Academy':'Back to Free Prompts and Workflows');
      back.style.cssText='display:grid;place-items:center;width:clamp(44px,13vw,56px);min-width:44px;height:44px;flex-shrink:0;background:linear-gradient(110deg,#ffe66a,#dfff4e,#eeffe0);border-radius:12px;color:#000;text-decoration:none;font-size:26px;font-weight:700';
      back.textContent='←';
      const badge=wrap.querySelector('.pricing-badge');if(badge)badge.textContent='FROM ₦1,250';
    }
    const menu=wrap.querySelector('#accountMenu'),toggle=wrap.querySelector('#menuToggle'),shade=wrap.querySelector('#menuShade');
    const open=async value=>{menu.hidden=!value;shade.hidden=!value;toggle.setAttribute('aria-expanded',String(value));if(value){menu.style.position='fixed';menu.style.top=(toggle.getBoundingClientRect().bottom+8)+'px';menu.style.maxHeight='calc(100dvh - '+(toggle.getBoundingClientRect().bottom+24)+'px)';menu.style.overflowY='auto';try{const sb=await Fuse.client(),s=await Fuse.session();const {data}=await sb.from('fuse_credit_balances').select('credits').eq('id',s.user.id).maybeSingle();wrap.querySelector('#menuName').textContent=s.user.user_metadata?.full_name||s.user.email?.split('@')[0]||'Fuse creator';wrap.querySelector('#menuCourses').textContent='Your Fuse account';wrap.querySelector('#menuCredits').textContent=(data?.credits??0)+' left'}catch{wrap.querySelector('#menuCourses').textContent='Sign in to your account'}}};
    toggle.onclick=()=>open(menu.hidden);shade.onclick=()=>open(false);document.addEventListener('keydown',e=>{if(e.key==='Escape')open(false)});
  }

  if(currentFile==='earn.html'){const a=document.querySelector('#accountMenu a[href="profile.html"]');if(a)for(const n of a.childNodes)if(n.nodeType===3&&n.textContent.includes('View profile'))n.textContent='View Dashboard ';}
  if(currentFile!=='studio.html')Fuse.balance().catch(()=>{});

  async function publicSignupGate(){
    const sb=await Fuse.client().catch(()=>null);
    if(!sb)return;
    const {data}=await sb.auth.getSession().catch(()=>({data:{}}));
    if(data?.session){
      let pending;try{pending=JSON.parse(localStorage.getItem('fuse_pending_referral')||'null')}catch{}
      if(pending?.token&&/^[0-9a-f-]{36}$/i.test(pending.token)){
        fetch('/api/fuse-earn',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action:'claim',token:pending.token})}).then(r=>{if(r.ok)localStorage.removeItem('fuse_pending_referral')}).catch(()=>{});
      }
      document.querySelectorAll('.public-signup').forEach(anchor=>anchor.hidden=true);return;}
    document.querySelectorAll('.public-signup').forEach(anchor=>anchor.hidden=false);
     if(!document.querySelector('.public-signup')){
      const anchor=document.createElement('a');anchor.className='public-signup';anchor.textContent='Sign up free';anchor.href='/signup?next='+encodeURIComponent(location.pathname+location.search+location.hash);
      const target=document.querySelector('.reference-header .header-actions,.academy-top,.course-top,.create-top,[data-fuse-header] header,.top');
      if(target?.querySelector('#menuToggle'))target.insertBefore(anchor,target.querySelector('#menuToggle'));else (target||document.body).append(anchor);
      if(!target)anchor.classList.add('public-signup-floating');
    }

  }

  // Browsing never starts a signup timer. Authentication follows an explicit action.
  const signupStyle=document.createElement('style');signupStyle.textContent='.public-signup{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:8px 13px;border-radius:12px;background:linear-gradient(110deg,#FFE66A,#DFFF4E,#EEFFE0);color:#001012!important;font:700 13px Montserrat,Arial,sans-serif;text-decoration:none;white-space:nowrap;position:relative;z-index:20}.public-signup[hidden]{display:none!important}.public-signup-floating{position:fixed;right:12px;top:12px;z-index:9999}';document.head.append(signupStyle);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',publicSignupGate,{once:true});else publicSignupGate();
  async function inviteAfterTutorial(){
    if(!window.FuseExplore||!isTutorialPage)return;
    if(await FuseExplore.session())return;
    const main=document.querySelector('main');if(!main||document.querySelector('.fuse-inline-signup'))return;
    const invite=document.createElement('aside');invite.className='fuse-inline-signup';
    invite.innerHTML='<h2>Keep learning with Fuse</h2><p>Create your free account to track progress in supported Academy lessons and keep your creations together.</p><a>Sign up free</a>';
    invite.querySelector('a').href=FuseExplore.authURL();main.append(invite);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',inviteAfterTutorial,{once:true});else inviteAfterTutorial();
  // Shared low-credit notice; only verified balances from the signed-in profile.
  function installCreditNotice(){
    const notice=document.createElement('aside');
    notice.className='fuse-credit-notice';notice.hidden=true;
    notice.setAttribute('aria-label','Credit balance notice');
    notice.innerHTML='<div class="fuse-credit-copy" role="status"><strong>Credits are running low!</strong><span></span></div><a class="fuse-credit-topup" href="/credits">Top up</a><button class="fuse-credit-close" type="button" aria-label="Dismiss credit notice">×</button>';
    const style=document.createElement('style');
    style.textContent=`.fuse-credit-notice[hidden]{display:none!important}.fuse-credit-notice{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(82px + env(safe-area-inset-bottom) + 12px);z-index:1001;box-sizing:border-box;width:min(720px,100%);min-height:88px;padding:17px 20px;display:flex;align-items:center;gap:16px;border:1px solid #284346;border-radius:20px;background:linear-gradient(110deg,#000b0e,#08272b 60%,#001114);box-shadow:0 8px 30px #0006;color:#fff;font-family:Montserrat,Arial,sans-serif}.fuse-credit-copy{flex:1;min-width:0;display:grid;gap:5px;line-height:1.3}.fuse-credit-copy strong{font-size:clamp(14px,3.8vw,20px);font-weight:600}.fuse-credit-copy span{font-size:clamp(13px,3.7vw,19px)}.fuse-credit-topup{flex:none;padding:13px 15px;border-radius:13px;background:linear-gradient(110deg,#FFE66A,#DFFF4E 52%,#EEFFE0);color:#001012!important;text-decoration:none;font-size:clamp(13px,3.5vw,18px);font-weight:600;white-space:nowrap;box-shadow:inset 0 1px 0 #ffffffb3}.fuse-credit-close{position:absolute;right:1px;top:-10px;display:grid;place-items:center;width:29px;height:29px;padding:0;border-radius:50%;border:1px solid #315456;background:#07191c;color:#fff;font:24px/1 Arial;cursor:pointer}.fuse-credit-topup:focus-visible,.fuse-credit-close:focus-visible{outline:2px solid #DFFF4E;outline-offset:3px}@media(max-width:430px){.fuse-credit-notice{bottom:calc(80px + env(safe-area-inset-bottom) + 10px);padding:16px;min-height:78px;border-radius:17px;gap:10px}}`;
    document.head.append(style);document.body.append(notice);
    const message=notice.querySelector('.fuse-credit-copy span');
    const repeatMs=10*60*1000;
    let nextShow=0,lastUser=null,busy=false;
    function position(){const footer=document.querySelector('.fuse-nav');if(footer)notice.style.bottom=(Math.max(0,innerHeight-footer.getBoundingClientRect().top)+12)+'px'}
    notice.querySelector('button').addEventListener('click',()=>{notice.hidden=true;nextShow=Date.now()+repeatMs});
    async function refresh(){
      if(busy||document.hidden)return;busy=true;
      try{
        const sb=await Fuse.client();
        const {data:auth,error:authError}=await sb.auth.getSession();
        const user=auth?.session?.user;
        if(authError||!user){notice.hidden=true;lastUser=null;nextShow=0;return}
        if(lastUser!==user.id){notice.hidden=true;nextShow=0;lastUser=user.id}
        const {data,error}=await sb.from('fuse_credit_balances').select('credits').eq('id',user.id).single();
        if(error||data?.credits===null||data?.credits===undefined){notice.hidden=true;return}
        const credits=Number(data.credits);
        if(!Number.isFinite(credits)){notice.hidden=true;return}
        if(credits>=6){notice.hidden=true;nextShow=0;return}
        message.textContent=credits<=0?'All Credits Used':`${credits} credits remaining`;
        if(Date.now()>=nextShow){position();notice.hidden=false;nextShow=Date.now()+repeatMs}
      }catch{notice.hidden=true}finally{busy=false}
    }
    addEventListener('resize',position);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
    // Poll for spend/top-up changes, and re-show ten minutes after dismissal.
    setInterval(refresh,30000);
    Fuse.client().then(sb=>sb.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){notice.hidden=true;lastUser=null;nextShow=0}setTimeout(refresh,0)})).catch(()=>{});
    refresh();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installCreditNotice,{once:true});else installCreditNotice();

  // Accumulate foreground time across app pages in this tab.
  Fuse.client().then(sb=>{
    let user, dialog, last=performance.now();
    const eligible=u=>u?.app_metadata?.provider==='email'&&
      !(u.app_metadata.providers||[]).some(p=>p!=='email')&&!u.user_metadata?.fuse_password_set;
    const key=u=>'fuse-password-notice:'+u.id;
    function show(account){
      dialog=document.createElement('dialog');
      dialog.setAttribute('aria-labelledby','fuse-password-title');
      dialog.style.cssText='box-sizing:border-box;width:min(90vw,400px);padding:24px;border:1px solid #537d75;border-radius:20px;background:#062125;color:#fff;font:16px Montserrat,Arial,sans-serif';
      dialog.innerHTML='<form><button type="button" aria-label="Dismiss" style="float:right;background:transparent;color:white;border:0;font-size:24px;cursor:pointer">×</button><h2 id="fuse-password-title">Fuse Atelier now uses passwords</h2><p>Set a password for your existing account.</p><input aria-label="New password" type="password" autocomplete="new-password" placeholder="New password (at least 8 characters)" required minlength="8" style="box-sizing:border-box;width:100%;padding:12px;border:1px solid #537d75;border-radius:10px;background:#001012;color:white;font-size:16px"><button class="public-signup" type="submit" style="margin-top:12px;border:0;cursor:pointer">Save</button><p role="status"></p></form>';
      const el=dialog,form=el.querySelector('form'),input=form.querySelector('input'),save=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]');
      el.querySelector('[type=button]').onclick=()=>el.close();
      el.addEventListener('close',()=>{sessionStorage.setItem(key(account),'dismissed');el.remove();if(dialog===el)dialog=null;});
      form.onsubmit=async event=>{
        event.preventDefault();save.disabled=true;status.textContent='Saving…';
        try{
          const {data}=await sb.auth.getSession();
          if(data.session?.user.id!==account.id)throw Error('Please sign in again.');
          const {error}=await sb.auth.updateUser({password:input.value,data:{fuse_password_set:true}});
          if(error)throw error;
          user=null;el.close();
        }catch(error){status.textContent=error.message||'Could not save your password. Try again.';}
        finally{save.disabled=false;}
      };
      document.body.append(el);el.showModal();
    }
    sb.auth.onAuthStateChange((_event,session)=>{
      const next=session?.user;
      if(user?.id!==next?.id){last=performance.now();if(dialog?.open)dialog.close();}
      user=eligible(next)?next:null;
    });
    function tick(){
      const now=performance.now(),elapsed=now-last;last=now;
      if(!user||document.hidden||dialog)return;
      const k=key(user),previous=sessionStorage.getItem(k);
      if(previous==='dismissed')return;
      const total=(Number(previous)||0)+Math.min(elapsed,5000);
      sessionStorage.setItem(k,String(total));
      if(total>=300000&&!document.querySelector('dialog[open]'))show(user);
    }
    document.addEventListener('visibilitychange',()=>{last=performance.now();});
    setInterval(tick,1000);
  }).catch(()=>{});

  const decemberFest = document.createElement('script');
  decemberFest.src = '/atelier-v2/december-fest.js?v=2';
  document.body.append(decemberFest);

  // One shared offer loader for Home and Academy; payment and ownership stay server verified.
  const fullAccessOffer=document.createElement('script');
  fullAccessOffer.src='/atelier-v2/full-access-offer.js?v=explore-actions-1';
  if(!uninterruptedCoursePage)document.body.append(fullAccessOffer);
})();


/* Share the rim highlight across the app, including dynamically mounted cards. */
(()=>{
  if(!window.IntersectionObserver||!window.MutationObserver||!window.CSS?.registerProperty)return;
  function start(){
    if(document.getElementById('fuse-rim-style'))return;
    const style=document.createElement('style');
    style.id='fuse-rim-style';
    style.textContent=`
    .reference-header .pricing-link>small,.reference-header .pricing-badge{z-index:5!important}
    @property --fuse-angle{syntax:"<angle>";initial-value:0deg;inherits:false}
    @keyframes fuse-orbit{to{--fuse-angle:360deg}}
    @keyframes fuse-edges{
      0%,100%{border-top-color:#fff;border-right-color:#e3ff64}
      25%{border-right-color:#fff;border-bottom-color:#ffe768}
      50%{border-bottom-color:#fff;border-left-color:#e3ff64}
      75%{border-left-color:#fff;border-top-color:#ffe768}
    }
    @media(prefers-reduced-motion:no-preference){
      [data-fuse-static]{position:relative}
      [data-fuse-edge]{animation:fuse-edges 6s linear infinite}
      @supports (mask-composite:exclude) or (-webkit-mask-composite:xor){
        [data-fuse-rim="after"]::after,[data-fuse-rim="before"]::before{
          content:"";position:absolute;pointer-events:none;z-index:2;box-sizing:border-box;
          inset:var(--fuse-inset,-1px);border-radius:inherit;padding:var(--fuse-width,1px);
          background:conic-gradient(from var(--fuse-angle),#fff,#dfff4e 10%,#ffe66a 21%,transparent 38%,#fff 50%,#dfff4e 63%,transparent 81%,#ffe66a 94%,#fff);
          -webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);
          -webkit-mask-composite:xor;mask-composite:exclude;
          animation:fuse-orbit 6s linear infinite
        }
        [data-fuse-wide]{--fuse-width:2px;--fuse-inset:0px}
      }
    }`;
    document.head.append(style);
    const candidates='div,article,section,aside,button,a,li,summary,details,form,fieldset,label,span,figure,dialog,textarea,select,input,img,video,header,footer,nav,ul,ol,blockquote,main';
    const visible=new Set();
    const dirty=new Set();
    let frame=0;
    function schedule(el){
      dirty.add(el);
      if(!frame)frame=requestAnimationFrame(refresh);
    }
    function refresh(){
      frame=0;
      const updates=[];
      for(const el of dirty){
        let mode='',wide=false,staticBox=false;
        if(visible.has(el)&&el.isConnected&&!el.matches('input[type=checkbox],input[type=radio],input[type=range]')){
          const s=getComputedStyle(el);
          const w=parseFloat(s.borderTopWidth);
          if(w&&parseFloat(s.borderBottomWidth)&&parseFloat(s.borderLeftWidth)&&parseFloat(s.borderRightWidth)&&
             s.display!=='inline'&&s.borderTopStyle!=='dashed'&&
             (s.borderTopColor!=='rgba(0, 0, 0, 0)'||s.backgroundImage.includes('gradient'))){
            wide=w>=2;
            if(s.overflow!=='visible'&&el.matches('button,article,section,div,a,figure'))wide=true;
            staticBox=s.position==='static'||(el.hasAttribute('data-fuse-static')&&s.position==='relative');
            if(!el.matches('img,video,input,textarea,select')&&!['auto','scroll'].includes(s.overflow)){
              if(el.dataset.fuseRim)mode=el.dataset.fuseRim;
              else if(getComputedStyle(el,'::after').content==='none')mode='after';
              else if(getComputedStyle(el,'::before').content==='none')mode='before';
              
            }
            if(!mode&&(s.animationName==='none'||el.hasAttribute('data-fuse-edge')))mode='edge';
          }
        }
        if(mode||el.dataset.fuseRim||el.hasAttribute('data-fuse-edge'))updates.push([el,mode,wide,staticBox]);
      }
      dirty.clear();
      for(const [el,mode,wide,staticBox] of updates){
        const rim=mode==='before'||mode==='after';
        el.toggleAttribute('data-fuse-static',rim&&staticBox);
        el.toggleAttribute('data-fuse-wide',rim&&wide);
        el.toggleAttribute('data-fuse-edge',mode==='edge');
        if(rim)el.dataset.fuseRim=mode;else el.removeAttribute('data-fuse-rim');
      }
    }
    const watcher=new IntersectionObserver(entries=>{
      for(const e of entries){
        if(e.isIntersecting&&e.target.isConnected)visible.add(e.target);else visible.delete(e.target);
        schedule(e.target);
      }
    });
    function scan(node){
      if(node.nodeType!==1)return;
      function track(el){
        if(el.isConnected)watcher.observe(el);
        else{watcher.unobserve(el);visible.delete(el);dirty.delete(el)}
      }
      if(node.matches(candidates))track(node);
      node.querySelectorAll(candidates).forEach(track);
    }
    scan(document.body);
    new MutationObserver(records=>{
      for(const record of records){
        if(record.type==='attributes'){if(visible.has(record.target))schedule(record.target);continue}
        record.removedNodes.forEach(scan);record.addedNodes.forEach(scan);
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
