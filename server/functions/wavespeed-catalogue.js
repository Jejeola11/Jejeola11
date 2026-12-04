'use strict';
const {json}=require('./_supabase');
const wave=require('./_wavespeed-catalogue');
exports.handler=async event=>{
 if(event.httpMethod!=='GET')return json(405,{error:'Method not allowed'});
 try{const hf=require('./_higgsfield-seedance');const models=[...(hf.waveKey()?hf.magiModels():[]),...(await wave.catalogue()).filter(model=>!model.model_id.startsWith('sand-ai/magi-2/'))];const out=json(200,{checked_at:new Date().toISOString(),models:models.map(m=>({id:m.model_id,name:m.name,type:m.type,description:m.description,provider:m.provider||'wavespeed',schema:wave.schema(m),...(m.model_id.startsWith(hf.MAGI_PREFIX)?{durationCredits:Object.fromEntries(Array.from({length:27},(_,i)=>[i+4,hf.magiCredits(i+4)]))}:{})}))});out.headers['Cache-Control']='public, s-maxage=3600, stale-while-revalidate=86400';return out}catch{return json(503,{error:'Model catalogue unavailable'})}
};

