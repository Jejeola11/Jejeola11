const normalize=value=>typeof value==='string'?value.trim().toLowerCase():'';
function emailFor(value){
  const email=normalize(value);
  return email.length<=254 && /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) && !email.endsWith('@guest.fuseatelier.ng') ? email : '';
}
function tier(key){return key==='academy-influencer'?25000:key==='academy-influencer-pro'?25000:0}
async function resolve(db,tx){
  const m=tx.metadata||{},email=emailFor(tx.customer?.email),amount=m.pack==='academy-influencer'&&m.pricing_version==='influencer-tiers-20261225'?15000:tier(m.pack);
  if(!email||email!==m.guest_email||m.user_id||!amount||!tx.reference||tx.status!=='success'||tx.currency!=='NGN'||tx.amount!==amount*100||m.amount_naira!==amount||(m.pricing_version!=='influencer-tiers-20261225'&&!(m.pack==='academy-influencer'&&m.pricing_version==='core-20261229')))throw Error('Invalid guest transaction');
  async function find(){
    const {data,error}=await db.from('profiles').select('id').ilike('email',email.replace(/[%_]/g,'\\$&')).maybeSingle();
    if(error)throw error;
    if(!data)return null;
    const result=await db.auth.admin.getUserById(data.id);
    if(result.error||normalize(result.data?.user?.email)!==email)throw Error('Account email mismatch');
    return data.id;
  }
  const id=await find();
  if(id)return id;
  const created=await db.auth.admin.createUser({email,email_confirm:false});
  if(created.data?.user?.id)return created.data.user.id;
  // A concurrent webhook or browser callback may have created it first.
  const concurrent=await find();
  if(concurrent)return concurrent;
  throw Error('Account creation pending');
}
module.exports={resolve,emailFor,tier};
