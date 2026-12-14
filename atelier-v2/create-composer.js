(() => {
'use strict';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={models:[],model:null,settings:{},assets:[],selected:new Set(),tab:'uploads',quote:null,quoteVersion:0,busy:false,expanded:false,historyReady:false,category:null,toolScope:null,pendingTool:null,assetTarget:null,assetBindings:{},balance:null,creditDismissed:null,uploading:0,autoMode:true,batchSize:1,unitQuote:null};
function creationMessage(value){
 const message=String(value||'');
 if(/wavespeed|higgsfield|provider balance|api credits|provider connection/i.test(message))return 'Video creation is temporarily unavailable. Please try again shortly.';
 return message;
}
const note=text=>$('composerMessage').textContent=creationMessage(text);
const schema=()=>state.model?.schema||{properties:{}};
const props=()=>schema().properties||{};
const mediaKind=key=>/video/.test(key)?'video':/audio/.test(key)?'audio':'image';
const isMedia=(key,p)=>!['enable_base64_output','image_size','image_format','image_strength','image_resolution','image_guidance_scale','image_guidance','num_images','image_count'].includes(key)&&(/^(?:image|images|image_url|image_urls|input_image|input_images|last_image|first_image|first_frame|last_frame|end_image|end_image_url|start_image|reference_images|reference_image_urls|reference_videos|reference_video_urls|reference_audios|reference_audio_urls|video|video_url|video_urls|audio|audio_url|audio_urls|mask|mask_image|markup_image|image[0-9]+)$/.test(key)||p.format==='uri'||p['x-ui-component']==='file');
const chosen=()=>{const assets=new Map(state.assets.map(a=>[a.id,a]));return [...state.selected].map(id=>assets.get(id)).filter(Boolean);};
const modeNames={'text-to-video':'Text','image-to-video':'Image','reference-to-video':'References','video-edit':'Video Edit','video-extend':'Video Extend','text-to-image':'Text','image-to-image':'Edit',edit:'Edit',upscale:'Upscale','layer-decomposition':'Separate layers','text-to-vector':'Text to SVG','talking-avatar':'Talking avatar','motion-control':'Motion control','text-to-video-turbo':'Text Turbo','image-to-video-turbo':'Image Turbo','reference-to-video-turbo':'References Turbo','video-edit-turbo':'Video Edit Turbo'};
const familyKey=m=>m.id.split('/').slice(0,2).join('/');
function familyName(m){return m.id.split('/')[1].replace(/^seedream-v/,'Seedream ').replace(/^seedance-/,'Seedance ').replace(/^gpt-image-/,'GPT Image ').replace(/^nano-banana/,'Nano Banana').replace(/^gemini-omni/,'Gemini Omni').replace(/^kling-v/,'Kling ').replace(/^flux-/,'FLUX ').replace(/^qwen-/,'Qwen ').replace(/-/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase()).replace('Gpt','GPT');}
function modeName(m){if(m.id.startsWith('alibaba/happy-wan/'))return ({'text-to-video':'Text to Video','image-to-video':'Image to Video','reference-to-video':'Reference to Video','video-edit':'Video Edit','video-extend':'Video Extend'})[m.type];const path=m.id.split('/').slice(2).join(' / ');return modeNames[path]||(path?path.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase()):modeNames[m.type]||m.type.replaceAll('-',' '));}
function label(m){return familyName(m);}
const isHF=()=>state.model?.provider==='higgsfield';
const usesWaveSlots=()=>state.model?.featured===true&&!state.autoMode;
const usesBindings=()=>isHF()||usesWaveSlots();
const needsPrompt=()=>state.model?.featured?(schema().required||[]).includes('prompt'):!state.model?.id.startsWith('sand/magi-2/')||(schema().required||[]).includes('prompt');
const isVideo=m=>m.type.includes('video')||['digital-human','motion-control','audio-to-video'].includes(m.type);
function familyModes(m=state.model){if(!m)return [];const all=state.models.filter(x=>familyKey(x)===familyKey(m)&&(!state.toolScope||(isVideo(x)?'Video':'Image')===state.toolScope));return all.some(x=>x.provider==='higgsfield')?all.filter(x=>x.provider==='higgsfield'):all;}
function defaults(m){const out={};for(const [k,p] of Object.entries(m.schema.properties||{})){if(p.default!==undefined)out[k]=p.default;else if(p.enum)out[k]=p.enum.includes('9:16')?'9:16':p.enum[0];else if(k==='duration')out[k]=Math.max(p.minimum||1,Math.min(p.maximum||30,5));}return out}
function select(m,{keepSettings=false,openSettings=false,auto=false}={}){const wasAuto=state.autoMode;state.autoMode=auto;$('modelOpen').querySelector('[aria-hidden]').innerHTML=auto?'✦':isVideo(m)?'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="m17 9 5-3v12l-5-3Z"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 18 6-6 4 4 3-3 5 5"/></svg>';if(m===state.model&&!keepSettings){if(wasAuto&&usesWaveSlots()){const assets=chosen();state.selected.clear();state.assetTarget=null;for(const asset of assets)attachAsset(asset);}renderChips();renderMediaPanel();refreshQuote();$('modelLabel').textContent=auto?'Auto mode':label(m);$('modelSheet').close();if(openSettings)$('settingsSheet').showModal();return;}const prev=state.settings;state.model=m;state.settings=defaults(m);if(gpt26()){delete state.settings.quality;if(!keepSettings)state.imageAutoAspect=true;}if(keepSettings)for(const [k,p] of Object.entries(m.schema.properties||{})){if(isMedia(k,p)||k==='prompt'||prev[k]===undefined)continue;if(p.enum&&!p.enum.includes(prev[k]))continue;if(p.maximum!==undefined&&prev[k]>p.maximum)continue;if(p.minimum!==undefined&&prev[k]<p.minimum)continue;state.settings[k]=prev[k];}state.assetBindings={};state.selected.clear();state.assetTarget=null;state.quote=null;$('modelLabel').textContent=state.autoMode?'Auto mode':label(m);$('modelOpen').title=label(m)+' · '+modeName(m);$('modelSheet').close();renderSettings();renderChips();renderAssets();renderMediaPanel();refreshQuote();if(openSettings)$('settingsSheet').showModal();}
function families(){const map=new Map();for(const m of state.models){if(state.toolScope&&(isVideo(m)?'Video':'Image')!==state.toolScope)continue;const k=familyKey(m);if(!map.has(k))map.set(k,[]);map.get(k).push(m);}return [...map.values()].map(rows=>({model:rows.find(m=>m.provider==='higgsfield'&&m.type==='text-to-video')||rows.find(m=>m.type==='text-to-image'||m.type==='text-to-video')||rows[0],rows}));}
function modelIcon(m){const provider=m.id.split('/')[0];return provider==='openai'?'✺':provider==='google'?'G':provider==='bytedance'?'▥':provider==='alibaba'?'✧':/flux/.test(m.id)?'△':/kling/.test(m.id)?'◎':'◇';}
function renderModels(){const q=$('modelSearch').value.toLowerCase().trim(),root=$('modelOptions');root.replaceChildren();const list=families().filter(f=>(familyName(f.model)+' '+f.rows.map(m=>m.id+' '+m.id.split('/').at(-1).replaceAll('-',' ')+' '+modeName(m)+' '+m.description).join(' ')).toLowerCase().includes(q));
 if(state.category){const back=document.createElement('button');back.type='button';back.className='model-back';back.textContent='‹ All models';back.onclick=()=>{state.category=null;renderModels()};root.append(back);}
 if(!q&&!state.category){const auto=document.createElement('button');auto.type='button';auto.className='sheet-option';auto.innerHTML='<span class="sheet-symbol">✦</span><span class="model-row-copy"><strong>Auto mode</strong><small>Automatically picks an image or video model</small></span>';auto.onclick=()=>{state.autoMode=true;resolveAutoModel();$('modelLabel').textContent='Auto mode';$('modelSheet').close();renderSettings();refreshQuote()};root.append(auto);}
 const featured={Image:['gpt-image-2.6-sunburst','gpt-image-2.6-flare','nano-banana-3','nano-banana-2.1','gpt-image-2.5-sunburst','nano-banana-pro','seedream-v5.0-pro','qwen-image-3.0-pro'],Video:['magi-2','happy-wan','seedance-2.5','seedance-2.5-flash','wan-3.0-prime','seedance-2.0','wan-3.0','kling-v4.0','minimax-h3','gemini-omni-1.1-flash']};
 for(const group of state.category?[state.category]:['Image','Video']){const matches=list.filter(f=>(isVideo(f.model)?'Video':'Image')===group);if(!matches.length)continue;
 const title=document.createElement('button');title.type='button';title.className='model-category';title.innerHTML='<span>'+(group==='Image'?'▧':'▣')+' '+group+'</span><span>'+(state.category?matches.length:'›')+'</span>';title.setAttribute('aria-label','Show all '+group.toLowerCase()+' models');title.onclick=()=>{state.category=group;renderModels();$('modelSheet').scrollTop=0;};root.append(title);
 const videoRank=family=>{
  const id=family.model.id.toLowerCase();
  if(id.includes('/magi-2/'))return 0;
  if(id.includes('/happy-wan/'))return 1;
  if(id.includes('seedance'))return 2;
  if(id.includes('kling'))return 3;
  return 4;
 };
 const shown=q||state.category?matches:featured[group].map(key=>matches.find(f=>f.model.id.split('/')[1]===key)).filter(Boolean);
 if(group==='Video')shown.sort((a,b)=>videoRank(a)-videoRank(b));
 for(const f of shown.length?shown:matches.slice(0,5)){const match=q&&f.rows.find(m=>[modeName(m),m.id.split('/').at(-1).replaceAll('-',' ')].some(name=>name.toLowerCase().includes(q)));const m=match||f.model,b=document.createElement('button');b.type='button';b.className='sheet-option model-family';const on=state.model&&(match?state.model.id===m.id:familyKey(state.model)===familyKey(m));b.setAttribute('aria-selected',String(!!on));const sub=m.id.startsWith('alibaba/happy-wan/')?'Text, image, references, video edit and extend':m.provider==='higgsfield'?(m.id.includes('2.5')?'Text, image, references, edit and extend':'Text, image and references'):(m.description||'Generate with '+familyName(m));b.innerHTML='<span class="sheet-symbol">'+esc(modelIcon(m))+'</span><span class="model-row-copy"><strong>'+esc(familyName(m)+(match?' · '+modeName(m):''))+'</strong><small>'+esc(sub)+'</small></span>'+(on?'<span class="model-selected">✓</span>':'');b.onclick=()=>select(on?state.model:m,{openSettings:true});root.append(b);}}
 if(!list.length){const empty=document.createElement('p');empty.className='settings-help';empty.textContent='No models found.';root.append(empty);}
}

// Progress updates render only the thread. Studio selection changes on navigation or submission.
const builders={Flyer:$('flyerStudio'),Remix:$('remixBuilder'),Influencer:$('influencerBuilder')};
let currentStudio=null;
function showStudio(category, scroll=false){
 currentStudio=category;
 state.pendingTool=null;
 for(const [key,panel] of Object.entries(builders))panel.hidden=key!==category;
 const agent=document.querySelector('.create-agent');
 agent.hidden=!!builders[category];
 $('movieControls').hidden=category!=='Movies';
 $('createToolStatus').textContent='';
 for(const card of document.querySelectorAll('[data-create-tool]'))card.setAttribute('aria-pressed',String(card.dataset.createTool===category));
 if(scroll){
  const target=builders[category]||agent;
  target.querySelector('h1')?.focus({preventScroll:true});
  target.scrollIntoView({block:'start'});
 }
}
function restoreStudio(turn){
 const category=turn?.studioTool || (turn?.product==='design-studio'?'Flyer':turn?.product==='influencer-sheet'?'Influencer':turn?.modelLabel==='Scene Remix'?'Remix':null);
 showStudio(category);
 if(category==='Flyer' && turn.designWorkflow){
  const button=[...builders.Flyer.querySelectorAll('[data-design-workflow]')].find(b=>b.dataset.designWorkflow===turn.designWorkflow);
  if(button?.getAttribute('aria-pressed')==='false')button.click();
 }
 if(category==='Influencer')window.dispatchEvent(new CustomEvent('fuse-create-chat-change',{detail:{influencer:true,mode:turn.influencerMode}}));
 if(category && !builders[category])state.toolScope=category==='Movies'?'Video':category;
}
for(const id of ['flyerStudioBack','remixBack','influencerBack'])$(id).onclick=()=>{
 showStudio(null,true);
 state.toolScope=null;
 if(threads.length&&!state.busy)newChat(false);
};
window.openFuseRemix=()=>activateTool('Remix');
function activateTool(category){
 if(state.busy||state.uploading){$('createToolStatus').textContent='Wait for the current submission or upload to finish.';return;}
 if(category==='Page')return;
 if(builders[category]){
  showStudio(category,true);
  if(category==='Remix')window.refreshRemixPending?.();
  return;
 }
 if(!state.models.length){state.pendingTool=category;return note('Loading creation models…');}
 const scope=['Video','Movies','Lipsync','UGC'].includes(category)?'Video':'Image';
 if(category==='Voice'){note('Voice cloning is not available in this chat yet.');return;}
 const preferred=scope==='Video'?'bytedance/seedance-2.5/text-to-video':'openai/gpt-image-2.5-sunburst/text-to-image';
 const model=state.models.find(m=>m.id===preferred)||state.models.find(m=>(isVideo(m)?'Video':'Image')===scope);
 if(!model)return note(scope+' models are temporarily unavailable.');
 showStudio(category);
 state.toolScope=scope;state.category=scope;
 select(model,{auto:true});resolveAutoModel();renderModels();renderSettings();refreshQuote();
 for(const card of document.querySelectorAll('[data-create-tool]'))card.setAttribute('aria-pressed',String(card.dataset.createTool===category));
 const status=$('createToolStatus');
 status.textContent=category==='Movies'?'Create Movies · Only video models are shown.':category==='Influencer'?'Create Influencer · Describe your character, appearance and style, or add a reference image.':category==='Twin'?'Create Your AI Twin · Add your reference image and describe your new scene.':scope+' mode · Only '+scope.toLowerCase()+' models are shown.';
 $('createPrompt').placeholder=category==='Movies'?'Describe your scene':category==='Influencer'?'Describe your AI influencer’s appearance, outfit and scene':scope==='Image'?'Describe the image you want to create':'Describe the video you want to create';
 $('createPromptSlot').scrollIntoView({behavior:'smooth',block:'start'});
}
window.addEventListener('fuse-create-tool',event=>activateTool(event.detail?.category));

function pickMode(){const root=$('choiceOptions');root.replaceChildren();$('choiceTitle').textContent='Mode';for(const m of familyModes()){const b=document.createElement('button');b.type='button';b.className='ratio-option';b.setAttribute('aria-pressed',String(m.id===state.model.id));b.innerHTML='<span>'+esc(modeName(m))+'</span><i aria-hidden="true"></i>';b.onclick=()=>{$('settingChoices').close();select(m,{keepSettings:true});};root.append(b);}$('settingChoices').showModal();}
function resolveAutoModel(){
 if(!state.autoMode||!state.models.length)return;
 const video=state.toolScope?state.toolScope==='Video':/\b(video|animate|animation|cinematic trailer|movie|motion|clip)\b/i.test($('createPrompt').value)||chosen().some(a=>a.kind==='video'||a.kind==='audio');
 const refs=chosen().filter(a=>a.kind==='image').length,hasVideoRefs=chosen().some(a=>a.kind==='video'||a.kind==='audio');
 const id=video?'bytedance/seedance-2.5/'+(refs>1||hasVideoRefs?'reference-to-video':refs?'image-to-video':'text-to-video'):'openai/gpt-image-2.5-sunburst/'+(refs?'edit':'text-to-image');
 const m=state.models.find(x=>x.id===id)||state.models.find(x=>video?x.type==='text-to-video':x.type==='text-to-image');if(!m)return;
 if(state.model?.id!==m.id){const old=state.settings;state.model=m;state.settings={...defaults(m)};for(const [k,p]of Object.entries(m.schema.properties||{})){if(!isMedia(k,p)&&old[k]!==undefined&&(!p.enum||p.enum.includes(old[k])))state.settings[k]=old[k];}state.assetBindings={};if(m.provider==='higgsfield'){const key=m.type==='image-to-video'?'image_url':'image_urls';const media=chosen().filter(a=>a.kind==='image');state.assetBindings[key]=media.map(a=>a.id);if(m.type==='reference-to-video'){state.assetBindings.video_urls=chosen().filter(a=>a.kind==='video').map(a=>a.id);state.assetBindings.audio_urls=chosen().filter(a=>a.kind==='audio').map(a=>a.id);}}renderSettings();renderMediaPanel();renderChips();}
 if(isHF()){state.assetBindings={};if(props().image_url)state.assetBindings.image_url=chosen().filter(a=>a.kind==='image').slice(0,1).map(a=>a.id);else for(const [kind,key]of [['image','image_urls'],['video','video_urls'],['audio','audio_urls']])if(props()[key])state.assetBindings[key]=chosen().filter(a=>a.kind===kind).map(a=>a.id);renderMediaPanel();}
 $('modelLabel').textContent='Auto mode';$('modelOpen').querySelector('[aria-hidden]').textContent='✦';$('modelOpen').title='Auto mode · '+label(m);
}
const imageSettingLabels={aspect_ratio:'Aspect ratio',__batch:'Batch size',quality:'Quality',resolution:'Resolution',background:'Background',output_format:'Format'};
const settingSvg=body=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">'+body+'</svg>';
const settingsArtwork={
 mode:settingSvg('<path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/>'),
 aspect:settingSvg('<rect x="2" y="5" width="20" height="14" rx="1.5"/>'),
 duration:settingSvg('<path d="M20.2 8a9 9 0 1 1-6.1-4.7M12 7v5l3 2M18 2v4h4"/>'),
 quality:settingSvg('<path d="m3 12 9-9h7l3 3v7l-9 9-10-10Z"/><path d="m7 12 7-7"/><circle cx="17.5" cy="7.5" r="1"/>'),
 sound:settingSvg('<path d="M11 4 6 8H2v8h4l5 4V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>'),
 batch:settingSvg('<path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5"/>'),
 bitrate:settingSvg('<path d="M3 20V11m6 9V4m6 16V8m6 12V2"/>'),
 resolution:settingSvg('<path d="M14 3h7v7m0-7-8 8M3 14h7v7H3zM3 10V3h7"/>'),
 background:settingSvg('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M4 9h8m-8 6h8m-4-12v6m0 6v6"/>'),
 format:settingSvg('<path d="M6 2h9l5 5v15H6V2Zm9 0v6h5M9 13h8m-8 4h8"/>')
};
const imageSettingIcons={aspect_ratio:settingsArtwork.aspect,__batch:settingsArtwork.batch,quality:settingsArtwork.quality,resolution:settingsArtwork.resolution,background:settingsArtwork.background,output_format:settingsArtwork.format};
const gpt26=()=>/^openai\/gpt-image-2\.6-(?:sunburst|flare)\//.test(state.model?.id);
function imageSettingValue(key){
 if(key==='__batch')return state.batchSize;
 if(key==='aspect_ratio'&&state.imageAutoAspect!==false)return 'auto';
 if(key==='output_format'&&gpt26()){
  const format=state.settings.output_format??props().output_format?.default??'png';
  if(state.settings.background==='transparent'||!['png','gif','svg'].includes(format)||!props().output_format?.enum?.includes(format))return 'png';
  return format;
 }
 return state.settings[key]??(key==='quality'&&gpt26()?'auto':props()[key]?.default??'auto');
}
function imageSettingText(key,value){
 if(key==='__batch')return value+' image'+(value===1?'':'s');
 if(key==='output_format')return String(value).toUpperCase();
 if(value==='xhigh')return 'Extra High';
 return String(value).replace(/^(auto|low|medium|high|max|opaque|transparent)$/,v=>v[0].toUpperCase()+v.slice(1)).replace(/^(\d+)k$/,'$1K');
}
function imageChoices(key,p){
 const root=$('choiceOptions');root.replaceChildren();$('choiceTitle').textContent=imageSettingLabels[key];
 const values=[...new Set(key==='aspect_ratio'||key==='quality'&&gpt26()?['auto',...p.enum]:p.enum)];
 for(const value of values){
  const b=document.createElement('button');b.type='button';b.className='ratio-option';
  b.setAttribute('aria-pressed',String(value===imageSettingValue(key)));
  b.innerHTML='<span>'+esc(imageSettingText(key,value))+'</span><i aria-hidden="true"></i>';
  b.onclick=()=>{
   if(key==='__batch')state.batchSize=value;
   else if(key==='aspect_ratio'){
    state.imageAutoAspect=value==='auto';
    if(value==='auto')delete state.settings[key];else state.settings[key]=value;
   }else if(key==='quality'&&gpt26()&&value==='auto')delete state.settings[key];
   else state.settings[key]=value;
   if(key==='background'&&value==='transparent'&&(gpt26()||state.settings.output_format==='jpeg'))state.settings.output_format='png';
   $('settingChoices').close();renderSettings();refreshQuote();
  };
  root.append(b);
 }
 $('settingChoices').showModal();
}
function appendGifSettings(root,spec){
 const keys=['frame_count','frame_duration_ms'];
 if(!keys.every(key=>spec[key]))return;
 const loop=document.createElement('output');loop.setAttribute('aria-label','Loop length');
 const update=()=>{
  const [count,delay]=keys.map(key=>Number(state.settings[key]??spec[key].default));
  loop.textContent=(count*Math.round(delay/10)/100)+' s';
 };
 for(const [index,key] of keys.entries()){
  const p=spec[key],row=document.createElement('label'),input=document.createElement('input');
  row.className='setting-row image-setting-row';
  const title=document.createElement('span');
  title.textContent=index===0?'Frames':'Frame duration (ms)';
  const slider=document.createElement('span'),value=document.createElement('output');
  slider.className='setting-range gif-setting-range';
  input.type='range';input.dataset.setting=key;
  input.setAttribute('aria-label',title.textContent);
  input.min=p.minimum;input.max=p.maximum;input.step=index===0?'1':'10';
  input.value=state.settings[key]??p.default;
  const updateSlider=()=>{
   value.textContent=input.value+(index===0?'':' ms');
   input.setAttribute('aria-valuetext',value.textContent);
   slider.style.setProperty('--position',((Number(input.value)-p.minimum)/(p.maximum-p.minimum))*100+'%');
  };
  updateSlider();
  input.oninput=()=>{
   state.settings[key]=Number(input.value);
   updateSlider();update();
  };
  slider.append(value,input);
  row.append(title,slider);root.append(row);
 }
 const row=document.createElement('div');row.className='setting-row image-setting-row';
 const title=document.createElement('span');title.textContent='Loop length';
 row.append(title,loop);root.append(row);update();
}
function renderImageSettings(root){
 $('settingsSheet').classList.add('image-settings-sheet');const spec=props(),gpt=state.model.id.startsWith('openai/gpt-image-')&&!state.model.featured;
 const compact=gpt26(),gif=compact&&imageSettingValue('output_format')==='gif';
 if(state.model.featured&&!compact)appendMode(root);
 const fields=[['aspect_ratio',spec.aspect_ratio],['__batch',{enum:[1,2,3,4]}],['quality',spec.quality],['resolution',spec.resolution],['background',spec.background||(gpt?{enum:state.model.id.split('/')[1]==='gpt-image-2'?['auto','opaque']:['auto','opaque','transparent']}:null)]];
 if(compact&&spec.output_format){
  const formats=state.settings.background==='transparent'?['png']:spec.output_format.enum.filter(value=>['png','gif','svg'].includes(value));
  fields.push(['output_format',{...spec.output_format,enum:formats}]);
 }
 for(const [key,p]of fields){
  if(state.model.featured&&!p||compact&&(key==='resolution'||gif&&key==='aspect_ratio'))continue;
  const row=document.createElement('div');row.className='setting-row image-setting-row';
  row.innerHTML='<span class="setting-title"><i aria-hidden="true">'+imageSettingIcons[key]+'</i><strong>'+imageSettingLabels[key]+'</strong></span>';
  const b=document.createElement('button');b.type='button';b.className='setting-choice';
  b.innerHTML='<span>'+esc(imageSettingText(key,imageSettingValue(key)))+'</span><i aria-hidden="true">⌄</i>';
  b.disabled=!p?.enum?.length;
  b.title=b.disabled?'Managed automatically by this model':imageSettingLabels[key];
  b.onclick=()=>imageChoices(key,p);row.append(b);root.append(row);
 }
 if(gif)appendGifSettings(root,spec);
 if(compact)return;
 if(state.model.featured&&spec.num_layers)appendImageSetting(root,'num_layers',spec.num_layers);
 // Keep mode and provider-specific options available without crowding the core five rows.
 const extra=Object.entries(spec).filter(([k,p])=>!['prompt','aspect_ratio','quality','resolution','background','enable_sync_mode','enable_base64_output','enable_web_search','num_images','num_outputs','batch_size','num_layers'].includes(k)&&!isMedia(k,p));
 const overlays=usesWaveSlots()?mediaFields().filter(advancedImageAsset):[];
 if((!state.model.featured&&familyModes().length>1)||extra.length||overlays.length){const details=document.createElement('details');details.className='image-settings-more';const summary=document.createElement('summary');summary.textContent='More settings';details.append(summary);if(!state.model.featured&&familyModes().length>1){const mode=document.createElement('button');mode.type='button';mode.className='setting-choice';mode.textContent='Mode: '+modeName(state.model)+' ⌄';mode.onclick=pickMode;details.append(mode);}for(const [key,p]of extra){if(!p.enum){if(state.model.featured&&(p.type==='boolean'||Number.isFinite(p.minimum)&&Number.isFinite(p.maximum)))appendImageSetting(details,key,p);continue;}const b=document.createElement('button');b.type='button';b.className='setting-choice';b.textContent=key.replaceAll('_',' ')+': '+String(state.settings[key]??'Auto')+' ⌄';b.onclick=()=>pickSetting(key,p);details.append(b);}
  for(const key of overlays){
   const button=document.createElement('button');
   button.type='button';
   button.className='setting-choice';
   button.dataset.imageOverlay=key;
   button.textContent=overlayLabel(key);
   button.onclick=()=>openAssets(key);
   details.append(button);
  }
  root.append(details);
 }
}
function appendImageSetting(root,key,spec){
 const row=document.createElement('label');row.className='setting-row image-setting-row';
 const title=document.createElement('span');title.textContent=settingTitle(key);
 const input=document.createElement('input');input.dataset.setting=key;
 if(spec.type==='boolean'){input.type='checkbox';input.className='setting-toggle';input.checked=state.settings[key]===true;}
 else{input.type='range';input.min=spec.minimum;input.max=spec.maximum;input.step=spec.type==='integer'?'1':'any';input.value=state.settings[key]??spec.default??spec.minimum;input.className='featured-setting-range';}
 const value=document.createElement('output');
 const sync=()=>{if(input.type==='range')value.textContent=input.value;};
 sync();input.addEventListener('input',()=>{state.settings[key]=input.type==='checkbox'?input.checked:Number(input.value);sync();refreshQuote();});
 row.append(title,input,value);root.append(row);
}
const settingNames={num_layers:'Layers',frame_count:'GIF frames',frame_duration_ms:'Milliseconds per GIF frame',enable_image_search:'Image search',aspect_ratio:'Aspect ratio',resolution:'Quality',duration:'Duration',generate_audio:'Sound',num_images:'Batch size',num_outputs:'Batch size',batch_size:'Batch size'};
function settingTitle(key){
 if(state.model?.id.startsWith('alibaba/happy-wan/')){
  if(key==='resolution')return 'Resolution';
  if(key==='generate_audio')return 'Generate Audio';
 }
 return settingNames[key]||key.replaceAll('_',' ');
}
const settingIcons={aspect_ratio:settingsArtwork.aspect,resolution:settingsArtwork.quality,duration:settingsArtwork.duration,generate_audio:settingsArtwork.sound,num_images:settingsArtwork.batch,num_outputs:settingsArtwork.batch,batch_size:settingsArtwork.batch,__batch:settingsArtwork.batch,bitrate_mode:settingsArtwork.bitrate,bitrate:settingsArtwork.bitrate,output_format:settingsArtwork.format};
function pickSetting(key,p){
 const root=$('choiceOptions');root.replaceChildren();$('choiceTitle').textContent=settingTitle(key);
 const values=key==='aspect_ratio'?[...new Set(['auto','16:9','9:16','4:3','3:4','1:1','21:9',...(p.enum||[])])]:p.enum;
 for(const v of values){const b=document.createElement('button');b.type='button';b.className='ratio-option';const supported=p.enum?.includes(v);b.disabled=!supported;b.setAttribute('aria-pressed',String(String(state.settings[key]??'auto')===String(v)));b.innerHTML='<span>'+esc(v==='auto'?'Auto':v)+'</span><i aria-hidden="true"></i>';if(!supported)b.title='Not supported by this model';b.onclick=()=>{if(v==='auto'&&!p.enum?.includes(v))delete state.settings[key];else state.settings[key]=v;$('settingChoices').close();renderSettings();refreshQuote()};root.append(b)}$('settingChoices').showModal();
}
function appendMode(root){if(familyModes().length>1){const row=document.createElement('div');row.className='setting-row';row.innerHTML='<span class="setting-title"><i aria-hidden="true">'+settingsArtwork.mode+'</i><strong>Mode</strong></span>';const b=document.createElement('button');b.type='button';b.className='setting-choice';b.innerHTML='<span>'+esc(modeName(state.model))+'</span><i aria-hidden="true">⌄</i>';b.onclick=pickMode;row.append(b);root.append(row);}}
function renderSettings(){const root=$('modelSettings');root.replaceChildren();if(!state.model)return;$('createPrompt').hidden=state.model.featured&&!props().prompt;if(!isVideo(state.model))return renderImageSettings(root);$('settingsSheet').classList.remove('image-settings-sheet');appendMode(root);
 const entries=Object.entries(props()).filter(([key,p])=>key!=='prompt'&&!isMedia(key,p)&&!['enable_base64_output','enable_sync_mode','enable_web_search'].includes(key));
 const order=['aspect_ratio','duration','resolution','bitrate_mode','generate_audio','num_images','num_outputs','batch_size'];entries.sort((a,b)=>(order.includes(a[0])?order.indexOf(a[0]):99)-(order.includes(b[0])?order.indexOf(b[0]):99));
 if(!entries.some(([k])=>['num_images','num_outputs','batch_size'].includes(k)))entries.push(['__batch',{type:'integer',default:1}]);
 for(const [key,p] of entries){const row=document.createElement('label');row.className='setting-row';const title=document.createElement('span');title.className='setting-title';title.innerHTML='<i aria-hidden="true">'+(settingIcons[key]||settingsArtwork.format)+'</i><strong>'+esc(key==='__batch'?'Batch size':settingTitle(key))+'</strong>';row.append(title);let el;
 if(key==='__batch'){el=document.createElement('span');el.className='setting-single';el.textContent=state.model.type.includes('video')?'1 video':'1 image';}
 else if(p.enum){el=document.createElement('button');el.type='button';el.className='setting-choice';el.innerHTML='<span>'+esc(state.settings[key]??'Auto')+'</span><i aria-hidden="true">⌄</i>';el.onclick=()=>pickSetting(key,p);}
 else if(p.type==='boolean'){el=document.createElement('input');el.type='checkbox';el.className='setting-toggle';el.setAttribute('role','switch');el.checked=state.settings[key]===true;}
 else if(['integer','number'].includes(p.type)&&p.minimum!==undefined&&p.maximum!==undefined){const wrap=document.createElement('span');wrap.className='setting-range';el=document.createElement('input');el.type='range';el.min=p.minimum;el.max=p.maximum;el.step=p.type==='integer'?1:.1;el.value=state.settings[key]??p.default??p.minimum;const output=document.createElement('output');const update=()=>{output.textContent=el.value+(key==='duration'?'s':'');el.setAttribute('aria-valuetext',el.value+(key==='duration'?' seconds':''));wrap.style.setProperty('--position',((Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))*100)+'%')};update();el.addEventListener('input',update);wrap.append(output,el);row.append(wrap);}
 else{el=document.createElement(p.type==='object'||p.type==='array'?'textarea':'input');if(el.tagName==='INPUT')el.type=['integer','number'].includes(p.type)?'number':'text';el.value=typeof state.settings[key]==='object'?JSON.stringify(state.settings[key]):state.settings[key]??'';el.className='setting-text';if(p.minimum!==undefined)el.min=p.minimum;if(p.maximum!==undefined)el.max=p.maximum;}
 if(key!=='__batch'){el.dataset.setting=key;el.setAttribute('aria-label',settingTitle(key));if(!p.enum)el.addEventListener('input',()=>{try{state.settings[key]=p.type==='boolean'?el.checked:['integer','number'].includes(p.type)?Number(el.value):['object','array'].includes(p.type)?JSON.parse(el.value||'null'):el.value;refreshQuote()}catch{state.quote=null;$('createSend').disabled=true;note('Check the value for '+key.replaceAll('_',' '));}})}if(!el.parentElement)row.append(el);root.append(row);
 }
}
function moviePrompt(prompt){
 if(!prompt||$('movieControls').hidden)return prompt;
 const direction=[...$('movieControls').querySelectorAll('select')].filter(control=>control.value)
  .map(control=>control.previousElementSibling.textContent+': '+control.value).join('. ');
 const suffix=direction?'\n\nFilm direction: '+direction+'.':'';
 return suffix&&!prompt.endsWith(suffix)?prompt+suffix:prompt;
}
$('movieControls')?.addEventListener('change',refreshQuote);
function inputs(urls=[],validateMedia=false){if(usesBindings())return boundInputs(urls,validateMedia);const out={...state.settings};if(props().enable_web_search)out.enable_web_search=false;if(props().prompt)out.prompt=moviePrompt($('createPrompt').value.trim());const used={image:0,video:0,audio:0};
 const selected=chosen();for(const [key,p] of Object.entries(props())){if(!isMedia(key,p))continue;const kind=mediaKind(key),items=selected.filter(a=>a.kind===kind);if(p.type==='array'){const max=Math.min(p.maxItems||14,14);const take=items.slice(used[kind],used[kind]+max);if(take.length)out[key]=take.map(a=>urls.find(u=>u.id===a.id)?.url||a.url||'https://example.com/reference');used[kind]+=take.length}else{const a=items[used[kind]++];if(a)out[key]=urls.find(u=>u.id===a.id)?.url||a.url||'https://example.com/reference';}}
 if(validateMedia){for(const kind of ['image','video','audio']){const count=selected.filter(a=>a.kind===kind).length;if(count>used[kind])throw Error('This model cannot use all '+count+' '+kind+' assets. Select only the supported references or choose a different model.');}for(const key of schema().required||[]){if(isMedia(key,props()[key]||{})&&!out[key])throw Error('Add the required '+key.replaceAll('_',' ')+' reference.');}}
 return out;
}
function renderCreditNotice(){
 let box=$('composerCreditNotice');if(!box){box=document.createElement('aside');box.id='composerCreditNotice';box.setAttribute('aria-label','Low credit balance');box.innerHTML='<span class="composer-credit-symbol" aria-hidden="true">◆</span><strong role="status">Credits are running low</strong><a href="/credits">Top Up</a><button type="button" aria-label="Dismiss credit notice">×</button>';box.querySelector('button').onclick=()=>{state.creditDismissed=String(state.balance)+':'+String(state.model?.id)+':'+String(state.lastConfirmedQuote);renderCreditNotice()};document.querySelector('.create-composer').prepend(box);}
 const low=Number.isFinite(state.balance)&&(state.balance<=0||(Number.isFinite(state.quote)&&state.balance<state.quote));
 box.hidden=!low||state.creditDismissed===String(state.balance)+':'+String(state.model?.id)+':'+String(state.lastConfirmedQuote);
 box.title=Number.isFinite(state.balance)?state.balance+' credits available'+(state.quote?' · '+state.quote+' needed':''):'';
 if(!low)state.creditDismissed=null;
 $('createSend').disabled=state.busy||!state.historyReady||!state.model||low;
}
async function refreshBalance(){try{if(!await FuseExplore.session()){state.balance=null;renderCreditNotice();return;}const value=Number(await Fuse.balance());if(Number.isFinite(value)){state.balance=value;renderCreditNotice()}}catch{}}
async function withDeadline(promise,milliseconds,message){
 let timer;
 try{
  return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),milliseconds);})]);
 }finally{clearTimeout(timer);}
}
async function readStudioSession(client){
 client ||= await Fuse.client();
 const read=async()=>{const {data,error}=await client.auth.getSession();if(error)throw error;const session=data?.session||null;return session?.access_token?.length>=7500?Fuse.session():session;};
 try{return await read();}
 catch(error){
  if(error.name!=='AuthRetryableFetchError'&&!(error instanceof TypeError))throw error;
  await new Promise(resolve=>setTimeout(resolve,300));
  return read();
 }
}
const studioSession=client=>withDeadline(readStudioSession(client),12000,'Could not verify your session in time. Please try again.');
let quoteTimer;
const quoteRequests=new Map();
function applyQuote(credits){state.unitQuote=credits;const total=credits*(isVideo(state.model)?1:state.batchSize);state.quote=total;state.lastConfirmedQuote=total;state.quoteHint='';$('createSend').textContent='✦ '+total;$('createSend').setAttribute('aria-label','Generate for '+total+' Fuse credits');$('settingsCost').textContent=total+' credits';$('settingsDone').textContent='Apply ✦ '+total;renderCreditNotice();showReferenceStatus()}
function localImageCredits(input){
 const table=state.model.imageCredits;
 if(!table||input.mask_image||input.markup_image)return null;
 const values=table.fields.map(key=>key==='images'?(input.images?.length||0):input[key]??props()[key]?.default);
 return table.amounts[JSON.stringify(values)];
}
function requestQuote(model,input,session){
 const key=JSON.stringify([model,input]);
 const cached=quoteRequests.get(key);
 if(cached&&cached.expires>Date.now())return cached.promise;
 if(quoteRequests.size>=32)quoteRequests.delete(quoteRequests.keys().next().value);
 const entry={expires:Date.now()+30000};
 entry.promise=(async()=>{
  const response=await fetch('/api/wavespeed-run',{
   method:'POST',credentials:'omit',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
   body:JSON.stringify({quote:true,model,inputs:input}),signal:AbortSignal.timeout(50000)
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||!Number.isSafeInteger(data?.credits)||data.credits<1)throw Error(data?.error||'Credits are temporarily unavailable. Try Generate again.');
  return data.credits;
 })().catch(error=>{if(quoteRequests.get(key)===entry)quoteRequests.delete(key);throw error;});
 quoteRequests.set(key,entry);
 return entry.promise;
}
function durationQuote(seconds){
 if(state.model?.id==='alibaba/happy-wan/reference-to-video'&&boundAssets('video_urls').length)return undefined;
 const resolution=state.settings.resolution??props().resolution?.default;
 return state.model?.resolutionCredits?.[resolution]?.[seconds]??state.model?.durationCredits?.[seconds];
}
function refreshQuote(){resolveAutoModel();clearTimeout(quoteTimer);state.quote=null;state.unitQuote=null;state.quoteHint='';const version=++state.quoteVersion;
 $('createSend').textContent='Generate';
 $('createSend').removeAttribute('aria-label');
 $('settingsCost').textContent='';
 $('settingsDone').textContent='Apply';
 renderCreditNotice();
 showReferenceStatus();
 if(!state.model)return;
 const durationPrice=durationQuote(Number(state.settings.duration??props().duration?.default));
 if(Number.isSafeInteger(durationPrice)){applyQuote(durationPrice);return;}
 const input=inputs();
 const missing=state.model.featured&&(schema().required||[]).find(key=>isMedia(key,props()[key]||{})&&!input[key]);
 if(missing)return;
 const imageCredits=localImageCredits(input);
 if(Number.isSafeInteger(imageCredits)){applyQuote(imageCredits);return;}
 if(pendingReferences().length){
  if(state.model.id==='alibaba/happy-wan/reference-to-video'){
   $('createSend').textContent='Calculating credits…';
   $('settingsDone').textContent='Apply · calculating credits…';
   $('settingsCost').textContent='Waiting for reference uploads';
  }
  return;
 }
 const model=state.model.id;
 if(model==='alibaba/happy-wan/reference-to-video'){
  $('createSend').textContent='Calculating credits…';
  $('settingsDone').textContent='Apply · calculating credits…';
 }
 $('settingsCost').textContent='Calculating credits…';
 quoteTimer=setTimeout(async()=>{
  try{
   const session=await studioSession();
   if(version!==state.quoteVersion)return;
   if(!session){$('settingsCost').textContent='Sign in to see the credit cost';if(model==='alibaba/happy-wan/reference-to-video'){$('createSend').textContent='Sign in for credit cost';$('settingsDone').textContent='Apply';}return;}
   const credits=await requestQuote(model,input,session);
   if(version===state.quoteVersion)applyQuote(credits);
  }catch(error){
   if(version!==state.quoteVersion)return;
   if(model==='alibaba/happy-wan/reference-to-video'){$('createSend').textContent='Retry credit quote';$('settingsDone').textContent='Apply';}
   $('settingsCost').textContent='Credits are temporarily unavailable';
   state.quoteHint=error instanceof TypeError||error.name==='TimeoutError'?'Could not load credits. Try Generate again.':error.message;
   showReferenceStatus();
  }
 },120);
}
function selectionLimit(){
 if(state.model?.id.startsWith('alibaba/happy-wan/'))return mediaFields().reduce((total,key)=>total+(props()[key].maxItems||1),0);
 if(usesWaveSlots()){const count=mediaFields().reduce((sum,key)=>sum+(props()[key].type==='array'?props()[key].maxItems||14:1),0);return Math.min(count,50);}
 if(!isHF())return 14;if(state.model.id.startsWith('sand/magi-2/'))return 20;return state.model.id.includes('2.5')?30:15;}
function boundAssets(key){return (state.assetBindings[key]||[]).map(id=>state.assets.find(a=>a.id===id)).filter(Boolean);}
function removeAsset(id){state.selected.delete(id);for(const key of Object.keys(state.assetBindings))state.assetBindings[key]=state.assetBindings[key].filter(x=>x!==id);}
function mediaFields(){const fields=Object.keys(props()).filter(key=>isMedia(key,props()[key]));const order=schema()['x-order-properties']||[];return [...order.filter(key=>fields.includes(key)),...fields.filter(key=>!order.includes(key))];}
function advancedImageAsset(key){return ['mask_image','markup_image'].includes(key)&&!(schema().required||[]).includes(key);}
function overlayLabel(key){return mediaTitle(key)+(boundAssets(key).length?' · Added':' · Optional');}
function mediaTitle(key){
 const names={image:state.model.type==='image-to-video'?'Start frame':'Source image',images:'Images',last_image:'End frame',video:'Source video',audio:'Audio',mask_image:'Edit mask',markup_image:'Markup image',reference_images:'Reference images',reference_videos:'Reference videos',reference_audios:'Reference audio'};
 return names[key]||key.replaceAll('_',' ');
}
function assetField(a){
 if(state.assetTarget&&state.assetTarget!=='references')return state.assetTarget;
 if(usesWaveSlots())return mediaFields().find(key=>mediaKind(key)===a.kind&&!['mask_image','markup_image','last_image'].includes(key));
 return a.kind==='image'?'image_urls':a.kind==='video'?'video_urls':'audio_urls';
}
function canAttach(a){if(a.kind==='file')return false;if(state.autoMode)return true;if(!usesBindings())return Object.entries(props()).some(([k,p])=>isMedia(k,p)&&mediaKind(k)===a.kind);const key=assetField(a),p=props()[key];if(!p||!isMedia(key,p)||mediaKind(key)!==a.kind)return false;return true;}
function attachAsset(a){if(state.autoMode&&a.kind!=='file'){if(state.selected.size>=selectionLimit()){note('The reference limit has been reached.');return false;}state.selected.add(a.id);return true;}if(!canAttach(a)){note('This upload is not supported in the selected mode.');return false;}if(!usesBindings()){if(state.selected.size>=14){note('Select up to 14 assets.');return false;}state.selected.add(a.id);return true;}const key=assetField(a),p=props()[key],ids=state.assetBindings[key]||[];if(ids.includes(a.id))return true;
 if(p.type!=='array'){for(const id of ids)removeAsset(id);state.assetBindings[key]=[];}
 if(state.selected.size>=selectionLimit()||(state.assetBindings[key]||[]).length>=(p.type==='array'?p.maxItems||selectionLimit():1)){note('The reference limit for this mode has been reached.');return false;}
 // One file has one explicit role, preventing the end frame becoming the start.
 removeAsset(a.id);state.assetBindings[key]=[...(state.assetBindings[key]||[]),a.id];state.selected.add(a.id);return true;
}
const assetsPerPage=36;
let assetPage=0;
const assetVideoObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  if(!isIntersecting||!target.isConnected)continue;
  target.src=target.dataset.thumbnailSrc;
  assetVideoObserver.unobserve(target);
 }
},{root:$('assetSheet')}):null;

function openAssets(target){if(!target&&!state.autoMode&&state.model?.type==='text-to-image'&&(!state.model.featured||!mediaFields().length)){const edit=familyModes().find(m=>m.type==='image-to-image');if(edit&&state.model!==edit){select(edit,{keepSettings:true});}}state.assetTarget=target||null;const kind=target&&target!=='references'?mediaKind(target):null;$('assetInput').accept=kind?kind+'/*':'*/*';$('assetInput').multiple=!target||target==='references'||props()[target]?.type==='array';assetPage=0;$('assetSheet').showModal();$('assetSheet').scrollTop=0;renderAssets();loadLibraryOnDemand();}
function renderAssets(){if(!$('assetSheet').open)return;const root=$('assetList');assetVideoObserver?.disconnect();root.replaceChildren();$('assetCount').textContent=state.selected.size+' of '+selectionLimit()+' selected';$('assetsDone').disabled=false;document.querySelectorAll('[data-asset-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.assetTab===state.tab)));
 for(const [label,inputId] of [['Upload Photos','galleryInput'],['Upload Files','assetInput']]){
  const tile=document.createElement('button');
  tile.type='button';
  tile.className='asset-upload-tile';
  tile.innerHTML='<span class="asset-upload-icon"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M9 25a7 7 0 0 1-1-13.9A8.5 8.5 0 0 1 24.4 10 7.5 7.5 0 0 1 24 25H9Z"/><path d="M16 24V14m-4 4 4-4 4 4" fill="none" stroke="#153438" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  const caption=document.createElement('span');
  caption.textContent=label;
  tile.append(caption);
  tile.onclick=()=>{
   const input=$(inputId);
   input.multiple=$('assetInput').multiple;
   input.click();
  };
  root.append(tile);
 }
 const tabs={uploads:'Uploads',images:'Images',videos:'Videos',files:'Files',audios:'Audios'},kinds={images:'image',videos:'video',files:'file',audios:'audio'};
 for(const button of document.querySelectorAll('[data-asset-tab]')){const tab=button.dataset.assetTab;const count=state.assets.filter(a=>tab==='uploads'?a.group==='uploads':a.kind===kinds[tab]).length;button.textContent=tabs[tab]+' '+count;}
 const rows=state.assets.filter(a=>state.tab==='uploads'?a.group==='uploads':a.kind===kinds[state.tab]).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
 const pages=Math.max(1,Math.ceil(rows.length/assetsPerPage));
 assetPage=Math.min(assetPage,pages-1);
 $('assetPages').hidden=pages<=1;
 $('assetPageNumber').textContent=(assetPage+1)+' of '+pages;
 $('assetsPrevious').disabled=!assetPage;
 $('assetsNext').disabled=assetPage>=pages-1;
 const start=assetPage*assetsPerPage;
 for(const a of rows.slice(start,start+assetsPerPage)){const key=usesBindings()?assetField(a):null,on=usesBindings()?(state.assetBindings[key]||[]).includes(a.id):state.selected.has(a.id),b=document.createElement('button');b.type='button';b.className=on?'chosen':'';b.setAttribute('aria-pressed',String(on));if(!canAttach(a)){b.classList.add('asset-unavailable');b.title='Not supported by this model mode';b.disabled=true;}b.append(thumbnail(a,true));const check=document.createElement('span');check.className='asset-check';check.textContent=on?String(chosen().filter(x=>x.kind===a.kind).findIndex(x=>x.id===a.id)+1):'';b.append(check);const name=document.createElement('span');name.className='asset-name';name.textContent=a.name;b.append(name);b.onclick=()=>{if(on)removeAsset(a.id);else attachAsset(a);renderAssets();renderChips();renderMediaPanel();refreshQuote()};root.append(b);}
 const instructions={mask_image:'Add a black-and-white guide for the first image. White areas are edited and black areas are kept.',markup_image:'Add a transparent guide with annotations for the first image.'};
 $('assetHelp').textContent=instructions[state.assetTarget]||(isHF()?'Choose assets for '+(state.assetTarget==='references'?'references':state.assetTarget==='end_image_url'?'the end frame':state.assetTarget==='image_url'?'the start frame':'the source video')+'.':usesWaveSlots()&&state.assetTarget?'Choose '+mediaTitle(state.assetTarget).toLowerCase()+'.':'Select references supported by your chosen model.');
}
function thumbnail(a,inPicker=false){const media=document.createElement(a.kind==='video'?'video':a.kind==='image'?'img':'span');if(a.kind==='audio'||a.kind==='file'){media.textContent=a.kind==='audio'?'♫':'▤';media.className='asset-file-symbol';}else{const source=a.preview||a.url;if(inPicker&&a.kind==='video'&&assetVideoObserver){media.dataset.thumbnailSrc=source;assetVideoObserver.observe(media);}else media.src=source;media.setAttribute('aria-label',a.name||'Reference');if(a.kind==='image'){media.alt=a.name||'Reference';media.loading='lazy';media.decoding='async';}else{media.muted=true;media.preload='metadata'}}return media;}
function compactReferences(){return isHF()&&state.model?.type==='reference-to-video';}
function referenceLabel(a){
 const overlays=new Set([...(state.assetBindings.mask_image||[]),...(state.assetBindings.markup_image||[])]);
 return '@'+a.kind+' '+(chosen().filter(x=>x.kind===a.kind&&!overlays.has(x.id)).findIndex(x=>x.id===a.id)+1);
}
function referencePrompt(text,validate=false){
 if(!compactReferences())return text;
 const counts={image:0,video:0,audio:0};for(const a of chosen())if(a.kind in counts)counts[a.kind]++;
 return text.replace(/@(image|video|audio)\s*(\d+)\b/gi,(mention,kind,number)=>{kind=kind.toLowerCase();const n=Number(number);if(validate&&(n<1||n>counts[kind]))throw Error('Add the reference for @'+kind+' '+n+' or update that mention in your prompt.');return '@'+kind[0].toUpperCase()+kind.slice(1)+' '+n;});
}
function renderChips(){showReferenceStatus();const root=$('composerFiles');root.replaceChildren();if(isHF()&&!compactReferences())return;const overlays=new Map(['mask_image','markup_image'].flatMap(key=>boundAssets(key).map(a=>[a.id,mediaTitle(key)])));
 for(const a of chosen()){const el=document.createElement('div');el.className='composer-file';el.title=a.name;const b=document.createElement('button');b.type='button';b.textContent='×';b.setAttribute('aria-label','Remove '+a.name);b.onclick=()=>{removeAsset(a.id);renderAssets();renderChips();renderMediaPanel();refreshQuote()};const label=document.createElement('small');label.className='reference-order';label.textContent=overlays.get(a.id)||referenceLabel(a);el.append(thumbnail(a),label,b);root.append(el);}}
function renderMediaPanel(){let root=$('composerMedia');if(!root){root=document.createElement('section');root.id='composerMedia';root.setAttribute('aria-label','Model reference assets');$('createPromptSlot').after(root);}root.replaceChildren();root.hidden=!usesBindings()||compactReferences();root.classList.toggle('featured-media',usesWaveSlots());
 if(usesWaveSlots()){
  const fields=mediaFields().filter(key=>isVideo(state.model)||gpt26()||!advancedImageAsset(key));
  if(!isVideo(state.model)&&fields.length===1&&fields[0]==='images')fields.length=0;
  for(const button of $('modelSettings').querySelectorAll('[data-image-overlay]')){
   button.textContent=overlayLabel(button.dataset.imageOverlay);
  }
  root.hidden=!fields.length;root.classList.toggle('frame-mode',fields.length>1);
  $('assetOpen').hidden=!!fields.length;
  if(!fields.length&&!props().images&&state.model.type!=='text-to-image')$('assetOpen').hidden=true;
  for(const key of fields){
   const wrap=document.createElement('div');wrap.className='media-slot-wrap';
   const button=document.createElement('button');button.type='button';button.className='composer-media-slot';
   const assets=boundAssets(key),title=mediaTitle(key),required=(schema().required||[]).includes(key);
   const text=document.createElement('strong');text.textContent=title+(required?' *':'')+(assets.length?' · '+assets.length:'');
   button.append(text);button.onclick=()=>openAssets(key);wrap.append(button);root.append(wrap);
  }
  return;
 }if(compactReferences()){root.classList.remove('frame-mode');$('assetOpen').hidden=false;renderChips();return;}const fields=Object.keys(props()).filter(k=>isMedia(k,props()[k]));$('assetOpen').hidden=!state.autoMode&&isHF()&&!fields.length;if(!isHF()||!fields.length)return;
 const addSlot=(key,title,required)=>{const wrap=document.createElement('div');wrap.className='media-slot-wrap';const b=document.createElement('button');b.type='button';b.className='composer-media-slot';const a=boundAssets(key)[0];if(a)b.append(thumbnail(a));const icon=document.createElement('span');icon.className='media-slot-icon';icon.textContent=mediaKind(key)==='video'?'▣':'▧';const text=document.createElement('strong');text.textContent=title+(required?' *':'');b.append(icon,text);b.onclick=()=>openAssets(key);wrap.append(b);root.append(wrap);if(a){const rm=document.createElement('button');rm.type='button';rm.className='media-remove';rm.textContent='Remove '+title.toLowerCase();rm.onclick=()=>{removeAsset(a.id);renderMediaPanel();refreshQuote();};wrap.append(rm);}};
 if(props().image_url){root.classList.add('frame-mode');addSlot('image_url','Start frame',(schema().required||[]).includes('image_url'));addSlot('end_image_url','End frame',false);}else{root.classList.remove('frame-mode');if(props().video_url)addSlot('video_url',state.model.id.endsWith('video-edit')?'Video to edit':'Video to extend',true);
 if(props().image_urls){const zone=document.createElement('button');zone.type='button';zone.className='composer-reference-zone';const n=['image_urls','video_urls','audio_urls'].reduce((sum,k)=>sum+boundAssets(k).length,0);zone.innerHTML='<span class="reference-icons">♫ ▧ ▣</span><strong>'+(n?n+' references added':'Add elements or references')+'</strong><small>'+(state.model.id.startsWith('alibaba/happy-wan/')?'Up to 50 images and 10 audio clips':state.model.id.includes('2.5')?'Up to 30 references · up to 10 videos':'Up to 9 images, 3 videos and 3 audio clips')+'</small>';zone.onclick=()=>openAssets('references');root.append(zone);
 const strip=document.createElement('div');strip.className='reference-preview-strip';for(const a of chosen().filter(a=>['image_urls','video_urls','audio_urls'].some(key=>(state.assetBindings[key]||[]).includes(a.id)))){const item=document.createElement('div');item.className='composer-file';item.append(thumbnail(a));const label=document.createElement('small');label.className='reference-order';label.textContent='@'+a.kind+' '+(chosen().filter(x=>x.kind===a.kind).findIndex(x=>x.id===a.id)+1);item.append(label);const rm=document.createElement('button');rm.type='button';rm.textContent='×';rm.setAttribute('aria-label','Remove '+a.name);rm.onclick=()=>{removeAsset(a.id);renderMediaPanel();renderAssets();refreshQuote()};item.append(rm);strip.append(item);}root.append(strip);}}
}
function boundInputs(urls,validate){const out={...state.settings};const text=moviePrompt($('createPrompt').value.trim());if(props().enable_web_search)out.enable_web_search=false;if(props().prompt&&(text||(schema().required||[]).includes('prompt')))out.prompt=referencePrompt(text,validate);for(const [key,p] of Object.entries(props())){if(!isMedia(key,p))continue;const selected=boundAssets(key),value=a=>urls.find(u=>u.id===a.id)?.url||a.url||'https://example.com/reference';if(selected.length)out[key]=p.type==='array'?selected.map(value):value(selected[0]);if(validate&&(schema().required||[]).includes(key)&&!selected.length)throw Error('Add '+(usesWaveSlots()?mediaTitle(key).toLowerCase():key==='image_url'?'a start frame':'the source video')+' first.');}
 if(gpt26()){
  if(props().output_format)out.output_format=imageSettingValue('output_format');
  delete out.resolution;
  if(state.imageAutoAspect!==false||out.output_format==='gif')delete out.aspect_ratio;
  if(out.output_format!=='gif'){
   delete out.frame_count;
   delete out.frame_duration_ms;
  }
 }
 if(out.mask_image||out.markup_image)delete out.aspect_ratio;
 return out;
}
async function loadAccountUploads(sb,session){const folder=session.user.id+'/create-assets';let offset=0;while(true){const {data,error}=await sb.storage.from('avatars').list(folder,{limit:1000,offset,sortBy:{column:'created_at',order:'desc'}});if(error)throw error;const urls=new Set(state.assets.map(a=>a.url));for(const row of data||[]){if(!row.id)continue;const url=sb.storage.from('avatars').getPublicUrl(folder+'/'+row.name).data.publicUrl;if(urls.has(url))continue;urls.add(url);const mime=row.metadata?.mimetype||'',kind=/^(image|video|audio)\//.test(mime)?mime.split('/')[0]:/\.(png|jpe?g|webp|gif|avif)$/i.test(row.name)?'image':/\.(mp4|mov|webm)$/i.test(row.name)?'video':/\.(mp3|wav|m4a|ogg)$/i.test(row.name)?'audio':'file';state.assets.push({createdAt:Date.parse(row.created_at)||0,id:'upload-'+row.id,url,preview:kind==='file'?null:url,name:row.name.replace(/^[a-f0-9-]{36}-/i,''),kind,group:'uploads'});}if((data||[]).length<1000)break;offset+=1000;}renderAssets()}
let libraryLoad;
function loadLibraryOnDemand(){
 if(!libraryLoad){
  $('assetHelp').textContent='Loading saved assets…';
  libraryLoad=loadLibrary().then(loaded=>{if(!loaded)libraryLoad=null;},()=>{
   libraryLoad=null;
   const retry=document.createElement('button');
   retry.type='button';retry.textContent='Retry';
   retry.onclick=loadLibraryOnDemand;
   $('assetHelp').replaceChildren('Saved assets could not load. ',retry);
  });
 }
 return libraryLoad;
}
async function loadLibrary(){
 const sb=await Fuse.client(),session=await studioSession(sb);
 if(!session){$('assetHelp').textContent='Sign in to see assets saved to your account.';return false;}
 const results=await Promise.allSettled([loadAccountUploads(sb,session),loadGeneratedAssets(sb,session)]);
 if(results.some(result=>result.status==='rejected'))throw Error('Saved assets could not load.');
 renderAssets();return true;
}
async function loadGeneratedAssets(sb,session){
 const pageSize=100;
 const ids=new Set(state.assets.map(a=>a.id));
 for(let offset=0;;offset+=pageSize){
  const {data,error}=await sb.from('generations').select('id,output_url,type,prompt,model,created_at').eq('user_id',session.user.id).order('created_at',{ascending:false}).order('id').range(offset,offset+pageSize-1);
  if(error)throw error;
  for(const item of data||[]){
   const id='library-'+item.id;
   if(!/^https:\/\//.test(item.output_url||'')||ids.has(id))continue;
   ids.add(id);
   state.assets.push({id,createdAt:Date.parse(item.created_at)||0,url:item.output_url,preview:item.output_url,name:(item.prompt||item.model||'Saved asset').slice(0,60),kind:/video/.test(item.type)?'video':/audio|speech|voice/.test(item.type)?'audio':'image',group:/avatar|character|twin/.test(item.model||'')?'characters':'elements'});
  }
  renderAssets();
  if((data||[]).length<pageSize)return;
 }
}
let threads=[],threadKey='',polling=false,chats=[],activeChatId='',chatUser='',syncTimer,syncBusy=false,dirtyChats=new Set();
const allTurns=()=>chats.flatMap(c=>c.turns||[]);
const activeChat=()=>chats.find(c=>c.id===activeChatId);
const shortTitle=prompt=>String(prompt||'New creation').replace(/\s+/g,' ').trim().split(' ').slice(0,7).join(' ').slice(0,55);
function persistChats(){if(!threadKey)return;try{localStorage.setItem(threadKey,JSON.stringify({active:activeChatId,chats}));}catch{note('Your browser storage is full. Chats are still syncing to your account.')}}
function saveThreads(){if(!activeChat())return;for(const c of chats){if(c.turns.some(t=>t._dirty)){c.updated_at=new Date().toISOString();dirtyChats.add(c.id);c.turns.forEach(t=>delete t._dirty)}}const c=activeChat();c.turns=threads;if(!c.renamed&&threads.length)c.title=shortTitle(threads[0].prompt);c.updated_at=new Date().toISOString();dirtyChats.add(c.id);persistChats();renderChatMenu();clearTimeout(syncTimer);syncTimer=setTimeout(syncChats,300)}
async function syncChats(){if(syncBusy||!chatUser||!dirtyChats.size)return;syncBusy=true;let failed=false;try{const sb=await Fuse.client();for(const id of [...dirtyChats]){const c=chats.find(c=>c.id===id);if(!c)continue;const timestamp=c.updated_at;const {error}=await sb.from('create_chats').upsert({user_id:chatUser,id:c.id,title:c.title,renamed:!!c.renamed,turns:JSON.parse(JSON.stringify(c.turns)),created_at:c.created_at,updated_at:timestamp},{onConflict:'user_id,id'});if(error)throw error;if(c.updated_at===timestamp)dirtyChats.delete(id)}}catch(e){failed=true;note('Chat saved on this device. Account sync will retry.')}finally{syncBusy=false;if(dirtyChats.size){clearTimeout(syncTimer);syncTimer=setTimeout(syncChats,failed?15000:300)}}}
function closeChatMenu(){const m=$('accountMenu');if(m)m.hidden=true;if($('menuShade'))$('menuShade').hidden=true;$('menuToggle')?.setAttribute('aria-expanded','false')}
function restoreGenerationSettings(){
 $('movieControls').hidden=true;
 state.toolScope=null;for(const card of document.querySelectorAll('[data-create-tool]'))card.setAttribute('aria-pressed','false');
 const last=[...threads].reverse().find(t=>t.request_id||t.status==='completed');
 const model=last&&state.models.find(m=>m.id===last.model);
 if(!model){state.autoMode=true;resolveAutoModel();return;}
 const saved=last.generationSettings||{};
 state.settings={};for(const [k,p] of Object.entries(model.schema.properties||{})){const v=saved[k];if(k==='prompt'||isMedia(k,p)||v===undefined||(p.enum&&!p.enum.includes(v))||(p.minimum!==undefined&&v<p.minimum)||(p.maximum!==undefined&&v>p.maximum))continue;state.settings[k]=v;}
 state.batchSize=[1,2,3,4].includes(last.generationBatch)?last.generationBatch:1;
 state.imageAutoAspect=last.generationAutoAspect!==false;
 select(model,{keepSettings:true});
}
function openChat(id){if(state.busy)return note('Please wait while your generation is submitted.');const c=chats.find(c=>c.id===id);if(!c)return;activeChatId=id;threads=c.turns;$('createPrompt').value='';state.selected.clear();state.assetBindings={};restoreGenerationSettings();renderChips();renderMediaPanel();renderAssets();renderThreads();renderChatMenu();persistChats();closeChatMenu();note('');restoreStudio(threads.at(-1));refreshQuote()}
function newChat(focus=true){if(state.busy)return note('Please wait while your generation is submitted.');const empty=chats.find(c=>!c.turns.length);if(empty)return openChat(empty.id);const now=new Date().toISOString(),c={id:crypto.randomUUID(),title:'New chat',renamed:false,turns:[],created_at:now,updated_at:now};chats.unshift(c);openChat(c.id);if(focus)$('createPrompt').focus()}
function renameChat(c,row){row.replaceChildren();const form=document.createElement('form'),input=document.createElement('input'),save=document.createElement('button');form.className='chat-rename-form';input.value=c.title;input.maxLength=80;input.setAttribute('aria-label','Chat name');save.type='submit';save.textContent='Save';form.append(input,save);form.onsubmit=e=>{e.preventDefault();const title=input.value.trim();if(!title)return; c.title=title;c.renamed=true;c.updated_at=new Date().toISOString();dirtyChats.add(c.id);persistChats();renderChatMenu();syncChats()};input.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();renderChatMenu()}};row.append(form);input.focus();input.select()}
function renderChatMenu(){const menu=$('accountMenu');if(!menu)return;const nav=menu.querySelector('nav');if(!nav)return;nav.setAttribute('aria-label','Create chats');nav.replaceChildren();const start=document.createElement('button');start.type='button';start.className='chat-new';start.textContent='+ New chat';start.onclick=()=>newChat();nav.append(start);const list=document.createElement('div');list.className='chat-history';for(const c of [...chats].sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at))){const row=document.createElement('div');row.className='chat-menu-row';const open=document.createElement('button');open.type='button';open.className='chat-open';open.textContent=c.title;open.title=c.title;open.setAttribute('aria-current',c.id===activeChatId?'true':'false');open.onclick=()=>openChat(c.id);const rename=document.createElement('button');rename.type='button';rename.className='chat-rename';rename.textContent='✎';rename.setAttribute('aria-label','Rename '+c.title);rename.onclick=()=>renameChat(c,row);row.append(open,rename);list.append(row)}nav.append(list);menu.setAttribute('aria-label','Your Create chats');$('menuToggle')?.setAttribute('aria-label','Open chats')}
function promptCard(text,copyOnly=false){
 text=String(text??'');
 const box=document.createElement('section');
 box.className='sent-prompt';
 const body=document.createElement('div');
 body.className='sent-prompt-body';
 body.tabIndex=0;
 body.setAttribute('role','region');
 body.setAttribute('aria-label','Sent prompt');
 body.textContent=text;

 const footer=document.createElement('div');
 footer.className='sent-prompt-actions';
 const copy=document.createElement('button');
 copy.type='button';
 copy.className='generation-download';
 copy.textContent='Copy prompt';
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(text);copy.textContent='Copied';}
  catch{note('Could not copy the prompt.');}
 };
 footer.append(copy);
 if(!copyOnly){
  const repeat=document.createElement('button');
  repeat.type='button';
  repeat.className='generation-download';
  repeat.textContent='Repeat';
  repeat.onclick=()=>{
   if(state.busy)return note('Wait for the current submission to finish before repeating.');
   const field=$('createPrompt');
   field.value=text;
   field.dispatchEvent(new Event('input',{bubbles:true}));
   field.scrollTop=0;
   $('createPromptSlot').scrollIntoView({block:'start'});
  };
  footer.append(repeat);
 }
 box.append(body,footer);
 return box;
}
function influencerSummaryCard(turn){
 const box=document.createElement('div');box.className='influencer-turn-summary';
 const heading=document.createElement('strong');heading.textContent='Create Influencer · 3:4 character sheet';box.append(heading);
 const selections=Array.isArray(turn.selections)?turn.selections.filter(item=>item&&typeof item.label==='string'&&typeof item.value==='string'&&item.value):[];
 if(selections.length){
  const preview=document.createElement('p');preview.className='influencer-turn-preview';preview.textContent=selections.slice(0,4).map(item=>item.label+': '+item.value).join(' · ')+(selections.length>4?' · +'+(selections.length-4)+' more':'');box.append(preview);
  if(selections.length>4){const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='View all '+selections.length+' settings';const list=document.createElement('ul');for(const item of selections){const row=document.createElement('li');row.textContent=item.label+': '+item.value;list.append(row)}details.append(summary,list);box.append(details)}
 }
 if(turn.customPrompt){const custom=document.createElement('p');custom.className='influencer-turn-custom';const label=document.createElement('strong');label.textContent='Your prompt: ';custom.append(label,document.createTextNode(String(turn.customPrompt)));box.append(custom)}
 return box;
}
const renderedTurns=new WeakMap();
function renderThreads(){const root=$('generationChat');
 const ids=new Set(threads.map(t=>'turn-'+t.id));
 for(const child of [...root.children])if(!ids.has(child.id))child.remove();
 let cursor=root.firstElementChild;
 document.body.classList.toggle('has-generations',threads.length>0);for(const t of threads){
 const previous=document.getElementById('turn-'+t.id);
 const cached=renderedTurns.get(t);
 if(cached?.article===previous&&cached.status===t.status&&cached.url===t.url&&cached.error===t.error&&cached.assets===t.assets&&cached.requestId===t.request_id){
  if(previous!==cursor)root.insertBefore(previous,cursor);
  cursor=previous.nextElementSibling;
  continue;
 }
 const article=document.createElement('article');article.className='generation-turn';article.id='turn-'+t.id;const user=document.createElement('div');user.className='generation-prompt';const refs=document.createElement('div');refs.className='generation-refs';for(const a of t.assets||[])refs.append(thumbnail(a));if(t.product==='influencer-sheet')user.append(refs,influencerSummaryCard(t));else user.append(refs,promptCard(t.prompt,t.modelLabel==='Scene Remix'));article.append(user);const result=document.createElement('div');result.className='generation-result';const title=document.createElement('small');title.textContent=t.modelLabel;result.append(title);
 if(t.status==='completed'&&/^https:\/\//.test(t.url||''))renderCompleted(result,t);
 else if(t.status==='failed'){const error=document.createElement('p');error.className='generation-error';error.textContent=t.modelLabel==='Scene Remix'&&/^Seedance generation did not complete\.\s*Your Fuse credits have been returned\.$/i.test(String(t.error||'').trim())?'Your Fuse credits have been returned. Your video might be against the guidelines, try removing the video sound and try again.':creationMessage(t.error||'Generation failed. Please try again.');result.append(error)}
 else{const progress=document.createElement('div');progress.className='generation-progress';progress.innerHTML='<div class="generation-spinner" aria-hidden="true"></div><strong data-progress>'+estimatedProgress(t)+'%</strong><span data-stage>'+esc(t.status==='preparing'?'Preparing references…':'Generating · estimated progress')+'</span><progress max="100" value="'+estimatedProgress(t)+'" aria-label="Estimated generation progress"></progress>';result.append(progress)}article.append(result);
 if(previous===cursor&&previous)previous.replaceWith(article);
 else{previous?.remove();root.insertBefore(article,cursor);}
 cursor=article.nextElementSibling;
 renderedTurns.set(t,{article,status:t.status,url:t.url,error:t.error,assets:t.assets,requestId:t.request_id});
 }}
function renderCompleted(root,turn){
 const outputs=turn.urls?.length?turn.urls:[turn.url];
 for(const [index,url] of outputs.entries()){
  const media=document.createElement(turn.kind==='video'?'video':'img');media.src=url;media.className='generation-output';
  if(turn.kind==='video'){media.controls=true;media.playsInline=true;media.preload='none';const aspect=/^([1-9][0-9]?):([1-9][0-9]?)$/.exec(turn.generationSettings?.aspect_ratio||'');if(aspect)media.style.aspectRatio=aspect[1]+' / '+aspect[2];}
  else{media.alt=outputs.length>1?'Layer '+(index+1):turn.prompt;media.loading='lazy';media.decoding='async';}
  const block=document.createElement('div');block.className='generation-file';block.append(media);
  const footer=document.createElement('div');footer.className='generation-footer';
  const done=document.createElement('span');done.textContent=outputs.length>1?'Layer '+(index+1)+' of '+outputs.length:'100% · Ready';
  const button=document.createElement('button');button.type='button';button.className='generation-download';button.textContent='↓ Download';
  button.onclick=()=>downloadResult(turn,button,url,index);footer.append(done,button);block.append(footer);root.append(block);
  if(turn.product==='design-studio')void window.decorateDesignChatResult?.({turn,block,media,button,url,index});
 }
}
function estimatedProgress(t){if(t.status==='completed')return 100;if(t.status==='preparing')return 1;return Math.min(95,Math.max(2,Math.floor(2+93*(1-Math.exp(-(Date.now()-t.started_at)/120000)))))}
async function headers(){
 let timer;
 try{
  const session=await Promise.race([
   Fuse.session(),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Could not verify your session in time. Please try again.')),12000);})
  ]);
  if(!session?.access_token)throw Error('Please sign in again.');
  return {Authorization:'Bearer '+session.access_token};
 }finally{clearTimeout(timer);}
}
function removePending(id){try{localStorage.setItem('fuse_pending_jobs',JSON.stringify(JSON.parse(localStorage.getItem('fuse_pending_jobs')||'[]').filter(j=>j.request_id!==id)))}catch{}}
async function pollThreads(){if(polling||document.hidden)return;const pending=allTurns().filter(t=>t.status==='processing'&&t.request_id);if(!pending.length)return;polling=true;try{const auth=await headers();for(const t of pending){try{const r=await fetch('/api/job-status?id='+encodeURIComponent(t.request_id),{headers:auth,cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Could not check generation');if(data.message){const stage=$('turn-'+t.id)?.querySelector('[data-stage]');if(stage)stage.textContent=creationMessage(data.message);}if(data.status==='completed'&&/^https:\/\//.test(data.url||'')){t.status='completed';t.url=data.url;if(Array.isArray(data.urls))t.urls=data.urls.filter(url=>typeof url==='string'&&/^https:\/\//.test(url));t._dirty=true;removePending(t.request_id);saveThreads();renderThreads()}else if(data.status==='failed'){t.status='failed';t.error=data.error||'Generation failed.';t._dirty=true;removePending(t.request_id);saveThreads();renderThreads()}}catch(e){const stage=$('turn-'+t.id)?.querySelector('[data-stage]');if(stage)stage.textContent='Reconnecting… Your generation is saved.'}}}catch(e){note(e.message)}finally{polling=false}}
async function downloadResult(t,button,url=t.url,index=0){if(!window.FuseDownload)return note('Please refresh to load downloads.');const recover=['image','video'].includes(t.kind)&&t.request_id?async()=>(await Fuse.api('creation-download',{id:t.request_id,output_index:index})).url:undefined;
 await FuseDownload.download({url,title:t.product==='influencer-sheet'?'character-sheet':t.urls?.length>1?'layer-'+(index+1):t.prompt,kind:t.kind,button,recover,preferRecovery:t.product==='influencer-sheet',forceDownload:t.generationSettings?.output_format==='svg',onStatus:message=>note(message)});}
const referenceUploads=new WeakMap();
const uploadLanes=[Promise.resolve(),Promise.resolve(),Promise.resolve()];
let nextUploadLane=0;
function pendingReferences(){return chosen().filter(asset=>asset.file&&!asset.url);}
function showReferenceStatus(){
 const selected=chosen();
 const pending=selected.filter(asset=>referenceUploads.has(asset)).length;
 const failed=selected.some(asset=>asset.uploadError&&!asset.url);
 const status=$('composerUploadStatus');
 if(!status)return;
 status.textContent=pending?'Uploading '+pending+(pending===1?' reference…':' references…')+
  (state.busy&&Number.isFinite(state.quote)?' Your creation will submit when they’re ready.':''):
  failed?'Some references could not upload. Tap Generate to retry.':
  !state.historyReady&&state.quote?'Loading your saved chats…':state.quoteHint||'';
}
function uploadCreateAsset(asset,session){
 if(asset.url)return Promise.resolve(asset.url);
 const existing=referenceUploads.get(asset);
 if(existing)return existing;
 const lane=nextUploadLane++%uploadLanes.length;
 asset.uploadError=false;
 const task=uploadLanes[lane].then(async()=>{
  try{asset.url=await window.uploadFuseCreateReference(asset.file,session);return asset.url;}
  catch(error){asset.uploadError=true;throw error;}
  finally{
   referenceUploads.delete(asset);
   showReferenceStatus();
   if(!state.busy&&!pendingReferences().length&&!Number.isFinite(state.quote))refreshQuote();
  }
 });
 referenceUploads.set(asset,task);
 uploadLanes[lane]=task.catch(()=>{});
 showReferenceStatus();
 return task;
}
async function uploadCreateAssets(assets,session){
 const results=await Promise.allSettled(assets.map(asset=>uploadCreateAsset(asset,session)));
 const failed=results.find(result=>result.status==='rejected');
 if(failed)throw failed.reason;
}

async function generate(){
 if(state.busy||!state.historyReady||!state.model)return;
 if(!$('createPrompt').value.trim()&&needsPrompt())return note('Describe what you want to create first.');
 if(Number.isFinite(state.balance)&&Number.isFinite(state.quote)&&state.balance<state.quote){state.creditDismissed=null;renderCreditNotice();return;}
 const accepted=state.unitQuote;
 state.busy=true;
 state.quoteHint='';
 $('createSend').disabled=true;
 document.querySelector('.create-composer').inert=true;
 showReferenceStatus();
 note('Checking your session…');
 let batch=[];
 let submissionFailed=false;
 let feedback='';
 let preserveQuote=false;
 try{
  let session=await studioSession();
  if(!session){
   if(!await FuseExplore.requireAccount({reason:'Sign in to generate with your own credit balance and save the result to your Library.',draft:'composer'}))return;
   session=await studioSession();
   if(!session)throw Error('Please sign in to generate.');
  }
  const pending=pendingReferences();
  if(pending.length){
   note('');
   await uploadCreateAssets(pending,session);
   renderAssets();
  }
 const request=inputs([],true);
 if((schema().required||[]).includes('prompt')&&!request.prompt)throw Error('Describe what you want to create first.');
 const limit=props().prompt?.maxLength??30000;
 if(request.prompt&&[...request.prompt].length>limit)throw Error('This creation supports up to '+limit.toLocaleString()+' prompt characters. Your full draft is still here.');
 const assets=chosen(),model=state.model,count=isVideo(model)?1:state.batchSize;
 const sent=Object.entries(request).filter(([key])=>props()[key]&&isMedia(key,props()[key])).flatMap(([,value])=>Array.isArray(value)?value:[value]);
 if(sent.length!==assets.length||assets.some(asset=>!asset.url||!sent.includes(asset.url)))throw Error('A selected reference is missing from the request. Nothing was sent. Check the model and attachments.');
 if(!Number.isSafeInteger(accepted)){
  note('Calculating credits…');
  const credits=await requestQuote(model.id,request,session);
  clearTimeout(quoteTimer);
  state.quoteVersion++;
  applyQuote(credits);
  preserveQuote=true;
  feedback='Tap Generate to use '+state.quote+' credits.';
  return;
 }
 const makeTurn=()=>({studioTool:currentStudio,id:crypto.randomUUID(),prompt:request.prompt||label(model),modelLabel:label(model),model:model.id,kind:isVideo(model)?'video':'image',assets:assets.map(a=>({name:a.name,kind:a.kind,preview:a.preview||a.url})),status:'preparing',started_at:Date.now()});
 if(!activeChat()){const now=new Date().toISOString(),c={id:crypto.randomUUID(),title:shortTitle(request.prompt),renamed:false,turns:threads,created_at:now,updated_at:now};chats.unshift(c);activeChatId=c.id;}
 batch=Array.from({length:count},makeTurn);threads.push(...batch);saveThreads();renderThreads();note('');
 $('turn-'+batch[0].id)?.querySelector('.generation-result')?.scrollIntoView({block:'center'});
  for(const t of batch){const stage=$('turn-'+t.id)?.querySelector('[data-stage]');if(stage)stage.textContent='Sending your generation…';}
  for(let i=0;i<batch.length;i++){const turn=batch[i];turn.assets=assets.map(a=>({name:a.name,kind:a.kind,url:a.url}));try{
   const response=await fetch('/api/wavespeed-run',{
    method:'POST',credentials:'omit',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({model:model.id,inputs:request,accepted_credits:accepted,client_request_id:turn.id}),
    signal:AbortSignal.timeout(75000)
   }).catch(()=>{throw Error('Submission could not be confirmed. Check your Library before retrying.');});
   const data=await response.json().catch(()=>null);
   if(!response.ok||!data?.request_id)throw Error(data?.error||'Submission could not be confirmed. Check your Library before retrying.');
   turn.generationSettings=Object.fromEntries(Object.entries(request).filter(([k])=>k!=='prompt'&&!isMedia(k,props()[k]||{})));turn.generationBatch=count;turn.generationAutoAspect=state.imageAutoAspect;turn.request_id=data.request_id;turn.status='processing';turn.started_at=Date.now();
   try{const jobs=JSON.parse(localStorage.getItem('fuse_pending_jobs')||'[]');jobs.push({request_id:data.request_id,endpoint:'job-status',mediaType:turn.kind,label:turn.prompt.slice(0,60),model:model.id,started_at:turn.started_at});localStorage.setItem('fuse_pending_jobs',JSON.stringify(jobs))}catch{}
  }catch(e){turn.status='failed';turn.error=e.message;submissionFailed=true;for(const next of batch.slice(i+1)){next.status='failed';next.error='Not submitted because the earlier image could not start.';}feedback=e.message;break;}saveThreads();renderThreads();}
  saveThreads();if(submissionFailed){pollThreads();return;}$('createPrompt').value='';state.selected.clear();state.assetBindings={};renderChips();renderMediaPanel();renderAssets();renderThreads();pollThreads();
 }catch(e){
  if(batch.length){for(const t of batch)if(t.status==='preparing'){t.status='failed';t.error=e.message;}saveThreads();renderThreads();}
  feedback=e.message;
 }
 finally{
  state.busy=false;
  document.querySelector('.create-composer').inert=false;
  showReferenceStatus();
  refreshBalance();
  if(preserveQuote)renderCreditNotice();else refreshQuote();
  note(feedback);
 }
}

async function restoreThreads(){try{const session=await studioSession();if(!session?.user?.id)return;chatUser=session.user.id;threadKey='fuse_create_chats_'+chatUser;const stored=JSON.parse(localStorage.getItem(threadKey)||'null');if(stored&&Array.isArray(stored.chats)){chats=stored.chats;activeChatId=stored.active}const legacy=JSON.parse(localStorage.getItem('fuse_create_chat_'+chatUser)||'[]');if(!chats.length&&Array.isArray(legacy)&&legacy.length){const now=new Date().toISOString();chats=[{legacyImported:true,id:crypto.randomUUID(),title:shortTitle(legacy[0].prompt),renamed:false,turns:legacy,created_at:now,updated_at:now}];dirtyChats.add(chats[0].id)}
 try{const sb=await Fuse.client();const {data,error}=await withDeadline(sb.from('create_chats').select('id,title,renamed,turns,created_at,updated_at').eq('user_id',chatUser).order('updated_at',{ascending:false}).limit(100),8000,'Could not load saved chats.');if(error)throw error;for(const remote of data||[]){const imported=chats.find(c=>c.legacyImported&&c.turns.some(t=>t.request_id&&(remote.turns||[]).some(r=>r.request_id===t.request_id)));if(imported){dirtyChats.delete(imported.id);if(activeChatId===imported.id)activeChatId=remote.id;imported.id=remote.id;delete imported.legacyImported;imported.updated_at=new Date().toISOString();dirtyChats.add(imported.id);}const i=chats.findIndex(c=>c.id===remote.id);if(i<0)chats.push(remote);else if(Date.parse(remote.updated_at)>Date.parse(chats[i].updated_at))chats[i]=remote;else if(Date.parse(remote.updated_at)<Date.parse(chats[i].updated_at))dirtyChats.add(remote.id)}for(const c of chats)if(!(data||[]).some(r=>r.id===c.id))dirtyChats.add(c.id)}catch{note('Showing chats saved on this device. Account sync will retry.')}
 for(const t of allTurns())if(t.status==='preparing'){t.status='failed';t.error='Submission was interrupted. Check Library before submitting again.'}if(!currentStudio&&!$('createPrompt').value&&!state.selected.size)newChat(false);else{activeChatId='';renderChatMenu();}syncChats();pollThreads()}catch{threads=[];renderChatMenu()}finally{state.historyReady=true;renderCreditNotice();showReferenceStatus()}}
async function startInfluencerChat({request,credits,referenceUrls=[],mode='scratch',selections=[],customPrompt=''}) {
 if(state.busy)return note('Wait for the current generation to finish.');
 if(!state.historyReady)return note('Chats are still loading. Try again in a moment.');
 if(!activeChat()?.turns.some(t=>t.product==='influencer-sheet')){
  const now=new Date().toISOString(),c={id:crypto.randomUUID(),title:'Create Influencer',renamed:true,turns:[],created_at:now,updated_at:now};
  chats.unshift(c);openChat(c.id);
 }
 const turn={id:crypto.randomUUID(),product:'influencer-sheet',influencerMode:mode,selections,customPrompt,prompt:request.prompt,modelLabel:'Create Influencer',model:request.model,kind:'image',assets:referenceUrls.map((url,i)=>({name:i===0?'Face or style reference':'Selected settings',kind:'image',url})),status:'preparing',started_at:Date.now()};
 threads.push(turn);saveThreads();renderThreads();
 showStudio('Influencer');
 document.querySelector('#turn-'+turn.id)?.scrollIntoView({behavior:'smooth',block:'start'});
 try{
  const job=await Fuse.api('generate',{...request,accepted_credits:credits,reference_image_urls:referenceUrls,client_request_id:turn.id});
  if(!job.request_id)throw Error('No job reference returned. Check your Library before trying again.');
  turn.request_id=job.request_id;turn.status='processing';turn.started_at=Date.now();turn._dirty=true;
  try{const jobs=JSON.parse(localStorage.getItem('fuse_pending_jobs')||'[]');jobs.push({request_id:job.request_id,endpoint:'job-status',mediaType:'image',label:'Create Influencer',model:request.model,started_at:turn.started_at});localStorage.setItem('fuse_pending_jobs',JSON.stringify(jobs))}catch{}
  saveThreads();renderThreads();pollThreads();
 }catch(error){turn.status='failed';turn.error=error.message||'Could not start generation.';turn._dirty=true;saveThreads();renderThreads();if(/not enough credits/i.test(turn.error))window.dispatchEvent(new Event('fuse-influencer-credits-low'));else note(turn.error)}
 finally{refreshBalance()}
}
window.startFuseDesignChat=async function({request,credits,batch,assets,format,extendLoop,prompt,designWorkflow}){
 if(state.busy||!state.historyReady)throw Error('Chat is not ready yet. Please try again.');
 if(!activeChat()?.turns.some(turn=>turn.product==='design-studio')){
  const now=new Date().toISOString();
  const chat={id:crypto.randomUUID(),title:'Design Studio',renamed:true,turns:[],created_at:now,updated_at:now};
  chats.unshift(chat);openChat(chat.id);
 }
 state.busy=true;
 showStudio('Flyer');
 const {prompt:renderPrompt,images,...generationSettings}=request.inputs;
 const turns=Array.from({length:batch},()=>({
  id:crypto.randomUUID(),product:'design-studio',designWorkflow,prompt,modelLabel:'Design Studio',model:request.model,
  kind:'image',assets,designFormat:format,designExtendLoop:extendLoop,generationSettings,
  generationBatch:batch,status:'preparing',started_at:Date.now()
 }));
 threads.push(...turns);saveThreads();renderThreads();
 $('turn-'+turns[0].id)?.scrollIntoView({block:'start'});
 try{
  for(const [index,turn] of turns.entries()){
   try{
    const stage=$('turn-'+turn.id)?.querySelector('[data-stage]');
    if(stage)stage.textContent='Submitting your generation…';
    const job=await Fuse.api('wavespeed-run',{...request,accepted_credits:credits,client_request_id:turn.id});
    if(!job.request_id)throw Error('Submission could not be confirmed. Check your Library before retrying.');
    turn.request_id=job.request_id;turn.status='processing';turn.started_at=Date.now();
    try{
     const pending=JSON.parse(localStorage.getItem('fuse_pending_jobs')||'[]');
     pending.push({request_id:job.request_id,endpoint:'job-status',mediaType:'image',label:'Design Studio',model:request.model,started_at:turn.started_at});
     localStorage.setItem('fuse_pending_jobs',JSON.stringify(pending));
    }catch{}
   }catch(error){
    turn.status='failed';turn.error=error.message||'Could not start your generation.';
    for(const next of turns.slice(index+1)){
     next.status='failed';next.error='This result was not submitted because an earlier submission failed.';
    }
    break;
   }finally{saveThreads();renderThreads();void pollThreads();}
  }
 }finally{state.busy=false;refreshBalance();}
};

window.startFuseRemixChat=async function(request,credits,assets){
 if(state.busy||!state.historyReady)throw Error('Chat is not ready yet. Please try again.');
 if(!activeChat()?.turns.some(t=>t.modelLabel==='Scene Remix')){const now=new Date().toISOString(),c={id:crypto.randomUUID(),title:'Scene Remix',renamed:true,turns:[],created_at:now,updated_at:now};
 chats.unshift(c);openChat(c.id);}
 const turn={id:crypto.randomUUID(),prompt:request.inputs.prompt,modelLabel:'Scene Remix',model:request.model,kind:'video',assets,status:'preparing',started_at:Date.now()};
 threads.push(turn);saveThreads();renderThreads();
 showStudio('Remix');
 $('turn-'+turn.id)?.scrollIntoView({block:'start'});
 try{const job=request.model==='remix-max'
  ? await window.submitFuseRemixMax(request.inputs,credits,turn.id)
  : await Fuse.api('remix-generate',{...request,accepted_credits:credits,client_request_id:turn.id});if(!job.request_id)throw Error('No job reference returned. Check your Library before trying again.');turn.request_id=job.request_id;turn.status='processing';try{const jobs=JSON.parse(localStorage.getItem('fuse_pending_jobs')||'[]');jobs.push({request_id:job.request_id,endpoint:'job-status',mediaType:'video',label:'Scene Remix',model:request.model,started_at:turn.started_at});localStorage.setItem('fuse_pending_jobs',JSON.stringify(jobs))}catch{}}
 catch(error){turn.status='failed';turn.error=error.message||'Could not start Scene Remix.';}
 finally{turn._dirty=true;saveThreads();renderThreads();pollThreads();refreshBalance();}
};
window.addEventListener('fuse-influencer-generate',event=>{startInfluencerChat(event.detail)});

setInterval(()=>{for(const t of threads.filter(t=>t.status==='processing')){const el=$('turn-'+t.id);const value=estimatedProgress(t);if(el?.querySelector('[data-progress]'))el.querySelector('[data-progress]').textContent=value+'%';if(el?.querySelector('progress'))el.querySelector('progress').value=value}},1000);
setInterval(()=>{if(!document.hidden)refreshBalance()},60000+Math.floor(Math.random()*15000));window.addEventListener('focus',refreshBalance);refreshBalance();setInterval(pollThreads,10000+Math.floor(Math.random()*5000));document.addEventListener('visibilitychange',()=>{if(!document.hidden){pollThreads();syncChats();refreshBalance()}});
$('choiceClose').onclick=()=>$('settingChoices').close();$('settingChoices').addEventListener('click',e=>{if(e.target===$('settingChoices'))$('settingChoices').close()});
document.querySelectorAll('[data-close-sheet]').forEach(b=>b.onclick=()=>b.closest('dialog').close());document.querySelectorAll('.create-sheet').forEach(d=>d.addEventListener('click',e=>{if(e.target===d)d.close()}));
let fullCatalogue;
function loadFullCatalogue(){
 if(!fullCatalogue)fullCatalogue=fetch('/api/wavespeed-catalogue?v=happy-reference-price-v2').then(async response=>{
  const data=await response.json();
  if(!response.ok||!Array.isArray(data.models))throw Error('More creation options could not load.');
  const existing=new Set(state.models.map(model=>model.id));
  state.models.push(...data.models.filter(model=>!existing.has(model.id)));
 }).catch(error=>{fullCatalogue=null;throw error;});
 return fullCatalogue;
}
$('modelOpen').onclick=()=>{
 state.category=null;$('modelSearch').value='';renderModels();$('modelSheet').showModal();
 loadFullCatalogue().then(()=>{if($('modelSheet').open)renderModels();},()=>note('More creation options could not load. Reopen the picker to retry.'));
};$('modelSearch').oninput=()=>{state.expanded=false;renderModels()};$('settingsOpen').onclick=()=>{renderSettings();$('settingsSheet').showModal()};$('settingsDone').onclick=()=>$('settingsSheet').close();$('assetOpen').onclick=()=>{if(isHF()){const key=props().image_url?'image_url':props().video_url?'video_url':'references';openAssets(key);}else openAssets(null);};$('assetsDone').onclick=()=>$('assetSheet').close();document.querySelectorAll('[data-asset-tab]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.assetTab;setAssetPage(0)});
function setAssetPage(page){
 assetPage=page;
 renderAssets();
 $('assetSheet').scrollTop=0;
}
$('assetsPrevious').onclick=()=>setAssetPage(assetPage-1);
$('assetsNext').onclick=()=>setAssetPage(assetPage+1);
$('assetSheet').addEventListener('close',()=>{
 if($('assetSheet').open)return;
 assetVideoObserver?.disconnect();
 $('assetList').replaceChildren();
});
$('galleryInput').onchange=$('assetInput').onchange=async event=>{
 const files=[...event.target.files];
 event.target.value='';
 const assets=[];
 let tooLarge=false;
 for(const file of files){
  if(file.size>100*1024*1024){tooLarge=true;continue;}
  const kind=/^(image|video|audio)\//.test(file.type)?file.type.split('/')[0]:'file';
  const asset={id:crypto.randomUUID(),name:file.name,file,preview:kind==='file'?null:URL.createObjectURL(file),kind,group:'uploads',createdAt:Date.now()};
  state.assets.unshift(asset);
  if(canAttach(asset))attachAsset(asset);
  assets.push(asset);
 }
 if(!assets.length){if(tooLarge)note('Choose files under 100 MB.');return;}
 state.tab='uploads';
 setAssetPage(0);
 renderChips();
 renderMediaPanel();
 state.uploading++;
 refreshQuote();
 try{
  const session=await studioSession();
  if(session)await uploadCreateAssets(assets,session);
 }catch(error){if(!state.busy)note(error.message);}
 finally{
  state.uploading--;
  renderAssets();
  showReferenceStatus();
  if(!state.busy)refreshQuote();
 }
 if(tooLarge&&!state.busy)note('Files over 100 MB were skipped.');
};
$('createSend').onclick=generate;
$('createPrompt').addEventListener('input',()=>{
 const duration=Number(state.settings.duration??props().duration?.default);
 const fixedPrice=durationQuote(duration);
 if(!state.autoMode&&Number.isSafeInteger(fixedPrice)&&state.unitQuote===fixedPrice&&Number.isFinite(state.quote))return;
 refreshQuote();
});
(async()=>{try{const response=await fetch('/api/wavespeed-catalogue?v=happy-reference-price-v2&view=starter');const data=await response.json();if(!response.ok)throw Error(data.error);state.models=data.models;state.models.sort((a,b)=>{const rank=m=>m.provider==='higgsfield'?(m.id==='bytedance/seedance-2.5/text-to-video'?-2:-1):m.id==='bytedance/seedance-2.0-mini/image-to-video-turbo'?0:m.id==='bytedance/seedance-2.0-mini/text-to-video-turbo'?1:m.id==='google/nano-banana-2.1/text-to-image'?2:10;return rank(a)-rank(b)});state.autoMode=true;resolveAutoModel();renderSettings();renderMediaPanel();refreshQuote();if(state.pendingTool){const tool=state.pendingTool;state.pendingTool=null;activateTool(tool);}await restoreThreads();const linkedId=new URLSearchParams(location.search).get('model');if(linkedId){if(!state.models.some(m=>m.id===linkedId))await loadFullCatalogue().catch(()=>{});const linked=state.models.find(m=>m.id===linkedId);if(linked){state.toolScope=isVideo(linked)?'Video':'Image';select(linked,{openSettings:true});}}await FuseExplore.registerDraft('composer',{
 capture:()=>({prompt:$('createPrompt').value,model:state.model?.id,settings:state.settings,autoMode:state.autoMode,toolScope:state.toolScope,batchSize:state.batchSize,assets:state.assets.filter(a=>state.selected.has(a.id)).map(a=>({id:a.id,name:a.name,kind:a.kind,group:a.group,createdAt:a.createdAt,url:a.url,file:a.file})),selected:[...state.selected],assetBindings:state.assetBindings}),
 restore:async saved=>{if(saved.model&&!state.models.some(model=>model.id===saved.model))await loadFullCatalogue().catch(()=>{});state.toolScope=['Image','Video'].includes(saved.toolScope)?saved.toolScope:null;const model=state.models.find(m=>m.id===saved.model);if(model)select(model);$('createPrompt').value=saved.prompt||'';state.settings={...state.settings,...saved.settings};state.autoMode=saved.autoMode!==false;state.batchSize=saved.batchSize||1;state.assets=(saved.assets||[]).filter(a=>a.url||a.file).map(a=>({...a,preview:a.file?URL.createObjectURL(a.file):a.url}));state.selected=new Set(saved.selected||[]);state.assetBindings=saved.assetBindings||{};renderSettings();renderAssets();renderChips();renderMediaPanel();refreshQuote();note('Your draft is restored. Review the credit quote and tap Generate when ready.');}
});if(threads.length){requestAnimationFrame(()=>requestAnimationFrame(()=>{const field=$('createPrompt');if(document.activeElement!==field&&!window.scrollY){if(field.value)$('createPromptSlot').scrollIntoView({block:'start'});else document.querySelector('.create-composer')?.scrollIntoView({block:'end'});}}));}}catch(e){note(e.message)}})();
})();
