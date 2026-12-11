const test=require('node:test'),assert=require('node:assert/strict');
const wave=require('../server/functions/_wavespeed-catalogue');
const {creditTable}=require('../server/functions/_wavespeed-image-pricing');
const packs=require('../server/functions/_packs');
const {VIDEO_ROUTES}=require('../server/functions/_providers');
const {validateModelInputs}=require('../server/functions/_video-inputs');
const mini={model_id:'bytedance/seedance-2.0-mini/image-to-video-turbo',api_schema:{api_schemas:[{type:'model_run',request_schema:{type:'object',additionalProperties:false,properties:{prompt:{type:'string'},image:{type:'string'},last_image:{type:'string'},duration:{type:'integer',minimum:4,maximum:15,default:5},resolution:{type:'string',enum:['720p','1080p'],default:'720p'},generate_audio:{type:'boolean',default:true}},required:['prompt','image']}}]}};
test('actual Mini endpoint is not legacy Seedance v1 Lite',()=>{assert.equal(VIDEO_ROUTES['seedance-2.0-mini-image-to-video'].pick({}),'bytedance/seedance-2.0-mini/image-to-video-turbo');assert.equal(VIDEO_ROUTES['seedance-2.0-mini-text-to-video'].pick({}),'bytedance/seedance-2.0-mini/text-to-video-turbo')});
test('Mini per-second charges match safe pricing at both resolutions',()=>{for(const [resolution,rate] of [['720p',.08],['1080p',.10]])for(const seconds of [4,5,10,15])assert.equal(packs.videoCreditsForRequest('seedance-2.0-mini-image-to-video',seconds+'s',resolution),packs.safeCreditsFor(rate*seconds));assert.throws(()=>validateModelInputs('seedance-2.0-mini-image-to-video',{duration:'16s',resolution:'720p',images:1}));assert.throws(()=>validateModelInputs('seedance-2.0-mini-image-to-video',{duration:'4s',resolution:'720p',images:3}));});
test('schema-backed pricing checks bounds, required images and regular price',async()=>{
 const original=global.fetch;
 global.fetch=async(url,{body})=>{
  assert.equal(url,'https://api.wavespeed.ai/api/v3/model/price');
  const {model_id,input}=JSON.parse(body);
  const price=input.duration*(input.resolution==='1080p'?.10:.08);
  return {ok:true,json:async()=>({code:200,data:{model_id,price,discounted_price:price*.9,currency:'USD'}})};
 };
 try{
  const short=await wave.quote(mini,{duration:4,resolution:'720p'},{validate:false});
  assert.equal(short.credits,packs.safeCreditsFor(.32));
  assert.equal(short.provider_usd,.32);
  assert.equal((await wave.quote(mini,{duration:15,resolution:'1080p'},{validate:false})).credits,packs.safeCreditsFor(1.5));
  await assert.rejects(wave.quote(mini,{duration:16},{validate:false}),/settings/);
  await assert.rejects(wave.quote(mini,{prompt:'Test',duration:4}),/image/);
  const full=await wave.quote(mini,{prompt:'Test',image:'https://example.com/image.jpg',duration:5});
  assert.equal(full.credits,packs.safeCreditsFor(.40));
 }finally{global.fetch=original}
});

test('advanced GPT Image edits quote live regular rates and preserve their schema limits',async()=>{
 const model={model_id:'openai/gpt-image-2.6-sunburst/edit',api_schema:{api_schemas:[{type:'model_run',request_schema:{
  type:'object',additionalProperties:false,required:['prompt','images'],properties:{
   prompt:{type:'string'},images:{type:'array',maxItems:16,items:{type:'string'}},mask_image:{type:'string'},
   quality:{type:'string',default:'medium'},resolution:{type:'string',default:'1k'},background:{type:'string',default:'opaque'}
  }
 }}]}};
 const original=global.fetch;
 let calls=0;
 global.fetch=async(url,{body})=>{
  calls++;assert.equal(url,'https://api.wavespeed.ai/api/v3/model/price');
  const {model_id,input}=JSON.parse(body);assert.equal(model_id,model.model_id);
  assert.equal(input.images.length,16);assert.equal(input.resolution,'1k');assert.equal(input.background,'transparent');
  return {ok:true,json:async()=>({code:200,data:{model_id,currency:'USD',price:.20,discounted_price:.18}})};
 };
 try{
  const base={prompt:'Edit the scene',images:Array.from({length:16},(_,n)=>'https://example.com/'+n+'.png'),mask_image:'https://example.com/mask.png',background:'transparent'};
  assert.equal((await wave.quote(model,base)).credits,packs.safeCreditsFor(.20));
  await assert.rejects(wave.quote(model,{...base,images:[...base.images,'https://example.com/extra.png']}),/settings/);
  assert.equal(calls,1);
 }finally{global.fetch=original}
});

test('Nano Banana edit credit table matches submission for pending references and optional search',async()=>{
 const id='google/nano-banana-3/edit';
 const spec={
  type:'object',additionalProperties:false,required:['prompt','images'],
  properties:{
   prompt:{type:'string'},images:{type:'array',maxItems:14,items:{type:'string'}},
   aspect_ratio:{enum:['1:1','3:4']},resolution:{enum:['1k','2k','4k','8k'],default:'1k'},
   enable_image_search:{type:'boolean',default:false}
  }
 };
 const model={model_id:id,api_schema:{api_schemas:[{type:'model_run',request_schema:spec}]}};
 const original=global.fetch;
 global.fetch=async()=>assert.fail('Documented image pricing should not wait for an external quote');
 try{
  const table=creditTable(id,spec);
  assert.deepEqual(table.fields,['resolution','enable_image_search','images']);
  const images=[1,2,3,4].map(i=>'https://example.com/'+i+'.png');
  const standard=await wave.quote(model,{prompt:'Create a portrait',images,aspect_ratio:'3:4'});
  assert.ok(Math.abs(standard.provider_usd-.07)<1e-10);
  assert.equal(standard.credits,table.amounts['["1k",false,4]']);
  const withSearch=await wave.quote(model,{prompt:'Create a portrait',images,resolution:'2k',enable_image_search:true});
  assert.ok(Math.abs(withSearch.provider_usd-.104)<1e-10);
  assert.equal(withSearch.credits,table.amounts['["2k",true,4]']);
 }finally{global.fetch=original;}
});

test('featured requests use one regular-price credit check and submit to WaveSpeed',async()=>{
 const model={model_id:'google/nano-banana-3/layer-decomposition',type:'image-tools',api_schema:{api_schemas:[{type:'model_run',request_schema:{
  type:'object',additionalProperties:false,required:['image'],properties:{
   image:{type:'string'},num_layers:{type:'integer',minimum:3,maximum:6,default:4},resolution:{type:'string',default:'1k'}
  }
 }}]}};
 const supabase=require('../server/functions/_supabase');
 const original={getUser:supabase.getUser,admin:supabase.admin,catalogue:wave.catalogue,fetch:global.fetch};
 const charged=[],records=[],sent=[];
 supabase.getUser=async()=>({id:'student'});
 supabase.admin=()=>({
  rpc:async(action,payload)=>{assert.equal(action,'spend_fuse_credits');charged.push(payload);return {data:42};},
  from:table=>({insert:async row=>{assert.equal(table,'jobs');records.push(row);return {};}})
 });
 wave.catalogue=async()=>[model];
 global.fetch=async(url,{body})=>{
  const request=JSON.parse(body);
  sent.push({url,request});
  assert.equal(url,'https://api.wavespeed.ai/api/v3/'+model.model_id);
  return {ok:true,json:async()=>({code:200,data:{id:'layer-result'}})};
 };
 try{
  const {handler}=require('../server/functions/wavespeed-run');
  const request={model:model.model_id,inputs:{image:'https://example.com/design.png',num_layers:6}};
  const invoke=body=>handler({httpMethod:'POST',body:JSON.stringify({...request,...body})});
  const quote=await invoke({quote:true});
  const regular=packs.safeCreditsFor(.30);
  assert.equal(JSON.parse(quote.body).credits,regular);
  assert.equal((await invoke({accepted_credits:packs.safeCreditsFor(.27)})).statusCode,409);
  assert.equal(charged.length,0);
  const submit=await invoke({accepted_credits:regular});
  assert.equal(JSON.parse(submit.body).request_id,'ws:layer-result');
  assert.equal(charged.length,1);
  assert.equal(charged[0].amount,regular);
  assert.equal(records[0].credit_debit_id,charged[0].debit_id);
  assert.equal(records[0].kind,'image');
  assert.equal(sent.length,1);
  assert.deepEqual(sent.at(-1).request,{...request.inputs,resolution:'1k'});
 }finally{
  supabase.getUser=original.getUser;supabase.admin=original.admin;wave.catalogue=original.catalogue;global.fetch=original.fetch;
 }
});
