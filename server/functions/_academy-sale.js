'use strict';
const prices = require('../../atelier-v2/academy-prices');

function isSaleTransaction(meta, tx) {
  const created = Date.parse(tx.created_at || tx.createdAt || '');
  return meta.pricing_version === prices.December.id && prices.saleActive(created);
}

function matchesAcademyAmount(item, meta, tx) {
  const paid = Number(tx.amount);
  const declared = Number(meta.amount_naira);
  if (tx.currency !== 'NGN' || !Number.isSafeInteger(declared) || paid !== declared * 100) return false;
  if (meta.pricing_version === prices.December.id) {
    return isSaleTransaction(meta, tx) && declared === prices.saleAmount(item.course);
  }
  if (declared === item.amount_naira || (meta.pack === 'academy-influencer' && declared === 30000)) return true;
  return require('./_influencer-email-discount').isDiscountedTransaction(meta.pack, meta, declared);
}

module.exports = {prices, isSaleTransaction, matchesAcademyAmount};
