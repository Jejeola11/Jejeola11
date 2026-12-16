const {randomUUID}=require('crypto');
const {run}=require('./_higgsfield-jobs');
const {json,getUser,admin}=require('./_supabase');
exports.handler=async event=>{
 if(event.httpMethod!=='POST')return json(405,{error:'Method not allowed.'});
 let body;
 try{body=JSON.parse(event.body||'{}')}catch{return json(400,{error:'Invalid request.'})}
 const user=await getUser(event);
 if(!user)return json(401,{error:'Please sign in to create.'});
 if(body.action==='capabilities'||body.model==='alibaba/happy-wan/video-edit'){
  let allowed=false;
  if(String(user.email||'').trim().toLowerCase()==='riadigitals0@gmail.com'){
   const {data,error}=await admin().from('profiles').select('is_admin').eq('id',user.id).maybeSingle();
   if(error)return json(503,{error:'Could not verify Scene Remix access.'});
   allowed=data?.is_admin===true;
  }
  if(body.action==='capabilities')return json(200,{happyWan:allowed});
  if(!allowed)return json(403,{error:'This Scene Remix mode is restricted.'});
  return run(event,body,user);
 }
 if(body.action==='upload-ticket'){
  try{
   const pageAsset=body.purpose==='page';
   const extension=typeof body.extension==='string'&&/^[a-z0-9]{1,8}$/.test(body.extension)?'.'+body.extension:'';
   const path=user.id+(pageAsset?'/pages/':'/create-assets/')+randomUUID()+extension;
   const bucket=admin().storage.from(pageAsset?'landing-assets':'avatars');
   const {data,error}=await bucket.createSignedUploadUrl(path);
   if(error||!data?.signedUrl)throw Error('Could not prepare reference upload.');
   return json(200,{uploadUrl:data.signedUrl,publicUrl:bucket.getPublicUrl(path).data.publicUrl});
  }catch{return json(502,{error:'Could not prepare reference upload. Please retry.'});}
 }
 if(body?.model!=='higgsfield/genjutsu-light/motion-transfer/v1.0')return json(400,{error:'Choose Scene Remix.'});
 return run(event,body,user);
};