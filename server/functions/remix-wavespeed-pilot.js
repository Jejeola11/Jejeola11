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
 return createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY).update(JSON.stringify(['remix-preview-v1',userId,source,preview])).digest();
}
async function prepareMotion(db,userId,urls){
 const origin=new URL(process.env.SUPABASE_URL).origin;
 const prefix='/storage/v1/object/public/avatars/'+userId+'/create-assets/';
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fuse-motion-'));
 try{
  const files=await Promise.all(urls.map(async (value,index)=>{
   const url=new URL(value);
   if(url.protocol!=='https:'||url.origin!==origin||url.username||url.password||url.search||!url.pathname.startsWith(prefix)||!/^[-a-zA-Z0-9.]+$/.test(url.pathname.slice(prefix.length)))throw Error('Use references uploaded in this pilot.');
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
  const filters='[0:v]setsar=1,setpts=PTS-STARTPTS,format=gbrp[base];[1:v]'+geometry+',format=gbrp[depth];[2:v]'+geometry+',format=gray,lut=y=if(gte(val\\,128)\\,255\\,0),format=gbrp[mask];[base][depth][mask]maskedmerge[out]';
  await ffmpeg(['-y','-i',source,'-i',depth,'-i',mask,'-filter_complex_threads','2','-filter_complex',filters,'-map','[out]','-t',String(duration),'-an','-c:v','libx264','-pix_fmt',width%2||height%2?'yuv444p':'yuv420p','-preset','veryfast','-crf','17','-movflags','+faststart',out]);
  const [frame,length]=await Promise.all([probeDimensions(out),probeDuration(out)]);
  if(frame.width!==width||frame.height!==height||Math.abs(length-duration)>0.08)throw Error('The motion preview did not match the source frame size and duration.');
  const preview=await uploadToStorage(db,out,userId+'/create-assets/motion-'+randomUUID()+'.mp4','video/mp4');
  return {preview,token:previewSignature(userId,urls[0],preview).toString('hex')};
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}
exports.handler=async event=>{
 const user=await getUser(event);
 if(!user||user.email?.toLowerCase()!==email)return json(403,{error:'Pilot access is restricted.'});
 const db=admin();
 const profile=await db.from('profiles').select('is_admin').eq('id',user.id).maybeSingle();
 if(profile.error||profile.data?.is_admin!==true)return json(403,{error:'Pilot access is restricted.'});
 if(event.httpMethod==='GET')return json(200,{enabled:!!waveKey});
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed.'});
 let body;
 try{body=JSON.parse(event.body);if(!body||event.body.length>(body.action==='upload-part'?1410000:32000))throw Error();}catch{return json(400,{error:'Invalid pilot request.'});}
 const {action,requestId}=body;
 if(action==='prepare-motion'){
  if(body.authorized!==true)return json(400,{error:'Confirm you have permission to edit the footage.'});
  try{return json(200,await prepareMotion(db,user.id,[body.video_url,body.depth_url,body.mask_url]));}
  catch(error){console.warn('[Scene Remix preparation]',error.message);return json(422,{error:'Could not prepare the motion preview. Check that the depth and mask match the original clip and start at the same frame.'});}
 }
 if(action==='upload-part'||action==='upload-assemble'){
  const {transfer,index,parts,contentType,chunk}=body;
  const suffixes={'video/mp4':'.mp4','video/quicktime':'.mov','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
  if(!/^[0-9a-f-]{36}$/.test(transfer||'')||!Object.hasOwn(suffixes,contentType)||!Number.isInteger(parts)||parts<1||parts>20)return json(400,{error:'Invalid reference transfer.'});
  const bucket=db.storage.from('avatars');
  const prefix=user.id+'/create-assets/'+transfer;
  const path=prefix+suffixes[contentType];
  const names=Array.from({length:parts},(_,i)=>prefix+'-part-'+i);
  if(action==='upload-part'){
   if(!Number.isInteger(index)||index<0||index>=parts||typeof chunk!=='string'||chunk.length>1400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(chunk))return json(400,{error:'Invalid reference piece.'});
   const bytes=Buffer.from(chunk,'base64');
   if(!bytes.length||bytes.length>1024*1024||(index<parts-1&&bytes.length!==1024*1024))return json(400,{error:'Invalid reference piece size.'});
   const {error}=await bucket.upload(names[index],bytes,{contentType:'application/octet-stream',upsert:true});
   return error?json(502,{error:'Storage could not save the reference piece.'}):json(200,{ok:true});
  }
  const chunks=await Promise.all(names.map(async name=>{
   const {data,error}=await bucket.download(name);
   if(error||!data||data.size>1024*1024)throw Error('A reference piece could not be read.');
   return Buffer.from(await data.arrayBuffer());
  })).catch(()=>null);
  if(!chunks)return json(502,{error:'A reference piece could not be read.'});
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
  if(!prediction)return json(200,{status:'unknown'});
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
   if(result.status==='failed')await db.from('jobs').update({status:'failed'}).eq('request_id',id);
   return json(200,{status:result.status,output:result.url||null});
  }catch{return json(502,{error:'Could not check WaveSpeed status.'});}
 }
 if(action!=='magi'||body.confirm!==true)return json(400,{error:'Confirm the MAGI-2 request.'});
 if(!waveKey)return json(503,{error:'WaveSpeed is not configured.'});
 const {video_url,image_urls,prompt,subject,acceptedSeconds}=body;
 if(typeof subject!=='string'||!subject.trim()||subject.length>500||!Array.isArray(image_urls)||!image_urls.length||image_urls.length>10)return json(400,{error:'Describe the person to replace and add character references.'});
 let quoted,sourceFrame;
 try{
  const [source]=await Promise.all([hf.inspect(video_url,user.id,true),...image_urls.map(url=>hf.inspect(url,user.id,false))]);
  let motionUrl=video_url;
  if(body.motionPreview||body.motionToken){
   if(typeof body.motionPreview!=='string'||!/^[0-9a-f]{64}$/.test(body.motionToken||'')||!timingSafeEqual(Buffer.from(body.motionToken,'hex'),previewSignature(user.id,video_url,body.motionPreview)))throw Error('Review the prepared motion clip again.');
   motionUrl=body.motionPreview;
  }
  const {width,height}=source;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width*height>4096*4096)throw Error('Unsupported source frame size.');
  sourceFrame={width,height};
  if(source.duration<4||source.duration>30)throw Error('Use a video between 4 and 30 seconds.');
  const duration=Math.round(source.duration);
  if(duration!==acceptedSeconds)return json(409,{error:'The uploaded clip needs '+duration+' output seconds. No request was submitted.'});
  const ratios=['21:9','16:9','4:3','1:1','3:4','9:16'];
  const distance=value=>{const [w,h]=value.split(':').map(Number);return Math.abs(Math.log(w/h/(source.width/source.height)));};
  const aspect_ratio=ratios.reduce((best,value)=>distance(value)<distance(best)?value:best);
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>15000)throw Error('Enter a prompt of up to 15,000 characters.');
  quoted={provider_usd:duration*.08,inputs:{prompt,duration,aspect_ratio,images:image_urls,videos:[motionUrl],generate_audio:false}};
 }catch(error){return json(400,{error:error.message||'Invalid reference media.'});}
 const meta={provider:'wavespeed-magi-scene-pilot',provider_usd_quote:quoted.provider_usd,source_frame:sourceFrame};
 const row=await db.from('jobs').insert({request_id:id,user_id:user.id,kind:'video',model:magiModel,prompt,aspect:quoted.inputs.aspect_ratio,credits:0,status:'processing',meta});
 if(row.error)return row.error.code==='23505'?json(200,{requestId}):json(500,{error:'Could not save this job. No request was submitted.'});
 try{
  const response=await fetch(waveBase+magiModel,{method:'POST',headers:waveHeaders,body:JSON.stringify(quoted.inputs),signal:AbortSignal.timeout(25000)});
  const result=await response.json().catch(()=>null);
  if(!response.ok&&response.status<500){
   await db.from('jobs').update({status:'failed',error_message:'WaveSpeed HTTP '+response.status}).eq('request_id',id);
   return json(502,{error:'WaveSpeed declined the MAGI-2 request (HTTP '+response.status+'). No fallback was submitted.'});
  }
  const prediction=result?.data?.id;
  if(response.ok&&typeof prediction==='string'&&/^[a-zA-Z0-9_-]{6,100}$/.test(prediction)){
   const update=await db.from('jobs').update({meta:{...meta,prediction}}).eq('request_id',id);
   if(!update.error)return json(200,{requestId,providerUsd:quoted.provider_usd});
   console.error('[WaveSpeed MAGI-2 persistence]',id,prediction);
  }
 }catch{}
 return json(502,{error:'Submission status is uncertain. Check WaveSpeed history before trying again.'});
};
