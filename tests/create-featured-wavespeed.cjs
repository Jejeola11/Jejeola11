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
  'window.__test={state,renderModels,select,inputs,attachAsset,renderCompleted};})();';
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
 await window.happyDOM.abort();
 console.log('PASS: featured models, mode search, optional prompts, layer controls, exact video asset roles and layer downloads');
})().catch(error=>{console.error(error);process.exitCode=1;});
