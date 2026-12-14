'use strict';
const wallet=require('./_fuse-credit-wallet');
const {admin,getUser,json}=require('./_supabase');
const wave=require('./_wavespeed-catalogue');
exports.handler=async event=>{
  const debitId=wallet.newDebit();
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed'});
 const user=await getUser(event);if(!user)return json(401,{error:'Please sign in to create.'});
 let body;try{body=JSON.parse(event.body||'{}');if((event.body||'').length>262144)throw Error()}catch{return json(400,{error:'Invalid model request'})}
 if(typeof body?.model==='string'&&(body.model.startsWith('sand/magi-2/')||require('./_higgsfield-seedance').happyIds.includes(body.model)))return require('./_higgsfield-jobs').run(event,body,user);
 try{
  const m=(await wave.catalogue()).find(m=>m.model_id===body.model);if(!m)return json(400,{error:'Choose a supported image or video model.'});
  const designStudio=body.product==='design-studio';
  if(designStudio&&!/^openai\/gpt-image-2\.6-sunburst\/(?:text-to-image|edit)$/.test(m.model_id))return json(400,{error:'Choose a supported Design Studio model.'});
  const quoteInputs={...(body.inputs||{})};const gpt=!wave.isFeatured(m.model_id)&&require('./_openai-direct').imageModel(m.model_id);const background=gpt?quoteInputs.background:undefined;
  if(gpt&&background!==undefined&&!['auto','opaque','transparent'].includes(background))return json(400,{error:'Choose a supported background.'});
  if(gpt&&!wave.schema(m).properties?.background)delete quoteInputs.background;
  const priced=await wave.quote(m,quoteInputs,{validate:body.quote!==true});
  const credits=priced.credits+(designStudio?3:0);
  const sunburst=gpt==='gpt-image-2.5-sunburst';
  if(gpt&&!sunburst&&background!==undefined)priced.inputs.background=background;
  if(body.quote===true)return json(200,{credits,model:m.model_id});
  if(body.accepted_credits!==credits)return json(409,{error:'Review the updated credit quote before generating.',credits});
  const db=admin();const spend=await wallet.spend(db,user.id,credits,debitId);if(spend.error)throw spend.error;if(spend.data===null)return json(402,{error:'Not enough credits. Please top up.'});
  let started=false;
  try{
   const direct=!sunburst&&gpt;
   let providerId;
   if(direct){const inputs=priced.inputs;const startedJob=await require('./_openai-direct').submitImage(m.model_id,{prompt:inputs.prompt,aspect:inputs.aspect_ratio,images:inputs.images||inputs.image_urls||(inputs.image?[inputs.image]:[]),resolution:inputs.resolution,quality:inputs.quality,size:inputs.size,output_format:inputs.output_format,background:inputs.background,input_fidelity:inputs.input_fidelity});providerId=startedJob.requestId;}else{
   const r=await fetch('https://api.wavespeed.ai/api/v3/'+m.model_id,{method:'POST',headers:{Authorization:'Bearer '+wave.apiKey(),'Content-Type':'application/json'},body:JSON.stringify(priced.inputs),signal:AbortSignal.timeout(35000)}).catch(error=>{
    error.uncertain=true;
    throw error;
   });
   const out=await r.json().catch(()=>null);
   const prediction=out?.data?.id||out?.id;
   if(!r.ok||typeof prediction!=='string'||!prediction){
    const error=Error('The image or video service could not start this generation.');
    error.uncertain=r.ok||r.status>=500;
    throw error;
   }
   providerId='ws:'+prediction;}
   started=true;const request_id=providerId;
   const record=await db.from('jobs').insert({credit_debit_id: debitId,request_id,user_id:user.id,kind:m.type.includes('video')||['digital-human','motion-control'].includes(m.type)?'video':'image',model:m.model_id,prompt:String(priced.inputs.prompt||''),aspect:priced.inputs.aspect_ratio||'9:16',credits,status:'processing',...(direct?{meta:{provider:request_id.startsWith('oa:wsimg_')?'wavespeed':'openai',pricing_version:priced.pricing_version,provider_usd_quote:priced.provider_usd,pricing_source:'wavespeed',wavespeed_usd:priced.wavespeed_usd}}:{})});
   if(record.error){console.error('[wavespeed job persistence]',request_id);return json(500,{error:'Generation started but could not be saved. Contact support with '+request_id,request_id});}
   return json(200,{request_id,charged:credits,credits:spend.data});
  }catch(e){if(!started&&!e.uncertain)await wallet.refund(db,user.id,credits,debitId);throw e}
 }catch(e){if(e.uncertain)return json(504,{error:'Submission could not be confirmed. Check your Library or contact support before retrying.'});return json(400,{error:String(e.message||'Could not complete this generation.').slice(0,500)})}
};




