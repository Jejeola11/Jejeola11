// Inject the single shared advertising integration into full HTML documents.
const SCRIPT='<script defer src="/meta-pixel.js?v=20261225-influencer-consent4" data-fuse-meta-pixel="1572886284692299"></script>';
function injectMetaPixel(html) {
  if (typeof html !== 'string' || !/<(?:html\b|!doctype\s+html\b)/i.test(html)) return html;
  if (html.includes('data-fuse-meta-pixel=') || /\bfbq\s*\(\s*['"]init['"]\s*,\s*['"]1572886284692299['"]/.test(html)) return html;
  if (/<head(?:\s[^>]*)?>/i.test(html)) return html.replace(/<head(?:\s[^>]*)?>/i, m => m+'\n<!-- Meta Pixel Code -->\n'+SCRIPT+'\n<!-- End Meta Pixel Code -->\n');
  if (/<html(?:\s[^>]*)?>/i.test(html)) return html.replace(/<html(?:\s[^>]*)?>/i,m=>m+'<head>'+SCRIPT+'</head>');
  // Legacy HTML redirects may omit explicit html/head tags. A deferred script will not fire before a synchronous redirect.
  if (/<!doctype\s+html[^>]*>/i.test(html)) return html.replace(/<!doctype\s+html[^>]*>/i,m=>m+'\n'+SCRIPT+'\n');
  return html;
}
module.exports={injectMetaPixel};
