'use strict';

const {credits}=require('./_credit-policy');

// WaveSpeed model documentation, regular USD rates verified 2026-12-11.
// https://wavespeed.ai/docs/docs-api/google/nano-banana-3/edit
// https://wavespeed.ai/docs/docs-api/openai/gpt-image-2.6-sunburst/text-to-image
const NANO_21={'1k':.04,'2k':.06,'4k':.135};
const NANO_3={'1k':.05,'2k':.07,'4k':.14,'8k':.40};
const UPSCALE={'2k':.06,'4k':.14,'8k':.40};
const GPT={low:[.03,.06,.10],medium:[.05,.10,.18],high:[.06,.12,.21],xhigh:[.11,.21,.38],max:[.25,.47,.85]};

const searchFee=input=>(input.enable_image_search===true ? .014 : 0)+(input.enable_web_search===true ? .014 : 0);
const count=input=>Array.isArray(input.images)?input.images.length:Number(input.images??0);
const nano=(sizes,perImage=0)=>({
 fields:['resolution','enable_image_search',...(perImage?['images']:[])],
 usd:input=>sizes[input.resolution]+searchFee(input)+perImage*count(input)
});
const gpt=edit=>({
 fields:['quality','resolution',edit?'images':'output_format'],
 usd:input=>GPT[input.quality]?.[['1k','2k','4k'].indexOf(input.resolution)]
  +(edit ? .015*count(input) : input.output_format==='svg' ? .02 : 0)
});
const rules=new Map([
 ['google/nano-banana-2.1/text-to-image',nano(NANO_21)],
 ['google/nano-banana-2.1/edit',nano(NANO_21,.002)],
 ['google/nano-banana-3/text-to-image',nano(NANO_3)],
 ['google/nano-banana-3/edit',nano(NANO_3,.005)],
 ['google/nano-banana-3/upscale',{fields:['resolution'],usd:input=>UPSCALE[input.resolution]}],
 ['google/nano-banana-3/layer-decomposition',{fields:['resolution','num_layers'],usd:input=>NANO_3[input.resolution]*input.num_layers}],
 ['google/nano-banana-3/text-to-vector',{fields:[],usd:()=>.16}],
 ['openai/gpt-image-2.6-flare/text-to-image',gpt(false)],
 ['openai/gpt-image-2.6-flare/edit',gpt(true)],
 ['openai/gpt-image-2.6-sunburst/text-to-image',gpt(false)],
 ['openai/gpt-image-2.6-sunburst/edit',gpt(true)]
]);

function regularUsd(id,input){
 // Advanced masks and markup use a live quote because they can change the billable media.
 if(input.mask_image||input.markup_image)return null;
 const rule=rules.get(id);
 if(!rule||(rule.fields.includes('images')&&count(input)<1))return null;
 const usd=rule.usd(input);
 return Number.isFinite(usd)&&usd>0?usd:null;
}

function creditTable(id,spec){
 const rule=rules.get(id);
 if(!rule)return null;
 const dimensions=rule.fields.map(key=>{
  const field=spec.properties[key];
  if(!field)return [];
  if(field.enum)return field.enum;
  if(field.type==='boolean')return [false,true];
  if(key==='images'&&field.maxItems)return Array.from({length:field.maxItems},(_,i)=>i+1);
  if(key==='num_layers'&&field.minimum&&field.maximum)return Array.from({length:field.maximum-field.minimum+1},(_,i)=>i+field.minimum);
  return [];
 });
 if(dimensions.some(values=>!values.length))return null;
 const amounts={};
 const combinations=dimensions.reduce((rows,values)=>rows.flatMap(row=>values.map(value=>[...row,value])),[[]]);
 for(const values of combinations){
  const input=Object.fromEntries(rule.fields.map((key,i)=>[key,values[i]]));
  const usd=regularUsd(id,input);
  if(usd!==null)amounts[JSON.stringify(values)]=credits(usd);
 }
 return {fields:rule.fields,amounts};
}

module.exports={regularUsd,creditTable};
