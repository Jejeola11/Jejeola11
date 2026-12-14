'use strict';
const {json}=require('./_supabase');
const wave=require('./_wavespeed-catalogue');
const {creditTable}=require('./_wavespeed-image-pricing');
const starter=/^(sand\/magi-2\/|bytedance\/seedance-2\.0-mini\/|openai\/gpt-image-2\.5-sunburst\/)/;
exports.handler=async event=>{
 if(event.httpMethod!=='GET')return json(405,{error:'Method not allowed'});
 try{
  const hf=require('./_higgsfield-seedance');
  let models=[...(hf.key()?hf.happyIds.map(id=>hf.happyWan(id)):[]),...(hf.waveKey()?hf.magiModels():[]),...(await wave.catalogue()).filter(model=>!hf.happyIds.includes(model.model_id)&&!model.model_id.startsWith('sand-ai/magi-2/'))];
  if(event.queryStringParameters?.view==='starter')models=models.filter(m=>hf.happyIds.includes(m.model_id)||wave.isFeatured(m.model_id)||starter.test(m.model_id));
  const out=json(200,{checked_at:new Date().toISOString(),models:models.map(m=>{
   const schema=wave.schema(m),imageCredits=creditTable(m.model_id,schema);
   return {
   id:m.model_id,name:m.name,type:m.type,description:m.description,provider:m.provider||'wavespeed',schema,
   ...(wave.isFeatured(m.model_id)?{featured:true}:{}),
   ...([hf.HAPPY_WAN,'alibaba/happy-wan/image-to-video','alibaba/happy-wan/reference-to-video'].includes(m.model_id)?{resolutionCredits:hf.happyPrices()}:{}),
   ...(imageCredits?{imageCredits}:{}),
   ...(m.model_id.startsWith(hf.MAGI_PREFIX)?{durationCredits:Object.fromEntries(Array.from({length:27},(_,i)=>[i+4,hf.magiCredits(i+4)]))}:{})
  };})});
  out.headers['Cache-Control']='public, s-maxage=3600, stale-while-revalidate=86400';
  return out;
 }catch{return json(503,{error:'Model catalogue unavailable'})}
};
