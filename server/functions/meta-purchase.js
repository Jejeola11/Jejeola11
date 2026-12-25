'use strict';
const {read,clear}=require('./_meta-purchase');
exports.handler=async event=>{
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','Referrer-Policy':'no-referrer'};
 if(event.httpMethod!=='POST')return {statusCode:405,headers,body:'{}'};
 const h=event.headers||{};
 if(h.origin&&!/^https:\/\/(?:www\.)?fuseatelier\.com$/.test(h.origin))return {statusCode:403,headers,body:'{}'};
 if(h['sec-fetch-site']&&h['sec-fetch-site']!=='same-origin')return {statusCode:403,headers,body:'{}'};
 const purchase=read(h.cookie||h.Cookie,(process.env.PAYSTACK_SECRET_KEY||'').trim());
 return {statusCode:200,headers:{...headers,'Set-Cookie':clear},body:JSON.stringify({purchase})};
};
