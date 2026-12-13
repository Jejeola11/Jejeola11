'use strict';
const Ajv=require('ajv');
const {safeCreditsFor}=require('./_packs');
const {regularUsd}=require('./_wavespeed-image-pricing');
const TYPES=new Set(['text-to-image','image-to-image','image-tools','upscale-image','image-effects','image-background-removal','image-object-removal','image-face-swap','text-to-video','image-to-video','reference-to-video','video-to-video','digital-human','video-extend','motion-control','upscale-video','video-tools','video-effects','video-object-removal','video-face-swap','video-background-removal','video-dubbing','audio-to-video']);
let models,until=0;const details=new Map();
const apiKey=()=>process.env.WAVESPEED_KEY||process.env.WAVESPEED_API_KEY;
function isFeatured(id){
 return /^(?:openai\/gpt-image-2\.6-(?:flare|sunburst)|google\/nano-banana-(?:2\.1|3)|bytedance\/seedance-2\.5(?:-flash)?|alibaba\/wan-3\.0-prime)\//.test(id)&&!id.endsWith('-spicy');
}
async function catalogue(){
 if(models&&until>Date.now())return models;
 const r=await fetch('https://api.wavespeed.ai/api/v3/models',{headers:{Authorization:'Bearer '+apiKey()},signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('The model catalogue could not be loaded.');
 const d=await r.json();models=(d.data||[]).filter(m=>TYPES.has(m.type)&&m.api_schema?.api_schemas?.some(s=>s.type==='model_run'));
 models=models.filter(m=>require('./_openai-direct').imageModel(m.model_id)!=='gpt-image-1').map(m=>!isFeatured(m.model_id)&&require('./_openai-direct').imageModel(m.model_id)?{...m,provider:'openai'}:m);until=Date.now()+3600000;return models;
}
function schema(m){return m.api_schema.api_schemas.find(s=>s.type==='model_run').request_schema}
function objectAt(text,start){let depth=0,inString=false,escaped=false;for(let i=start;i<text.length;i++){const c=text[i];if(inString){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')inString=false}else if(c==='"')inString=true;else if(c==='{')depth++;else if(c==='}'&&!--depth)return JSON.parse(text.slice(start,i+1));}throw Error('Model pricing could not be read.')}
async function pricing(m){
 const cached=details.get(m.model_id);if(cached&&cached.until>Date.now())return cached;
 const r=await fetch('https://wavespeed.ai/models/'+m.model_id,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('This model’s pricing is temporarily unavailable.');
 const html=await r.text();const flight=[...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map(x=>JSON.parse(x[1])).join('');
 const marker='{"model_uuid":'+JSON.stringify(m.model_id);const pos=flight.indexOf(marker);if(pos<0)throw Error('This model’s pricing needs verification before use.');
 const meta=objectAt(flight,pos);if(meta.model_uuid!==m.model_id||!Number.isFinite(meta.base_price))throw Error('Invalid model pricing.');
 const result={...meta,until:Date.now()+3600000};details.set(m.model_id,result);return result;
}
async function quote(m,raw,{validate=true}={}){
 const input=JSON.parse(JSON.stringify(raw||{}));const spec=schema(m);
 const ajv=new Ajv({strict:false,allErrors:true,useDefaults:true,validateFormats:false});const check=ajv.compile(spec);
 // Quotes may omit required media URLs before upload; production may not.
 if(validate&&!check(input))throw Error('Check model settings: '+ajv.errorsText(check.errors,{separator:'; '}));
 if(!validate){const relaxed={...spec,required:[]};const fill=ajv.compile(relaxed);if(!fill(input))throw Error('Check model settings: '+ajv.errorsText(fill.errors));}
 if(/^openai\/gpt-image-2\.6-(?:sunburst|flare)\//.test(m.model_id)){
  if(input.background==='transparent')input.output_format='png';
  if(input.output_format!=='gif'){
   delete input.frame_count;
   delete input.frame_duration_ms;
  }
 }
 if(spec.properties.enable_web_search)input.enable_web_search=false;
 if(spec.properties.enable_base64_output)input.enable_base64_output=false;if(spec.properties.enable_sync_mode)input.enable_sync_mode=false;
 // The featured endpoints use the provider schema's own limits and billable inputs.
 if(!isFeatured(m.model_id)){
  const assetCount=Object.entries(input).filter(([k])=>/^(image|images|image_urls|last_image|first_frame|last_frame|reference_images|reference_videos|reference_audios|video|audio)$/.test(k)).reduce((n,[,v])=>n+(Array.isArray(v)?v.length:v?1:0),0);
  if(assetCount>14)throw Error('Select at most 14 assets.');
  if(require('./_gpt-pricing').imageModel(m.model_id))return {inputs:input,...require('./_gpt-pricing').imageQuote(m.model_id,input)};
 }
 const regular=regularUsd(m.model_id,input);
 if(regular!==null)return pricedInputs(input,regular);
 const response=await fetch('https://api.wavespeed.ai/api/v3/model/price',{
  method:'POST',headers:{Authorization:'Bearer '+apiKey(),'Content-Type':'application/json'},
  body:JSON.stringify({model_id:m.model_id,input}),signal:AbortSignal.timeout(45000)
 });
 const result=await response.json();
 if(!response.ok||result.code!==200){
  if(result.code===4006)throw Error('The reference video or audio could not be read. Upload it again before generating.');
  if(result.code===4007)throw Error('The reference image could not be read. Upload a valid image before generating.');
  throw Error('The selected settings could not be priced. Check the required media and try again.');
 }
 const price=result.data;
 if(price?.model_id!==m.model_id||price.currency!=='USD'||!Number.isFinite(price.price)||price.price<0)
  throw Error('A valid model quote is temporarily unavailable.');
 if(price.price===0)throw Error('Add the required reference media to calculate the generation price.');
 // Retail credits use the original price. Provider discounts remain backend savings.
 return pricedInputs(input,price.price);
}
function pricedInputs(input,usd){
 return {inputs:input,credits:safeCreditsFor(usd),provider_usd:usd,wavespeed_usd:usd,pricing_source:'wavespeed',pricing_version:require('./_retail-pricing').VERSION};
}
module.exports={catalogue,schema,pricing,quote,objectAt,apiKey,isFeatured};



