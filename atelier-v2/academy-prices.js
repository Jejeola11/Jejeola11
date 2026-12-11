((root) => {
  'use strict';
  const regular = Object.freeze({
    design: 20000, video: 35000, influencer: 15000, landing: 30000,
    money: 25000, challenge: 25000, ebook: 9900
  });
  const December = Object.freeze({
    id: 'academy-december-2026',
    startsAt: Date.parse('2026-12-11T00:00:00+01:00'),
    endsAt: Date.parse('2027-01-02T00:00:00+01:00'),
    course: 5000,
    ebook: 2000
  });
  const saleActive = (at = Date.now()) => at >= December.startsAt && at < December.endsAt;
  const hasCourse = key => Object.hasOwn(regular, key);
  const saleAmount = key => hasCourse(key) ? key === 'ebook' ? December.ebook : December.course : undefined;
  const amount = (key, at = Date.now()) => saleActive(at) ? saleAmount(key) : hasCourse(key) ? regular[key] : undefined;
  const bundleCap = (count, at = Date.now()) => saleActive(at) ? count * December.course : count === 2 ? 40000 : 75000;
  const naira = value => '₦' + value.toLocaleString('en-NG');
  const api = Object.freeze({regular, December, saleActive, saleAmount, amount, bundleCap, naira});
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }
  root.FuseAcademyPrices = api;
  root.document.querySelectorAll('[data-academy-price]').forEach(node => {
    const value = amount(node.dataset.academyPrice);
    if (value !== undefined) node.textContent = naira(value);
  });
  root.document.querySelectorAll('[data-december-sale]').forEach(node => { node.hidden = !saleActive(); });
  root.document.querySelectorAll('[data-academy-regular]').forEach(node => { node.hidden = saleActive(); });
})(typeof window === 'object' ? window : globalThis);
