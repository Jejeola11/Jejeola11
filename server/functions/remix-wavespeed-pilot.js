'use strict';
const {randomUUID,createHmac,timingSafeEqual}=require('node:crypto');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {ffmpeg,probeDimensions,probeDuration,uploadToStorage}=require('./_ffmpeg');
const {admin,getUser,json}=require('./_supabase');
const hf=require('./_higgsfield-seedance');
const email='riadigitals0@gmail.com';
const magiModel='sand-ai/magi-2/reference-to-video';
const waveKey=(process.env.WAVESPEED_KEY||process.env.WAVESPEED_API_KEY||'').trim();
const waveBase='https://api.wavespeed.ai/api/v3/';
const waveHeaders={Authorization:'Bearer '+waveKey,'Content-Type':'application/json'};
async function exportAtSourceSize(db,userId,requestId,url,frame){
 const remote=new URL(url);
 if(remote.protocol!=='https:'||remote.username||remote.password||remote.port||!(remote.hostname==='d2h7xmz5gqybh9.cloudfront.net'||remote.hostname.endsWith('.wavespeed.ai')))throw Error('Unexpected provider output host.');
 const {width,height}=frame;
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fuse-remix-'));
 try{
  const response=await fetch(remote,{redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Provider video could not be downloaded.');
  const limit=48*1024*1024,chunks=[];
  let bytes=0;
  for await(const chunk of response.body){
   bytes+=chunk.length;
   if(bytes>limit)throw Error('Provider video exceeds export size limit.');
   chunks.push(chunk);
  }
  const input=path.join(dir,'input.mp4'),output=path.join(dir,'output.mp4');
  await fs.writeFile(input,Buffer.concat(chunks));
  const current=await probeDimensions(input);
  let file=input;
  if(current.width!==width||current.height!==height){
   const pixelFormat=width%2||height%2?'yuv444p':'yuv420p';
   const filter='scale='+width+':'+height+':force_original_aspect_ratio=decrease,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2,setsar=1';
   await ffmpeg(['-y','-i',input,'-map','0:v:0','-map','0:a?','-vf',filter,'-c:v','libx264','-pix_fmt',pixelFormat,'-preset','veryfast','-crf','17','-c:a','copy','-movflags','+faststart',output]);
   file=output;
  }
  const verified=await probeDimensions(file);
  if(verified.width!==width||verified.height!==height)throw Error('Source frame dimensions could not be matched.');
  return uploadToStorage(db,file,userId+'/create-assets/remix-'+requestId+'.mp4','video/mp4');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}
function previewSignature(userId,source,preview){
 return createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY).update(JSON.stringify(['remix-preview-v2',userId,source,preview])).digest();
}
async function prepareMotion(db,userId,urls,providerLayers=false){
 const origin=new URL(process.env.SUPABASE_URL).origin;
 const prefix='/storage/v1/object/public/avatars/'+userId+'/create-assets/';
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fuse-motion-'));
 try{
  const files=await Promise.all(urls.map(async (value,index)=>{
   const url=new URL(value);
   const owned=url.origin===origin&&!url.search&&url.pathname.startsWith(prefix)&&/^[-a-zA-Z0-9.]+$/.test(url.pathname.slice(prefix.length));
   const generated=providerLayers&&index>0&&!url.port&&(url.hostname==='d2h7xmz5gqybh9.cloudfront.net'||url.hostname.endsWith('.wavespeed.ai'));
   if(url.protocol!=='https:'||url.username||url.password||!(owned||generated))throw Error('Invalid motion layer URL.');
   const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(16000)});
   if(!r.ok)throw Error('Could not read an uploaded motion layer.');
   const chunks=[];let size=0;
   for await(const chunk of r.body){size+=chunk.length;if(size>24*1024*1024)throw Error('Each motion layer must be 24 MB or smaller.');chunks.push(chunk);}
   const file=path.join(dir,index+'.mp4');
   await fs.writeFile(file,Buffer.concat(chunks));
   return file;
  }));
  const [source,depth,mask]=files;
  const [{width,height},...durations]=await Promise.all([probeDimensions(source),...files.map(probeDuration)]);
  const [duration]=durations;
  if(duration<4||duration>15||width*height>1920*1080)throw Error('For the motion preview, use a 4–15 second source up to 1080p.');
  if(durations.some(value=>!Number.isFinite(value)||Math.abs(value-duration)>0.08))throw Error('The three clips must start together and have matching durations.');
  const out=path.join(dir,'preview.mp4');
  const geometry='scale='+width+':'+height+',setsar=1,setpts=PTS-STARTPTS';
  const binaryMask='format=gray,lut=y=if(gte(val\\,128)\\,255\\,0)';
  const checked=await ffmpeg(['-hide_banner','-v','error','-i',mask,'-vf',binaryMask+',signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=-','-an','-f','null','-']);
  const coverages=Array.from(checked.stdout.matchAll(/lavfi\.signalstats\.YAVG=([\d.]+)/g),match=>Number(match[1])/255);
  if(!coverages.length||coverages.filter(area=>area>=0.015&&area<=0.75).length<coverages.length*0.9){
   const error=Error('The subject mask is missing or too broad in too many frames. This preview cannot be approved. No MAGI-2 job was submitted.');
   error.previewQuality=true;
   throw error;
  }
  const filters='[0:v]setsar=1,setpts=PTS-STARTPTS,format=gbrp[base];[1:v]'+geometry+',format=gbrp[depth];[2:v]'+geometry+',format=gray,lut=y=if(gte(val\\,128)\\,255\\,0),format=gbrp[mask];[base][depth][mask]maskedmerge[out]';
  await ffmpeg(['-y','-i',source,'-i',depth,'-i',mask,'-filter_complex_threads','2','-filter_complex',filters,'-map','[out]','-t',String(duration),'-an','-c:v','libx264','-pix_fmt',width%2||height%2?'yuv444p':'yuv420p','-preset','veryfast','-crf','17','-movflags','+faststart',out]);
  const [frame,length]=await Promise.all([probeDimensions(out),probeDuration(out)]);
  if(frame.width!==width||frame.height!==height||Math.abs(length-duration)>0.08)throw Error('The motion preview did not match the source frame size and duration.');
  const preview=await uploadToStorage(db,out,userId+'/create-assets/motion-'+randomUUID()+'.mp4','video/mp4');
  return {preview,token:previewSignature(userId,urls[0],preview).toString('hex')};
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}
const preparationModels={
 depth:'wavespeed-ai/depth-anything/video',
 mask:'wavespeed-ai/sam3-video'
};
async function waveResult(prediction){
 const response=await fetch(waveBase+'predictions/'+encodeURIComponent(prediction)+'/result',{headers:waveHeaders,signal:AbortSignal.timeout(12000)});
 const payload=await response.json();
   const data=payload.data||payload;
 if(!response.ok||!data)throw Error('WaveSpeed status is unavailable.');
 return data;
}
async function startMotionLayer(db,row,layer,inputs){
 try{
  const response=await fetch(waveBase+preparationModels[layer],{method:'POST',headers:waveHeaders,body:JSON.stringify(inputs),signal:AbortSignal.timeout(20000)});
  const data=(await response.json().catch(()=>null))?.data;
  if(response.ok&&typeof data?.id==='string'&&/^[a-zA-Z0-9_-]{6,100}$/.test(data.id)){
   await db.from('jobs').update({meta:{...row.meta,prediction:data.id}}).eq('request_id',row.request_id);
  }else{
   const definite=!response.ok&&response.status<500;
   await db.from('jobs').update({status:definite?'failed':'processing',meta:{...row.meta,submission_unknown:!definite},error_message:'WaveSpeed HTTP '+response.status}).eq('request_id',row.request_id);
  }
 }catch{
  await db.from('jobs').update({meta:{...row.meta,submission_unknown:true}}).eq('request_id',row.request_id);
 }
}
exports.handler=async event=>{
 const user=await getUser(event);
 if(!user)return json(401,{error:'Please sign in to create.'});
 const db=admin();
 if(event.httpMethod==='GET')return json(200,{enabled:!!waveKey});
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed.'});
 let body;
 try{body=JSON.parse(event.body);if(!body||event.body.length>(body.action==='upload-part'?355000:32000))throw Error();}catch{return json(400,{error:'Invalid pilot request.'});}
 const {action,requestId}=body;
 const publicAction=action==='max'||action==='max-quote'||action==='status';
 if(!publicAction){
  const profile=await db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle();
  if(user.email?.toLowerCase()!==email||profile.error||profile.data?.is_admin!==true)return json(403,{error:'Pilot access is restricted.'});
 }
 if((action==='max'||action==='max-quote')&&(body.motionMode!=='original'||body.motionPreview||body.motionToken))return json(400,{error:'Use the original reference video for Remix Max.'});
 if(['motion-quote','motion-start','motion-status'].includes(action)){
  if(!waveKey)return json(503,{error:'WaveSpeed is not configured.'});
  if(action==='motion-quote'||action==='motion-start'){
   if(body.authorized!==true)return json(400,{error:'Confirm you have permission to edit the footage.'});
   const subject=typeof body.subject==='string'?body.subject.trim():'';
   if(!subject||subject.length>200)return json(400,{error:'Describe the person and any visible prop to include in the mask.'});
   const video_url=body.video_url;
   let source;
   try{source=await hf.inspect(video_url,user.id,true);}
   catch{return json(400,{error:'Could not read the source video.'});}
   if(source.duration<4||source.duration>15||source.width*source.height>1920*1080)return json(400,{error:'Use a 4–15 second source up to 1080p.'});
   const prepUsd=Math.ceil(source.duration)*0.015;
   if(action==='motion-quote')return json(200,{prepUsd});
   if(body.acceptedPrepUsd!==prepUsd||!/^[-0-9a-f]{36}$/.test(requestId||''))return json(409,{error:'Review the prep price before submitting.'});
   const base='motion-prep:'+user.id+':'+requestId+':';
   const rows=Object.entries(preparationModels).map(([layer,model])=>({request_id:base+layer,user_id:user.id,kind:'video',model,prompt:subject,aspect:'16:9',credits:0,status:'processing',meta:{provider:'wavespeed-motion-prep',source:video_url,layer,prep_usd:prepUsd}}));
   const reservation=await db.from('jobs').insert(rows);
   if(reservation.error)return reservation.error.code==='23505'?json(200,{requestId}):json(500,{error:'Could not reserve preparation. No jobs were sent.'});
   await Promise.all(rows.map(row=>startMotionLayer(db,row,row.meta.layer,row.meta.layer==='depth'?{video:video_url}:{video:video_url,prompt:subject,apply_mask:false})));
   return json(200,{requestId});
  }
  if(!/^[-0-9a-f]{36}$/.test(requestId||''))return json(400,{error:'Invalid motion preparation ID.'});
  const base='motion-prep:'+user.id+':'+requestId+':';
  const {data:jobs,error}=await db.from('jobs').select('request_id,status,meta,output_url').eq('user_id',user.id).in('request_id',[base+'depth',base+'mask']);
  if(error||jobs?.length!==2)return json(404,{error:'Motion preparation not found.'});
  const depth=jobs.find(row=>row.request_id===base+'depth'),mask=jobs.find(row=>row.request_id===base+'mask');
  if(depth.meta?.preview)return json(200,{status:'completed',...depth.meta.preview});
  if(jobs.some(row=>row.status==='failed'))return json(200,{status:'failed',error:'A preparation job was declined. Check the existing WaveSpeed jobs before starting another.'});
  if(jobs.some(row=>row.meta?.submission_unknown))return json(200,{status:'unknown',error:'A preparation submission could not be confirmed. Contact support before trying again.'});
  if(jobs.some(row=>!row.meta?.prediction))return json(200,{status:'processing'});
  let results;
  try{results=await Promise.all([depth,mask].map(row=>waveResult(row.meta.prediction)));}
  catch{return json(200,{status:'processing'});}
  if(results.some(result=>['failed','canceled','cancelled','timeout','deleted'].includes(result.status)))return json(200,{status:'failed',error:'A WaveSpeed preparation job failed. No MAGI-2 job was submitted.'});
  if(results.some(result=>result.status!=='completed'))return json(200,{status:'processing'});
  const layers=results.map(result=>result.outputs?.find(value=>typeof value==='string'));
  if(layers.some(url=>!url))return json(200,{status:'failed',error:'WaveSpeed finished without both motion layers.'});
  try{
   const preview=await prepareMotion(db,user.id,[depth.meta.source,...layers],true);
   await db.from('jobs').update({status:'completed',output_url:preview.preview,meta:{...depth.meta,preview}}).eq('request_id',depth.request_id);
   await db.from('jobs').update({status:'completed'}).eq('request_id',mask.request_id);
   return json(200,{status:'completed',...preview});
  }catch(error){
   console.warn('[Scene Remix auto preparation]',error.message);
   return json(200,{status:'failed',error:error.previewQuality?error.message:'The depth and mask could not be aligned to the source. No MAGI-2 job was submitted.'});
  }
 }
 if(action==='prepare-motion'){
  if(body.authorized!==true)return json(400,{error:'Confirm you have permission to edit the footage.'});
  try{return json(200,await prepareMotion(db,user.id,[body.video_url,body.depth_url,body.mask_url]));}
  catch(error){console.warn('[Scene Remix preparation]',error.message);return json(422,{error:error.previewQuality?error.message:'Could not prepare the motion preview. Check that the depth and mask match the original clip and start at the same frame.'});}
 }
 if(action==='upload-part'||action==='upload-assemble'){
  const {transfer,index,parts,contentType,chunk}=body;
  const suffixes={'video/mp4':'.mp4','video/quicktime':'.mov','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
  if(!/^[0-9a-f-]{36}$/.test(transfer||'')||!Object.hasOwn(suffixes,contentType)||!Number.isInteger(parts)||parts<1||parts>80)return json(400,{error:'Invalid reference transfer.'});
  const bucket=db.storage.from('avatars');
  const prefix=user.id+'/create-assets/'+transfer;
  const path=prefix+suffixes[contentType];
  const names=Array.from({length:parts},(_,i)=>prefix+'-part-'+i);
  if(action==='upload-part'){
   if(!Number.isInteger(index)||index<0||index>=parts||typeof chunk!=='string'||chunk.length>350000||!/^[A-Za-z0-9+/]+={0,2}$/.test(chunk))return json(400,{error:'Invalid reference piece.'});
   const bytes=Buffer.from(chunk,'base64');
   if(!bytes.length||bytes.length>256*1024||(index<parts-1&&bytes.length!==256*1024))return json(400,{error:'Invalid reference piece size.'});
   const {error}=await bucket.upload(names[index],bytes,{contentType:'application/octet-stream',upsert:true});
   return error?json(502,{error:'Storage could not save the reference piece.'}):json(200,{ok:true});
  }
  const chunks=new Array(parts);
  let next=0;
  const downloadPart=async()=>{
   while(next<parts){
    const index=next++;
    const {data,error}=await bucket.download(names[index]);
    if(error||!data||data.size>256*1024)throw Error('Could not read reference piece '+(index+1)+'.');
    chunks[index]=Buffer.from(await data.arrayBuffer());
   }
  };
  const downloads=await Promise.allSettled(Array.from({length:Math.min(6,parts)},downloadPart));
  const failed=downloads.find(result=>result.status==='rejected');
  if(failed)return json(502,{error:failed.reason.message});
  const {error}=await bucket.upload(path,Buffer.concat(chunks),{contentType,upsert:true});
  if(error)return json(502,{error:'Storage could not assemble the reference.'});
  await bucket.remove(names);
  return json(200,{publicUrl:bucket.getPublicUrl(path).data.publicUrl});
 }
 if(action==='upload'){
  if(!waveKey)return json(503,{error:'WaveSpeed is not configured.'});
  const bucket=db.storage.from('avatars');
  const extensions={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','video/mp4':'.mp4','video/quicktime':'.mov'};
  const extension=Object.hasOwn(extensions,body.contentType)?extensions[body.contentType]:null;
  if(!extension)return json(400,{error:'Use JPEG, PNG or WebP character sheets and an MP4 or MOV clip.'});
  const path=user.id+'/create-assets/'+randomUUID()+extension;
  const {data,error}=await bucket.createSignedUploadUrl(path,{upsert:true});
  if(error||!data?.signedUrl)return json(502,{error:'Could not prepare reference storage. No generation was submitted.'});
  return json(200,{uploadUrl:data.signedUrl,publicUrl:bucket.getPublicUrl(path).data.publicUrl});
 }
 if(!/^[a-f0-9-]{36}$/.test(requestId||''))return json(400,{error:'Invalid pilot job ID.'});
 const id='scene-pilot:'+user.id+':'+requestId;
 if(action==='status'){
  const job=await db.from('jobs').select('meta,status,output_url').eq('request_id',id).eq('user_id',user.id).maybeSingle();
  if(job.error||!job.data)return json(404,{error:'Pilot job not found.'});
  if(job.data.status==='completed'&&job.data.output_url)return json(200,{status:'completed',output:job.data.output_url});
  if(job.data.meta?.provider!=='wavespeed-magi-scene-pilot')return json(404,{error:'MAGI-2 pilot job not found.'});
  const prediction=job.data.meta?.prediction;
  if(job.data.status==='failed')return json(200,{status:'failed'});
  if(!prediction)return json(200,{status:job.data.meta?.submission_unknown?'unknown':'processing'});
  try{
   const response=await fetch(waveBase+'predictions/'+encodeURIComponent(prediction)+'/result',{headers:waveHeaders,signal:AbortSignal.timeout(15000)});
   const data=(await response.json()).data;
   if(!response.ok||!data)throw Error('Status unavailable');
   const result={status:data.status,url:data.status==='completed'&&data.outputs?.find(url=>typeof url==='string'&&url.startsWith('https://'))};
   if(result.status==='completed'){
    if(!result.url)return json(200,{status:'processing'});
    const frame=job.data.meta.source_frame;
    if(frame){
     try{result.url=await exportAtSourceSize(db,user.id,requestId,result.url,frame);}
     catch(error){console.warn('[Scene Remix export]',id,error.message);return json(200,{status:'export_failed'});}
    }
    const saved=await db.from('jobs').update({status:'completed',output_url:result.url}).eq('request_id',id);
    if(saved.error)return json(200,{status:'processing'});
   }
   if(['failed','canceled','cancelled','timeout','deleted'].includes(result.status)){
    const refund=await db.rpc('higgsfield_fail_job',{p_request_id:id,p_message:'WaveSpeed generation failed.'});
    if(refund.error)throw refund.error;
    return json(200,{status:'failed',refunded:refund.data===true&&job.data.meta?.charged===true});
   }
   return json(200,{status:result.status,output:result.url||null});
  }catch{return json(502,{error:'Could not check video status.'});}
 }
 if(!['magi','max','max-quote'].includes(action)||(action!=='max-quote'&&body.confirm!==true))return json(400,{error:'Confirm the MAGI-2 request.'});
 if(!waveKey)return json(503,{error:'WaveSpeed is not configured.'});
 const {video_url,image_urls,prompt,subject,acceptedSeconds}=body;
 if(typeof subject!=='string'||!subject.trim()||subject.length>500||!Array.isArray(image_urls)||!image_urls.length||image_urls.length>10)return json(400,{error:'Describe the person to replace and add character references.'});
 let quoted,sourceFrame;
 try{
  const [source]=await Promise.all([hf.inspect(video_url,user.id,true),...image_urls.map(url=>hf.inspect(url,user.id,false))]);
  let motionUrl=video_url;
  if(body.motionMode==='prepared'){
   if(typeof body.motionPreview!=='string'||!/^[0-9a-f]{64}$/.test(body.motionToken||'')||!timingSafeEqual(Buffer.from(body.motionToken,'hex'),previewSignature(user.id,video_url,body.motionPreview)))throw Error('Review the prepared motion clip again.');
   motionUrl=body.motionPreview;
  }else if(body.motionMode!=='original'||body.motionPreview||body.motionToken){
   throw Error('Choose the original video or an approved motion preview.');
  }
  const {width,height}=source;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>4096*4096)throw Error('Unsupported source frame size.');
  sourceFrame={width,height};
  if(source.duration<4||source.duration>30)throw Error('Use a video between 4 and 30 seconds.');
  const duration=Math.round(source.duration);
  if(action==='magi'&&duration!==acceptedSeconds)return json(409,{error:'The uploaded clip needs '+duration+' output seconds. No request was submitted.'});
  const ratios=['21:9','16:9','4:3','1:1','3:4','9:16'];
  const distance=value=>{const [w,h]=value.split(':').map(Number);return Math.abs(Math.log(w/h/(source.width/source.height)));};
  const aspect_ratio=ratios.reduce((best,value)=>distance(value)<distance(best)?value:best);
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>15000)throw Error('Enter a prompt of up to 15,000 characters.');
  quoted={provider_usd:duration*.08,inputs:{prompt,duration,aspect_ratio,images:image_urls,videos:[motionUrl],generate_audio:false}};
 }catch(error){return json(400,{error:error.message||'Invalid reference media.'});}
 // Apply the same NGN conversion and credit denomination used by Scene Remix.
 const baseCredits=require('./_remix-pricing')(quoted.provider_usd);
 const credits=baseCredits+(action==='magi'?0:3);
 if(action==='max-quote')return json(200,{credits});
 if(action==='max'&&body.accepted_credits!==credits)return json(409,{error:'Review the updated credit quote before generating.',credits});
 const meta={provider:'wavespeed-magi-scene-pilot',provider_usd_quote:quoted.provider_usd,source_frame:sourceFrame};
 const row=await db.from('jobs').insert({request_id:id,user_id:user.id,kind:'video',model:magiModel,prompt,aspect:quoted.inputs.aspect_ratio,credits:0,status:'processing',meta});
 if(row.error)return row.error.code==='23505'?json(200,{requestId}):json(500,{error:'Could not save this job. No request was submitted.'});
 if(action==='max'){
  const spend=await db.rpc('higgsfield_reserve_job',{p_request_id:id,p_user_id:user.id,p_credits:credits});
  if(spend.error)return json(503,{error:'Could not confirm credit reservation. No render was submitted. Contact support with job ID '+requestId+'.'});
  if(spend.data===null){
   await db.from('jobs').update({status:'failed',error_message:'Not enough credits.'}).eq('request_id',id);
   return json(402,{error:'Not enough Fuse credits. Please top up.'});
  }
 }
 try{
  const response=await fetch(waveBase+magiModel,{method:'POST',headers:waveHeaders,body:JSON.stringify(quoted.inputs),signal:AbortSignal.timeout(25000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok&&response.status<500){
   const refund=await db.rpc('higgsfield_fail_job',{p_request_id:id,p_message:'WaveSpeed HTTP '+response.status});
   if(refund.error)return json(502,{error:'WaveSpeed declined the render. Contact support about the credit return. Job ID: '+requestId});
   return json(502,{error:'WaveSpeed declined the MAGI-2 request (HTTP '+response.status+'). No fallback was submitted.'});
  }
  const prediction=result?.data?.id;
  if(response.ok&&typeof prediction==='string'&&/^[a-zA-Z0-9_-]{6,100}$/.test(prediction)){
   const update=await db.rpc('scene_remix_save_prediction',{p_request_id:id,p_prediction:prediction});
   if(!update.error)return json(200,{requestId,providerUsd:quoted.provider_usd});
   console.error('[WaveSpeed MAGI-2 persistence]',id,prediction);
  }
 }catch{}
 await db.rpc('scene_remix_save_prediction',{p_request_id:id,p_prediction:null});
 return json(200,{requestId});
};
