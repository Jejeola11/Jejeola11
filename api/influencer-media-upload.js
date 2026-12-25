const crypto=require('crypto');
const files={"1000444359":{"bytes":16421297,"posterBytes":31174},"1000449432":{"bytes":11235435,"posterBytes":23875},"1000451364":{"bytes":36480217,"posterBytes":30539},"1000451579":{"bytes":10738157,"posterBytes":33753},"1000457634":{"bytes":37058191,"posterBytes":40078},"1000457697":{"bytes":8509869,"posterBytes":50662},"1000459892":{"bytes":13176257,"posterBytes":31788},"1000464961":{"bytes":38759228,"posterBytes":28509},"1000468021":{"bytes":65521555,"posterBytes":42350}};
const step=3800000;
const passHash='15fc85fefc77140e59f00fad4dde383b94baa001fcfefa4b066af18b19061d1c';
module.exports=async(req,res)=>{
 if(req.method!=='POST')return res.status(404).end();
 const h=crypto.createHash('sha256').update(String(req.headers['x-showcase-key']||'')).digest('hex');
 if(!crypto.timingSafeEqual(Buffer.from(h),Buffer.from(passHash)))return res.status(404).end();
 const id=String(req.query.id||''),p=String(req.query.part||'');
 if(!Object.hasOwn(files,id))return res.status(400).end();
 let path,expected,type;
 if(p==='poster'){path=id+'.jpg';expected=files[id].posterBytes;type='image/jpeg';}
 else {const off=Number(p);if(!/^\d+$/.test(p)||off<0||off%step||off>=files[id].bytes)return res.status(400).end();path=id+'-'+p+'.mp4';expected=Math.min(step,files[id].bytes-off);type='video/mp4'}
 let data=req.body;
 if(!Buffer.isBuffer(data)){if(typeof data==='string')data=Buffer.from(data,'binary');else {const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>expected)return res.status(413).end();chunks.push(c)}data=Buffer.concat(chunks)}}
 if(data.length!==expected)return res.status(400).json({error:'size mismatch',received:data.length,expected});
 const url='https://rgbweaimkcndjznlazho.supabase.co',key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return res.status(503).json({error:'storage missing'});
 const r=await fetch(url.replace(/\/$/,'')+'/storage/v1/object/public-start-projects/influencer-showcase-20261225/'+path,{method:'POST',headers:{Authorization:'Bearer '+key,apikey:key,'Content-Type':type,'Cache-Control':'31536000','x-upsert':'true'},body:data});
 if(!r.ok)return res.status(502).json({error:'storage rejected',status:r.status,detail:(await r.text()).slice(0,240)});
 return res.status(200).json({uploaded:path,bytes:data.length});
}