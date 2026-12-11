const {ACADEMY}=require('./_commerce');
const {getUser,admin,json}=require('./_supabase');
const {owns}=require('./_academy-bundles');
const member=require('./_academy-membership');
const prices=require('../../atelier-v2/academy-prices');

exports.handler=async event=>{
  if(event.httpMethod!=='GET')return json(405,{error:'Method not allowed'});
  const user=await getUser(event);
  let keys=new Set(),isAdmin=false,membershipStatus=null;
  if(user){
    const db=admin();
    const [unlocks,profile,periods]=await Promise.all([
      db.from('academy_entitlements').select('module_key').eq('user_id',user.id),
      db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle(),
      member.status(db,user.id)
    ]);
    if(unlocks.error||profile.error)return json(503,{error:'Could not check course access'});
    keys=new Set((unlocks.data||[]).map(row=>row.module_key));
    isAdmin=!!profile.data?.is_admin;
    membershipStatus=periods;
  }
  const now=Date.now();
  const courses=Object.entries(ACADEMY).filter(([,item])=>item.course!=='ebook').map(([id,item])=>({
    id,key:item.course,label:item.label,amount_naira:prices.amount(item.course,now),owned:isAdmin||owns(keys,item.course)
  }));
  return {...json(200,{signedIn:!!user,courses,membership:{...prices.membership,status:membershipStatus}}),headers:{'Content-Type':'application/json','Cache-Control':'private,no-store'}};
};
