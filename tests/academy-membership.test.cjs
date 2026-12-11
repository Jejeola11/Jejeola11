const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createHmac}=require('node:crypto');

test('launch offers keep individual prices, disable new bundles, and fulfill membership through both payment paths',async()=>{
  const supabase=require('../server/functions/_supabase');
  const originals={admin:supabase.admin,getUser:supabase.getUser,fetch:global.fetch,secret:process.env.PAYSTACK_SECRET_KEY,sweep:process.env.PAYSTACK_AUTO_SWEEP};
  const uid='11111111-1111-4111-8111-111111111111';
  const secret='test-membership-key', reference='test-membership-1';
  const calls=[], fulfilled=new Set();
  process.env.PAYSTACK_SECRET_KEY=secret;
  process.env.PAYSTACK_AUTO_SWEEP='false';
  supabase.getUser=async event=>event.headers?.authorization?{id:uid,email:'learner@example.com'}:null;
  supabase.admin=()=>({
    from(table){
      assert.equal(table,'payments');
      return {select(){return this},eq(_,value){this.reference=value;return this},async maybeSingle(){return {data:fulfilled.has(this.reference)?{id:1}:null}}};
    },
    async rpc(action,args){
      assert.equal(action,'fulfill_academy_membership');
      assert.equal(args.p_user_id,uid);
      assert.equal(args.p_reference,args.p_raw.reference);
      const processed=!fulfilled.has(args.p_reference);
      fulfilled.add(args.p_reference);
      return {data:[{processed,payment_status:'success'}]};
    }
  });
  const member={status:'success',reference,currency:'NGN',amount:750000,metadata:{pack:'academy-membership',user_id:uid,amount_naira:7500}};
  try{
    global.fetch=async (url,options)=>{
      if(url.endsWith('/initialize')){
        calls.push(JSON.parse(options.body));
        return {ok:true,json:async()=>({status:true,data:{authorization_url:'https://checkout.paystack.com/example'}})};
      }
      assert.equal(url,'https://api.paystack.co/transaction/verify/'+reference);
      return {ok:true,json:async()=>({status:true,data:member})};
    };
    const {handler:init}=require('../server/functions/paystack-init');
    const start=body=>init({httpMethod:'POST',headers:{authorization:'Bearer test',host:'fuseatelier.com'},body:JSON.stringify(body)});
    for(const count of [2,4])assert.equal((await start({pack:'academy-bundle-'+count})).statusCode,410);
    assert.equal((await start({pack:'academy-membership',expected_amount_naira:5000})).statusCode,409);
    assert.equal(calls.length,0);
    assert.equal((await start({pack:'academy-membership',expected_amount_naira:7500})).statusCode,200);
    assert.equal(calls[0].amount,750000);
    assert.equal(calls[0].plan,undefined);
    assert.equal(calls[0].metadata.pack,'academy-membership');
    const {handler:complete}=require('../server/functions/paystack-complete');
    const callback=await complete({httpMethod:'GET',queryStringParameters:{reference}});
    assert.match(callback.headers.Location,/payment=success&course=membership/);
    const {handler:webhook}=require('../server/functions/paystack-webhook');
    const send=async data=>{
      const body=JSON.stringify({event:'charge.success',data});
      const signature=createHmac('sha512',secret).update(body).digest('hex');
      return webhook({httpMethod:'POST',headers:{'x-paystack-signature':signature},body});
    };
    assert.match((await send(member)).body,/already processed/);
    assert.equal((await send({...member,reference:'test-member-2',amount:749999})).statusCode,400);
    assert.equal((await send({...member,reference:'test-member-2'})).statusCode,200);
    assert.equal(fulfilled.size,2);
    const {handler:catalog}=require('../server/functions/academy-catalog');
    const catalogue=JSON.parse((await catalog({httpMethod:'GET',headers:{}})).body);
    assert.equal(catalogue.bundles,undefined);
    assert.equal(catalogue.courses.length,6);
    assert.deepEqual(catalogue.membership,{pack:'academy-membership',amount:7500,durationDays:30,credits:30,status:null});
  }finally{
    supabase.admin=originals.admin;supabase.getUser=originals.getUser;global.fetch=originals.fetch;
    for(const [key,value] of [['PAYSTACK_SECRET_KEY',originals.secret],['PAYSTACK_AUTO_SWEEP',originals.sweep]])if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
});
