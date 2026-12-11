// ============================================================
// Multi-provider router for video + avatar generation.
//   Routes each job to the cheapest verified provider, with graceful
//   fallback to MuAPI when a provider key is missing. The provider is
//   encoded as a prefix on the request_id ("ws:" for WaveSpeed) so the
//   poller knows who to ask — ZERO database migration required, and old
//   bare MuAPI ids keep working untouched.
//
//   IMPORTANT: this file changes WHERE a job runs, never what the user
//   is charged. Credit pricing stays in _packs.js. WaveSpeed's real cost
//   is far lower than MuAPI's (Seedance -60/-80%, Kling -40/-50%), so the
//   margin per credit grows — that's the whole point of the migration.
//   Deploy is safe: with no WAVESPEED_KEY set, every route falls back to
//   MuAPI and behaviour is identical to before.
//
//   API formats verified 2026-07-15 against wavespeed.ai/docs:
//     submit: POST https://api.wavespeed.ai/api/v3/{model}
//             header Authorization: Bearer <key>;  returns data.id
//     poll:   GET  https://api.wavespeed.ai/api/v3/predictions/{id}/result
//             returns data.status (created|processing|completed|failed)
//             and data.outputs (array of URLs)
// ============================================================
const MU_BASE = 'https://api.muapi.ai/api/v1';
const WS_BASE = 'https://api.wavespeed.ai/api/v3';
const GOOGLE_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const hasWaveSpeed = () => !!process.env.WAVESPEED_KEY;
// GEMINI_API_KEY billing note: unlike MuAPI/WaveSpeed (small prepaid credit
// pools where a bad call costs cents), this key bills directly against a
// real Google account with no visible cap here. Built from Google's stable,
// documented Imagen (`predict`) / Veo (`predictLongRunning`) API contracts
// — NOT live-tested with an actual generation call in this session, on
// purpose, to avoid spending real money without the account owner directly
// watching. Test with a small manual generation before relying on it.
const hasGoogle = () => !!process.env.GEMINI_API_KEY;

// Recognizes an "out of funds/quota" style error from ANY provider (WaveSpeed,
// Google) so a caller can fall through to the next configured provider
// instead of dead-ending the user on it -- as opposed to swallowing every
// error type indiscriminately, which would hide a genuine integration bug
// (wrong field name, etc.) behind a confusing fallback failure instead.
// Real-world trigger: WaveSpeed's own "Insufficient balance" text, Google's
// quota/billing errors (RESOURCE_EXHAUSTED, "billing account"), and generic
// 402/429 status codes some gateways surface without a matching keyword.
function isBalanceError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  return /insufficient|balance|quota|billing|resource_exhausted|payment required|\b402\b|\b429\b/.test(msg);
}

// ---- WaveSpeed's own LLM API (replaces MuAPI's Claude wrapper) -------------
// A genuine unified, OpenAI-compatible chat-completions endpoint — 260+
// models including Claude, through the SAME WAVESPEED_KEY already used for
// every image/video/audio route above. Confirmed live 2026-07-17:
//   POST https://llm.wavespeed.ai/v1/chat/completions
//   Authorization: Bearer <WAVESPEED_KEY>
//   body: { model, messages: [{ role, content }] }
//     content can be a plain string, OR an array of
//     [{type:'text',text}, {type:'image_url', image_url:{url}}] for vision.
//   Genuinely SYNCHRONOUS — the completion is in the same response, no
//   request_id/poll cycle (unlike MuAPI's Claude wrapper, which is async).
// Model slug is 'anthropic/claude-sonnet-4.5' (note the DOT, not the dash
// MuAPI used) — every other plausible slug returned a clean 404 first.
const WS_LLM_BASE = 'https://llm.wavespeed.ai/v1';
const WS_LLM_MODEL = 'anthropic/claude-sonnet-4.5';

// Fuse Reactor's internal model keys (dash-separated, matching _packs.js's
// REACTOR_COST) -> WaveSpeed's actual LLM slugs (provider-prefixed, dotted
// version numbers) — every one confirmed live 2026-07-17.
const REACTOR_MODEL_MAP = {
  'claude-sonnet-4-5': 'anthropic/claude-sonnet-4.5',
  'claude-opus-4-5': 'anthropic/claude-opus-4.5',
  'claude-haiku-4-5': 'anthropic/claude-haiku-4.5',
  'gpt-5-5': 'openai/gpt-5.5',
  'gpt-5-2': 'openai/gpt-5.2',
  'gemini-2-5-pro': 'google/gemini-2.5-pro',
  'gemini-2-5-flash': 'google/gemini-2.5-flash',
};

// A chat/brief call can genuinely take longer than Vercel's own function
// timeout for a rich response (a full flyer brief, a long edit plan) —
// confirmed live 2026-07-17 (the exact same failure mode Resemble's long
// scripts hit): the platform kills the request and returns its own HTML
// error page, which crashes the frontend's response.json() with
// "Unexpected token '<'". So every chat/brief endpoint now just inserts a
// 'processing' job and returns immediately; job-status.js does the actual
// chatCompletion() call lazily on its first poll, same lazy-completion
// shape already used for Resemble audio. The optional reference image
// (vision calls only ever use one) rides along encoded into the `model`
// column since jobs has no dedicated column for it.
const MODEL_IMG_SEP = '::img::';
function encodeModelImage(model, imageUrl) {
  return imageUrl ? `${model}${MODEL_IMG_SEP}${imageUrl}` : model;
}
function decodeModelImage(encoded) {
  const idx = (encoded || '').indexOf(MODEL_IMG_SEP);
  if (idx === -1) return { model: encoded, imageUrl: null };
  return { model: encoded.slice(0, idx), imageUrl: encoded.slice(idx + MODEL_IMG_SEP.length) };
}

async function chatCompletion({ prompt, imageUrl, model, timeoutMs = 9000 }) {
  if(require('./_openai-direct').textModel(model))return require('./_openai-direct').chat({prompt,imageUrl,model,timeoutMs});
  if (!hasWaveSpeed()) throw new Error('WAVESPEED_KEY missing.');
  const content = imageUrl
    ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: imageUrl } }]
    : prompt;
  const wsModel = (model && REACTOR_MODEL_MAP[model]) || model || WS_LLM_MODEL;
  // Bounding the fetch converts a slow response into a normal catchable
  // error instead of letting the caller's own execution window (if any)
  // kill the process uncleanly. Default timeoutMs (9s) suits a short,
  // no-image, synchronous caller like audio-rewrite.js. A vision call with
  // even one small image measured 27s+ live (confirmed 2026-07-18) --
  // callers expecting that (text-job-worker-background.js) must pass a
  // much longer timeoutMs explicitly; the whole reason that caller exists
  // as a Background Function (15-minute budget) instead of a normal one.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${WS_LLM_BASE}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WAVESPEED_KEY || process.env.WAVESPEED_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: wsModel, max_tokens:4096, messages: [{ role: 'user', content }] }),
      signal: controller.signal,
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('WaveSpeed LLM took too long to respond — retrying.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j && j.error && j.error.message) || `WaveSpeed LLM HTTP ${res.status}`);
  const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!text) throw new Error('WaveSpeed LLM returned no text.');
  return text;
}

// Fires text-job-worker-background.js for a just-inserted text-kind job
// (chat/flyer-brief/video-edit-brief/flyer-suggest-layers) — fire-and-
// forget: Vercel Background Functions return 202 near-instantly on
// invocation while the real work (the actual chatCompletion call, which
// can genuinely take 30s+ with an image attached) continues server-side.
// Never throws — job-status.js's own retry-trigger safety net covers a
// failed/missed invocation, so a failure here must never block the
// caller's own response to the browser.
async function triggerTextWorker(requestId) {
  if (!process.env.APP_URL) return;
  try {
    await fetch(`${process.env.APP_URL}/api/text-job-worker-background`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: requestId }),
    });
  } catch (e) {}
}

// ---- WaveSpeed video routes -------------------------------------------------
// internal app slug -> how to build the WaveSpeed request. `pick` chooses the
// actual WaveSpeed model id (resolution is a separate model there, not a param).
// Field names verified from each model's page (t2v: prompt/aspect_ratio/duration
// /camera_fixed/seed; i2v adds image/last_image).
const VIDEO_ROUTES = {
  'seedance-2.0-mini-image-to-video': {kind:'i2v',pick:()=> 'bytedance/seedance-2.0-mini/image-to-video-turbo',durationRange:[4,15],resolutionParam:true,audioField:'generate_audio',waveSpeedOnly:true},
  'seedance-2.0-mini-text-to-video': {kind:'t2v',pick:()=> 'bytedance/seedance-2.0-mini/text-to-video-turbo',durationRange:[4,15],resolutionParam:true,audioField:'generate_audio',waveSpeedOnly:true},
  // Fuse Create flexible models (WaveSpeed native).
  // MiniMax H3: 3-15s. Image-to-video follows the input image canvas, so
  // aspect_ratio is deliberately omitted on that route.
  'minimax-h3-text-to-video': { kind: 't2v', pick: () => 'wavespeed-ai/minimax-h3/text-to-video', durationRange: [3, 15], resolutionParam: true },
  'minimax-h3-image-to-video': { kind: 'i2v', pick: () => 'wavespeed-ai/minimax-h3/image-to-video', durationRange: [3, 15], resolutionParam: true, noAspect: true },
  // Wan 3.0: 2-30s with optional native audio.
  'wan-3-text-to-video': { kind: 't2v', pick: () => 'alibaba/wan-3.0/text-to-video', durationRange: [2, 30], resolutionParam: true, audioField: 'generate_audio', promptExpansion: false },
  'wan-3-image-to-video': { kind: 'i2v', pick: () => 'alibaba/wan-3.0/image-to-video', durationRange: [2, 30], resolutionParam: true, audioField: 'generate_audio', promptExpansion: false },
  // Gemini Omni 1.1 Flash: 3-10s, synchronized audio, up to 4K.
  'gemini-omni-1.1-flash-text-to-video': { kind: 't2v', pick: () => 'google/gemini-omni-1.1-flash/text-to-video', durationRange: [3, 10], resolutionParam: true },
  'gemini-omni-1.1-flash-image-to-video': { kind: 'i2v', pick: () => 'google/gemini-omni-1.1-flash/image-to-video', durationRange: [3, 10], resolutionParam: true },
  // Exact WaveSpeed non-turbo Seedance 2.5 Image-to-Video.
  // Required: image + prompt. Optional: last_image. Duration 4-30s.
  // Resolution: 480p/720p/1080p/4k. Aspect ratio follows the input image.
  // Native synchronized audio is controlled by generate_audio.
  'seedance-2.5-image-to-video': {
    kind: 'i2v',
    pick: () => 'bytedance/seedance-2.5/image-to-video',
    durationRange: [4, 30],
    resolutionParam: true,
    audioField: 'generate_audio',
    noAspect: true,
    waveSpeedOnly: true,
  },
  'seedance-2.5-text-to-video': {
    kind: 'seedance25refs',
    pick: () => 'bytedance/seedance-2.5/text-to-video',
    durationRange: [4, 30],
    resolutionParam: true,
    audioField: 'generate_audio',
    waveSpeedOnly: true,
  },
  'seedance-2-mini-text-to-video': { kind: 't2v', pick: (o) => o.resolution === '720p' ? 'bytedance/seedance-v1-lite-t2v-720p' : 'bytedance/seedance-v1-lite-t2v-480p' },
  'seedance-2-mini-image-to-video': { kind: 'i2v', pick: (o) => o.resolution === '720p' ? 'bytedance/seedance-v1-lite-i2v-720p' : 'bytedance/seedance-v1-lite-i2v-480p' },
  'seedance-2-text-to-video': { kind: 't2v', pick: () => 'bytedance/seedance-v1-lite-t2v-720p' },
  'seedance-2-image-to-video': { kind: 'i2v', pick: () => 'bytedance/seedance-v1-lite-i2v-720p' },
  'seedance-2-vip-text-to-video': { kind: 't2v', pick: () => 'bytedance/seedance-v1-pro-t2v-1080p' },
  'seedance-2-vip-image-to-video': { kind: 'i2v', pick: () => 'bytedance/seedance-v1-pro-i2v-1080p' },
  'kling-v3-turbo-standard-text-to-video': { kind: 't2v', pick: () => 'kwaivgi/kling-v2.5-turbo-pro/text-to-video', guidanceScale: .8 },
  'kling-v3-turbo-standard-image-to-video': { kind: 'i2v', pick: () => 'kwaivgi/kling-v2.5-turbo-pro/image-to-video', noAspect: true, guidanceScale: .8 },
  'kling-v3-turbo-pro-text-to-video': { kind: 't2v', pick: () => 'kwaivgi/kling-v2.5-turbo-pro/text-to-video', guidanceScale: .8 },
  'kling-v3-turbo-pro-image-to-video': { kind: 'i2v', pick: () => 'kwaivgi/kling-v2.5-turbo-pro/image-to-video', noAspect: true, guidanceScale: .8 },
  // grok was previously kept on MuAPI on the (correct, at the time) logic
  // that xAI's OWN direct API costs more than MuAPI's markup on it — but
  // that compared against the wrong baseline. Confirmed live 2026-07-16
  // via WaveSpeed's own /models catalog: WaveSpeed hosts grok-imagine-video
  // at $0.05, cheaper than MuAPI's $0.15 for the same model — this was
  // never actually compared against WaveSpeed before.
  'grok-imagine-text-to-video': { kind: 't2v', pick: () => 'x-ai/grok-imagine-video/text-to-video', durationEnum: [6, 10] },
  'grok-imagine-image-to-video': { kind: 'i2v', pick: () => 'x-ai/grok-imagine-video/image-to-video', durationEnum: [6, 10], noAspect: true, noLastImage: true, resolutionParam: true },
  // Real ByteDance Seedance 2.0 (not the "seedance-2-*" slugs above, which
  // are actually the older v1-lite/v1-pro family — the "2" there is just
  // this app's own naming tier, a coincidence against WaveSpeed's real
  // version number). Used ONLY by the Avatar Creator's motion mode — kept
  // as its own slug rather than repointing 'seedance-2-image-to-video' so
  // Video Studio's existing pricing/behavior for that shared slug is
  // untouched. Confirmed live via GET /api/v3/models 2026-07-25: duration is
  // a continuous 4-15s range (not the v1 family's fixed enum), resolution
  // 480p/720p/1080p/4k, and it natively accepts a `last_image` end-frame —
  // exactly the chained-continuation shape the avatar pipeline already uses.
  'avatar-motion-seedance-2': { kind: 'i2v', pick: () => 'bytedance/seedance-2.0/image-to-video', durationRange: [4, 15], resolutionParam: true, noGenAudio: true },
};

// ---- WaveSpeed avatar routes (hyper-real talking-head clone) -----------------
// Field names verified: image, audio, prompt, resolution, seed, mask_image.
// InfiniteTalk = the flagship (best expression realism, 10-min, cheap).
const AVATAR_ROUTES = {
  'infinitetalk':      { pick: () => 'wavespeed-ai/infinitetalk' },
  'infinitetalk-fast': { pick: () => 'wavespeed-ai/infinitetalk-fast' },
  'omnihuman-1-5':     { pick: () => 'bytedance/avatar-omni-human-1.5' },
  'kling-v2-avatar-pro':      { pick: () => 'kwaivgi/kling-v2-ai-avatar-pro' },
  'kling-v2-avatar-standard': { pick: () => 'kwaivgi/kling-v2-ai-avatar-standard' },
};

// ---- Google direct routes (Imagen 4 + Veo 3.1) -------------------------------
// Confirmed live 2026-07-16 that this GEMINI_API_KEY has real access to both
// (via GET /v1beta/models — listed with method 'predict' for Imagen and
// 'predictLongRunning' for Veo). Existing MuAPI slugs mapped 1:1 so nothing
// else in the app needs to change to benefit from direct (no-markup) access.
const GOOGLE_IMAGE_ROUTES = {
  'google-imagen4-ultra': 'imagen-4.0-ultra-generate-001',
};
const GOOGLE_VIDEO_ROUTES = {
  'veo3-text-to-video': 'veo-3.1-generate-preview',
  'veo3-image-to-video': 'veo-3.1-generate-preview',
};
// Veo3 billed directly against GEMINI_API_KEY's Google Cloud account is a
// COMPLETELY SEPARATE balance from WaveSpeed/MuAPI -- topping up WaveSpeed
// does nothing for a Google-billing failure here (this is the actual cause
// behind a student seeing "insufficient funds" on Veo3 right after a
// WaveSpeed top-up -- Veo3 was never touching WaveSpeed at all). WaveSpeed
// also hosts Google's own Veo3.1 model (confirmed live on its catalog,
// 2026-07-20 -- google/veo3.1-fast/* at the same $1.20 price point already
// priced into VIDEO_COST for veo3-text-to-video), so it's wired here as a
// genuine fallback rather than leaving Google as the only path.
const GOOGLE_FALLBACK_WS_ROUTES = {
  'veo3-text-to-video': { kind: 't2v', pick: () => 'google/veo3.1-fast/text-to-video', resolutionParam: true, audioField: 'generate_audio' },
  'veo3-image-to-video': { kind: 'i2v', pick: () => 'google/veo3.1-fast/image-to-video', resolutionParam: true, audioField: 'generate_audio' },
};

function durInt(duration) { return parseInt(duration, 10) || 5; }

// --- WaveSpeed transport -----------------------------------------------------
async function wsSubmit(model, body, trackUncertainty=false) {
  const res = await fetch(`${WS_BASE}/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WAVESPEED_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(trackUncertainty ? {signal:AbortSignal.timeout(35000)} : {}),
  }).catch(error=>{if(trackUncertainty)error.uncertain=true;throw error;});
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((j && (j.message || j.error)) || ('WaveSpeed HTTP ' + res.status)),{uncertain:trackUncertainty&&res.status>=500});
  const id = j.data && j.data.id;
  if (!id) throw Object.assign(new Error('WaveSpeed did not return a task id'),{uncertain:trackUncertainty});
  return id;
}

async function wsPoll(id) {
  const res = await fetch(`${WS_BASE}/predictions/${id}/result`, {
    headers: { Authorization: `Bearer ${process.env.WAVESPEED_KEY||process.env.WAVESPEED_API_KEY}` },
  });
  const j = await res.json().catch(() => ({}));
  const d = j.data || {};
  const done = d.status === 'completed';
  const failed = d.status === 'failed';
  return { status: done ? 'completed' : failed ? 'failed' : 'processing', url: done ? (d.outputs && d.outputs[0]) : null, raw: d };
}

// --- MuAPI transport ---------------------------------------------------------
async function muSubmit(model, body) {
  const res = await fetch(`${MU_BASE}/${model}`, {
    method: 'POST',
    headers: { 'x-api-key': process.env.MUAPI_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    let msg = 'Engine HTTP ' + res.status;
    if (j && j.detail) msg = Array.isArray(j.detail) ? j.detail.map((d) => (d && d.msg) || JSON.stringify(d)).join('; ') : (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail));
    else if (j && j.error) msg = j.error.message || j.error;
    throw new Error(msg);
  }
  const id = j.request_id || j.id;
  if (!id) throw new Error('Engine did not start the job');
  return id;
}

async function muPoll(id) {
  const p = await (await fetch(`${MU_BASE}/predictions/${id}/result`, { headers: { 'x-api-key': process.env.MUAPI_KEY } })).json();
  const done = p.status === 'completed';
  const failed = p.status === 'failed' || p.status === 'cancelled';
  return { status: done ? 'completed' : failed ? 'failed' : 'processing', url: done ? (p.outputs && p.outputs[0]) : null, cost_usd: p.cost && p.cost.amount_usd, raw: p };
}

// --- Google transport ---------------------------------------------------------
// Imagen's predict call is SYNCHRONOUS — the image bytes come back in the same
// response, no polling. Returns base64 + mime type; the caller uploads it to
// storage and can mark the job "completed" immediately (same pattern already
// used for chat/flyer-brief's "immediate" responses).
async function googlePredictImage(model, { prompt, aspect }) {
  const res = await fetch(`${GOOGLE_BASE}/models/${model}:predict?key=${process.env.GEMINI_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: aspect || '1:1' } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j.error && j.error.message) || ('Google Imagen HTTP ' + res.status));
  const pred = j.predictions && j.predictions[0];
  // The exact REST field name for the base64 image wasn't confirmed via
  // public docs in this session (Vertex AI Imagen uses bytesBase64Encoded;
  // the Gemini API SDK surfaces it as image.imageBytes) — check both rather
  // than assume, so this doesn't silently break on a naming difference.
  const base64 = pred && (pred.bytesBase64Encoded || pred.imageBytes || (pred.image && pred.image.imageBytes));
  if (!base64) throw new Error('Google Imagen returned no image (unexpected response shape — see _providers.js comment)');
  return { base64, mimeType: (pred && pred.mimeType) || 'image/png' };
}

// Veo is a genuine long-running operation: submit returns an operation name,
// poll that name until done:true, then read the video URI out of the
// response. The exact nested response shape below follows Google's
// documented Veo response envelope but has not been round-trip-verified
// against a completed generation in this session (see the billing-risk note
// on hasGoogle()) — if the shape has drifted, pollGoogleVideo will just see
// no uri and report "processing" forever rather than crashing; watch for
// that if this is the first real thing that goes wrong here.
async function googleSubmitVideo(model, { prompt, aspect }) {
  const res = await fetch(`${GOOGLE_BASE}/models/${model}:predictLongRunning?key=${process.env.GEMINI_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instances: [{ prompt }], parameters: { aspectRatio: aspect || '16:9' } }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j.error && j.error.message) || ('Google Veo HTTP ' + res.status));
  if (!j.name) throw new Error('Google Veo did not return an operation name');
  return j.name; // e.g. "models/veo-3.1-generate-preview/operations/abc123"
}

async function googlePollVideo(operationName) {
  const res = await fetch(`${GOOGLE_BASE}/${operationName}?key=${process.env.GEMINI_API_KEY}`);
  const j = await res.json().catch(() => ({}));
  if (!j.done) return { status: 'processing' };
  if (j.error) return { status: 'failed' };
  const samples = j.response && j.response.generateVideoResponse && j.response.generateVideoResponse.generatedSamples;
  const uri = samples && samples[0] && samples[0].video && samples[0].video.uri;
  return { status: uri ? 'completed' : 'failed', url: uri };
}

// ============================================================
// PUBLIC API
// ============================================================

function wsVideoBody(route, opts, hosted) {
  // grok-imagine's WaveSpeed duration is a strict {6,10} enum — our app's
  // duration picker only ever offers "5s"/"10s", so 5 has to round up to
  // the nearest value grok actually accepts rather than being sent as-is.
  const rawDuration = durInt(opts.duration);
  let duration = rawDuration;
  if (route.durationEnum) duration = route.durationEnum.includes(rawDuration) ? rawDuration : route.durationEnum.reduce((a, b) => Math.abs(b - rawDuration) < Math.abs(a - rawDuration) ? b : a);
  else if (route.durationRange) duration = Math.min(route.durationRange[1], Math.max(route.durationRange[0], rawDuration));
  const body = { prompt: opts.prompt || '', duration };
  if (!route.noAspect) body.aspect_ratio = opts.aspect || '9:16';
  if (route.resolutionParam) body.resolution = opts.resolution || '720p';
  if (route.audioField) body[route.audioField] = opts.generate_audio !== false;
  if (route.guidanceScale != null) body.guidance_scale = route.guidanceScale;
  if (route.promptExpansion != null) body.enable_prompt_expansion = route.promptExpansion;
  // Seedance 2.0 can generate its own ambient/sound-effect audio track, but
  // the avatar pipeline always mutes+discards per-chunk audio and muxes the
  // cloned narration on once at the end — asking it to generate audio here
  // would just be wasted compute with no effect on the final video.
  if (route.noGenAudio) body.generate_audio = false;
  if (route.kind === 'seedance25refs') {
    const images = (Array.isArray(opts.reference_image_urls) ? opts.reference_image_urls : []).filter(Boolean).slice(0, 6);
    const videos = (Array.isArray(opts.reference_video_urls) ? opts.reference_video_urls : []).filter(Boolean).slice(0, 6);
    const audios = (Array.isArray(opts.reference_audio_urls) ? opts.reference_audio_urls : []).filter(Boolean).slice(0, 6);
    body.reference_images = images;
    body.reference_videos = videos;
    body.reference_audios = audios;
  } else if (route.kind === 'i2v') {
    body.image = (hosted && hosted[0]) || opts.image_url;
    if (hosted && hosted[1] && !route.noLastImage) body.last_image = hosted[1];
  }
  return body;
}

// Submit a VIDEO job. Returns { requestId, provider } — requestId is already
// prefixed for the poller. `hosted` is the array of already-hosted reference
// image URLs (start frame first). Tries Google direct first for veo3 models
// (no MuAPI markup), then WaveSpeed, then falls back to MuAPI — a failure at
// any tier (including an exhausted balance/quota) falls through to the
// next one instead of dead-ending the request, since each tier is billed
// against a genuinely separate account (Google Cloud vs WaveSpeed vs MuAPI).
async function submitVideo(model, opts, hosted) {
  const googleModel = GOOGLE_VIDEO_ROUTES[model];
  if (googleModel && hasGoogle() && !opts.strictModel) {
    try {
      const opName = await googleSubmitVideo(googleModel, opts);
      return { requestId: 'g:' + Buffer.from(opName).toString('base64url'), provider: 'google' };
    } catch (e) {
      // Fall through to WaveSpeed/MuAPI below rather than surfacing this —
      // a Google Cloud billing/quota failure here has nothing to do with
      // WaveSpeed's balance, so don't dead-end the user on it when an
      // alternate provider is configured. Still log anything that ISN'T a
      // recognized balance/quota error, so a genuine integration bug (bad
      // field, model renamed) doesn't just vanish behind a silent fallback.
      if (!isBalanceError(e)) console.error('[submitVideo] Google Veo failed, falling back:', e && e.message);
    }
  }
  const route = VIDEO_ROUTES[model] || GOOGLE_FALLBACK_WS_ROUTES[model];
  if (route && hasWaveSpeed()) {
    try {
      const id = await wsSubmit(route.pick(opts), wsVideoBody(route, opts, hosted));
      return { requestId: 'ws:' + id, provider: 'wavespeed' };
    } catch (e) {
      if (route.waveSpeedOnly || opts.strictModel) throw e;
      // Same idea: a WaveSpeed balance/quota error shouldn't dead-end the
      // user either — fall through to MuAPI below (the same fallback that
      // already runs when WAVESPEED_KEY is simply unset).
      if (!isBalanceError(e)) console.error('[submitVideo] WaveSpeed failed, falling back:', e && e.message);
    }
  } else if (route && (route.waveSpeedOnly || opts.strictModel)) {
    throw new Error('The selected video model is temporarily unavailable. Please try again later.');
  }
  // MuAPI (default / fallback) — unchanged behaviour.
  const payload = { prompt: opts.prompt, aspect_ratio: opts.aspect, duration: durInt(opts.duration), resolution: opts.resolution };
  if (hosted && hosted.length) { payload.images_list = hosted; payload.image_url = hosted[0]; }
  const id = await muSubmit(model, payload);
  return { requestId: id, provider: 'muapi' };
}

// Submit an AVATAR (talking-head) job. image + audio -> talking video.
async function submitAvatar(model, { image, audio, prompt, resolution }) {
  const route = AVATAR_ROUTES[model];
  if (route && hasWaveSpeed()) {
    try {
      const body = { image, audio, prompt: prompt || '', resolution: resolution || '480p' };
      const id = await wsSubmit(route.pick(), body);
      return { requestId: 'ws:' + id, provider: 'wavespeed' };
    } catch (e) {
      // A WaveSpeed balance/quota error shouldn't dead-end the user —
      // fall through to MuAPI below (the same fallback that already runs
      // when WAVESPEED_KEY is simply unset).
      if (!isBalanceError(e)) console.error('[submitAvatar] WaveSpeed failed, falling back:', e && e.message);
    }
  }
  // MuAPI fallback (existing omnihuman / kling-avatar slugs).
  const id = await muSubmit(model, { image_url: image, audio_url: audio, prompt });
  return { requestId: id, provider: 'muapi' };
}

// Poll ANY job by its (possibly prefixed) request id.
async function pollAny(requestId, context) {
  if(typeof requestId==='string'&&requestId.startsWith('oa:'))return require('./_openai-direct').poll(requestId.slice(3),context);
  if (typeof requestId === 'string' && requestId.indexOf('ws:') === 0) return wsPoll(requestId.slice(3));
  if (typeof requestId === 'string' && requestId.indexOf('g:') === 0) {
    const opName = Buffer.from(requestId.slice(2), 'base64url').toString();
    return googlePollVideo(opName);
  }
  return muPoll(requestId);
}

// Submit an IMAGE job via Google Imagen when routed and available — the
// call is synchronous (image bytes come back immediately, no polling), so
// this returns the decoded image directly rather than a request id. The
// caller uploads it to storage and can mark its job "completed" right away
// (same immediate-completion pattern already used for chat/flyer-brief).
// Returns null if this model isn't a Google route or the key isn't set —
// callers should fall back to their existing MuAPI path in that case.
async function submitImageGoogle(model, opts) {
  const googleModel = GOOGLE_IMAGE_ROUTES[model];
  if (!googleModel || !hasGoogle()) return null;
  const { base64, mimeType } = await googlePredictImage(googleModel, opts);
  return { base64, mimeType, provider: 'google' };
}

// ---- WaveSpeed voice cloning (Omnivoice) -------------------------------------
// One call does BOTH cloning and synthesis: give a short reference speech
// sample (any URL/file-path/base64) + target text, get back audio spoken in
// that voice — no separate "create voice profile" step, no persistent voice
// id to manage. Every call re-supplies the reference sample, so this is a
// WaveSpeed-only feature with no external voice provider involved.
// Fields verified live 2026-07-16 via a clean validation error: `text` and
// `audio` are required, `speed` is optional (default 1). `reference_text` —
// the exact transcript of the reference audio clip — is confirmed via
// WaveSpeed's published docs (checked 2026-07-17) as an optional field that
// "significantly improves cloning accuracy" (phoneme-level alignment between
// what was said and how it sounds); omitting it is a real contributor to a
// cloned voice drifting toward a generic/default accent instead of the
// speaker's own. Routes through the same "ws:"-prefixed pollAny() as
// video/avatar jobs.
async function submitSpeech({ audio, text, speed, referenceText }) {
  if (!hasWaveSpeed()) throw new Error('Voice cloning needs WAVESPEED_KEY.');
  if (!audio) throw new Error('Missing reference voice sample.');
  if (!text) throw new Error('Missing script text.');
  const body = { audio, text, speed: speed || 1 };
  if (referenceText) body.reference_text = referenceText;
  const id = await wsSubmit('wavespeed-ai/omnivoice/voice-clone', body);
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- Resemble AI (a second, higher-fidelity voice option alongside
// Omnivoice) ------------------------------------------------------------------
// Unlike Omnivoice's every-call "clone from a fresh sample" approach,
// Resemble voices are trained ONCE ahead of time in Resemble's own dashboard
// (or via their separate voice-training API — not wired up here) and reused
// by a persistent voice_uuid. Its /synthesize endpoint is genuinely
// SYNCHRONOUS — the audio comes back in the same response, no polling, no
// request_id — confirmed live 2026-07-17 (a real call against
// f.cluster.resemble.ai/synthesize with a trained voice_uuid returned base64
// WAV audio directly, ~1-2s regardless of clip length so far tested).
// Needs RESEMBLE_API_KEY (Vercel env var, never hardcoded here).
const RESEMBLE_SYNC_BASE = 'https://f.cluster.resemble.ai';
const RESEMBLE_API_BASE = 'https://app.resemble.ai/api/v2';

function hasResemble() { return !!process.env.RESEMBLE_API_KEY; }

async function synthesizeResemble({ text, voiceUuid }) {
  if (!hasResemble()) throw new Error('Resemble voice needs RESEMBLE_API_KEY.');
  if (!voiceUuid) throw new Error('Missing Resemble voice.');
  if (!text) throw new Error('Missing script text.');
  const res = await fetch(`${RESEMBLE_SYNC_BASE}/synthesize`, {
    method: 'POST',
    headers: { Authorization: `Token ${process.env.RESEMBLE_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ voice_uuid: voiceUuid, data: text }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.success === false) throw new Error((j && j.message) || `Resemble HTTP ${res.status}`);
  if (!j.audio_content) throw new Error('Resemble returned no audio.');
  return { base64: j.audio_content, format: j.output_format || 'wav', durationSec: j.duration };
}

// Lists only the voices actually trained on this account (real clones and
// marketplace add-ons), never the 150+ built-in stock voices every Resemble
// account starts with — distinguished by `source`: stock voices carry
// source "Resemble Voice", this account's own trained clones carry an empty
// source. page_size=200 in one call comfortably covers a real account's own
// voice count (confirmed live: 159 total stock+own fit on a single page).
async function listResembleVoices() {
  if (!hasResemble()) return [];
  const res = await fetch(`${RESEMBLE_API_BASE}/voices?page=1&page_size=200`, {
    headers: { Authorization: `Token ${process.env.RESEMBLE_API_KEY}` },
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.success === false) throw new Error((j && j.message) || `Resemble HTTP ${res.status}`);
  return (j.items || [])
    .filter((v) => !v.source && v.voice_status === 'Ready')
    .map((v) => ({ uuid: v.uuid, name: v.name }));
}

// ---- WaveSpeed's Gemini Omni Video Edit (video-to-video, holistic AI edit) ---
// Real, prompt-driven video editing — captions, restyling, relighting, cuts,
// whatever a single instruction can describe — as opposed to this app's own
// deterministic pipeline (transcribe -> caption -> element -> CTA), which is
// more reliable/controllable but can't do things like true color grading.
// Confirmed live 2026-07-16: exists on WaveSpeed (unlike MuAPI's own
// `gemini-omni-video-edit`, which needs a Pro/Business plan upgrade there —
// this is a different provider, no such gate here). Required fields
// confirmed via clean validation errors: `video`, then `prompt`. Routes
// through the same "ws:"-prefixed pollAny() as every other WaveSpeed job.
async function submitVideoEdit({ video, prompt }) {
  if (!hasWaveSpeed()) throw new Error('AI video editing needs WAVESPEED_KEY.');
  if (!video) throw new Error('Missing video.');
  if (!prompt) throw new Error('Describe the edit.');
  const id = await wsSubmit('google/gemini-omni-flash/video-edit', { video, prompt });
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- WaveSpeed's Gemini Omni Flash "reference-to-video" (Omni Studio) ------
// Generates video with visual/character consistency from reference images —
// the WaveSpeed equivalent of what Omni Studio's reference feature needed;
// the MuAPI model it used before (Seedance omni-reference) was never found
// on WaveSpeed under any slug. Required fields confirmed live 2026-07-17 via
// clean validation errors: `images` (array), then `prompt`. Audio-reference
// support (the MuAPI model's other input) is NOT confirmed here — this is
// image+prompt only until proven otherwise; don't assume audio_urls works.
async function submitOmniReference({ images, prompt, aspect }) {
  if (!hasWaveSpeed()) throw new Error('WAVESPEED_KEY missing.');
  if (!images || !images.length) throw new Error('Add at least one reference image.');
  if (!prompt) throw new Error('Describe the video you want.');
  const body = { images: images.slice(0, 9), prompt };
  if (aspect) body.aspect_ratio = aspect;
  const id = await wsSubmit('google/gemini-omni-flash/reference-to-video', body);
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- Sync Labs' lipsync-2-pro (the Avatar Creator "resync" pass) ----------
// Zero-shot lipsync resync: takes an ALREADY-GENERATED video + its narration
// audio and re-syncs the mouth against that same audio for tighter accuracy
// than InfiniteTalk's own built-in sync — a genuine second pass, not a
// replacement generation. Confirmed live 2026-07-17: required fields are
// `video` and `audio` (both singular URLs); optional `sync_mode` controls
// mismatched-length handling (left at its default here). Billed at
// $0.08/second of audio — see resyncCredits() in _packs.js.
async function submitLipsyncResync({ video, audio }) {
  if (!hasWaveSpeed()) throw new Error('WAVESPEED_KEY missing.');
  if (!video) throw new Error('Missing video.');
  if (!audio) throw new Error('Missing audio.');
  const id = await wsSubmit('sync/lipsync-2-pro', { video, audio });
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- Kling Lip-Sync Dialogue — add real speech to an EXISTING video -------
// Confirmed live on WaveSpeed's own model catalog, 2026-07-20 (schemas
// pulled from wavespeed.ai/models/kwaivgi/kling-lipsync/*; not yet
// round-trip tested against a completed generation in this codebase — if
// either call ever errors on a field name, this comment is the place to
// correct it). Two variants, same shape as submitLipsyncResync above but a
// DIFFERENT provider (Kling itself, not Sync Labs) and text mode gets you
// speech from a typed script with NO separate audio-generation step:
//   text  -> kwaivgi/kling-lipsync/text-to-video  {video, text, voice_id, voice_language, voice_speed}
//   audio -> kwaivgi/kling-lipsync/audio-to-video {video, audio}
// BOTH require a source VIDEO with a visible face (not a still image) --
// this dubs dialogue onto a clip you already generated (e.g. Kling Turbo
// Pro's silent motion), it does not animate a photo from scratch.
const LIPSYNC_DIALOGUE_ROUTES = {
  text: 'kwaivgi/kling-lipsync/text-to-video',
  audio: 'kwaivgi/kling-lipsync/audio-to-video',
};
// The only publicly documented example voice_id for the text-to-video
// variant -- WaveSpeed's docs don't list the full catalog of voice
// characters, so this is the one known-safe default until a real script
// confirms it works (or needs swapping) against arbitrary text.
const LIPSYNC_DEFAULT_VOICE_ID = 'genshin_klee2';

async function submitLipsyncDialogue({ video, mode, text, voice_language, voice_speed, audio }) {
  if (!hasWaveSpeed()) throw new Error('WAVESPEED_KEY missing.');
  if (!video) throw new Error('Missing source video.');
  const useAudio = mode === 'audio';
  const wsModel = LIPSYNC_DIALOGUE_ROUTES[useAudio ? 'audio' : 'text'];
  let body;
  if (useAudio) {
    if (!audio) throw new Error('Missing audio.');
    body = { video, audio };
  } else {
    if (!text) throw new Error('Missing script text.');
    body = { video, text, voice_id: LIPSYNC_DEFAULT_VOICE_ID, voice_language: voice_language || 'en', voice_speed: voice_speed || 1 };
  }
  const id = await wsSubmit(wsModel, body);
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- Flyer Studio image route (WaveSpeed's GPT Image 2) --------------------
// The model the user specifically wants for "perfect flyer design" — but
// MuAPI's wrapper for it genuinely takes 50-90s+ of real inference time
// regardless of quality/resolution settings (confirmed live 2026-07-16,
// see flyer-hero.js's history). WaveSpeed hosts the SAME OpenAI model
// independently (confirmed live 2026-07-16 — this was wrongly assumed
// unavailable before; always verify a provider's catalog directly rather
// than assuming), and is meaningfully faster: ~38-48s wall-clock, because
// it defaults to quality:medium/resolution:1k instead of MuAPI's
// high/2K default, with no visible quality loss (verified by direct
// image comparison — marble-podium/bokeh product shot). Its aspect_ratio
// is a real native enum here too (unlike MuAPI's GPT Image 2, which only
// has 3 fixed sizes) — every ratio Flyer Studio offers (1:1, 4:5, 3:4,
// 9:16, 16:9) confirmed accepted via live validation-error probing, so no
// center-crop-after-generation workaround is needed on this route. The
// edit/image-to-image variant's reference-image field is `images` (a
// plain array) — NOT `images_list`, which is MuAPI's convention.
const FLYER_IMAGE_ROUTES = {
  'gpt-image-2-ws-text-to-image': 'openai/gpt-image-2/text-to-image',
  'gpt-image-2-ws-edit': 'openai/gpt-image-2/edit',
  // Nano Banana Pro (Gemini 3.0 Pro Image) -- confirmed live 2026-07-18 via
  // validation-error probing (real slugs, not guessed). Used for the hero
  // visual + layer steps per Ria's explicit request; flyer-composite.js
  // (the final text-compositing pass) stays on GPT Image 2 above.
  'nano-banana-pro-ws-text-to-image': 'google/nano-banana-pro/text-to-image',
  'nano-banana-pro-ws-edit': 'google/nano-banana-pro/edit',
};
// Returns null (never throws) when WAVESPEED_KEY isn't set, so callers can
// fall back to their own MuAPI route — same graceful-degrade pattern as
// submitImageGoogle.
async function submitFlyerImage(model, { prompt, aspect, images }) {
  if(require('./_openai-direct').imageModel(model))return require('./_openai-direct').submitImage(model,{prompt,aspect,images});
  const wsModel = FLYER_IMAGE_ROUTES[model];
  if (!wsModel || !hasWaveSpeed()) return null;
  const body = { prompt, aspect_ratio: aspect || '4:5' };
  if (images && images.length) body.images = images;
  const id = await wsSubmit(wsModel, body);
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- WaveSpeed general IMAGE routes (Image Studio, avatar model sheets,
// anywhere an image model is used across the whole app) --------------------
// Every entry below was pulled straight from WaveSpeed's own live model
// catalog (GET /api/v3/models — a real endpoint most integrations miss;
// it returns the full JSON schema for all 941 hosted models) on 2026-07-16,
// not guessed or assumed unavailable. `sizeParam: true` means this model
// has NO aspect_ratio field at all — it takes a literal "W*H" pixel size
// string instead, so ASPECT_TO_SIZE below covers this app's aspect options.
// `maxImages` is the model's OWN real cap (straight from its schema's
// `images` maxItems) — several are far higher than the 3-image cap this
// app used to hard-code out of caution, which is the direct fix for
// references silently not all being "considered": nano-banana and GPT
// Image 2 both really do accept up to 10-16 images, they just were never
// being sent.
const IMAGE_ROUTES = {
  'gpt-image-2.5-sunburst':     { t2i: 'openai/gpt-image-2.5-sunburst/text-to-image', i2i: 'openai/gpt-image-2.5-sunburst/edit', maxImages: 16, resolutionParam: true, qualityParam: true },
  'gpt-image-2.5-flare':        { t2i: 'openai/gpt-image-2.5-flare/text-to-image', i2i: 'openai/gpt-image-2.5-flare/edit', maxImages: 16, resolutionParam: true, qualityParam: true },
  'minimax-h3-image':           { t2i: 'wavespeed-ai/minimax-h3/text-to-image', i2i: 'wavespeed-ai/minimax-h3/image-edit', maxImages: 9, resolutionParam: true, maxResolution: '2k' },
  'flux-schnell-image':        { t2i: 'wavespeed-ai/flux-schnell', sizeParam: true },
  'flux-dev-image':            { t2i: 'wavespeed-ai/flux-dev', sizeParam: true, i2i: 'wavespeed-ai/flux-dev', singleImage: true, imageField: 'image' },
  'qwen-image':                { t2i: 'wavespeed-ai/qwen-image/text-to-image-2512', i2i: 'wavespeed-ai/qwen-image/edit-2511', sizeParam: true, maxImages: 3 },
  'flux-2-pro':                { t2i: 'wavespeed-ai/flux-2-pro/text-to-image', i2i: 'wavespeed-ai/flux-2-pro/edit', sizeParam: true, maxImages: 3 },
  'seedream-5.0':               { t2i: 'bytedance/seedream-v5.0-pro', i2i: 'bytedance/seedream-v5.0-pro/edit', maxImages: 10, resolutionParam: true, maxResolution: '2k' },
  'hunyuan-image-3.0':          { t2i: 'wavespeed-ai/hunyuan-image-3-instruct/text-to-image', i2i: 'wavespeed-ai/hunyuan-image-3-instruct/edit', sizeParam: true, maxImages: 2 },
  'hunyuan-image-2.1':          { t2i: 'wavespeed-ai/hunyuan-image-2.1', sizeParam: true },
  'hidream_i1_full_image':      { t2i: 'wavespeed-ai/hidream-i1-full', i2i: 'wavespeed-ai/hidream-e1-full', sizeParam: true, singleImage: true, imageField: 'image' },
  'nano-banana':                { t2i: 'google/nano-banana/text-to-image', i2i: 'google/nano-banana/edit', maxImages: 10 },
  'nano-banana-2':              { t2i: 'google/nano-banana-2/text-to-image', i2i: 'google/nano-banana-2/edit', maxImages: 14, resolutionParam: true },
  'gpt-image-2-text-to-image':  { t2i: 'openai/gpt-image-2/text-to-image', i2i: 'openai/gpt-image-2/edit', maxImages: 16 },
};
// These 5 models have no native aspect_ratio param — this app's own 5
// aspect options mapped to a reasonable "W*H" pixel size for each.
const ASPECT_TO_SIZE_1K = {
  '1:1': '1024*1024', '4:5': '1024*1280', '3:4': '1024*1366', '2:3': '1024*1536',
  '3:2': '1536*1024', '4:3': '1366*1024', '9:16': '832*1472', '16:9': '1472*832', '21:9': '1536*658',
};
const ASPECT_TO_SIZE_2K = {
  '1:1': '2048*2048', '4:5': '1638*2048', '3:4': '1536*2048', '2:3': '1366*2048',
  '3:2': '2048*1366', '4:3': '2048*1536', '9:16': '1152*2048', '16:9': '2048*1152', '21:9': '2048*878',
};
function wsImageSize(aspect, resolution) {
  const hi = resolution === '2k' || resolution === '4k';
  const map = hi ? ASPECT_TO_SIZE_2K : ASPECT_TO_SIZE_1K;
  return map[aspect] || (hi ? '2048*2048' : '1024*1024');
}
function wsResolution(route, resolution) {
  if (!resolution) return undefined;
  if (route.maxResolution === '2k' && resolution === '4k') return '2k';
  return resolution;
}
// Returns null when this model has no WaveSpeed route or the key isn't set.
// The dedicated Fuse Atelier creator can request WaveSpeed-only mode at the
// API layer; older callers still retain their normal fallback behavior.
async function submitImageWS(model, { prompt, aspect, images, resolution, quality, size, waveOnly }) {
  if(!waveOnly&&require('./_openai-direct').imageModel(model))return require('./_openai-direct').submitImage(model,{prompt,aspect,images,resolution,quality,size});
  const route = IMAGE_ROUTES[model];
  if (!route || !hasWaveSpeed()) return null;
  const hasRefs = Array.isArray(images) && images.length > 0;
  if (hasRefs && !route.i2i) return null;
  const wsModel = hasRefs ? route.i2i : route.t2i;
  const body = { prompt };
  if (route.sizeParam) body.size = wsImageSize(aspect, resolution);
  else body.aspect_ratio = aspect || '1:1';
  if (route.resolutionParam && resolution) body.resolution = wsResolution(route, resolution);
  if (route.qualityParam) body.quality = quality || 'medium';
  if (hasRefs) {
    if (route.singleImage) body[route.imageField || 'image'] = images[0];
    else body.images = images.slice(0, route.maxImages || 3);
  }
  const id = await wsSubmit(wsModel, body, waveOnly);
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

// ---- WaveSpeed utility TOOL routes (upscale, background remove, object
// erase) — same live-catalog verification as IMAGE_ROUTES above. -----------
const TOOL_ROUTES = {
  'ai-image-upscale':      { model: 'wavespeed-ai/image-upscaler', extra: () => ({ target_resolution: '4k' }) },
  'ai-background-remover': { model: 'wavespeed-ai/image-background-remover' },
  'ai-object-eraser':      { model: 'wavespeed-ai/image-eraser', promptField: true },
};
async function submitToolWS(slug, { image, prompt }) {
  const route = TOOL_ROUTES[slug];
  if (!route || !hasWaveSpeed()) return null;
  const body = { image, ...(route.extra ? route.extra() : {}) };
  if (route.promptField && prompt) body.prompt = prompt;
  const id = await wsSubmit(route.model, body);
  return { requestId: 'ws:' + id, provider: 'wavespeed' };
}

module.exports = { submitVideo, submitAvatar, submitSpeech, submitImageGoogle, submitVideoEdit, submitOmniReference, submitLipsyncResync, submitLipsyncDialogue, submitFlyerImage, submitImageWS, submitToolWS, pollAny, VIDEO_ROUTES, AVATAR_ROUTES, hasWaveSpeed, hasGoogle, synthesizeResemble, listResembleVoices, hasResemble, chatCompletion, encodeModelImage, decodeModelImage, triggerTextWorker };

