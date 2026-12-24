const {admin,getUser,json}=require('./_supabase');
const OWNER_EMAIL='riadigitals0@gmail.com';

// Module order is independent of the stable keys used to store recordings.
const MODULES=[
  {key:'influencer-character-foundation',title:'CHARACTER FOUNDATION'},
  {key:'influencer-m1',title:'CHARACTER FOUNDATION 2.0'},
  {key:'influencer-consistent-virtual-shoots',title:'CREATE CONSISTENT VIRTUAL SHOOTS'},
  {key:'influencer-first-ai-short-drama',title:'CREATE MOVIE SHOT & YOUR FIRST AI SHORT DRAMA'},
  {key:'influencer-m2',title:'SPOT IT. REMIX IT.'}
];

exports.handler=async event=>{
  if(!['GET','POST'].includes(event.httpMethod))return json(405,{error:'Method not allowed'});
  try{
    const user=await getUser(event);
    const preview=()=>json(200,{locked:true,modules:MODULES.map((module,index)=>({...module,number:index+1}))});
    if(!user)return event.httpMethod==='GET'?preview():json(401,{error:'Sign in required.'});
    const {data,error}=await admin().from('profiles').select('is_admin').eq('id',user.id).maybeSingle();
    if(error)throw error;
    const isOwner=!!data?.is_admin&&String(user.email||'').trim().toLowerCase()===OWNER_EMAIL;
    if(!isOwner){
      const {data:unlock,error:unlockError}=await admin().from('academy_entitlements').select('module_key').eq('user_id',user.id).eq('module_key','ai-influencer-course').maybeSingle();
      if(unlockError)throw unlockError;
      if(!unlock)return event.httpMethod==='GET'?preview():json(403,{error:'Unlock this course first.'});
    }
    if(event.httpMethod==='POST'&&!isOwner)return json(403,{error:'Owner access only.'});
    const db=admin();
    if(event.httpMethod==='POST'){
      let body;try{body=JSON.parse(event.body||'{}')}catch{return json(400,{error:'Bad request.'})}
      const key=String(body.lesson_key||'');
      if(!MODULES.some(module=>module.key===key))return json(400,{error:'Choose an available module.'});
      const url=String(body.url||'').trim();
      if(url){
        let parsed;try{parsed=new URL(url)}catch{return json(400,{error:'Enter a valid HTTPS video URL.'})}
        if(parsed.protocol!=='https:'||!['youtube.com','www.youtube.com','youtu.be','www.youtu.be','youtube-nocookie.com','www.youtube-nocookie.com','res.cloudinary.com','drive.google.com'].includes(parsed.hostname.toLowerCase()))return json(400,{error:'Use an HTTPS YouTube, Cloudinary or Google Drive video link.'});
      }
      const {error:saveError}=await db.from('course_videos').upsert({lesson_key:key,url:url||null,has_video:!!url,updated_at:new Date().toISOString()},{onConflict:'lesson_key'});
      if(saveError)throw saveError;
      return json(200,{ok:true,lesson_key:key,url});
    }
    let community=null;
    const {data:pro,error:proError}=await db.from('payments').select('id').eq('user_id',user.id).eq('pack','academy-influencer-pro').eq('status','success').limit(1);
    if(proError)throw proError;
    if(pro?.length){
      let invite='';
      try{const u=new URL(process.env.FUSE_INFLUENCER_PRO_COMMUNITY_URL||'');if(u.protocol==='https:'&&!u.username&&!u.password)invite=u.href;}catch{}
      community={invite:invite||null};
    }
    const {data:videos,error:videoError}=await db.from('course_videos').select('lesson_key,url,has_video').in('lesson_key',MODULES.map(module=>module.key));
    if(videoError)throw videoError;
    return { ...json(200,{community,title:'Create & Monetize Viral AI Influencers',modules:MODULES.map(({key,title},index)=>{
      const row=videos?.find(video=>video.lesson_key===key);
      const url=row?.has_video&&row.url||'';
      return {number:index+1,key,title,url,status:url?'Video connected':'Video coming soon'};
    })}),headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}};
  }catch(error){console.error('[Influencer course]',error.message);return json(500,{error:'Could not load this course. Please try again.'});}
};
