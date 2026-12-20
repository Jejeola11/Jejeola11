const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');

test('prices stay in Naira, including newly rendered prices and header badges',async()=>{
  const {Window}=await import('happy-dom');
  const w=new Window({url:'https://fuseatelier.com/atelier-v2/learn.html'});
  try{
    w.document.body.innerHTML='<span id="header">FROM ₦1,250</span><main><strong>₦30,000</strong></main>';
    let calls=0;
    w.fetch=async()=>{calls++;return {ok:true,json:async()=>({country:'US',currency:'USD',rate:.0007})}};
    w.eval(fs.readFileSync('atelier-v2/global-pricing.js','utf8'));
    const p=w.document.createElement('p');
    p.textContent='Unlock ₦20,000';
    w.document.querySelector('main').append(p);
    await new Promise(r=>setTimeout(r,30));
    assert.equal(w.document.querySelector('#header').textContent,'FROM ₦1,250');
    assert.equal(w.document.querySelector('strong').textContent,'₦30,000');
    assert.equal(p.textContent,'Unlock ₦20,000');
    assert.equal(w.FuseMoney.format(7500),'₦7,500');
    assert.equal(calls,0);
  }finally{await w.happyDOM.close()}
});

test('Influencer course shows Naira at the sale and regular prices for international visitors',async()=>{
  const {Window}=await import('happy-dom');
  for(const sale of [true,false]){
    const w=new Window({url:'https://fuseatelier.com/influencer/'});
    try{
      w.document.body.innerHTML='<details id="courseCountryMenu"><summary><span id="courseCountryCode"></span></summary><button data-course-country="NG"></button><button data-course-country="US"></button></details><span id="riaHeroPrice"></span><span data-course-price></span>';
      w.FuseAcademyPrices={saleActive:()=>sale,amount:()=>sale?5000:15000,naira:n=>'₦'+n.toLocaleString('en-NG')};
      w.fetch=async()=>({ok:true,json:async()=>({country:'US'})});
      w.sessionStorage.setItem('fuse_course_country','US');
      w.eval(fs.readFileSync('influencer/checkout-country.js','utf8'));
      await new Promise(r=>setTimeout(r,20));
      const expected=sale?'₦5,000':'₦15,000';
      assert.equal(w.document.querySelector('#riaHeroPrice').textContent,expected);
      assert.equal(w.document.querySelector('[data-course-price]').textContent,expected);
    }finally{await w.happyDOM.close()}
  }
});
