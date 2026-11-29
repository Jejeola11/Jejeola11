'use strict';
const {admin,getUser,json}=require('./_supabase');
const hf=require('./_higgsfield-seedance');
const email='riadigitals0@gmail.com';
const magiModel='sand/magi-2/reference-to-video';
const models={magi:magiModel,mask:'wavespeed-ai/sam3-video',edit:'bytedance/seedance-2.5/video-edit'};
const root='https://api.wavespeed.ai/api/v3/';
exports.handler=async event=>{
 const user=await getUser(event);
 if(!user||user.email?.toLowerCase()!==email)return json(403,{error:'Pilot access is restricted.'});
 const db=admin();
 const profile=await db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle();
 if(profile.error||profile.data?.is_admin!==true)return json(403,{error:'Pilot access is restricted.'});
 if(event.httpMethod==='GET')return json(200,{enabled:!!(hf.key()||process.env.WAVESPEED_KEY),magi:!!hf.key(),wavespeed:!!process.env.WAVESPEED_KEY});
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed.'});
 const key=process.env.WAVESPEED_KEY;
 let body;
 try{body=JSON.parse(event.body);if(!body||event.body.length>32000)throw Error();}catch{return json(400,{error:'Invalid pilot request.'});}
 const {action,requestId}=body;
 if(!/^[a-f0-9-]{36}$/.test(requestId||''))return json(400,{error:'Invalid pilot job ID.'});
 const id='scene-pilot:'+user.id+':'+requestId;
 const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
 if(action==='status'){
  const job=await db.from('jobs').select('meta,status,output_url').eq('request_id',id).eq('user_id',user.id).maybeSingle();
  if(job.error||!job.data)return json(404,{error:'Pilot job not found.'});
  if(job.data.status==='completed'&&job.data.output_url)return json(200,{status:'completed',output:job.data.output_url});
  const prediction=job.data.meta?.prediction;
  if(!prediction)return json(200,{status:'unknown'});
  try{
   if(job.data.meta.provider==='higgsfield-magi-scene-pilot'){
    const result=await hf.poll(prediction);
    if(result.status==='completed')await db.from('jobs').update({status:'completed',output_url:result.url}).eq('request_id',id);
    if(result.status==='failed')await db.from('jobs').update({status:'failed'}).eq('request_id',id);
    return json(200,{status:result.status,output:result.url||null});
   }
   const response=await fetch(root+'predictions/'+encodeURIComponent(prediction)+'/result',{headers,signal:AbortSignal.timeout(15000)});
   const result=(await response.json()).data;
   if(!response.ok||!result)return json(502,{error:'Could not check the provider status.'});
   const output=result.status==='completed'&&result.outputs?.find(url=>typeof url==='string'&&url.startsWith('https://'));
   if(['completed','failed'].includes(result.status))await db.from('jobs').update({status:result.status}).eq('request_id',id);
   return json(200,{status:result.status,output:output||null});
  }catch{return json(502,{error:'Could not check WaveSpeed status.'});}
 }
 if(!Object.hasOwn(models,action)||body.confirm!==true)return json(400,{error:'Confirm the paid pilot request.'});
 const isMagi=action==='magi';
 if(isMagi?!hf.key():!key)return json(503,{error:'This pilot provider is unavailable.'});
 const {video_url,image_urls,prompt,subject}=body;
 let magiQuote;
 if(typeof subject!=='string'||!subject.trim()||subject.length>500)return json(400,{error:'Describe which subject to replace.'});
 try{
  // Reuse Scene Remix's account-owned media and source duration validation.
  const options={validate:true,userId:user.id};
  const {source}=await hf.quote(hf.find('higgsfield/genjutsu-light/motion-transfer/v1.0'),{video_url,image_urls,prompt,resolution:'480p'},options);
  if(isMagi){
   const ratios=['21:9','16:9','4:3','1:1','3:4','9:16'];
   const ratio=source.width/source.height;
   const distance=value=>{const [w,h]=value.split(':').map(Number);return Math.abs(Math.log(w/h/ratio));};
   const aspect_ratio=ratios.reduce((best,value)=>distance(value)<distance(best)?value:best);
   const duration=Math.max(4,Math.round(source.duration));
   magiQuote=await hf.quote(hf.find(magiModel),{prompt,duration,aspect_ratio,image_urls,video_urls:[video_url],resolution:'1080p',generate_audio:false},options);
  }
 }catch(error){return json(400,{error:error.message||'Invalid reference media.'});}
 const model=models[action];
 const provider=isMagi?'higgsfield-magi-scene-pilot':'wavespeed-scene-pilot';
 const row=await db.from('jobs').insert({request_id:id,user_id:user.id,kind:'video',model,prompt:action==='mask'?subject:prompt,aspect:magiQuote?.inputs.aspect_ratio||'16:9',credits:0,status:'processing',meta:{provider,provider_usd_quote:magiQuote?.provider_usd}});
 if(row.error)return row.error.code==='23505'?json(200,{requestId}):json(500,{error:'Could not save the pilot request. No provider call was made.'});
 const payload=action==='mask'?{video:video_url,prompt:subject,apply_mask:false}:{video:video_url,prompt,reference_images:image_urls,generate_audio:false,resolution:'480p',output_format:'mp4'};
 try{
  if(isMagi){
   const prediction=await hf.submit(model,magiQuote.inputs);
   const update=await db.from('jobs').update({meta:{provider,prediction,provider_usd_quote:magiQuote.provider_usd}}).eq('request_id',id);
   if(!update.error)return json(200,{requestId,providerUsd:magiQuote.provider_usd});
   console.error('[Scene Remix MAGI-2 persistence]',id,prediction);
   return json(502,{error:'MAGI-2 was submitted but status could not be saved. Check Higgsfield before trying again.'});
  }
  const response=await fetch(root+model,{method:'POST',headers,body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
  const prediction=(await response.json()).data?.id;
  if(!response.ok||!prediction)return json(502,{error:'WaveSpeed did not return a job ID. Check provider history before trying again.'});
  const update=await db.from('jobs').update({meta:{provider:'wavespeed-scene-pilot',prediction}}).eq('request_id',id);
  if(!update.error)return json(200,{requestId});
 }catch(error){
  if(isMagi&&!error.uncertain){await db.from('jobs').update({status:'failed'}).eq('request_id',id);return json(502,{error:'Higgsfield rejected the MAGI-2 request. Check provider history for details.'});}
 }
 return json(502,{error:'Submission status is uncertain. Check provider history before trying again.'});
};
