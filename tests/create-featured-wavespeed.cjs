const fs=require('node:fs');
const assert=require('node:assert/strict');

(async()=>{
 const {Window}=await import('happy-dom');
 const window=new Window({url:'https://fuseatelier.com/atelier-v2/studio.html'});
 const d=window.document;
 d.write(fs.readFileSync('atelier-v2/studio.html','utf8').replace(/<script[\s\S]*?<\/script>/g,''));
 for(const dialog of d.querySelectorAll('dialog')){
  dialog.showModal=()=>dialog.open=true;
  dialog.close=()=>dialog.open=false;
 }
 window.Fuse={api:async()=>({credits:8}),balance:async()=>100};
 window.setTimeout=()=>0;
 window.setInterval=()=>0;
 let composer=fs.readFileSync('atelier-v2/create-composer.js','utf8');
 composer=composer.slice(0,composer.indexOf('(async()=>{try{const response=await fetch'))+
  'window.__test={state,renderModels,select,inputs,attachAsset,renderCompleted,refreshQuote};})();';
 window.eval(composer);
 const {state,select,inputs,attachAsset,renderModels,renderCompleted}=window.__test;
 const modes=[
  {id:'google/nano-banana-3/text-to-image',type:'text-to-image',featured:true,schema:{properties:{prompt:{type:'string'}},required:['prompt']}},
  {id:'google/nano-banana-3/upscale',type:'upscale-image',featured:true,schema:{properties:{image:{type:'string'},resolution:{enum:['2k','4k','8k'],default:'2k'}},required:['image']}},
  {id:'google/nano-banana-3/layer-decomposition',type:'image-tools',featured:true,schema:{properties:{image:{type:'string'},prompt:{type:'string'},num_layers:{type:'integer',minimum:3,maximum:6,default:4}},required:['image']}},
  {id:'bytedance/seedance-2.5/talking-avatar',type:'digital-human',featured:true,schema:{properties:{image:{type:'string'},audio:{type:'string'},prompt:{type:'string'}},required:['image','audio']}},
  {id:'bytedance/seedance-2.5-flash/image-to-video-turbo',type:'image-to-video',featured:true,schema:{properties:{image:{type:'string'},last_image:{type:'string'},prompt:{type:'string'}},required:['image','prompt']}},
 ];
 state.models=modes;
 state.assets=[
  {id:'first',kind:'image',url:'https://cdn.example.com/first.png'},
  {id:'last',kind:'image',url:'https://cdn.example.com/last.png'},
  {id:'voice',kind:'audio',url:'https://cdn.example.com/voice.wav'},
 ];
 const byText=(selector,text)=>[...d.querySelectorAll(selector)].find(el=>el.textContent.includes(text));
 renderModels();
 assert.ok(byText('.model-family','Nano Banana 3'));
 assert.ok(byText('.model-family','Seedance 2.5 Flash'));
 d.querySelector('#modelSearch').value='layer decomposition';
 renderModels();
 byText('.model-family','Separate layers').click();
 assert.equal(state.model.id,modes[2].id);
 const layers=d.querySelector('[data-setting=num_layers]');
 assert.equal(layers.min,'3');
 assert.equal(layers.max,'6');
 layers.value='6';
 layers.dispatchEvent(new window.Event('input'));
 assert.ok(attachAsset(state.assets[0]));
 assert.equal(inputs([],true).num_layers,6);
 assert.equal(inputs([],true).image,state.assets[0].url);
 assert.equal(inputs([],true).prompt,undefined);
 select(modes[1]);
 assert.equal(d.querySelector('#createPrompt').hidden,true);
 assert.throws(()=>inputs([],true),/source image/);
 select(modes[3]);
 assert.throws(()=>inputs([],true),/source image/);
 assert.ok(attachAsset(state.assets[0]));
 assert.throws(()=>inputs([],true),/audio/);
 assert.ok(attachAsset(state.assets[2]));
 assert.equal(inputs([],true).audio,state.assets[2].url);
 assert.equal(inputs([],true).prompt,undefined);
 select(modes[4]);
 assert.equal(d.querySelector('#createPrompt').hidden,false);
 byText('.composer-media-slot','End frame').click();
 assert.ok(attachAsset(state.assets[1]));
 assert.throws(()=>inputs([],true),/start frame/);
 byText('.composer-media-slot','Start frame').click();
 assert.ok(attachAsset(state.assets[0]));
 d.querySelector('#createPrompt').value='Move the camera';
 assert.equal(inputs([],true).image,state.assets[0].url);
 assert.equal(inputs([],true).last_image,state.assets[1].url);
 const result=d.createElement('div');
 renderCompleted(result,{kind:'image',url:state.assets[0].url,urls:[state.assets[0].url,state.assets[1].url]});
 assert.equal(result.querySelectorAll('img').length,2);
 assert.equal(result.querySelectorAll('.generation-download').length,2);
 const {creditTable}=require('../server/functions/_wavespeed-image-pricing');
 const edit={
  id:'google/nano-banana-3/edit',type:'image-to-image',featured:true,
  schema:{properties:{
   images:{type:'array',maxItems:14},mask_image:{type:'string'},prompt:{type:'string'},
   resolution:{type:'string',enum:['1k','2k','4k','8k'],default:'1k'},enable_image_search:{type:'boolean',default:false}
  },required:['prompt','images']}
 };
 edit.imageCredits=creditTable(edit.id,edit.schema);
 state.models.push(edit);
 state.historyReady=true;
 const session={access_token:'test-token',user:{id:'test'}};
 window.Fuse.client=async()=>({auth:{getSession:async()=>({data:{session}})}});
 window.FuseExplore={session:async()=>session};
 state.assets.push({id:'upload',kind:'image',name:'New upload',file:new window.File(['test'],'new.png',{type:'image/png'})});
 select(edit);
 assert.equal(d.querySelector('#composerMedia').hidden,true);
 assert.equal(d.querySelector('#assetOpen').hidden,false);
 assert.match(d.querySelector('#modelSettings details').textContent,/Edit mask · Optional/);
 assert.equal(d.querySelector('#modelSettings details').open,false);
 assert.ok(attachAsset(state.assets[0]));
 assert.ok(attachAsset(state.assets[1]));
 assert.ok(attachAsset(state.assets.at(-1)));
 d.querySelector('#createPrompt').value='Use three image references';
 window.__test.refreshQuote();
 assert.equal(d.querySelector('#createSend').textContent,'✦ 3');
 let finishUpload;
 const delayedUpload=new Promise(resolve=>{finishUpload=resolve});
 window.uploadFuseCreateReference=()=>delayedUpload;
 const submitted=[];
 window.fetch=async(url,options)=>{
  if(url.startsWith('/api/job-status'))return {ok:true,json:async()=>({status:'processing'})};
  assert.equal(url,'/api/wavespeed-run');
  const request=JSON.parse(options.body);
  assert.equal(request.quote,undefined);
  submitted.push(request);
  return {ok:true,json:async()=>({request_id:'ws:test-image'})};
 };
 const submission=d.querySelector('#createSend').onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.match(d.querySelector('#composerUploadStatus').textContent,/Uploading 1 reference/);
 assert.equal(submitted.length,0);
 finishUpload('https://cdn.example.com/upload.png');
 await submission;
 assert.equal(submitted.length,1);
 assert.equal(submitted[0].accepted_credits,3);
 assert.deepEqual(submitted[0].inputs.images,['https://cdn.example.com/first.png','https://cdn.example.com/last.png','https://cdn.example.com/upload.png']);
 for(const family of ['sunburst','flare']){
  const model={
   id:'openai/gpt-image-2.6-'+family+'/text-to-image',
   type:'text-to-image',featured:true,
   schema:{required:['prompt'],properties:{
    prompt:{type:'string'},
    aspect_ratio:{enum:['1:1','16:9'],default:'1:1'},
    quality:{enum:['low','medium','high','xhigh','max'],default:'medium'},
    resolution:{enum:['1k','2k','4k'],default:'1k'},
    output_format:{enum:['png','gif','svg'],default:'png'},
    background:{enum:['opaque','transparent','auto'],default:'opaque'},
    frame_count:{type:'integer',minimum:2,maximum:16,default:9},
    frame_duration_ms:{type:'integer',minimum:20,maximum:2000,default:200},
   }},
  };
  state.models.push(model);
  select(model);
  const choose=(setting,value)=>{
   d.querySelector('button[title="'+setting+'"]').click();
   const option=[...d.querySelectorAll('#choiceOptions button')].find(b=>b.textContent===value);
   assert.ok(option,setting+' should offer '+value);
   option.click();
  };
  assert.equal(inputs().quality,undefined);
  assert.equal(inputs().resolution,undefined);
  assert.equal(d.querySelector('#modelSettings button[title="Resolution"]'),null);
  assert.equal(d.querySelector('#modelSettings .image-settings-more'),null);
  assert.equal(inputs().aspect_ratio,undefined);
  assert.equal(inputs().frame_count,undefined);
  choose('Batch size','4 images');
  assert.equal(state.batchSize,4);
  choose('Quality','Extra High');
  assert.equal(inputs().quality,'xhigh');
  choose('Quality','Auto');
  assert.equal(inputs().quality,undefined);
  choose('Format','GIF');
  const frames=d.querySelector('[data-setting=frame_count]');
  assert.equal(frames.type,'range');
  assert.equal(d.querySelector('#modelSettings button[title="Aspect ratio"]'),null);
  frames.value='16';
  frames.dispatchEvent(new window.Event('input'));
  const delay=d.querySelector('[data-setting=frame_duration_ms]');
  assert.equal(delay.type,'range');
  delay.value='2000';
  delay.dispatchEvent(new window.Event('input'));
  assert.equal(d.querySelector('[aria-label="Loop length"]').textContent,'32 s');
  assert.equal(inputs().frame_count,16);
  assert.equal(inputs().frame_duration_ms,2000);
  choose('Format','SVG');
  assert.equal(inputs().output_format,'svg');
  assert.equal(inputs().frame_duration_ms,undefined);
  choose('Background','Transparent');
  assert.equal(inputs().output_format,'png');
  assert.equal(d.querySelector('[data-setting=frame_count]'),null);
 }
 await window.happyDOM.abort();
 console.log('PASS: featured modes, exact media roles, layer downloads, instant edit credits, advanced mask, and one-tap generation with a pending upload');
})().catch(error=>{console.error(error);process.exitCode=1;});
