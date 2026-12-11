const blackFriday = require('./_black-friday');
const {getUser,admin,json}=require('./_supabase');
const {assertPack}=require('./_credit-policy');
const {COMMERCE,CREDIT_KEYS}=require('./_commerce');
const {prices:academyPrices}=require('./_academy-sale');
const {PACK:EMAIL_PACK,CODE:EMAIL_CODE,DISCOUNT_NAIRA,normalizeCode,hasValidCoupon}=require('./_influencer-email-discount');
async function referralPrice(db,userId,item,key){
 if(!CREDIT_KEYS.includes(key))return {amount:item.amount_naira,discount:false};
 const [profile,ref,prior]=await Promise.all([
  db.from('profiles').select('created_at').eq('id',userId).single(),
  db.from('fuse_referrals').select('referrer_user_id').eq('referred_user_id',userId).maybeSingle(),
  db.from('payments').select('id').eq('user_id',userId).eq('status','success').in('pack',CREDIT_KEYS).limit(1)
 ]);
 const joined=new Date(profile.data?.created_at||0).getTime();
 const eligible=!!ref.data&&!prior.data?.length&&joined&&Date.now()<joined+86400000;
 return {amount:eligible?Math.round(item.amount_naira*.75):item.amount_naira,discount:eligible};
}
exports.handler=async event=>{
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed'});
 const user=await getUser(event);if(!user)return json(401,{error:'Please sign in again.'});
 let body={};try{body=JSON.parse(event.body||'{}')}catch{return json(400,{error:'Bad request'})}
 const key=String(body.pack||'').trim(),item=COMMERCE[key];
 if(!item||!['pack','course'].includes(item.kind))return json(400,{error:'This product is unavailable.'});
 if(item.kind==='course'&&!key.startsWith('academy-')&&key!==blackFriday.PACK)return json(410,{error:'Full Access has been replaced by Choose Any 2 or 4 Courses. Visit Academy.'});
 const secret=(process.env.PAYSTACK_SECRET_KEY||'').trim();if(!secret)return json(503,{error:'Paystack is not configured.'});
 // Only the dedicated course can use EMAIL30; reject invalid codes rather than
 // silently collecting the normal full price from a coupon-seeking buyer.
 const suppliedCoupon=String(body.coupon||'').trim();
 const coupon=normalizeCode(suppliedCoupon);
 if(suppliedCoupon&&!hasValidCoupon(key,coupon))return json(400,{error:'This discount code is not valid for this checkout.'});
 if(key===blackFriday.PACK && Date.now()>=blackFriday.CAMPAIGN_CLOSE){
  return json(410,{error:'The Black Friday offer has closed.'});
 }
 const db=admin();
 if(key===blackFriday.PACK && await blackFriday.countSignups(db,user.id)<blackFriday.REQUIRED_SIGNUPS){
  return json(403,{error:'Invite 5 new signups to unlock checkout.'});
 }
 let selection=[];
 if(item.course==='bundle'){try{selection=require('./_academy-bundles').validateSelection(item,body.courses);await require('./_academy-bundles').assertUnowned(db,user.id,selection);}catch(e){return json(400,{error:e.message})}}
 const price=coupon===EMAIL_CODE&&key===EMAIL_PACK
   ?{amount:DISCOUNT_NAIRA,discount:true}
   :await referralPrice(db,user.id,item,key);
 const now=Date.now();
 const decemberSale=key.startsWith('academy-')&&academyPrices.saleActive(now);
 if(item.course==='bundle')price.amount=require('./_academy-bundles').bundleAmount(item,selection,now);
 else if(decemberSale)price.amount=academyPrices.saleAmount(item.course);
 if(decemberSale)price.discount=true;
 if(key.startsWith('academy-')&&body.expected_amount_naira!==undefined&&body.expected_amount_naira!==price.amount){
  return json(409,{error:'The course price changed. Refresh the page to see the current price before paying.'});
 }
 if(item.kind==='pack'){try{assertPack(item,price.amount)}catch(e){return json(409,{error:e.message})}}
 const host=event.headers['x-forwarded-host']||event.headers.host||'fuseatelier.com';
 const proto=event.headers['x-forwarded-proto']||'https';
 const appUrl=(process.env.APP_URL||proto+'://'+host).replace(/\/+$/,'').replace('fuse-atelier.vercel.app','fuseatelier.com');
 const response=await fetch('https://api.paystack.co/transaction/initialize',{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({
  email:user.email,amount:price.amount*100,currency:'NGN',channels:['bank_transfer','card','bank','ussd'],
  callback_url:appUrl+'/api/paystack-complete',
  metadata:{user_id:user.id,pack:key,kind:item.kind,amount_naira:price.amount,discount_applied:price.discount,promo_code:coupon||null,course:item.course||null,selected_courses:selection,pricing_version:decemberSale?academyPrices.December.id:'premium-20261115',custom_fields:[{display_name:'Product',variable_name:'product',value:item.label}]}
 })});
 const data=await response.json();if(!response.ok||!data.status||!data.data?.authorization_url)return json(502,{error:data.message||'Could not start Paystack checkout.'});
 return json(200,{authorization_url:data.data.authorization_url,reference:data.data.reference||null,amount_naira:price.amount,discount_applied:price.discount});
};
