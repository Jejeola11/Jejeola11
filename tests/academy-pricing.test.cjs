const {test}=require('node:test');const assert=require('node:assert/strict');
const {ACADEMY,COMMERCE}=require('../server/functions/_commerce');const b=require('../server/functions/_academy-bundles');
const {prices,matchesAcademyAmount}=require('../server/functions/_academy-sale');
const saleStart=prices.December.startsAt, saleEnd=prices.December.endsAt;

test('the Lagos sale covers December 11 through January 1 and then restores regular prices',()=>{
  assert.equal(new Date(saleStart).toISOString(),'2026-12-10T23:00:00.000Z');
  assert.equal(new Date(saleEnd).toISOString(),'2027-01-01T23:00:00.000Z');
  for(const [id,item] of Object.entries(ACADEMY)){
    const sale=id==='academy-ebook'?2000:5000;
    assert.equal(prices.amount(item.course,saleStart-1),item.amount_naira);
    assert.equal(prices.amount(item.course,saleStart),sale);
    assert.equal(prices.amount(item.course,saleEnd-1),sale);
    assert.equal(prices.amount(item.course,saleEnd),item.amount_naira);
  }
});

test('course receipts honor the verified purchase window while legacy prices remain redeemable',()=>{
  const item=ACADEMY['academy-influencer'];
  const sale={pack:'academy-influencer',amount_naira:5000,pricing_version:prices.December.id};
  const tx={currency:'NGN',amount:500000,created_at:new Date(saleEnd-1).toISOString(),paid_at:new Date(saleEnd+60000).toISOString()};
  assert(matchesAcademyAmount(item,sale,tx));
  assert(!matchesAcademyAmount(item,sale,{...tx,created_at:new Date(saleEnd).toISOString()}));
  assert(!matchesAcademyAmount(item,sale,{...tx,created_at:null}));
  assert(!matchesAcademyAmount(item,sale,{...tx,amount:499999}));
  assert(!matchesAcademyAmount(item,{...sale,pricing_version:null},tx));
  assert(matchesAcademyAmount(item,{...sale,pricing_version:null,amount_naira:15000},{...tx,amount:1500000}));
  assert(matchesAcademyAmount(item,{...sale,pricing_version:null,amount_naira:30000},{...tx,amount:3000000}));
  const ebook=ACADEMY['academy-ebook'];
  assert(matchesAcademyAmount(ebook,{...sale,pack:'academy-ebook',amount_naira:2000},{...tx,amount:200000}));
});

test('every eligible course bundle uses the sale rate and validates its original receipt',()=>{
  const keys=Object.keys(b.KEYS);
  for(const count of [2,4]){
    const item=COMMERCE['academy-bundle-'+count];
    for(let mask=0;mask<1<<keys.length;mask++){
      const selected=keys.filter((_,i)=>mask&(1<<i));
      if(selected.length!==count)continue;
      assert.equal(b.validateSelection(item,selected).length,count);
      const regular=Math.min(item.amount_naira,selected.reduce((sum,key)=>sum+prices.regular[key],0));
      assert.equal(b.bundleAmount(item,selected,saleEnd),regular);
      assert.equal(b.bundleAmount(item,selected,saleStart),count*5000);
      assert(b.validBundle(item,{selected_courses:selected,amount_naira:regular},{currency:'NGN',amount:regular*100}));
      const meta={selected_courses:selected,amount_naira:count*5000,pricing_version:prices.December.id};
      const tx={currency:'NGN',amount:count*500000,createdAt:new Date(saleStart).toISOString()};
      assert(b.validBundle(item,meta,tx));
      assert(!b.validBundle(item,meta,{...tx,currency:'GBP'}));
      assert(!b.validBundle(item,meta,{...tx,createdAt:new Date(saleEnd).toISOString()}));
    }
  }
});
test('reject duplicates, ebook, unknown and wrong count',()=>{const item=COMMERCE['academy-bundle-2'];for(const s of [['design','design'],['ebook','money'],['unknown','video'],['money'],null])assert.throws(()=>b.validateSelection(item,s))});
test('preserve legacy course ownership without including unrelated courses',()=>{assert(b.owns(new Set(['flyer-m2']),'design'));assert(!b.owns(new Set(['flyer-m2']),'video'));assert(b.owns(new Set(['atelier-full']),'landing'));assert(!b.owns(new Set(['atelier-full']),'influencer'))});
test('owned course rejected before payment; lookup failure fails closed',async()=>{const db={from:()=>({select:()=>({eq:async()=>({data:[{module_key:'money'}]})})})};await assert.rejects(b.assertUnowned(db,'u',['money','video']),/already unlocked/);await b.assertUnowned(db,'u',['design','video']);});
test('retired email coupon cannot open a cheap new checkout',()=>{const d=require('../server/functions/_influencer-email-discount');assert.equal(d.hasValidCoupon('academy-influencer','EMAIL30'),false);assert(d.isDiscountedTransaction('academy-influencer',{promo_code:'EMAIL30',amount_naira:6930},6930))});
test('all countries get NGN pricing and settlement',async()=>{
  const {handler}=require('../server/functions/global-pricing');
  for(const country of ['NG','US','GB','GH','AU','ZZ',undefined]){
    const response=await handler({httpMethod:'GET',headers:{'x-vercel-ip-country':country}});
    assert.equal(response.statusCode,200);
    const data=JSON.parse(response.body);
    assert.equal(data.currency,'NGN');
    assert.equal(data.rate,1);
    assert.deepEqual(data.rates,{NGN:1});
    assert.equal(data.estimated,false);
    assert.equal(data.checkoutCurrency,'NGN');
  }
});
