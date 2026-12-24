(async () => {
  'use strict';

  // Influencer has its own paid plans and must never show the Fest pop-up.
  if (/^\/(?:public\/)?influencer(?:\/|$)/i.test(location.pathname)) return;
  const page = location.pathname.split('/').pop();
  const query = new URLSearchParams(location.search);
  const staffPages = ['admin.html', 'admin-media-upload.html', 'creator-admin.html', 'credit-admin.html'];
  if (window.top !== window.self || staffPages.includes(page) || query.has('buy') || query.has('payment')
    || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;

  if (!window.FuseAcademyPrices) {
    try { await import('/atelier-v2/academy-prices.js?v=retail-20261222'); }
    catch { return; }
  }
  const { December, membership, saleActive, naira } = window.FuseAcademyPrices;
  if (!saleActive() || document.getElementById('fuse-december-fest')) return;

  const repeatMs = 5 * 60 * 1000;
  const retryMs = 10 * 1000;
  const checkout = new URLSearchParams({ buy: 'membership', return: '/atelier-v2/learn.html' });
  const ref = query.get('ref');
  if (ref && /^[a-z0-9-]{5,80}$/i.test(ref)) checkout.set('ref', ref);

  const dialog = document.createElement('dialog');
  dialog.id = 'fuse-december-fest';
  dialog.className = 'fuse-december-fest';
  dialog.setAttribute('aria-label', 'December Sales Fest');
  dialog.innerHTML = `
    <button class="fuse-fest-close" type="button" aria-label="Close December Sales Fest" autofocus>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
    </button>
    <img class="fuse-fest-flyer" src="/atelier-v2/media/academy/december-sales-fest-2026.webp"
      width="2000" height="1600" alt="December Sales Fest package with six Academy courses and 30 Fuse Credits">
    <div class="fuse-fest-details">
      <h2>What's inside the Fest</h2>
      <p class="fuse-fest-subtitle">Get Access to All Academy Course with ${membership.credits} Monthly Fuse Credits.</p>
      <div class="fuse-fest-highlights">
        <h3>7 Academy Courses</h3>
        <svg class="fuse-fest-plus" width="16" height="16" viewBox="0 0 24 24" role="img" aria-label="plus">
          <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
        <h3>${membership.credits} Fuse Credits</h3>
      </div>
      <a class="fuse-fest-academy" href="/atelier-v2/learn.html?from=fest">See Academy for all courses</a>
    </div>
    <a class="fuse-fest-cta" href="/atelier-v2/learn.html?${checkout}">Get Package For ${naira(membership.amount)}</a>
  `;

  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = '/atelier-v2/december-fest.css?v=7';

  const browsingAcademy = page === 'learn.html' && query.get('from') === 'fest';
  let nextShow = Date.now() + (browsingAcademy ? repeatMs : 0);
  let timer;

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(showWhenDue, delay);
  }

  function showWhenDue() {
    if (!saleActive() || dialog.open || document.hidden) return;
    const remaining = nextShow - Date.now();
    if (remaining > 0) {
      schedule(remaining);
      return;
    }
    const modalOpen = [...document.querySelectorAll('dialog[open], [aria-modal="true"]')]
      .some(modal => modal.getClientRects().length && getComputedStyle(modal).visibility !== 'hidden');
    if (modalOpen || document.fullscreenElement) {
      schedule(retryMs);
      return;
    }
    dialog.scrollTop = 0;
    dialog.showModal();
  }

  dialog.querySelector('.fuse-fest-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (!saleActive()) return;
    nextShow = Date.now() + repeatMs;
    schedule(repeatMs);
  });
  styles.addEventListener('load', () => {
    document.body.append(dialog);
    showWhenDue();
    document.addEventListener('visibilitychange', showWhenDue);
    window.addEventListener('pageshow', showWhenDue);
    setTimeout(() => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', showWhenDue);
      window.removeEventListener('pageshow', showWhenDue);
      if (dialog.open) dialog.close();
      dialog.remove();
    }, Math.max(0, December.endsAt - Date.now()));
  }, { once: true });
  document.head.append(styles);
})();
