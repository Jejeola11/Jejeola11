'use strict';
const prices = require('../../atelier-v2/academy-prices');
const influencerTest=require('./_influencer-test');

function isSaleTransaction(meta, tx) {
  const created = Date.parse(tx.created_at || tx.createdAt || '');
  return [prices.December.id, prices.legacyDecember.id].includes(meta.pricing_version) && prices.saleActive(created);
}

function matchesAcademyAmount(item, meta, tx) {
  const paid = Number(tx.amount);
  const declared = Number(meta.amount_naira);
  if (tx.currency !== 'NGN' || !Number.isSafeInteger(declared) || paid !== declared * 100) return false;
  if(['ria-launch-29','ria-standard-05'].includes(meta.pricing_version))return declared>0&&require('./_influencer-guest').verifiedPrice(meta)===declared;
  if (meta.pricing_version === 'core-20261229') return meta.pack === 'academy-influencer' && declared === 25000;
  if (meta.pricing_version === influencerTest.VERSION) return meta.pack === 'academy-influencer' && declared === influencerTest.AMOUNT;
  if (meta.pack === 'academy-influencer-pro') return ['influencer-tiers-20261224','influencer-tiers-20261225'].includes(meta.pricing_version) && declared === 25000;
  if (meta.pack === 'academy-influencer' && ['influencer-tiers-20261224','influencer-tiers-20261225'].includes(meta.pricing_version)) return declared === 15000;
  if (meta.pack === 'academy-influencer' && meta.pricing_version === prices.retailVersion) return declared === 7500;
  if (meta.pricing_version === prices.December.id) {
    return isSaleTransaction(meta, tx) && declared === (meta.pack === 'academy-influencer' ? 7500 : prices.saleAmount(item.course));
  }
  if (meta.pricing_version === prices.legacyDecember.id) {
    const oldAmount = item.course === 'ebook' ? prices.legacyDecember.ebook : prices.legacyDecember.course;
    return isSaleTransaction(meta, tx) && declared === oldAmount;
  }
  if (meta.pricing_version === prices.retailVersion) return declared === item.amount_naira;
  // Preserve verification of valid, previously initialized checkouts.
  if (declared === prices.legacyRegular[item.course] || (meta.pack === 'academy-influencer' && declared === 30000)) return true;
  return require('./_influencer-email-discount').isDiscountedTransaction(meta.pack, meta, declared);
}

module.exports = {prices, isSaleTransaction, matchesAcademyAmount};
