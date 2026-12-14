'use strict';
// Model-specific public Higgsfield API references, checked 2026-11-02.
// Never substitute a different Seedance version or retry submission at another provider.
const {safeCreditsFor}=require('./_packs');
const BASE='https://api.higgsfield.ai';
const ratios=['16:9','4:3','1:1','3:4','9:16','21:9'];
const key=()=>String(process.env.HIGGSFIELD_API_KEY||'').trim();
const modes={'2.5':['text-to-video','image-to-video','reference-to-video','video-edit','video-extend'],'2.0':['text-to-video','image-to-video','reference-to-video']};
const media=(array,max)=>array?{type:'array',items:{type:'string',format:'uri'},maxItems:max}:{type:'string',format:'uri'};
function models(){return Object.entries(modes).flatMap(([version,ops])=>ops.map(op=>{
 const properties={prompt:{type:'string',minLength:1,maxLength:30000},resolution:{type:'string',enum:version==='2.5'?['480p','720p','1080p']:['480p','720p','1080p','4k'],default:'720p'},generate_audio:{type:'boolean',default:true}};
 const required=op==='text-to-video'||op.startsWith('video-')?['prompt']:[];
 if(op!=='video-edit')properties.duration={type:'integer',minimum:4,maximum:version==='2.5'?30:15,default:5};
 if(!['image-to-video','video-edit','video-extend'].includes(op))properties.aspect_ratio={type:'string',enum:ratios,default:'16:9'};
 if(version==='2.5')properties.output_format={type:'string',enum:['mp4','mov'],default:'mp4'};
 if(op==='image-to-video'){properties.image_url=media();properties.end_image_url=media();required.push('image_url');}
 if(op==='reference-to-video'||op.startsWith('video-')){
  properties.image_urls=media(true,version==='2.5'?30:9);properties.video_urls=media(true,version==='2.5'?10:3);properties.audio_urls=media(true,version==='2.5'?10:3);
 }
 if(op.startsWith('video-')){properties.video_url=media();required.push('video_url');}
 const model_id='bytedance/seedance-'+version+'/'+op;
 return {model_id,name:'Seedance '+version+' · '+op.replaceAll('-',' '),type:op==='video-edit'?'video-to-video':op,description:'Seedance '+version+' '+op.replaceAll('-',' ')+'. Powered by Higgsfield.',provider:'higgsfield',api_schema:{api_schemas:[{type:'model_run',request_schema:{type:'object',additionalProperties:false,properties,required}}]}};
}));}
const REMIX='higgsfield/genjutsu-light/motion-transfer/v1.0';
const REMIX_PRO='higgsfield/genjutsu/motion-transfer/v1.0';
const remixRates={
 [REMIX]:{'480p':.0739,'720p':.1471,'1080p':.2936},
 [REMIX_PRO]:{'480p':.154,'720p':.3446,'1080p':.8346},
};
const MAGI_PREFIX='sand/magi-2/';
function magiModels(){
 return ['text-to-video','image-to-video','reference-to-video'].map(mode=>{
  const properties={
   prompt:{type:'string',minLength:1,maxLength:15000,pattern:'\\S'},
   duration:{type:'integer',minimum:4,maximum:30,default:5},
   resolution:{type:'string',enum:['1080p'],default:'1080p'},
   aspect_ratio:{type:'string',enum:ratios,default:'16:9'},
   generate_audio:{type:'boolean',default:true}
  };
  const required=[];
  if(mode==='text-to-video')required.push('prompt');
  if(mode==='image-to-video'){
   properties.image_url=media();
   required.push('image_url');
  }
  if(mode==='reference-to-video'){
   properties.image_urls=media(true,10);
   properties.video_urls=media(true,5);
   properties.audio_urls=media(true,5);
  }
  return {model_id:MAGI_PREFIX+mode,name:'MAGI-2 · '+mode.replaceAll('-',' '),type:mode,
   description:'1080p video with optional audio, powered by WaveSpeed.',provider:'higgsfield',
   api_schema:{api_schemas:[{type:'model_run',request_schema:{type:'object',additionalProperties:false,properties,required}}]}};
 });
}
// https://open.higgsfield.ai/models/alibaba/happy-wan/text-to-video/api-reference
const HAPPY_WAN='alibaba/happy-wan/text-to-video';
const happyCents={'480p':5,'720p':10,'1080p':20};
const happyUsd=(resolution,seconds)=>happyCents[resolution]*seconds/100;
const happyModes={'text-to-video':'t2v','image-to-video':'i2v','reference-to-video':'omni_reference','video-edit':'video_edit','video-extend':'video_extend'};
const happyIds=Object.keys(happyModes).map(op=>'alibaba/happy-wan/'+op);
function happyWan(id=HAPPY_WAN){
 const op=id.split('/').pop();
 const properties={
  prompt:{type:'string',minLength:1,maxLength:25000,pattern:'\\S'},
  duration:{type:'integer',minimum:2,maximum:45,default:5},
  resolution:{type:'string',enum:Object.keys(happyCents),default:'1080p'},
  aspect_ratio:{type:'string',enum:['auto',...ratios],default:'auto'},
  generate_audio:{type:'boolean',default:true}
 };
 const required=['prompt'];
 const urls=max=>({...media(true,max),minItems:1});
 if(op==='image-to-video'){properties.image_url=media(false);properties.end_image_url=media(false);}
 if(op==='reference-to-video'||op==='video-edit'){properties.image_urls=urls(50);properties.audio_urls=urls(10);}
 if(op==='reference-to-video')properties.video_urls=urls(10);
 if(op==='video-edit'||op==='video-extend'){
  properties.video_url=media(false);required.push('video_url');delete properties.aspect_ratio;
 }
 if(op==='video-edit')delete properties.duration;
 const request_schema={type:'object',properties,required,additionalProperties:false};
 return {model_id:id,name:'Happy Wan',type:op,description:'Create a 2–45 second video from text with optional audio.',provider:'higgsfield',api_schema:{api_schemas:[{type:'model_run',request_schema}]}};
}
function happyPrices(){
 return Object.fromEntries(Object.keys(happyCents).map(res=>[res,Object.fromEntries(
  Array.from({length:44},(_,i)=>[i+2,safeCreditsFor(happyUsd(res,i+2))])
 )]));
}
function find(id){if(happyIds.includes(id))return happyWan(id);if(id?.startsWith(MAGI_PREFIX))return magiModels().find(model=>model.model_id===id);if(Object.hasOwn(remixRates,id))return {model_id:id};return models().find(m=>m.model_id===id);}
function headers(){if(!key())throw Error('Seedance is not configured. Please contact Fuse support.');return {Authorization:'Key '+key(),'Content-Type':'application/json'};}
function safeError(status){if(status===401||status===403)return 'The Seedance provider connection needs attention. Please contact Fuse support.';if(status===402)return 'Seedance is temporarily unavailable because the provider balance needs funding. Your Fuse credits will be returned.';if(status===429)return 'Seedance is busy. Please try again shortly.';return 'Seedance could not accept these settings or reference assets. Your Fuse credits will be returned.';}
function ownAsset(url,userId){let u,root;try{u=new URL(url);root=new URL(process.env.SUPABASE_URL)}catch{throw Error('Upload your reference assets to Fuse first.');}if(u.protocol!=='https:'||u.origin!==root.origin||!u.pathname.startsWith('/storage/v1/object/public/avatars/'+userId+'/')||u.username||u.password)throw Error('Use reference assets uploaded to your Fuse account.');return u.href;}
const metadata=new Map();
async function inspect(url,userId,video){url=ownAsset(url,userId);const ck=url+'|'+video,cached=metadata.get(ck);if(cached&&cached.until>Date.now())return cached;
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Could not read a reference asset. Please upload it again.');
 const limit=video?100*1024*1024:20*1024*1024;if(Number(r.headers.get('content-length')||0)>limit)throw Error('This reference is too large.');
 const chunks=[];let size=0;for await(const chunk of r.body){size+=chunk.length;if(size>limit){await r.body.cancel?.().catch(()=>{});throw Error('This reference is too large.');}chunks.push(chunk);}const buffer=Buffer.concat(chunks);
 let result;
 if(video){const fs=require('fs/promises'),os=require('os'),path=require('path'),{randomUUID}=require('crypto'),{probeDuration,probeDimensions}=require('./_ffmpeg');const file=path.join(os.tmpdir(),'hf-'+randomUUID()+'.mp4');try{await fs.writeFile(file,buffer);result={duration:await probeDuration(file),...await probeDimensions(file)}}finally{await fs.unlink(file).catch(()=>{});}}
 else{const im=await require('sharp')(buffer,{limitInputPixels:32000000}).metadata();result={width:im.width,height:im.height};}
 if(!result.width||!result.height||video&&(!Number.isFinite(result.duration)||result.duration<=0))throw Error('Could not inspect this reference.');
 if(metadata.size>100)metadata.clear();result.until=Date.now()+300000;metadata.set(ck,result);return result;
}
const magiCredits=duration=>safeCreditsFor(duration*.08);
async function quote(m,raw,{validate=true,userId}={}){
 if(Object.hasOwn(remixRates,m.model_id)){
  const {prompt,video_url,image_urls,resolution}=arguments[1]||{};
  const pro=m.model_id===REMIX_PRO;
  const rates=remixRates[m.model_id], maxImages=pro?8:10;
  if(!Object.hasOwn(rates,resolution)||typeof prompt!=='string'||!prompt.trim()||prompt.length>10000||!Array.isArray(image_urls)||image_urls.length<1||image_urls.length>maxImages)throw Error('Add a prompt, a video and 1–'+maxImages+' reference images.');
  image_urls.forEach(url=>ownAsset(url,userId));
  const source=await inspect(video_url,userId,true);
  if(source.duration<4||source.duration>15.1)throw Error('Trim the reference to 4–15 seconds.');
  const usd=Math.ceil(Math.min(source.duration,15))*rates[resolution];
  return {inputs:{prompt,video_url,image_urls,resolution},source,credits:require('./_remix-pricing')(usd),provider_usd:usd,pricing_source:pro?'higgsfield-genjutsu':'higgsfield-genjutsu-light',pricing_version:'base-v1'};
 }
 const schema=m.api_schema.api_schemas[0].request_schema,Ajv=require('ajv');const input=JSON.parse(JSON.stringify(raw||{}));
 // Compatibility aliases from previous WaveSpeed selections.
 for(const [a,b] of [['image','image_url'],['last_image','end_image_url'],['reference_images','image_urls'],['reference_videos','video_urls'],['reference_audios','audio_urls'],['video','video_url']]){if(a in input){if(input[b]===undefined)input[b]=input[a];delete input[a];}}
 if(input.prompt==='')delete input.prompt;
 if(m.model_id.startsWith(MAGI_PREFIX))delete input.seed;
 const spec=validate?schema:{...schema,required:[]};const ajv=new Ajv({strict:false,allErrors:true,useDefaults:true,validateFormats:false});if(!ajv.validate(spec,input))throw Error((happyIds.includes(m.model_id)?'Check Happy Wan settings: ':'Check Seedance settings: ')+ajv.errorsText(ajv.errors));
 if(happyIds.includes(m.model_id)){
  const op=m.model_id.split('/').pop();
  const videos=input.video_urls|| (input.video_url?[input.video_url]:[]);
  const images=input.image_urls||[input.image_url,input.end_image_url].filter(Boolean);
  const audio=input.audio_urls||[];
  if(op==='image-to-video'&&validate&&!images.length)throw Error('Add a start frame or an end frame.');
  if(op==='reference-to-video'&&!images.length&&!audio.length&&!videos.length)throw Error('Add an image, video or audio reference.');
  if((op==='video-edit'||op==='video-extend')&&!videos.length)throw Error('Add the source video.');
  for(const url of [...images,...audio])ownAsset(url,userId);
  let seconds=0;
  for(const url of videos)seconds+=(await inspect(url,userId,true)).duration;
  if(seconds>45)throw Error('Source videos can total up to 45 seconds.');
  const usd=happyUsd(input.resolution,seconds+(op==='video-edit'?seconds:input.duration));
  return {inputs:{...input,mode:happyModes[op]},credits:safeCreditsFor(usd),provider_usd:usd,pricing_source:'higgsfield-happy-wan',pricing_version:'happy-wan-v1'};
 }
 const op=m.model_id.split('/').pop(),videoUrls=[...(input.video_url?[input.video_url]:[]),...(input.video_urls||[])];
 const imageUrls=[...(input.image_url?[input.image_url]:[]),...(input.end_image_url?[input.end_image_url]:[]),...(input.image_urls||[])];
 const audioUrls=input.audio_urls||[];
 if(validate&&op==='reference-to-video'&&!imageUrls.length&&!videoUrls.length&&!audioUrls.length)throw Error('Add reference assets for this Seedance mode.');
 if(m.model_id.startsWith(MAGI_PREFIX)){
  for(const url of [...imageUrls,...videoUrls,...audioUrls])ownAsset(url,userId);
  const usd=input.duration*.08;
  return {inputs:input,credits:magiCredits(input.duration),provider_usd:usd,
   pricing_source:'higgsfield-magi-2',pricing_version:'magi-2-v1'};
 }
 const maxAssets=m.model_id.includes('2.5')?30:15;
 if(imageUrls.length+videoUrls.length+audioUrls.length>maxAssets)throw Error('Select at most '+maxAssets+' reference assets for this model.');
 for(const url of [...imageUrls,...videoUrls,...audioUrls]){if(validate||!url.startsWith('https://example.com/'))ownAsset(url,userId);}
 let ratio=input.aspect_ratio||'16:9',videoSeconds=0,source,pendingVideo=false;
 const videoInfo=await Promise.all(videoUrls.map(url=>!validate&&url.startsWith('https://example.com/')?null:inspect(url,userId,true)));
 for(const [index,info] of videoInfo.entries()){
  if(!info){pendingVideo=true;continue;}
  videoSeconds+=Math.max(2,Math.ceil(info.duration));
  if(videoUrls[index]===input.video_url)source=info;
 }
 if(pendingVideo)videoSeconds=Math.max(videoSeconds,m.model_id.includes('2.5')?30:15);
 if(videoSeconds>(m.model_id.includes('2.5')?30:15))throw Error('Reference video exceeds this model’s duration limit.');
 if(input.image_url&&!input.image_url.startsWith('https://example.com/'))source=await inspect(input.image_url,userId,false);
 if(source)ratio=source.width+':'+source.height;
 // Reference-derived ratios can be arbitrary. Bound the output raster by
 // rounding both dimensions upward to 64-pixel blocks; no customer discount
 // is assumed. This quote is conservative, not an advertised provider invoice.
 const [a,b]=ratio.split(':').map(Number),edge={ '480p':480,'720p':720,'1080p':1080,'4k':2160}[input.resolution];
 if(!a||!b||Math.max(a/b,b/a)>3)throw Error('Use a reference aspect ratio between 1:3 and 3:1.');
 const width=Math.ceil((a>=b?edge*a/b:edge)/64)*64,height=Math.ceil((b>a?edge*b/a:edge)/64)*64;
 const duration=op==='video-edit'?(source?Math.ceil(source.duration):30):input.duration;
 const version=m.model_id.includes('2.5')?'2.5':'2.0';
 const refSeconds=videoUrls.length?Math.max(videoUrls.length*2,videoSeconds):0;
 const outputSeconds=op==='video-edit'?Math.max(4,Math.min(30,duration)):duration;
 const usd=require('./_retail-pricing').seedanceUsd(version,input.resolution,outputSeconds,refSeconds,op);
 return {inputs:input,credits:safeCreditsFor(usd),provider_usd:usd,wavespeed_usd:usd,pricing_source:'wavespeed',pricing_version:require('./_retail-pricing').VERSION,provider:'higgsfield'};
}
async function submit(model,input){let r;try{r=await fetch(BASE+'/'+model,{method:'POST',headers:headers(),body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});}catch{const e=Error('Seedance submission is being checked. Do not submit it again.');e.uncertain=true;throw e;}
 const out=await r.json().catch(()=>({}));if(!r.ok){const e=Error(safeError(r.status));e.uncertain=r.status>=500;
  if(model.startsWith(MAGI_PREFIX)){
   e.providerStatus=r.status;
   const detail=out.detail??out.error??out.message;
   const report=typeof detail==='string'?detail:typeof detail?.message==='string'?detail.message:Array.isArray(detail)?detail.map(item=>{
    const field=Array.isArray(item?.loc)?item.loc.filter(part=>typeof part==='string'&&/^[a-z_]{1,35}$/.test(part)).join('.'):'';
    const kind=typeof item?.type==='string'&&/^[a-z_.]{1,50}$/.test(item.type)?item.type:'invalid';
    return field?field+' ('+kind+')':kind;
   }).join(', '):'';
   e.providerDetail=report.replace(/https?:\/\/\S+/gi,'[URL]').replace(/\b[\w-]{8,}:[\w-]{8,}\b/g,'[credential]').replace(/[\w.=+/-]{24,}/g,'[identifier]').replace(/[\r\n\t]/g,' ').slice(0,240);
  }
  throw e;}
 if(typeof out.request_id!=='string'||!/^[a-zA-Z0-9-]{8,100}$/.test(out.request_id)){const e=Error('Seedance submission is being checked. Do not submit it again.');e.uncertain=true;throw e;}return out.request_id;
}
async function poll(id){if(!/^[a-zA-Z0-9-]{8,100}$/.test(id))throw Error('Invalid Seedance task.');const r=await fetch(BASE+'/requests/'+id+'/status',{headers:headers(),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Seedance status is temporarily unavailable.');const out=await r.json();if(out.status==='completed'){let url=out.video?.url;if(!url||!url.startsWith('https://'))throw Error('Seedance output is not available yet.');return {status:'completed',url};}if(['failed','nsfw','canceled'].includes(out.status))return {status:'failed',error:out.status==='nsfw'?'Seedance could not generate this content.':'Seedance generation did not complete.'};return {status:'processing'};}
const waveKey=()=>require('./_wavespeed-catalogue').apiKey()?.trim();
const waveBase='https://api.wavespeed.ai/api/v3/';
async function submitMagi(model,input){
 const payload={prompt:input.prompt||'',duration:input.duration,aspect_ratio:input.aspect_ratio,generate_audio:input.generate_audio};
 if(input.image_url)payload.image=input.image_url;
 for(const [source,target] of [['image_urls','images'],['video_urls','videos'],['audio_urls','audios']]){
  if(input[source]?.length)payload[target]=input[source];
 }
 let response;
 try{
  response=await fetch(waveBase+'sand-ai/magi-2/'+model.slice(MAGI_PREFIX.length),{
   method:'POST',headers:{Authorization:'Bearer '+waveKey(),'Content-Type':'application/json'},
   body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)
  });
 }catch{
  const error=Error('We couldn’t confirm that your video started. Check this job before retrying.');
  error.uncertain=true;throw error;
 }
 const result=await response.json().catch(()=>null);
 const id=result?.data?.id;
 if(response.ok&&typeof id==='string'&&id)return id;
 console.warn('[video submission declined]',response.status);
 const error=Error('Video creation is temporarily unavailable. Please try again shortly.');
 error.uncertain=response.ok||response.status>=500;throw error;
}
async function pollMagi(id){
 const response=await fetch(waveBase+'predictions/'+encodeURIComponent(id)+'/result',{
  headers:{Authorization:'Bearer '+waveKey()},signal:AbortSignal.timeout(12000)
 });
 if(!response.ok)throw Error('WaveSpeed status is unavailable.');
 const {data}=await response.json();
 if(data?.status==='completed'){
  const url=data.outputs?.find(value=>typeof value==='string'&&value.startsWith('https://'));
  if(url)return {status:'completed',url};
 }
 if(['failed','canceled','cancelled','timeout','deleted'].includes(data?.status))return {status:'failed',error:'Your video could not be completed. Please try again shortly.'};
 return {status:'processing'};
}
module.exports={happyIds,HAPPY_WAN,happyWan,happyPrices,waveKey,submitMagi,pollMagi,magiCredits,models,magiModels,MAGI_PREFIX,find,quote,submit,poll,key,inspect};

