(() => {
  'use strict';
  // All Fuse purchase prices are displayed in Nigerian Naira.
  window.FuseMoney = { format: amount => '₦' + Number(amount).toLocaleString('en-NG') };
  document.getElementById('currency-note')?.remove();
  const banner = document.getElementById('academyOfferBanner');
  if (banner) banner.hidden = true;
})();
