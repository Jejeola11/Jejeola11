const wallet=require('./_fuse-credit-wallet');
// ============================================================
// POST /.netlify/functions/generate
// Auth required (Supabase Bearer token). Flow:
//   1. validate user
//   2. spend credits atomically (refunded if generation fails)
//   3. call MuAPI server-side with OUR key (user never sees it)
//   4. record the generation, return the image URL + new balance
// ============================================================
const { admin, getUser, json, getPlan } = require('./_supabase');
const { IMAGE_MODELS, imageCreditsForRequest, canUseFree, canUseTrial } = require('./_packs');
const { muapiHostImage } = require('./_muapi');
const { submitImageGoogle, hasGoogle, submitImageWS, hasWaveSpeed } = require('./_providers');

const MUAPI_BASE = 'https://api.muapi.ai/api/v1';

// OpenAI's real image API takes a `size` string (e.g. "1024x1536"), not an
// aspect-ratio string — MuAPI's gpt-image-2 endpoint expects that native param.
// Every other model here works fine on aspect_ratio alone, so this is additive,
// scoped to gpt-image-2 only, and never removes the aspect_ratio field.
const OPENAI_SIZE = { '1:1': '1024x1024', '9:16': '1024x1536', '4:5': '1024x1536', '16:9': '1536x1024' };

// Submit a job to MuAPI and return its request_id immediately (no polling here).
async function muapiSubmit({ prompt, aspect, model, images_list, resolution }) {
  const key = process.env.MUAPI_KEY;
  const payload = { prompt, aspect_ratio: aspect };
  if (resolution) payload.resolution = resolution;
  if (images_list && images_list.length) payload.images_list = images_list;
  if (model.startsWith('gpt-image-2') && OPENAI_SIZE[aspect]) payload.size = OPENAI_SIZE[aspect];
  const submit = await fetch(`${MUAPI_BASE}/${model}`, {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const txt = await submit.text();
  let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('Engine error: ' + txt.slice(0, 140)); }
  if (!submit.ok) {
    let m = 'Engine HTTP ' + submit.status;
    if (j && j.detail) m = Array.isArray(j.detail) ? j.detail.map((d) => (d && d.msg) || JSON.stringify(d)).join('; ') : (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail));
    else if (j && (j.error || j.message)) m = (j.error && j.error.message) || j.error || j.message;
    throw new Error(m);
  }
  const id = j.request_id || j.id;
  if (!id) throw new Error('Engine did not return a job id');
  return id;
}

async function muapiGenerate({ prompt, aspect, model, images_list, resolution }) {
  const key = process.env.MUAPI_KEY;
  const payload = { prompt, aspect_ratio: aspect };
  if (resolution) payload.resolution = resolution;
  if (images_list && images_list.length) payload.images_list = images_list;
  const submit = await fetch(`${MUAPI_BASE}/${model}`, {
    method: 'POST',
    headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const txt = await submit.text();
  let j;
  try { j = JSON.parse(txt); } catch (e) { throw new Error('Engine error: ' + txt.slice(0, 140)); }
  if (!submit.ok) {
    let m = 'Engine HTTP ' + submit.status;
    if (j && j.detail) m = Array.isArray(j.detail) ? j.detail.map((d) => (d && d.msg) || JSON.stringify(d)).join('; ') : (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail));
    else if (j && (j.error || j.message)) m = (j.error && j.error.message) || j.error || j.message;
    throw new Error(m);
  }
  const id = j.request_id || j.id;
  if (!id) throw new Error('Engine did not return a job id');

  // Poll for the result (up to ~3.5 min).
  for (let i = 0; i < 85; i++) {
    await new Promise((r) => setTimeout(r, 2500));
    const pr = await fetch(`${MUAPI_BASE}/predictions/${id}/result`, { headers: { 'x-api-key': key } });
    const p = await pr.json();
    if (p.status === 'completed') {
      return { url: p.outputs && p.outputs[0], cost_usd: p.cost && p.cost.amount_usd };
    }
    if (p.status === 'failed' || p.status === 'cancelled') {
      throw new Error('Generation ' + p.status);
    }
  }
  throw new Error('Timed out — please try again');
}

// Image-to-image with a user reference (via fal). Used when a reference is attached.
const FAL_SIZE = { '9:16': 'portrait_16_9', '1:1': 'square_hd', '4:5': 'portrait_4_3', '16:9': 'landscape_16_9' };
async function falImg2Img({ prompt, image_url, aspect }) {
  const headers = { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' };
  const sub = await fetch('https://queue.fal.run/fal-ai/flux/dev/image-to-image', {
    method: 'POST', headers,
    body: JSON.stringify({ prompt, image_url, strength: 0.85, image_size: FAL_SIZE[aspect] || 'portrait_16_9' }),
  });
  const sd = await sub.json();
  if (!sub.ok) throw new Error((sd.detail && JSON.stringify(sd.detail)) || sd.error || ('Engine HTTP ' + sub.status));
  if (!sd.status_url) throw new Error('No job started');
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2500));
    const st = await (await fetch(sd.status_url, { headers })).json();
    if (st.status === 'COMPLETED') {
      const out = await (await fetch(sd.response_url, { headers })).json();
      return { url: out.images && out.images[0] && out.images[0].url };
    }
    if (st.status === 'FAILED' || st.status === 'ERROR') throw new Error('Generation failed');
  }
  throw new Error('Timed out — please try again');
}

exports.handler = async (event) => {
  const debitId=wallet.newDebit();
  try {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  const user = await getUser(event);
  if (!user) return json(401, { error: 'Please sign in again.' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'Bad request' }); }

  const influencerSheet = body.product === 'influencer-sheet';
  const inputPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const prompt = influencerSheet && inputPrompt
    ? inputPrompt + '\n\nRequired output: one portrait 3:4 character sheet with exactly two side-by-side views of the same person. Left: a straight-on close-up with the entire face and head visible. Right: a straight-on full-body view, with the top of the head and both shoes fully inside the frame. Keep the outfit and identity consistent. These layout requirements take precedence over any other framing instructions.'
    : inputPrompt;
  const aspect = influencerSheet ? '3:4' : body.aspect || '9:16';
  // Collect 0..N reference images (multi-image editing/blending via Nano Banana).
  const refs = (Array.isArray(body.reference_image_urls) ? body.reference_image_urls
    : (body.reference_image_url ? [body.reference_image_url] : [])).filter(Boolean);
  const referenceCount = body.quote === true ? Math.max(0,Math.min(16,Math.floor(Number(body.reference_image_count)||refs.length))) : refs.length;
  const useRef = referenceCount > 0;
  // With references, models that have their own edit/i2i variant (WaveSpeed's
  // IMAGE_ROUTES has i2i for all of these) keep whatever the user actually
  // selected — submitImageWS already picks .i2i vs .t2i internally based on
  // whether images are present. This used to ALWAYS hardcode the literal
  // string 'nano-banana-edit' regardless of the dropdown, which silently
  // discarded picks like Nano Banana 2 AND doesn't match any real
  // IMAGE_ROUTES key (WaveSpeed keys by the base model name, not a separate
  // "-edit" slug) — so it always fell through to MuAPI even with a funded
  // WaveSpeed account. Only substitute a known edit-capable default for
  // models that genuinely have no editing variant at all (e.g. flux-schnell).
  const selectedModel = body.model || 'flux-schnell-image';
  
   if(influencerSheet && (selectedModel!=='gpt-image-2.5-sunburst'||body.resolution!=='2k'||body.quality!=='high'||body.count!==1||referenceCount>14))return json(400,{error:'Invalid influencer sheet settings.'});
  const directGPT = !influencerSheet && !!require('./_openai-direct').imageModel(selectedModel);
  const forceWaveSpeed = influencerSheet || body.provider === 'wavespeed';
  const requestedResolution = ['1k','2k','4k'].includes(String(body.resolution || '').toLowerCase())
    ? String(body.resolution).toLowerCase() : null;
  const requestedQuality = ['low','medium','high','xhigh','max'].includes(String(body.quality || '').toLowerCase())
    ? String(body.quality).toLowerCase() : 'medium';
  if(forceWaveSpeed && selectedModel!=='gpt-image-2.5-sunburst' && requestedQuality!=='medium')return json(400,{error:'This image tool currently supports medium quality only.'});
  const EDIT_CAPABLE = ['nano-banana', 'nano-banana-2', 'nano-banana-pro-ws-text-to-image', 'gpt-image-2-text-to-image', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'minimax-h3-image', 'qwen-image', 'flux-2-pro', 'seedream-5.0', 'hunyuan-image-3.0', 'hidream_i1_full_image', 'flux-dev-image'];
  const model = useRef ? ((directGPT || EDIT_CAPABLE.includes(selectedModel)) ? selectedModel : 'nano-banana-edit') : selectedModel;
  if (!prompt) return json(400, { error: 'Add a prompt first.' });
  const base = IMAGE_MODELS[model];
  if (!base) return json(400, { error: 'Unknown model.' });

  // Plan gating — free users only get basic models. Default to 'pro' on any DB error so generation is never blocked by a plan-check crash.
  let plan = 'pro', isAdmin = false, hasPurchased = true;
  try { const p = await getPlan(user.id); plan = p.plan; isAdmin = p.isAdmin; hasPurchased = p.hasPurchased; } catch (e) {}
  if (!forceWaveSpeed && !influencerSheet && plan === 'free' && !isAdmin && !canUseFree(model)) {
    return json(403, { error: 'This model requires a subscription. Upgrade to unlock all models.', code: 'PLAN_REQUIRED' });
  }
  if (forceWaveSpeed && !directGPT && !hasWaveSpeed()) {
    return json(503, { error: 'Image generation is temporarily unavailable.' });
  }
  // Trial-tier cap — a free user who has never actually paid Fuse Studio
  // anything can only spend their signup/streak giveaway credits on the
  // cheapest model per category, not a $1.20+ render (see the cost audit).
  // All students can use their available credits; no subscription/trial gate.

  // Reference-image editing (nano-banana-edit) is slow — always a single image, run async.
  const count = forceWaveSpeed
    ? Math.min(Math.max(parseInt(body.count, 10) || 1, 1), 4)
    : (useRef ? 1 : Math.min(Math.max(parseInt(body.count, 10) || 1, 1), 4));
  const resMult = useRef ? 1 : Math.min(Math.max(parseInt(body.res, 10) || 1, 1), 3);
  const resolution = requestedResolution || ['1k', '2k', '4k'][resMult - 1];
  // Dedicated Fuse Atelier creator treats the displayed base credits as the
  // normal 2K price and doubles only for 4K. Legacy callers keep the old
  // res-multiplier behavior unchanged.
  const perImage=imageCreditsForRequest(model,{resolution,referenceCount,quality:requestedQuality,prompt});
  const cost=influencerSheet ? 6 : Math.max(perImage, directGPT || forceWaveSpeed ? perImage : base*resMult)*count;
  if(body.quote===true)return json(200,{credits:cost,model,per_image:perImage});
  if((forceWaveSpeed||directGPT) && body.accepted_credits!==cost)return json(409,{error:'The credit price changed. Review the cost and try again.',credits:cost});

  const db = admin();

  // 1) Spend credits atomically (returns null if not enough).
  const { data: balance, error: spendErr } = await wallet.spend(db,user.id,cost,debitId);
  if (spendErr) return json(500, { error: 'Could not check your credits.' });
  if (balance === null) return json(402, { error: 'Not enough credits.', need: cost, code: 'NO_CREDITS' });

  // ASYNC PATH (everything): MuAPI image models can take longer than a function can
  // run. So we SUBMIT each image as a job and let the browser poll /job-status.
  // This guarantees the function returns fast (never times out to an HTML error).
  try {
    // Google Imagen direct route (no MuAPI markup) — only the simple case
    // (no reference images, single image, no upscale multiplier) to keep
    // this integration's blast radius small; everything else still goes
    // through MuAPI exactly as before. Wrapped in try/catch: Google Cloud
    // billing on GEMINI_API_KEY is a separate account from MuAPI/WaveSpeed,
    // so a billing/quota failure here shouldn't dead-end the request — it
    // just falls through to the normal MuAPI/WaveSpeed submission below
    // (google-imagen4-ultra already has a real, working MuAPI slug).
    if (!forceWaveSpeed && model === 'google-imagen4-ultra' && !useRef && count === 1 && resMult === 1 && hasGoogle()) {
      try {
        const g = await submitImageGoogle(model, { prompt, aspect });
        if (g) {
          const buf = Buffer.from(g.base64, 'base64');
          const ext = (g.mimeType || 'image/png').split('/')[1] || 'png';
          const path = `${user.id}/gen-${Date.now()}.${ext}`;
          const { error: upErr } = await db.storage.from('avatars').upload(path, buf, { contentType: g.mimeType, upsert: true });
          if (upErr) throw new Error('Storage upload failed: ' + upErr.message);
          const url = db.storage.from('avatars').getPublicUrl(path).data.publicUrl;
          const reqId = 'g-img:' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
          await db.from('jobs').insert({ credit_debit_id: debitId, request_id: reqId, user_id: user.id, kind: 'image', model, prompt, aspect, credits: cost, status: 'completed', output_url: url });
          await db.from('generations').insert({ user_id: user.id, type: 'image', model, prompt, aspect, output_url: url, credits_spent: cost });
          return json(200, { request_ids: [reqId], request_id: reqId, credits: balance, watermark: plan === 'free' && !isAdmin });
        }
      } catch (e) {
        // Fall through to the MuAPI/WaveSpeed path below instead of failing
        // the whole request on a Google-only billing/quota error.
      }
    }

    const hostedRefs = useRef ? ((forceWaveSpeed || directGPT) ? refs : await Promise.all(refs.map(muapiHostImage))) : undefined;
    const perCredits = Math.max(1, Math.round(cost / count));
    let firstError = null, uncertainSubmissions = 0;
    // WaveSpeed first (cheaper, and several models there accept far more
    // reference images than MuAPI's wrapper ever exposed — see _providers.js's
    // IMAGE_ROUTES), MuAPI as the fallback. Only the resMult===1 case tries
    // WaveSpeed — the "generate at 2k/4k" multiplier is a MuAPI-specific
    // per-model resolution convention with no equivalent mapping here yet.
    async function submitOne() {
      if (directGPT || ((forceWaveSpeed || resMult === 1) && hasWaveSpeed())) {
        try {
          const r = await submitImageWS(model, {
            prompt, aspect, images: hostedRefs,
            waveOnly: influencerSheet,
            resolution: (forceWaveSpeed || directGPT) ? resolution : undefined,
            quality: (forceWaveSpeed || directGPT) ? requestedQuality : undefined,
          });
          if (r) return r.requestId;
          if (forceWaveSpeed) throw new Error('This image model is not available on WaveSpeed.');
        } catch (e) {
          if (!firstError) firstError = e;
          if (directGPT || influencerSheet) {if(e.uncertain)uncertainSubmissions++;return null;}
          if (forceWaveSpeed) return null;
        }
      }
      if (forceWaveSpeed) {
        if (!firstError) firstError = new Error('WaveSpeed did not start the generation.');
        return null;
      }
      return muapiSubmit({ prompt, aspect, model, images_list: hostedRefs, resolution: resMult > 1 ? resolution : undefined })
        .then((id) => id).catch((e) => { if (!firstError) firstError = e; return null; });
    }
    const submits = await Promise.all(Array.from({ length: count }, submitOne));
    const ids = submits.filter(Boolean);
    // Surface the real engine error (e.g. a param the model rejected) instead of
    // a generic message — critical for spotting a genuinely broken model fast.
    if (!ids.length) {
      if(uncertainSubmissions){const known=(count-uncertainSubmissions)*perCredits;if(known>0)await wallet.refund(db,user.id,known,debitId);firstError=firstError||new Error('OpenAI submission needs checking. Do not resubmit.');firstError.uncertain=true;}
      throw firstError || new Error('Engine did not start the job');
    }

    const rows = ids.map((id) => ({ credit_debit_id: debitId, request_id: id, user_id: user.id, kind: 'image', model, prompt, aspect, credits: perCredits, status: 'processing' }));
    await db.from('jobs').insert(rows);

    // Refund any submissions that failed to start.
    const refund = (count - ids.length - uncertainSubmissions) * perCredits;
    if (refund > 0) await wallet.refund(db,user.id,refund,debitId);

    return json(200, { request_ids: ids, request_id: ids[0], credits: balance + refund, watermark: plan === 'free' && !isAdmin });
  } catch (e) {
    try { if (db && user && cost && !e.uncertain) await wallet.refund(db,user.id,cost,debitId); } catch (_) {}
    return json(502, { error: influencerSheet ? (e.uncertain ? 'Submission needs checking. Contact support before retrying.' : 'Could not start the character sheet. Please try again.') : ((e && e.message) || 'Generation failed'), refunded: e.uncertain ? 0 : cost });
  }
  } catch (fatal) {
    return json(500, { error: 'Server error — please try again.' });
  }
};
