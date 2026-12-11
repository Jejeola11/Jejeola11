const {ACADEMY}=require('./_commerce');
const {getUser,admin,json}=require('./_supabase');
const {owns}=require('./_academy-bundles');
const prices=require('../../atelier-v2/academy-prices');

exports.handler=async event=>{
  if(event.httpMethod!=='GET')return json(405,{error:'Method not allowed'});
  const user=await getUser(event);
  let keys=new Set(),isAdmin=false;
  if(user){
    const db=admin();
    const [unlocks,profile]=await Promise.all([
      db.from('module_unlocks').select('module_key').eq('user_id',user.id),
      db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle()
    ]);
    if(unlocks.error||profile.error)return json(503,{error:'Could not check course access'});
    keys=new Set((unlocks.data||[]).map(row=>row.module_key));
    isAdmin=!!profile.data?.is_admin;
  }
  const now=Date.now();
  const courses=Object.entries(ACADEMY).filter(([,item])=>item.course!=='ebook').map(([id,item])=>({
    id,key:item.course,label:item.label,amount_naira:prices.amount(item.course,now),owned:isAdmin||owns(keys,item.course)
  }));
  const bundles=[2,4].map(count=>({id:'academy-bundle-'+count,count,amount_naira:prices.bundleCap(count,now)}));
  return {...json(200,{signedIn:!!user,courses,bundles}),headers:{'Content-Type':'application/json','Cache-Control':'private,no-store'}};
};
