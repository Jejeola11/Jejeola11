'use strict';
const {admin,getUser,json}=require('./_supabase');
const hf=require('./_higgsfield-seedance');
const email='riadigitals0@gmail.com';
const models={mask:'wavespeed-ai/sam3-video',edit:'bytedance/seedance-2.5/video-edit'};
const root='https://api.wavespeed.ai/api/v3/';
exports.handler=async event=>{
 const user=await getUser(event);
 if(!user||user.email?.toLowerCase()!==email)return json(403,{error:'Pilot access is restricted.'});
 const db=admin();
 const profile=await db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle();
 if(profile.error||profile.data?.is_admin!==true)return json(403,{error:'Pilot access is restricted.'});
 if(event.httpMethod==='GET')return json(200,{enabled:!!process.env.WAVESPEED_KEY});
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed.'});
 const key=process.env.WAVESPEED_KEY;
 if(!key)return json(503,{error:'The WaveSpeed connection is unavailable.'});
 let body;
 try{body=JSON.parse(event.body);if(!body||event.body.length>32000)throw Error();}catch{return json(400,{error:'Invalid pilot request.'});}
 const {action,requestId}=body;
 if(!/^[a-f0-9-]{36}$/.test(requestId||''))return json(400,{error:'Invalid pilot job ID.'});
 const id='scene-pilot:'+user.id+':'+requestId;
 const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
 if(action==='status'){
  const job=await db.from('jobs').select('meta,status').eq('request_id',id).eq('user_id',user.id).maybeSingle();
  if(job.error||!job.data)return json(404,{error:'Pilot job not found.'});
  const prediction=job.data.meta?.prediction;
  if(!prediction)return json(200,{status:'unknown'});
  try{
   const response=await fetch(root+'predictions/'+encodeURIComponent(prediction)+'/result',{headers,signal:AbortSignal.timeout(15000)});
   const result=(await response.json()).data;
   if(!response.ok||!result)return json(502,{error:'Could not check WaveSpeed status.'});
   const output=result.status==='completed'&&result.outputs?.find(url=>typeof url==='string'&&url.startsWith('https://'));
   if(['completed','failed'].includes(result.status))await db.from('jobs').update({status:result.status}).eq('request_id',id);
   return json(200,{status:result.status,output:output||null});
  }catch{return json(502,{error:'Could not check WaveSpeed status.'});}
 }
 if(!Object.hasOwn(models,action)||body.confirm!==true)return json(400,{error:'Confirm the paid pilot request.'});
 const {video_url,image_urls,prompt,subject}=body;
 if(typeof subject!=='string'||!subject.trim()||subject.length>500)return json(400,{error:'Describe which subject to replace.'});
 try{
  // Reuse Scene Remix's account-owned media and source duration validation.
  await hf.quote(hf.find('higgsfield/genjutsu-light/motion-transfer/v1.0'),{video_url,image_urls,prompt,resolution:'480p'},{validate:true,userId:user.id});
 }catch(error){return json(400,{error:error.message||'Invalid reference media.'});}
 const model=models[action];
 const row=await db.from('jobs').insert({request_id:id,user_id:user.id,kind:'video',model,prompt:action==='mask'?subject:prompt,aspect:'16:9',credits:0,status:'processing',meta:{provider:'wavespeed-scene-pilot'}});
 if(row.error)return row.error.code==='23505'?json(200,{requestId}):json(500,{error:'Could not save the pilot request. No provider call was made.'});
 const payload=action==='mask'?{video:video_url,prompt:subject,apply_mask:false}:{video:video_url,prompt,reference_images:image_urls,generate_audio:false,resolution:'480p',output_format:'mp4'};
 try{
  const response=await fetch(root+model,{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
  const prediction=(await response.json()).data?.id;
  if(!response.ok||!prediction)return json(502,{error:'WaveSpeed did not return a job ID. Check provider history before trying again.'});
  const update=await db.from('jobs').update({meta:{provider:'wavespeed-scene-pilot',prediction}}).eq('request_id',id);
  if(!update.error)return json(200,{requestId});
 }catch{}
 return json(502,{error:'Submission status is uncertain. Check WaveSpeed history before trying again.'});
};
