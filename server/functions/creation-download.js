const { admin, getUser, json } = require('./_supabase');
const { archiveVideo, isArchived } = require('./_video-archive');

const imageTypes={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/avif':'avif','image/gif':'gif','image/svg+xml':'svg'};
async function archiveImage(db,userId,job){
  const source=new URL(job.output_url);
  const storage=new URL(process.env.SUPABASE_URL);
  if(source.origin===storage.origin&&source.pathname.startsWith('/storage/v1/object/public/avatars/'))return source.href;
  if(source.protocol!=='https:'||source.username||source.password||source.port||source.hostname!=='d2h7xmz5gqybh9.cloudfront.net')throw Error('Unsupported image source.');
  const response=await fetch(source,{redirect:'error',signal:AbortSignal.timeout(15000)});
  const type=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if(!response.ok||!response.body||!imageTypes[type])throw Error('Original image is unavailable.');
  const chunks=[];let length=0;
  for await(const chunk of response.body){
    length+=chunk.length;
    if(length>25*1024*1024)throw Error('Image exceeds the download limit.');
    chunks.push(chunk);
  }
  if(!length)throw Error('Original image is empty.');
  const digest=require('crypto').createHash('sha256').update(job.request_id).update(job.output_index?':'+job.output_index:'').digest('hex');
  const path=userId+'/downloads/'+digest+'.'+imageTypes[type];
  const bucket=db.storage.from('avatars');
  const {error}=await bucket.upload(path,Buffer.concat(chunks,length),{contentType:type,upsert:true});
  if(error)throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' });
  const user = await getUser(event);
  if (!user) return json(401, { error: 'Sign in to download this creation.' });
  let id, output_index;
  try { ({ id, output_index=0 } = JSON.parse(event.body || '{}')); }
  catch (_) { return json(400, { error: 'Invalid request.' }); }
  if (typeof id !== 'string' || !id || id.length > 200) return json(400, { error: 'Invalid job reference.' });
  if (!Number.isInteger(output_index)||output_index<0||output_index>5) return json(400,{error:'Invalid layer reference.'});
  const db = admin();
  const { data: job, error } = await db.from('jobs').select('request_id,kind,output_url,meta')
    .eq('request_id', id).eq('user_id', user.id).eq('status', 'completed').maybeSingle();
  if (error) return json(500, { error: 'Could not load this creation.' });
  if (output_index && (job?.kind!=='image'||!job.meta?.output_urls?.[output_index])) return json(404,{error:'Completed layer not found.'});
  if(job?.kind==='image'&&job.output_url){
    try{return json(200,{url:await archiveImage(db,user.id,{...job,output_index,output_url:output_index?job.meta.output_urls[output_index]:job.output_url})});}
    catch(error){console.warn('[creation image download]',error.message);return json(502,{error:'Could not prepare the original image for download.'});}
  }
  if (!job || job.kind !== 'video' || !job.output_url) return json(404, { error: 'Completed video not found.' });
  const url = await archiveVideo(db, user.id, job.output_url, job.request_id);
  if (!isArchived(url)) return json(502, { error: 'Could not prepare this video for download.' });
  if (url !== job.output_url) {
    await db.from('jobs').update({ output_url: url }).eq('request_id', id)
      .eq('user_id', user.id).eq('output_url', job.output_url);
  }
  return json(200, { url });
};
