/* Meta Pixel — consent-based page views and AI Influencer funnel events. */
(function () {
  'use strict';
  const PIXEL_ID = '1572886284692299';
  const COOKIE = 'fuse_ad_tracking_v1';
  if (window.__fuseMetaPixelInstalled || window.top !== window.self ||
      !/^(?:www\.)?fuseatelier\.com$/i.test(location.hostname)) return;
  window.__fuseMetaPixelInstalled = true;
  const optOutSignal = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  // Do not send URLs/referrers containing auth tokens, payment IDs, free-form data or unknown parameters.
  const allowed = /^(?:utm_(?:source|medium|campaign|content|term|id)|fbclid|plan|ref|payment)$/i;
  function safeUrl(value) {
    try {
      const url = new URL(value);
      if (/@|%40|\b(?:access_token|refresh_token|password_reset|reset-password|auth\/callback)\b/i.test(url.pathname)) return false;
      if (url.hash && !/^#[a-z0-9_-]{1,80}$/i.test(url.hash)) return false;
      for (const [key, val] of url.searchParams) {
        if (!allowed.test(key) || val.length > 250 || /@|https?:|[\r\n]/i.test(val)) return false;
        if (key.toLowerCase() === 'plan' && !/^(?:core|pro)$/i.test(val)) return false;
        if (key.toLowerCase() === 'payment' && !/^(?:success|failed|cancelled|canceled)$/i.test(val)) return false;
      }
      return true;
    } catch (_) { return false; }
  }
  function readChoice() {
    try { const match = document.cookie.match(/(?:^|;\s*)fuse_ad_tracking_v1=([^;]*)/); return match && /^(allow|deny)$/.test(match[1]) ? match[1] : ''; }
    catch (_) { return ''; }
  }
  function saveChoice(choice) {
    try { document.cookie = COOKIE+'='+choice+'; Max-Age=15552000; Path=/; Domain=fuseatelier.com; Secure; SameSite=Lax'; } catch (_) {}
  }
  let sent = false;
  let purchaseChecking=false;
  const productID='ai-influencer-course';
  const plans={core:{name:'AI Influencer Course Core',value:15000},pro:{name:'AI Influencer Course Pro',value:25000}};
  const influencerPage=/^\/influencer(?:\/index\.html|\/)?$/.test(location.pathname);
  function planFromLink(link){
    try{
      const url=new URL(link.href,location.origin);
      if(url.origin!==location.origin||url.pathname!=='/atelier-v2/influencer-checkout.html')return null;
      const plan=url.searchParams.get('plan');
      if(!Object.hasOwn(plans,plan))return null;
      const selected=plans[plan];
      const test=plan==='core'&&/^[a-f0-9]{48}$/.test(url.searchParams.get('test_checkout')||'');
      return {name:selected.name,value:test?500:selected.value};
    }catch(_){return null;}
  }
  function trackViewContent(){
    if(!influencerPage)return;
    const core=document.querySelector('a.access-button[href*="influencer-checkout.html?plan=core"]');
    const value=core?(planFromLink(core)?.value||15000):15000;
    window.fbq('track','ViewContent',{content_name:'AI Influencer Course',content_ids:[productID],content_type:'product',value,currency:'NGN'});
  }
  let lastCheckout={name:'',at:0};
  if(influencerPage)document.addEventListener('click',event=>{
    if(!sent||!window.fbq||readChoice()!=='allow'||optOutSignal())return;
    const link=event.target?.closest?.('a[href]');
    const selected=link&&planFromLink(link);
    if(!selected)return;
    const now=Date.now();
    if(lastCheckout.name===selected.name&&now-lastCheckout.at<1200)return;
    lastCheckout={name:selected.name,at:now};
    // This runs in the capture phase, before checkout navigation or Paystack.
    window.fbq('track','InitiateCheckout',{content_name:selected.name,content_ids:[productID],content_type:'product',value:selected.value,currency:'NGN',num_items:1});
  },true);
  async function trackVerifiedPurchase(){
    if(purchaseChecking||readChoice()!=='allow'||optOutSignal()||!sent||!window.fbq)return;
    if(location.pathname!=='/atelier-v2/influencer-course.html'||new URLSearchParams(location.search).get('payment')!=='success')return;
    purchaseChecking=true;
    try {
      const response=await fetch('/api/meta-purchase',{method:'POST',credentials:'same-origin',cache:'no-store'});
      if(!response.ok)return;
      const {purchase}=await response.json();
      if(!purchase||! /^[A-Za-z0-9.=_-]{1,200}$/.test(purchase.eventId)||! /^[a-f0-9]{64}$/.test(purchase.dedupeKey)||!Number.isSafeInteger(purchase.value)||purchase.value<=0||purchase.currency!=='NGN'||readChoice()!=='allow'||optOutSignal())return;
      const key='fuse_meta_purchase_'+purchase.dedupeKey;let already=false;
      try{already=localStorage.getItem(key)==='1'}catch(_){}
      if(already)return;
      const plan=purchase.pack==='academy-influencer-pro'?plans.pro:purchase.pack==='academy-influencer'?plans.core:null;
      if(!plan)return;
      window.fbq('track','Purchase',{value:purchase.value,currency:purchase.currency,content_name:plan.name,content_ids:[productID],content_type:'product'},{eventID:purchase.eventId});
      try{localStorage.setItem(key,'1')}catch(_){}
    }catch(_){purchaseChecking=false;}
  }
  function startPixel() {
    if (sent || optOutSignal() || !safeUrl(location.href) || (document.referrer && !safeUrl(document.referrer))) return;
    sent = true;
    // Keep a single queue/SDK per document, matching Meta's supplied base code.
    if (!window.fbq) {
      const n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      const script = document.createElement('script');
      script.async = true; script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      script.referrerPolicy = 'strict-origin';
      (document.head || document.documentElement).appendChild(script);
    }
    window.fbq('set', 'autoConfig', false, PIXEL_ID);
    window.fbq('init', PIXEL_ID);
    window.fbq('consent', 'grant');
    window.fbq('track', 'PageView');
    trackViewContent();
    trackVerifiedPurchase();
  }
  function revokePixel() {
    if (window.fbq) window.fbq('consent', 'revoke');
    // Clear the first-party Pixel identifiers when advertising consent is withdrawn.
    for (const name of ['_fbp','_fbc']) {
      try { document.cookie = name+'=; Max-Age=0; Path=/; Secure; SameSite=Lax'; document.cookie = name+'=; Max-Age=0; Path=/; Domain=fuseatelier.com; Secure; SameSite=Lax'; } catch (_) {}
    }
  }
  function choose(choice) {
    saveChoice(choice);
    if (choice === 'allow' && !optOutSignal()) {
      if (sent && window.fbq) {window.fbq('consent', 'grant');trackVerifiedPurchase();} else startPixel();
    } else revokePixel();
    document.getElementById('fuse-ad-consent')?.remove();
  }
  function showChoices() {
    if (document.getElementById('fuse-ad-consent') || !document.body) return;
    if (optOutSignal()) { choose('deny'); return; }
    if (!document.getElementById('fuse-ad-consent-style')) {
      const css=document.createElement('style'); css.id='fuse-ad-consent-style';
      css.textContent='#fuse-ad-consent{position:fixed;bottom:12px;left:12px;width:min(420px,calc(100vw - 24px));box-sizing:border-box;z-index:2147483000;background:#071b1d;color:#fff;border:1px solid #637a76;border-radius:10px;padding:12px;box-shadow:0 4px 14px #0006;font:13px/1.4 system-ui,sans-serif;text-align:left;display:flex;align-items:center;gap:10px}#fuse-ad-consent p{flex:1;margin:0;color:#fff;font:inherit}#fuse-ad-consent p small{display:block;margin-top:4px;font-size:11px;color:#d4e0de}#fuse-ad-consent a{color:#dfff80;text-decoration:underline}#fuse-ad-consent .fuse-ad-actions{display:flex;flex-direction:column;align-items:stretch;gap:2px;flex:none}#fuse-ad-consent button{font-family:inherit;cursor:pointer}#fuse-ad-consent [data-fuse-ad-choice="allow"]{min-height:48px;min-width:110px;padding:10px 18px;border:1px solid #e2f7c3;border-radius:6px;background:linear-gradient(135deg,#f4ffde,#dfff4e);color:#071b1d;font-size:15px;font-weight:800}#fuse-ad-consent [data-fuse-ad-choice="deny"]{min-height:40px;padding:4px 8px;border:0;background:transparent;color:#fff;text-decoration:underline;font-size:12px}#fuse-ad-consent button:focus-visible{outline:2px solid #dfff80;outline-offset:2px}@media(max-width:760px){#fuse-ad-consent{bottom:calc(88px + env(safe-area-inset-bottom,0px));left:8px;width:calc(100vw - 16px);max-width:420px;gap:9px;padding:10px}#fuse-ad-consent [data-fuse-ad-choice="allow"]{min-width:96px}}';
      document.head.appendChild(css);
    }
    const panel = document.createElement('aside'); panel.id='fuse-ad-consent';panel.setAttribute('aria-label','Advertising privacy choices');
    panel.innerHTML='<p>Allow tracking so we can improve your experience.<small>Optional Meta advertising measurement. <a href="/privacy#advertising-preferences">Privacy</a>.</small></p><div class="fuse-ad-actions"><button type="button" data-fuse-ad-choice="allow">Allow</button><button type="button" data-fuse-ad-choice="deny">Decline</button></div>';
    panel.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.fuseAdChoice)));
    document.body.appendChild(panel);
  }
  window.FuseAdPrivacy = { open: showChoices, deny: () => choose('deny') };
  if (optOutSignal()) { saveChoice('deny'); revokePixel(); return; }
  function applySavedChoice(){
    if(optOutSignal()){saveChoice('deny');revokePixel();return;}
    const choice=readChoice();
    if(choice==='allow')startPixel();
    else if(influencerPage&&choice!=='deny'){
      if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',showChoices,{once:true});
      else showChoices();
    }
  }
  // The private test link is an explicit advertising-consent choice, scoped to a valid test link.
  if(influencerPage&&window.FusePrivateTestMeasurement?.then)window.FusePrivateTestMeasurement.then(applySavedChoice,applySavedChoice);
  else applySavedChoice();
  window.addEventListener('pageshow', () => { if (optOutSignal() || readChoice() === 'deny') revokePixel(); });
})();
