const { admin, getUser, json } = require('./_supabase');
const { archiveVideo, isArchived } = require('./_video-archive');

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' });
  const user = await getUser(event);
  if (!user) return json(401, { error: 'Sign in to download this creation.' });
  let id;
  try { ({ id } = JSON.parse(event.body || '{}')); }
  catch (_) { return json(400, { error: 'Invalid request.' }); }
  if (typeof id !== 'string' || !id || id.length > 200) return json(400, { error: 'Invalid job reference.' });
  const db = admin();
  const { data: job, error } = await db.from('jobs').select('request_id,kind,output_url')
    .eq('request_id', id).eq('user_id', user.id).eq('status', 'completed').maybeSingle();
  if (error) return json(500, { error: 'Could not load this creation.' });
  if (!job || job.kind !== 'video' || !job.output_url) return json(404, { error: 'Completed video not found.' });
  const url = await archiveVideo(db, user.id, job.output_url, job.request_id);
  if (!isArchived(url)) return json(502, { error: 'Could not prepare this video for download.' });
  if (url !== job.output_url) {
    await db.from('jobs').update({ output_url: url }).eq('request_id', id)
      .eq('user_id', user.id).eq('output_url', job.output_url);
  }
  return json(200, { url });
};
