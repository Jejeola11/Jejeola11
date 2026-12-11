const wallet=require('./_fuse-credit-wallet');
// ============================================================
// POST /.netlify/functions/ai-chat   (Fuse Reactor — multi-AI text hub)
// Auth required. Body: { model, prompt, images }
// Routes to Claude / ChatGPT / Gemini via MuAPI, charging credits per message.
// Submits the job and returns immediately — a serverless function can be
// killed by the platform before a long Claude/GPT/Gemini reply (especially
// with an image attached) finishes, so the browser polls job-status.js for
// the result instead of this function blocking until it's done (same pattern
// video generation already uses, since video renders take even longer).
// ============================================================
const { admin, getUser, json, getPlan } = require('./_supabase');
const { REACTOR_COST, canUseFree } = require('./_packs');
const { hasWaveSpeed, encodeModelImage, triggerTextWorker } = require('./_providers');

exports.handler = async (event) => {
  const debitId=wallet.newDebit();
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });


  const user = await getUser(event);
  if (!user) return json(401, { error: 'Please sign in again.' });

  let body; try { body = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'Bad request' }); }
  const model = body.model || 'gemini-2-5-flash';
  const prompt = (body.prompt || '').trim();
  const images = (Array.isArray(body.images) ? body.images : []).filter((u) => typeof u === 'string' && u).slice(0, 1);
  if(!REACTOR_COST[model])return json(400,{error:'Unknown model.'});
  const directGPT=!!require('./_openai-direct').textModel(model);
  if(directGPT?!require('./_openai-direct').key():!hasWaveSpeed())return json(503,{error:'The selected provider is not configured.'});
  let cost,priced;
  try { priced=await require('./_wavespeed-llm-pricing').quote(model,{prompt,referenceCount:images.length});cost=priced.credits; }
  catch(e) { return json(400,{error:e.message}); }
  if(body.quote===true)return json(200,{credits:cost,model,max_output_tokens:directGPT?require('./_gpt-pricing').POLICY.chatOutputTokens:null});
  if(body.accepted_credits!==cost)return json(409,{error:'Review the updated GPT credit price before sending.',credits:cost});
  if (!prompt) return json(400, { error: 'Type a message first.' });
  if (!cost) return json(400, { error: 'Unknown model.' });

  // Plan gating — free users only get the basic AIs. Default to 'pro' on error.
  let plan = 'pro', isAdmin = false;
  try { const p = await getPlan(user.id); plan = p.plan; isAdmin = p.isAdmin; } catch (e) {}
  if (plan === 'free' && !isAdmin && !canUseFree(model)) {
    return json(403, { error: 'This AI requires a subscription. Upgrade to unlock all models.', code: 'PLAN_REQUIRED' });
  }

  const db = admin();
  const { data: balance } = await wallet.spend(db,user.id,cost,debitId);
  if (balance === null) return json(402, { error: 'Not enough credits.', code: 'NO_CREDITS' });

  try {
    // A rich reply (especially with an image attached) can genuinely take
    // longer than Netlify's own function timeout — confirmed live
    // 2026-07-17. So this just inserts a pending job and returns
    // immediately; job-status.js does the actual WaveSpeed call lazily on
    // its first poll.
    const submission=directGPT?await require('./_openai-direct').submitText({prompt,imageUrl:images[0],model}):null;
    const id=submission?.requestId||'wsllm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    await db.from('jobs').insert({
      credit_debit_id: debitId,
      request_id: id, user_id: user.id, kind: 'chat', model: encodeModelImage(model, images[0]), prompt, credits: cost,
      status: submission?.completed?'completed':'processing',...(submission?.completed?{output_text:submission.text}:{}),meta:directGPT?{provider:submission.provider,pricing_version:require('./_gpt-pricing').POLICY.version,provider_usd_quote:priced.provider_usd,pricing_source:'wavespeed'}:undefined,
    });
    if(!directGPT)triggerTextWorker(id);
    return json(200, { request_id: id, credits: balance });
  } catch (e) {
    if(!e.uncertain)await wallet.refund(db,user.id,cost,debitId);
    return json(502, { error: e.message || 'AI failed', refunded: e.uncertain ? 0 : cost });
  }
};


