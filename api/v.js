const {handler} = require('../server/functions/client-portfolio-share');
const {injectMetaPixel} = require('../server/functions/_meta-pixel-html');

module.exports = async function publicProject(req, res) {
  const result = await handler({httpMethod:'GET',queryStringParameters:{code:req.query?.code}});
  res.statusCode = result.statusCode;
  for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value);
  let body=result.body;
  if (typeof body==='string' && result.statusCode>=200 && result.statusCode<300 && /text\/html/i.test(String(res.getHeader('Content-Type')||''))) {
    const updated=injectMetaPixel(body);if(updated!==body){res.removeHeader('Content-Length');body=updated;}
  }
  res.end(body);
};
