const wallet=require('./_fuse-credit-wallet');
// ============================================================
// POST /.netlify/functions/avatar-modelsheet   (async submit)
// Body: { avatar_id }. Generates a multi-angle CHARACTER MODEL SHEET from the
// avatar's uploaded photos using GPT Image 2 (image-to-image). The finished
// sheet is saved onto the avatar (job-status does it) and becomes the
// canonical reference for every future avatar generation.
//
// Was nano-banana-edit — switched 2026-07-16 after it stopped holding face
// identity consistently. Verified live against this account: the real edit
// slug is `gpt-image-2-image-to-image` (not `gpt-image-2-edit`, which 404s),
// takes `prompt` + `images_list` (confirmed up to 20 images accepted) +
// optional `aspect_ratio`/`size`. Real cost $0.09/generation.
//
// Routed through WaveSpeed now (was still hardcoded straight to MuAPI,
// same gap as avatar-generate.js — found 2026-07-17). Same submitFlyerImage()
// WaveSpeed path, same MuAPI fallback if WAVESPEED_KEY isn't set.
// ============================================================
const { admin, getUser, json } = require('./_supabase');
const { muapiHostImage } = require('./_muapi');
const { submitFlyerImage, hasWaveSpeed } = require('./_providers');


const MUAPI_BASE = 'https://api.muapi.ai/api/v1';
const MODEL_WS = 'gpt-image-2-ws-edit';
const MODEL_MUAPI = 'gpt-image-2-image-to-image';

function muapiError(j, status) {
  if (j && j.detail) {
    if (Array.isArray(j.detail)) return j.detail.map((d) => (d && d.msg) || JSON.stringify(d)).join('; ');
    if (typeof j.detail === 'string') return j.detail;
    return JSON.stringify(j.detail);
  }
  if (j && j.error) return (j.error.message || j.error);
  return 'Engine HTTP ' + status;
}

const SHEET_PROMPT =
  'Create a photorealistic character model sheet that EXACTLY duplicates the real face of the person in the reference photos — the same identity, same facial features, same face shape, same skin tone, same eyes, nose and lips. Show this identical person from six angles in a clean even grid: front view, three-quarter left, left profile, three-quarter right, right profile, and a slight downward look. Calm neutral expression, even soft studio lighting, plain light-grey seamless background, head and shoulders, the SAME consistent face in every angle. '
  + 'CRITICAL REALISM: it must look like a real DSLR photograph, not AI — keep natural skin texture with visible pores, fine lines, subtle blemishes, freckles or marks, realistic facial asymmetry and natural imperfections. No skin smoothing, no airbrushing, no plastic or waxy look, no CGI or 3D-render look, no beautifying. Shot on an 85mm lens, shallow depth of field, true-to-life colour. Do NOT alter, slim, or beautify the person\'s face — duplicate it faithfully.';

exports.handler = async (event) => {
  const debitId=wallet.newDebit();
  let db, user, cost = 0, SHEET_COST;
  try {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    if (!process.env.OPENAI_API_KEY && !process.env.MUAPI_KEY && !hasWaveSpeed()) return json(503, { error: 'Engine not connected (WAVESPEED_KEY/MUAPI_KEY missing).' });

    user = await getUser(event);
    if (!user) return json(401, { error: 'Please sign in again.' });

    let body; try { body = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'Bad request' }); }
    const avatarId = body.avatar_id;
    if (!avatarId) return json(400, { error: 'Missing avatar_id' });

    db = admin();
    const { data: avatar } = await db.from('avatars').select('image_url, image_urls, user_id').eq('id', avatarId).maybeSingle();
    if (!avatar || avatar.user_id !== user.id) return json(404, { error: 'Avatar not found.' });
    const photos = (Array.isArray(avatar.image_urls) && avatar.image_urls.length) ? avatar.image_urls
      : (avatar.image_url ? [avatar.image_url] : []);
    if (!photos.length) return json(400, { error: 'This avatar has no photos.' });

    SHEET_COST=require('./_gpt-pricing').imageQuote(MODEL_WS,{prompt:SHEET_PROMPT,aspect:'1:1',referenceCount:Math.min(8,photos.length)}).credits;
    if(body.quote===true)return json(200,{credits:SHEET_COST});
    if(body.accepted_credits!==SHEET_COST)return json(409,{error:'Review the updated GPT credit quote.',credits:SHEET_COST});
    const { data: balance } = await wallet.spend(db,user.id,SHEET_COST,debitId);
    if (balance === null) return json(402, { error: 'Not enough credits.', need: SHEET_COST, code: 'NO_CREDITS' });
    cost = SHEET_COST;

    // Cap at 8 photos, hosted in parallel. GPT Image 2 itself would accept
    // more (confirmed up to 20), but re-hosting every photo concurrently on
    // MuAPI's CDN inside a single function call risks exceeding Netlify's
    // execution time limit with a full 15-photo avatar — surfaces to the
    // browser as a bare "Failed to fetch" (the connection just drops, no
    // JSON error to show). 8 is comfortably more identity signal than the
    // old 6-photo cap without that risk.
    const hosted = photos.slice(0,8);
    const wantsWS = true; // GPT is routed directly to OpenAI.
    const model = wantsWS ? MODEL_WS : MODEL_MUAPI;

    let id;
    if (wantsWS) {
      const r = await submitFlyerImage(model, { prompt: SHEET_PROMPT, aspect: '1:1', images: hosted });
      if (!r) throw new Error('WaveSpeed did not start the job');
      id = r.requestId;
    } else {
      const sub = await fetch(`${MUAPI_BASE}/${model}`, {
        method: 'POST',
        headers: { 'x-api-key': process.env.MUAPI_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: SHEET_PROMPT, aspect_ratio: '1:1', size: '1024x1024', images_list: hosted }),
      });
      const j = await sub.json();
      if (!sub.ok) throw new Error(muapiError(j, sub.status));
      id = j.request_id || j.id;
    }
    if (!id) throw new Error('Engine did not start the job');

    // Carry the avatar id inside `prompt` so job-status can save the sheet onto the
    // avatar without depending on an extra jobs column.
    await db.from('jobs').insert({ credit_debit_id: debitId, request_id: id, user_id: user.id, kind: 'modelsheet', model, prompt: 'MODELSHEET::' + avatarId, aspect: '1:1', credits: SHEET_COST, status: 'processing' });
    return json(200, { request_id: id, credits: balance });
  } catch (e) {
    try { if (db && user && cost && !e.uncertain) await wallet.refund(db,user.id,cost,debitId); } catch (_) {}
    return json(502, { error: (e && e.message) || 'Could not start model sheet', refunded: e.uncertain ? 0 : cost });
  }
};


