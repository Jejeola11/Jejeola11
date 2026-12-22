'use strict';
const prices = require('../../atelier-v2/academy-prices');

function isSaleTransaction(meta, tx) {
  const created = Date.parse(tx.created_at || tx.createdAt || '');
  return [prices.December.id, prices.legacyDecember.id].includes(meta.pricing_version) && prices.saleActive(created);
}

function matchesAcademyAmount(item, meta, tx) {
  const paid = Number(tx.amount);
  const declared = Number(meta.amount_naira);
  if (tx.currency !== 'NGN' || !Number.isSafeInteger(declared) || paid !== declared * 100) return false;
  if (meta.pricing_version === prices.December.id) {
    return isSaleTransaction(meta, tx) && declared === prices.saleAmount(item.course);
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
