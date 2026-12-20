// Retail prices and checkout use NGN for every visitor.
exports.handler = async event => {
  if (event.httpMethod !== 'GET') return {statusCode: 405, body: ''};
  return {
    statusCode: 200,
    headers: {'Content-Type': 'application/json', 'Cache-Control': 'private, no-store'},
    body: JSON.stringify({
      country: String(event.headers?.['x-vercel-ip-country'] || 'NG').toUpperCase(),
      currency: 'NGN',
      rate: 1,
      rates: {NGN: 1},
      updatedAt: null,
      estimated: false,
      checkoutCurrency: 'NGN'
    })
  };
};
