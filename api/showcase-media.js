// Lossless fast-start views of the fixed influencer showcase assets.
// The original video/audio sample bytes remain unchanged in Supabase.
const sources=require('../start/project-parts.json');
const layouts=require('../start/showcase-faststart.json');
const MAX_RANGE=2*1024*1024;
async function readPart(source,from,to){
 const step=source.chunkSize||3800000;
 const chunks=[];
 for(let part=Math.floor(from/step);part<=Math.floor(to/step);part++){
  const offset=part*step,lo=Math.max(0,from-offset),hi=Math.min(step-1,to-offset,source.bytes-offset-1);
  chunks.push((async()=>{const r=await fetch(source.parts[part],{headers:{Range:'bytes='+lo+'-'+hi}});if(!r.ok)throw Error('source unavailable');let b=Buffer.from(await r.arrayBuffer());if(r.status===200)b=b.subarray(lo,hi+1);if(b.length!==hi-lo+1)throw Error('source range truncated');return b;})());
 }
 return Buffer.concat(await Promise.all(chunks));
}
async function virtualRange(source,layout,header,start,end){
 const pieces=[];
 if(start<header.length)pieces.push(header.subarray(start,Math.min(end+1,header.length)));
 if(end>=header.length){const a=layout.mediaStart+Math.max(0,start-header.length),b=layout.mediaStart+end-header.length;pieces.push(await readPart(source,a,b));}
 return Buffer.concat(pieces);
}
module.exports=async(req,res)=>{
 const id=String(req.query.id||''),source=Object.hasOwn(sources,id)?sources[id]:null,layout=Object.hasOwn(layouts,id)?layouts[id]:null;
 if(!source||!layout||!['GET','HEAD'].includes(req.method)){res.statusCode=404;return res.end();}
 const header=Buffer.from(layout.header,'base64'),size=header.length+layout.mediaEnd-layout.mediaStart;
 let start=0,end=size-1,partial=false;
 if(req.headers.range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if(m&&(m[1]||m[2])){if(!m[1]){start=Math.max(0,size-Number(m[2]));}else{start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]));}partial=true;}
  if(!partial||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size){res.statusCode=416;res.setHeader('Content-Range','bytes */'+size);return res.end();}
  end=Math.min(end,start+MAX_RANGE-1);
 }
 const headers=()=>{res.statusCode=partial?206:200;res.setHeader('Content-Type','video/mp4');res.setHeader('Content-Disposition','inline');res.setHeader('Accept-Ranges','bytes');res.setHeader('Content-Length',end-start+1);res.setHeader('Cache-Control','public,max-age=86400,no-transform');if(partial)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);};
 if(req.method==='HEAD'){headers();return res.end();}
 try{
  if(partial){const b=await virtualRange(source,layout,header,start,end);if(b.length!==end-start+1)throw Error('range length mismatch');headers();return res.end(b);}
  headers();
  for(let pos=start;pos<=end&&!res.destroyed;pos+=MAX_RANGE){const b=await virtualRange(source,layout,header,pos,Math.min(end,pos+MAX_RANGE-1));if(!res.write(b))await new Promise(resolve=>{res.once('drain',resolve);res.once('close',resolve)});}
  return res.end();
 }catch(e){if(!res.headersSent){res.statusCode=502;res.removeHeader('Content-Length');return res.end('Media temporarily unavailable');}res.destroy();}
};