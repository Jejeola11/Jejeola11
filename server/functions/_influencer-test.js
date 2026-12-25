'use strict';
const crypto=require('crypto');
const VERSION='influencer-core-test-20261225';
const AMOUNT=500;
const HASH='b824fd21a78225b0f2b4c1a6be3c49b573d77afac4ec8b9478f3d7295eab2272';
const EXPIRES=Date.parse('2026-12-25T19:44:51.091Z');
function validTestToken(token,now=Date.now()){
 if(now>=EXPIRES||typeof token!=='string'||! /^[a-f0-9]{48}$/.test(token))return false;
 return crypto.timingSafeEqual(Buffer.from(HASH,'hex'),crypto.createHash('sha256').update(token).digest());
}
module.exports={VERSION,AMOUNT,EXPIRES,validTestToken};
