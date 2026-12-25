'use strict';
const crypto=require('crypto');
const NAME='fuse_meta_purchase_v1';
const TTL=1800;
const PACKS=new Set(['academy-influencer','academy-influencer-pro']);
function sign(payload,secret){return crypto.createHmac('sha256',secret).update('fuse-meta-purchase-v1:'+payload).digest('base64url')}
function issue(reference,value,pack,secret,now=Date.now()){
 if(!secret||typeof reference!=='string'||! /^[A-Za-z0-9.=_-]{1,200}$/.test(reference)||!Number.isSafeInteger(value)||value<=0||!PACKS.has(pack))return '';
 const eventId=reference;
 const encoded=Buffer.from(JSON.stringify({v:2,eventId,value,currency:'NGN',pack,exp:now+TTL*1000})).toString('base64url');
 return NAME+'='+encoded+'.'+sign(encoded,secret)+'; Max-Age='+TTL+'; Path=/api/meta-purchase; HttpOnly; Secure; SameSite=Lax';
}
function read(cookie,secret,now=Date.now()){
 if(!secret)return null;
 const part=String(cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(NAME+'='));
 if(!part)return null;
 try{
 const [encoded,sig,extra]=part.slice(NAME.length+1).split('.');
 if(!encoded||!sig||extra||encoded.length>820||! /^[A-Za-z0-9_-]+$/.test(encoded)||! /^[A-Za-z0-9_-]+$/.test(sig))return null;
 const expected=sign(encoded,secret);if(sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null;
 const p=JSON.parse(Buffer.from(encoded,'base64url').toString());
 if(!Number.isSafeInteger(p.exp)||p.exp<=now||p.exp>now+TTL*1000||!(p.v===2?/^[A-Za-z0-9.=_-]{1,200}$/.test(p.eventId):p.v===undefined&&/^[a-f0-9]{64}$/.test(p.eventId))||!Number.isSafeInteger(p.value)||p.value<=0||p.currency!=='NGN'||!PACKS.has(p.pack))return null;
 const dedupeKey=p.v===2?crypto.createHash('sha256').update('fuse-purchase:'+p.eventId).digest('hex'):p.eventId;
 return {eventId:p.eventId,dedupeKey,value:p.value,currency:p.currency,pack:p.pack};
 }catch{return null}
}
const clear=NAME+'=; Max-Age=0; Path=/api/meta-purchase; HttpOnly; Secure; SameSite=Lax';
module.exports={issue,read,clear};
