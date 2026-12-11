const wallet=require('./_fuse-credit-wallet');
// ============================================================
// POST /api/video-generate   (Video Studio — async submit)
// ============================================================
const { admin, getUser, json, getPlan } = require('./_supabase');
const { VIDEO_MODELS, videoCreditsForRequest, canUseFree } = require('./_packs');
const { muapiHostImage } = require('./_muapi');
const { submitVideo } = require('./_providers');
const { RATIOS, normalizeReferencePrompt, normalizeFramePrompt, fitVideoFrames, validateModelInputs } = require('./_video-inputs');

exports.handler = async (event) => {
  const debitId=wallet.newDebit();
  try {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

    const user = await getUser(event);
    if (!user) return json(401, { error: 'Please sign in again.' });

    let body;
    try { body = JSON.parse(event.body || '{}'); }
    catch (e) { return json(400, { error: 'Bad request' }); }

    if(['seedance-2.5-image-to-video','seedance-2.5-text-to-video','seedance-2-text-to-video','seedance-2-image-to-video'].includes(body.model)){
      const version=body.model.includes('2.5')?'2.5':'2.0';
      const images=[body.image_url,...(body.reference_image_urls||[])].filter(Boolean);
      const videos=body.reference_video_urls||[],audios=body.reference_audio_urls||[];
      const reference=body.reference_mode==='reference'&&images.length||videos.length||audios.length||images.length>2;
      const op=reference?'reference-to-video':images.length?'image-to-video':'text-to-video';
      const inputs={prompt:body.prompt,duration:parseInt(body.duration,10)||5,resolution:body.resolution||'720p',generate_audio:body.generate_audio!==false};
      if(op==='reference-to-video'){inputs.image_urls=images;inputs.video_urls=videos;inputs.audio_urls=audios;inputs.aspect_ratio=body.aspect||'16:9';}
      else if(op==='image-to-video'){inputs.image_url=images[0];if(images[1])inputs.end_image_url=images[1];}
      else inputs.aspect_ratio=body.aspect||'16:9';
      return require('./_higgsfield-jobs').run(event,{model:'bytedance/seedance-'+version+'/'+op,inputs,quote:body.quote,accepted_credits:body.accepted_credits,client_request_id:body.client_request_id});
    }

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspect = body.aspect || '16:9';
    if (!RATIOS.includes(aspect)) return json(400,{error:'Choose a supported aspect ratio.'});
    const duration = body.duration || '5s';
    const resolution = body.resolution || '720p';
    const generate_audio = body.generate_audio !== false;
    const requestedModel = body.model || '';

    const image_url = (body.image_url || '').trim() || undefined;
    const extraImages = (Array.isArray(body.reference_image_urls) ? body.reference_image_urls : []).filter(Boolean);
    const referenceVideoUrls = (Array.isArray(body.reference_video_urls) ? body.reference_video_urls : []).filter(Boolean);
    const referenceAudioUrls = (Array.isArray(body.reference_audio_urls) ? body.reference_audio_urls : []).filter(Boolean);
    const referenceVideoDurations = (Array.isArray(body.reference_video_durations) ? body.reference_video_durations : [])
      .map(v => Math.max(0, Number(v) || 0));
    const referenceAudioDurations = (Array.isArray(body.reference_audio_durations) ? body.reference_audio_durations : [])
      .map(v => Math.max(0, Number(v) || 0));

    const isSeedance25 = requestedModel === 'seedance-2.5-image-to-video' || requestedModel === 'seedance-2.5-text-to-video';
    const referenceMode = body.reference_mode || 'frames';
    if (!['frames','reference'].includes(referenceMode)) return json(400,{error:'Choose reference images or start/end frames.'});

    const allSeedanceImages = isSeedance25
      ? [image_url, ...extraImages].filter(Boolean).filter((u, i, arr) => arr.indexOf(u) === i)
      : extraImages.slice(0, 4);

    const totalSeedanceRefs = allSeedanceImages.length + referenceVideoUrls.length + referenceAudioUrls.length;

    let model;
    if (isSeedance25) {
      if (!prompt) return json(400, { error: 'Add a prompt for Seedance 2.5.' });
      if (totalSeedanceRefs > 6) {
        return json(400, { error: 'Seedance 2.5 supports up to 6 references in Fuse.' });
      }

      const seconds = parseInt(duration, 10) || 5;
      if (seconds < 4 || seconds > 30) {
        return json(400, { error: 'Seedance 2.5 duration must be between 4 and 30 seconds.' });
      }
      if (!['480p', '720p', '1080p', '4k'].includes(resolution)) {
        return json(400, { error: 'Seedance 2.5 supports 480p, 720p, 1080p, or 4K.' });
      }

      const totalVideoRefSeconds = referenceVideoDurations.reduce((s, v) => s + Math.max(2, Math.ceil(v || 0)), 0);
      const totalAudioRefSeconds = referenceAudioDurations.reduce((s, v) => s + Math.ceil(v || 0), 0);
      if (totalVideoRefSeconds > 30) {
        return json(400, { error: 'Seedance 2.5 reference videos can total up to 30 seconds.' });
      }
      if (totalAudioRefSeconds > 30) {
        return json(400, { error: 'Seedance 2.5 reference audio can total up to 30 seconds.' });
      }

      // Preserve exact I2V behavior for a start image (+ optional last frame).
      // Switch to Seedance 2.5's official reference-guided T2V route when
      // the user adds 3+ images or any video/audio reference.
      const needsReferenceRoute =
        referenceMode === 'reference' ||
        referenceVideoUrls.length > 0 ||
        referenceAudioUrls.length > 0 ||
        allSeedanceImages.length > 2 ||
        allSeedanceImages.length === 0;

      model = needsReferenceRoute
        ? 'seedance-2.5-text-to-video'
        : 'seedance-2.5-image-to-video';
    } else {
      model = (image_url || extraImages.length)
        ? requestedModel.replace('text-to-video', 'image-to-video')
        : requestedModel;
    }

    if (!VIDEO_MODELS[model]) return json(400, { error: 'Unknown video model.' });
    try { validateModelInputs(model,{duration,resolution,prompt,images:[image_url,...extraImages].filter(Boolean).filter((u,i,a)=>a.indexOf(u)===i).length,videos:referenceVideoUrls.length,audios:referenceAudioUrls.length}); }
    catch(e){return json(400,{error:e.message})}
    const narrowAspects = /veo|gemini-omni|grok/.test(model) ? ['16:9','9:16'] : /kling/.test(model) ? ['16:9','9:16','1:1'] : isSeedance25 ? RATIOS : RATIOS.filter(x=>x!=='21:9');
    if(!narrowAspects.includes(aspect))return json(400,{error:'This model does not support the selected aspect ratio.'});
    let submittedPrompt=prompt;
    if(isSeedance25){
      try{submittedPrompt=normalizeReferencePrompt(prompt,{image:allSeedanceImages.length,video:referenceVideoUrls.length,audio:referenceAudioUrls.length})}
      catch(e){return json(400,{error:e.message})}
    }else{
      try{submittedPrompt=normalizeFramePrompt(prompt,[image_url,...extraImages].filter(Boolean).filter((u,i,a)=>a.indexOf(u)===i).length)}
      catch(e){return json(400,{error:e.message})}
    }
    if(model.startsWith('kling-v3-turbo-')&&submittedPrompt.length>2500)return json(400,{error:'Shorten the Kling prompt to fit 2,500 characters including its reference labels.'});

    if (!isSeedance25 && !prompt && !image_url) {
      return json(400, { error: 'Add a prompt or a starting image.' });
    }

    let plan = 'pro', isAdmin = false;
    try {
      const p = await getPlan(user.id);
      plan = p.plan;
      isAdmin = p.isAdmin;
    } catch (e) {}

    if (plan === 'free' && !isAdmin && !canUseFree(model)) {
      return json(403, {
        error: 'Video requires a subscription. Upgrade to unlock all models.',
        code: 'PLAN_REQUIRED'
      });
    }

    const normalizedReferenceVideoSeconds = isSeedance25
      ? Math.min(30, referenceVideoDurations.reduce((s, v) => s + Math.max(2, Math.ceil(v || 0)), 0))
      : 0;

    const cost = videoCreditsForRequest(model, duration, resolution, {
      referenceVideoCount: isSeedance25 ? referenceVideoUrls.length : 0,
      referenceVideoSeconds: normalizedReferenceVideoSeconds,
    });
    if (!cost) return json(400, { error: 'Could not price this video model.' });
    if(body.quote===true)return json(200,{credits:cost,model});
    if(body.accepted_credits!=null && body.accepted_credits!==cost)return json(409,{error:'The credit price changed. Review the cost and try again.',credits:cost});

    const db = admin();
    const { data: balance, error: spendError } = await wallet.spend(db,user.id,cost,debitId);

    if (spendError) return json(500, {
      error: 'Could not check your credits. No generation was started.'
    });
    if (balance === null) return json(402, {
      error: 'Not enough credits.',
      code: 'NO_CREDITS'
    });

    try {
      let hosted = [];

      if (isSeedance25) {
        // Fuse uploads refs to a public Supabase bucket, so WaveSpeed can use
        // those URLs directly. For I2V hosted[0] = start and hosted[1] = end.
        hosted = allSeedanceImages.slice(0, 2);
      } else if (image_url || extraImages.length) {
        const toHost = [];
        if (image_url) toHost.push(image_url);
        extraImages.slice(0, 4).forEach((u) => { if (u !== image_url) toHost.push(u); });
        hosted = toHost;
      }

      if(model.includes('image-to-video') && hosted.length){
        // Prepare from our original references rather than an expiring rehost.
        const originals=isSeedance25?allSeedanceImages.slice(0,2):[image_url,...extraImages].filter(Boolean).filter((u,i,a)=>a.indexOf(u)===i).slice(0,2);
        hosted=await fitVideoFrames(db,user.id,originals,aspect);
        if(!process.env.WAVESPEED_KEY)hosted=await Promise.all(hosted.map(muapiHostImage));
      }

      const { requestId } = await submitVideo(model, {
        prompt: submittedPrompt,
        strictModel: true,
        aspect,
        duration,
        resolution,
        image_url,
        generate_audio,
        reference_image_urls: isSeedance25 ? allSeedanceImages.slice(0, 6) : extraImages.slice(0, 4),
        reference_video_urls: isSeedance25 ? referenceVideoUrls.slice(0, 6) : [],
        reference_audio_urls: isSeedance25 ? referenceAudioUrls.slice(0, 6) : [],
      }, hosted);

      await db.from('jobs').insert({
        credit_debit_id: debitId,
        request_id: requestId,
        user_id: user.id,
        kind: 'video',
        model,
        prompt,
        aspect,
        credits: cost,
        status: 'processing'
      });

      return json(200, {
        request_id: requestId,
        credits: balance,
        charged: cost,
        routed_model: model
      });
    } catch (e) {
      const msg = typeof e.message === 'string' ? e.message : 'Could not start video';
      try {
        await wallet.refund(db,user.id,cost,debitId);
      } catch (_) {}
      try {
        await db.from('jobs').insert({
          credit_debit_id: debitId,
          request_id: 'failed-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
          user_id: user.id,
          kind: 'video',
          model,
          prompt,
          aspect,
          credits: cost,
          status: 'failed',
          error_message: msg,
        });
      } catch (_) {}
      return json(502, { error: msg, refunded: cost });
    }
  } catch (fatal) {
    console.error('[video-generate]', fatal);
    return json(500, { error: 'Server error — please try again.' });
  }
};

