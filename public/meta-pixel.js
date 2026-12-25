/* Meta Pixel — PageView and verified influencer purchases after visitor choice. */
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
  async function trackVerifiedPurchase(){
    if(purchaseChecking||readChoice()!=='allow'||optOutSignal()||!sent||!window.fbq)return;
    if(location.pathname!=='/atelier-v2/influencer-course.html'||new URLSearchParams(location.search).get('payment')!=='success')return;
    purchaseChecking=true;
    try {
      const response=await fetch('/api/meta-purchase',{method:'POST',credentials:'same-origin',cache:'no-store'});
      if(!response.ok)return;
      const {purchase}=await response.json();
      if(!purchase||! /^[a-f0-9]{64}$/.test(purchase.eventId)||!Number.isSafeInteger(purchase.value)||purchase.value<=0||purchase.currency!=='NGN'||readChoice()!=='allow'||optOutSignal())return;
      const key='fuse_meta_purchase_'+purchase.eventId;let already=false;
      try{already=localStorage.getItem(key)==='1'}catch(_){}
      if(already)return;
      window.fbq('track','Purchase',{value:purchase.value,currency:purchase.currency,content_ids:[purchase.pack],content_type:'product'},{eventID:purchase.eventId});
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
      css.textContent='#fuse-ad-consent{position:fixed;bottom:16px;left:16px;width:min(360px,calc(100vw - 32px));box-sizing:border-box;z-index:2147483000;background:#071b1d;color:#fff;border:1px solid #637a76;border-radius:12px;padding:14px;box-shadow:0 8px 28px #0007;font:14px/1.45 system-ui,sans-serif;text-align:left}#fuse-ad-consent p{margin:0 0 10px;color:#fff;font:inherit}#fuse-ad-consent a{color:#dfff80;text-decoration:underline}#fuse-ad-consent .fuse-ad-actions{display:flex;gap:8px}#fuse-ad-consent button{flex:1;min-height:40px;border:1px solid #a9beba;border-radius:6px;background:#153637;color:#fff;padding:8px;font:600 13px system-ui;cursor:pointer}#fuse-ad-consent button:focus-visible{outline:2px solid #dfff80;outline-offset:3px}@media(max-width:760px){#fuse-ad-consent{bottom:calc(88px + env(safe-area-inset-bottom,0px));left:12px;width:calc(100vw - 24px);max-width:360px}}';
      document.head.appendChild(css);
    }
    const panel = document.createElement('aside'); panel.id='fuse-ad-consent';panel.setAttribute('aria-label','Advertising privacy choices');
    panel.innerHTML='<p>Allow Meta ad measurement? We use optional cookies and page views to measure our ads. <a href="/privacy#advertising-preferences">Privacy details</a>.</p><div class="fuse-ad-actions"><button type="button" data-fuse-ad-choice="deny">Decline</button><button type="button" data-fuse-ad-choice="allow">Allow</button></div>';
    panel.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.fuseAdChoice)));
    document.body.appendChild(panel);
  }
  window.FuseAdPrivacy = { open: showChoices, deny: () => choose('deny') };
  if (optOutSignal()) { saveChoice('deny'); revokePixel(); return; }
  const choice = readChoice();
  if (choice === 'allow') startPixel();
  else if (choice !== 'deny') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',showChoices,{once:true}); else showChoices();
  }
  window.addEventListener('pageshow', () => { if (optOutSignal() || readChoice() === 'deny') revokePixel(); });
})();
