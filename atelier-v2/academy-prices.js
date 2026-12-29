((root) => {
  'use strict';
  const legacyRegular = Object.freeze({
    design: 20000, video: 35000, influencer: 15000, landing: 30000,
    money: 25000, challenge: 25000, ebook: 9900
  });
  const regular = Object.freeze({
    design: 7500, video: 7500, influencer: Date.now()<Date.parse('2027-01-05T00:00:00+01:00')?25000:35000, landing: 7500,
    money: 7500, challenge: 7500, ebook: 5000
  });
  const retailVersion = 'academy-retail-20261222';
  const legacyDecember = Object.freeze({id:'academy-december-2026', course:5000, ebook:2000});
  const December = Object.freeze({
    id: 'academy-december-2026-v2',
    startsAt: Date.parse('2026-12-11T00:00:00+01:00'),
    endsAt: Date.parse('2027-01-02T00:00:00+01:00'),
    course: 7500,
    ebook: 5000
  });
  const saleActive = (at = Date.now()) => at >= December.startsAt && at < December.endsAt;
  const hasCourse = key => Object.hasOwn(regular, key);
  const saleAmount = key => hasCourse(key) ? key === 'influencer' ? regular.influencer : key === 'ebook' ? December.ebook : December.course : undefined;
  const amount = (key, at = Date.now()) => saleActive(at) ? saleAmount(key) : hasCourse(key) ? regular[key] : undefined;
  const membership = Object.freeze({pack:'academy-membership', amount:7500, durationDays:30, credits:30});
  const naira = value => '₦' + value.toLocaleString('en-NG');
  const api = Object.freeze({regular, legacyRegular, legacyDecember, retailVersion, December, saleActive, saleAmount, amount, membership, naira});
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
