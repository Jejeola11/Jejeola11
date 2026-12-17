(() => {
'use strict';
const $=id=>document.getElementById(id);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=value=>{try{const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
const active=job=>job&&['queued','searching','verifying','drafting'].includes(job.status);
const statusNames={new:'Found',audited:'Reviewed',qualified:'Reviewed',asked:'Contacted',contacted:'Contacted',pitched:'Contacted',replied:'Replied',sample_ready:'Sample ready',sample_sent:'Sample sent',proposal_sent:'Quote sent',deposit_paid:'Deposit paid',in_delivery:'In delivery',delivered:'Delivered',won:'Client won',lost:'Not a fit'};
const state={followups:[],profile:null,prospects:[],jobs:[],credits:0,cost:30,view:'discover',session:null,starting:false,selected:null,detailTab:'opportunity',step:0,draft:{},polling:false};
let toastTimer,pollTimer,requestKey,expiryTimer;
let uploadingProject=false;
const rewrittenEmails=new Map();
const rewritingEmails=new Set();
const markingPitches=new Set();
let rewriteCost=1;
const clientViews=['discover','profile','proposals','tracker','prospects','recent'];
const requestedView=new URL(location.href).searchParams.get('view');
if(clientViews.includes(requestedView)){
  state.view=requestedView;
  if(['profile','proposals','tracker'].includes(requestedView)&&!history.state?.clientInner){const base=new URL(location.href);base.searchParams.delete('view');history.replaceState({clientView:'discover'},'',base);const inner=new URL(base);inner.searchParams.set('view',requestedView);history.pushState({clientView:requestedView,clientInner:true},'',inner)}
}
function navigate(view){const next=new URL(location.href);view==='discover'?next.searchParams.delete('view'):next.searchParams.set('view',view);history.pushState({clientView:view,clientInner:['profile','proposals','tracker'].includes(view)},'',next);state.view=view;render();window.scrollTo(0,0)}
window.addEventListener('popstate',()=>{state.view=new URL(location.href).searchParams.get('view')||'discover';if(state.session)render()});
const mediaTypes={'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
function projectMedia(x){const u=url(x.url);if(!u)return '';const ext=new URL(u).pathname.split('.').pop().toLowerCase();if(['mp4','mov','webm'].includes(ext))return `<video class="project-preview" src="${escape(u)}" controls playsinline preload="metadata"></video>`;if(['jpg','jpeg','png','webp','gif','avif'].includes(ext))return `<img class="project-preview" src="${escape(u)}" alt="${escape(x.title||'Your project')}" loading="lazy">`;return source(u,'Open project ↗')}
async function uploadProject(index,file){
  if(!file||uploadingProject)return;
  const type=file.type||({'mp4':'video/mp4','mov':'video/quicktime','webm':'video/webm','jpg':'image/jpeg','jpeg':'image/jpeg','png':'image/png','webp':'image/webp','gif':'image/gif','avif':'image/avif'}[file.name.split('.').pop().toLowerCase()]);
  if(!mediaTypes[type])return toast('Choose an MP4, MOV, WebM, JPG, PNG, WebP, GIF or AVIF file.');
  const limit=type.startsWith('video/')?100:20;
  if(!file.size||file.size>limit*1024*1024)return toast('Choose a '+(type.startsWith('video/')?'video under 100 MB.':'picture under 20 MB.'));
  collect();uploadingProject=true;const status=$('uploadStatus'+index);status.textContent='Uploading '+file.name+'… Keep this window open.';
  const controls=[...$('setupContent').querySelectorAll('button,input,textarea,select')];controls.forEach(el=>el.disabled=true);
  try{
    const sb=await Fuse.client(),path=state.session.user.id+'/client-proof/'+crypto.randomUUID()+'.'+mediaTypes[type];
    const result=await sb.storage.from('avatars').upload(path,file,{contentType:type,upsert:false,cacheControl:'3600'});if(result.error)throw result.error;
    const link=sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;if(!url(link))throw new Error('No usable upload link. Please retry.');
    state.draft.projects||=[];state.draft.projects[index]||={};state.draft.projects[index].url=link;
    if(!state.draft.projects[index].title)state.draft.projects[index].title=file.name.replace(/\.[^.]+$/,'');
    rememberDraft();uploadingProject=false;renderSetup();toast('Upload saved. Add a short description of your work.');
  }catch(e){status.textContent='Upload failed: '+(e.message||'Check your connection and retry.')+' Your previous project is unchanged.';controls.forEach(el=>el.disabled=false)}finally{uploadingProject=false}
}
const price=p=>{try{return new Intl.NumberFormat('en',{style:'currency',currency:p.currency||'USD',maximumFractionDigits:2}).format(p.price_amount||0)}catch{return (p.currency||'USD')+' '+p.price_amount}};
const date=value=>value?new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'Date not published';
const source=(link,label='View source ↗')=>url(link)?`<a class="source-link" href="${escape(url(link))}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>`:'';
const field=(key,label,value='',type='text',hint='')=>`<label class="field"><span>${label}</span>${type==='textarea'?`<textarea name="${key}" placeholder="${hint}">${escape(value)}</textarea>`:`<input name="${key}" type="${type}" value="${escape(value)}" placeholder="${hint}" ${type==='number'?'min="0.01" step="0.01"':''}>`}</label>`;
function toast(text){$('notice').textContent=text;$('notice').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').classList.remove('show'),4000)}
async function api(body){return Fuse.api('client-agent',body)}
function normalizeProfile(p){if(!p)return null;if(p.version===2)return p;return {name:'',skill:p.skill||'',buyer:p.niche||'',offer_title:p.work||'',purpose:'',market:p.location||'',portfolio:p.portfolio||'',day1:'',day2:'',price_amount:null,currency:'USD',projects:[],approved:false,legacy_price:p.price||''}}
function q(p){return p.qualification_json||{}}
function currentJob(){return state.jobs.find(active)||state.jobs[0]}
function ready(){return state.profile?.approved&&state.profile.version===2}
const searchStorage=()=>`fuse-client-search-${state.session?.user?.id||'guest'}`;
function searchPrefs(){try{return JSON.parse(localStorage.getItem(searchStorage())||'{}')}catch{return {}}}
function saveSearchPrefs(patch){try{localStorage.setItem(searchStorage(),JSON.stringify({...searchPrefs(),...patch}))}catch{}}
function searchSuggestions(){
  const p=state.profile||{},m=state.session?.user?.user_metadata||{};
  const buyer=(p.buyer||'businesses').trim(),service=(m.client_title||p.offer_title||p.skill||'creative services').trim(),market=(Array.isArray(m.client_markets)&&m.client_markets[0]||p.market||'').split(',')[0].trim();
  return [`${buyer} looking for ${service}`,`${service} for ${buyer}${market?' in '+market:''}`,`${buyer} with recent launches needing ${service}`].map(x=>x.slice(0,130));
}
function header(){return `<nav class="client-links" aria-label="Client workspace"><button type="button" data-view="proposals"><span>My Proposals</span><i aria-hidden="true">›</i></button><button type="button" data-view="profile"><span>My Profile</span><i aria-hidden="true">›</i></button><button type="button" data-view="tracker"><span>My Tracker</span><i aria-hidden="true">›</i></button></nav><nav class="tabs" aria-label="Prospect lists">${[['discover','Prospect Research'],['prospects','All Prospects'],['recent','Recent']].map(([key,label])=>`<button type="button" data-view="${key}" class="${state.view===key?'active':''}" aria-current="${state.view===key?'page':'false'}">${label}</button>`).join('')}</nav>`}
function render(){
  const innerView=['profile','proposals','tracker'].includes(state.view);
  document.body.classList.toggle('client-inner-open',innerView);
  const siteHeader=document.querySelector('.reference-header');
  if(siteHeader&&!$('clientBack')){
    const back=document.createElement('button');back.id='clientBack';back.className='client-back';back.type='button';back.setAttribute('aria-label','Back to Client workspace');back.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>';siteHeader.prepend(back);
  }
  if($('menuCredits'))$('menuCredits').textContent=state.credits+' left';
  if($('clientBack'))$('clientBack').onclick=()=>{if(history.state?.clientInner)history.back();else navigate('discover')};
  $('app').innerHTML=(innerView?'':header())+`<div class="client-view" id="clientView">${state.view==='profile'?ClientProfile.render(state):state.view==='offer'?renderOffer():state.view==='proposals'?renderProposals():state.view==='tracker'?renderTracker():state.view==='prospects'?renderProspects():state.view==='recent'?renderRecent():renderDiscover()}</div>`;
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>navigate(b.dataset.view));
  if(state.view==='proposals')loadProposalHistory();
  if(state.view==='profile')ClientProfile.mount(state,render,toast);
  document.querySelectorAll('[data-setup]').forEach(b=>b.onclick=()=>openSetup());
  document.querySelectorAll('[data-prospect]').forEach(b=>b.onclick=()=>openProspect(b.dataset.prospect));
  $('resetOffer')?.addEventListener('click',resetOffer);
  $('researchSearch')?.addEventListener('submit',e=>{e.preventDefault();startResearch()});
  $('searchQuery')?.addEventListener('input',e=>{saveSearchPrefs({query:e.target.value});$('clearSearch').hidden=!e.target.value});
  $('clearSearch')?.addEventListener('click',()=>{const input=$('searchQuery');input.value='';saveSearchPrefs({query:''});$('clearSearch').hidden=true;input.focus()});
  $('researchFilter')?.addEventListener('click',()=>{const box=$('researchInstructions');box.hidden=!box.hidden;$('researchFilter').setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)$('searchInstructions').focus()});
  $('searchInstructions')?.addEventListener('input',e=>saveSearchPrefs({instructions:e.target.value}));
  document.querySelectorAll('[data-search-term]').forEach(b=>b.onclick=()=>{const input=$('searchQuery');input.value=b.dataset.searchTerm;saveSearchPrefs({query:input.value});$('clearSearch').hidden=false;input.focus()});
  $('refreshResearch')?.addEventListener('click',()=>poll(true));
  $('viewLatest')?.addEventListener('click',()=>{state.view='recent';render()});
  clearTimeout(expiryTimer);const last=currentJob();if(state.view==='discover'&&last?.status==='completed'&&last.completed_at){const remaining=Date.parse(last.completed_at)+86400000-Date.now();if(remaining>0)expiryTimer=setTimeout(()=>render(),remaining+100)}
}
function setupIntro(){return `<section class="panel intro-empty"><p class="kicker">YOUR FIRST STEP</p><h2>Teach Fuse what <span class="chrome-text">you sell.</span></h2><p>Bring your skill, your strongest work and one clear offer. Fuse will use them to research businesses you can genuinely help.</p><div class="intro-steps"><div><b>01 · Your proof</b><span>Your skill + portfolio</span></div><div><b>02 · Your offer</b><span>Buyer, scope and price</span></div><div><b>03 · Your market</b><span>Where to find your first three</span></div></div><button class="chrome-button" data-setup>${state.profile?'Review my saved details':'Set up my agent'} <span aria-hidden="true">→</span></button><p class="cost-note">Answer a few simple questions to get started. Your saved prospects stay in My Prospects.</p></section>`}
function jobPanel(){
  const job=currentJob();if(!job)return '';
  const running=active(job),failed=job.status==='failed';
  const step={queued:0,searching:1,verifying:2,drafting:3,completed:4,failed:0}[job.status]||0;
  return `<section class="panel job-panel ${failed?'job-error':''}" aria-live="polite"><p class="kicker">${running?'RESEARCH IN PROGRESS':failed?'RESEARCH PAUSED':'LATEST RESEARCH'}</p><h2>${running?'Your five prospects are taking shape.':failed?'This search could not finish.':job.result_count+' prospect'+(job.result_count===1?'':'s')+' ready to review.'}</h2><p>${escape(job.message)}</p>${running?`<div class="stage-list" aria-label="Research stage ${step+1} of 5">${Array.from({length:5},(_,i)=>`<span class="${i<=step?'done':''}"></span>`).join('')}</div><p class="job-meta">${escape(['Queued','Finding businesses','Verifying sources','Preparing pitches'][step])} · Your research is saved. You can leave and come back.</p><button class="text-button" id="refreshResearch">Check progress ↻</button>`:`<p class="job-meta">${escape(job.market)} · ${date(job.created_at)}${job.credits_refunded?' · '+job.credits_refunded+' credits returned':''}</p>${job.result_count?'<button class="text-button" id="viewLatest">View my prospects →</button>':''}`}</section>`;
}
function renderDiscover(){
  const prefs=searchPrefs(),recent=Array.isArray(prefs.recent)?prefs.recent.slice(0,3):[],suggestions=searchSuggestions(),j=currentJob();
  const searching=state.starting||active(j),fresh=j?.status==='completed'&&j.completed_at&&Date.now()-Date.parse(j.completed_at)<86400000;
  const results=fresh?state.prospects.filter(x=>q(x).agent_job_id===j.id):[];
  return `<section class="research-home"><form id="researchSearch"><div class="research-search-row"><div class="research-search-field"><span class="research-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></span><input id="searchQuery" type="search" value="${escape(prefs.query||'')}" placeholder="Search for prospects" aria-label="Search for prospects" autocomplete="off"><button type="button" id="clearSearch" aria-label="Clear search" ${prefs.query?'':'hidden'}>×</button></div><button type="button" id="researchFilter" class="research-filter chrome-button" aria-label="Add search instructions" aria-expanded="false" aria-controls="researchInstructions"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></svg></button></div><div id="researchInstructions" class="research-instructions" hidden><label for="searchInstructions">Add instructions</label><textarea id="searchInstructions" maxlength="1000" rows="3" placeholder="Describe the businesses, opportunities, or details you want Fuse to prioritize.">${escape(prefs.instructions||'')}</textarea></div><button type="submit" id="startResearch" class="chrome-button research-submit" ${searching?'disabled':''}>${searching?'Searching…':`Search <span class="research-credit">✧ ${state.cost} credits</span>`}</button></form>${searching?`<div class="research-loading" role="status" aria-live="polite"><div class="research-logo-ring"><img src="media/fuse-mark-palette.webp" alt=""></div><p>Searching...</p><small>${escape(j?.message||'Finding prospects that fit your profile.')}</small></div>`:fresh?`<div class="research-results"><div class="section-heading"><h2>${results.length?`${results.length} prospects found`:'Research complete'}</h2><small>Shown here for 24 hours · saved in All Prospects and Recent</small></div>${results.length?`<div class="prospect-grid">${results.map(card).join('')}</div>`:`<p>${escape(j.message||'No prospects met the evidence standard. Unused credits were returned.')}</p>`}</div>`:`<div class="research-suggestions">${recent.length?`<div class="research-list-head"><span aria-hidden="true">◴</span><h2>Recent</h2></div>${recent.map(x=>`<button type="button" data-search-term="${escape(x)}">${escape(x)}</button>`).join('')}`:''}<div class="research-list-head"><span aria-hidden="true">✧</span><h2>Suggestions</h2></div>${suggestions.map(x=>`<button type="button" data-search-term="${escape(x)}">${escape(x)}</button>`).join('')}</div>`}</section>`;
}
function founderTitle(p){
  const person=q(p).person;
  const founder=person?.source_url&&/\b(?:co[\s-]?)?founder\b/i.test(person.role||'')?person.name:'';
  return founder ? founder+' Founder Of '+p.brand_name : p.brand_name;
}
function pitchFit(p){
  const score=Number(p.opportunity_score);
  return p.opportunity_score!=null&&Number.isFinite(score)?'Pitch Fit · '+Math.round(score)+'/100':'Pitch Fit · Unrated';
}
function offerLine(p){
  const m=q(p), amount=p.offer_price??m.approved_offer?.price_amount;
  return amount>0?'Suggested quote '+price({price_amount:amount,currency:p.offer_currency||m.approved_offer?.currency}):'Quote to be set';
}
function prospectMeta(p){
  return `<div class="prospect-meta"><strong>${escape(offerLine(p))}</strong><span>${escape(p.location||'Location not listed')}</span></div>`;
}
function card(p){
  const m=q(p);
  return `<article class="panel prospect-card"><div class="card-top"><span class="pitch-fit">${escape(pitchFit(p))}</span><span class="pill">${escape(statusNames[p.status]||p.status)}</span></div>
    <h3><button type="button" class="prospect-card-title" data-prospect="${escape(p.id)}">${escape(founderTitle(p))}</button></h3>
    ${prospectMeta(p)}
    <p class="description prospect-summary-preview">${escape(m.description||p.current_activity||p.visible_problem||'Open the prospect to review the available information.')}</p>
    <button type="button" class="chrome-button full" data-prospect="${escape(p.id)}">View prospect <span aria-hidden="true">→</span></button></article>`;
}
function renderProspects(){
  const cards=state.prospects.map(card).join('');
  return `<div class="prospect-grid">${cards||'<div class="empty"><p>No prospects yet.</p></div>'}</div>`;
}
function renderRecent(){
  const rows=[...state.prospects].sort((a,b)=>Date.parse(b.created_at||b.updated_at||0)-Date.parse(a.created_at||a.updated_at||0)).slice(0,30);
  return `<div class="prospect-grid">${rows.length?rows.map(card).join(''):'<div class="empty"><h2>No prospects yet.</h2><p>Start with Prospect Research to find businesses that fit your offer.</p></div>'}</div>`;
}
function initialPitches(p){
  return (p.conversation_json||[]).filter(message=>message.kind==='initial');
}
function pitchSent(p,type){
  return initialPitches(p).some(message=>type==='email'?message.channel==='email':message.channel!=='email');
}
function pitchButton(p,type){
  const sent=pitchSent(p,type);
  return `<button type="button" class="chrome-button" data-mark-pitch="${type}" ${sent||markingPitches.has(p.id)?'disabled':''}>${sent?'<span aria-hidden="true">✓</span> SENT':'Mark sent'}</button>`;
}
function proposalGroups(prospects){
  const offers=[], responses=[], submissions=[];
  for(const p of prospects){
    const history=p.conversation_json||[];
    const secured=['deposit_paid','in_delivery','delivered','won'].includes(p.status);
    const answered=secured||p.status==='replied'||p.reply_text?.trim()||history.some(m=>m.kind==='received');
    const contacted=answered||p.last_contacted_at||initialPitches(p).length||history.some(m=>m.kind==='follow_up')||
      ['asked','contacted','pitched','sample_sent','proposal_sent'].includes(p.status);
    if(secured) offers.push(p);
    if(answered) responses.push(p);
    if(contacted) submissions.push(p);
  }
  return [
    ['Offers',offers,'Jobs marked won, paid, in delivery or delivered will appear here.'],
    ['Responded',responses,'Record a client reply in your tracker to see it here.'],
    ['Submitted Proposals',submissions,'Mark an email or DM as sent in Your Pitch to see it here.']
  ];
}
let loadingHistory=false,completeHistory=null;
async function loadProposalHistory(){
  const base=state.prospects;
  if(loadingHistory||base.length<300||completeHistory===base)return;
  loadingHistory=true;
  try{
    const all=new Map(base.map(p=>[p.id,p]));
    for(let offset=300;;offset+=100){
      const {rows}=await api({action:'proposal-page',offset});
      if(base!==state.prospects)return;
      for(const row of rows)if(!all.has(row.id))all.set(row.id,row);
      if(rows.length<100)break;
    }
    state.prospects=completeHistory=[...all.values()];
    if(state.view==='proposals')render();
  }catch{
    if($('historyNote'))$('historyNote').textContent='Only recent records are shown. Reopen Proposals to retry.';
  }finally{
    loadingHistory=false;
    if(base!==state.prospects&&state.view==='proposals')loadProposalHistory();
  }
}
function renderProposals(){
  const expanded=document.querySelector('.proposal-board details[open]')?.dataset.group;
  return `<section class="proposal-board" aria-labelledby="proposal-title">
    <h1 id="proposal-title">Proposals and offers</h1>
    ${state.prospects.length>=300&&completeHistory!==state.prospects?'<small id="historyNote" role="status">Loading older records…</small>':''}
    ${proposalGroups(state.prospects).map(([label,rows,hint],i)=>`
      <details name="proposal-list" data-group="${i}" ${expanded===String(i)?'open':''}>
        <summary>${label} (${rows.length})<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="M4 7l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
        ${rows.length?rows.map(p=>`<button type="button" data-prospect="${escape(p.id)}"><span>${escape(founderTitle(p))}</span><small>${escape(statusNames[p.status]||'Tracked')} →</small></button>`).join(''):`<p>${hint}</p>`}
      </details>`).join('')}
  </section>`;
}
function renderTracker(){
  const rows=state.prospects;
  const due=rows.filter(p=>p.next_follow_up&&Date.parse(p.next_follow_up)<=Date.now()&&!['lost','won','delivered'].includes(p.status));
  const stages=[['Found',p=>['new','audited','qualified'].includes(p.status)],['Contacted',p=>['asked','contacted','pitched'].includes(p.status)],['In conversation',p=>['replied','sample_ready','sample_sent','proposal_sent'].includes(p.status)],['Won',p=>['deposit_paid','in_delivery','delivered','won'].includes(p.status)]];
  return `<div class="section-heading"><h2>My Tracker</h2><small>${rows.length} saved prospects</small></div><div class="tracker-grid">${stages.map(([label,test])=>`<div><strong>${rows.filter(test).length}</strong><span>${label}</span></div>`).join('')}</div><div class="section-heading"><h2>Follow-ups due</h2><small>${due.length} to review</small></div><div class="followup-list">${due.length?due.map(p=>`<button class="followup-row" data-prospect="${escape(p.id)}"><span>${escape(p.brand_name)}<small>Review your conversation before following up.</small></span><span class="due">${date(p.next_follow_up)} ↗</span></button>`).join(''):'<div class="empty"><h2>Nothing due right now.</h2><p>Record your sent messages in each prospect’s Track tab to keep follow-ups organized.</p></div>'}</div>`;
}
function offerDetails(p){return `<dl class="offer-grid">${[['Buyer',p.buyer],['Purpose',p.purpose],['Deliverables',p.deliverables],['Length / formats',[p.length,p.formats].filter(Boolean).join(' · ')],['I handle',p.included],['Client supplies',p.client_inputs],['Turnaround',p.turnaround],['Revision limit',p.revisions],['Price',price(p)],['Not included',p.exclusions||'No extra exclusions supplied'],['Market',p.market]].map(([k,v])=>`<div class="detail-row"><dt>${k}</dt><dd>${escape(v||'Not supplied')}</dd></div>`).join('')}</dl>`}
function renderOffer(){const p=state.profile;if(!p)return setupIntro();return `<section class="panel"><p class="kicker">${ready()?'YOUR SOURCE OF TRUTH':'REVIEW YOUR EXISTING PROFILE'}</p><h2>${escape(p.offer_title||p.skill||'Your offer')}</h2>${!ready()?'<div class="inline-alert">Your earlier details are preserved. Complete the new fields and approve your offer before researching.</div>':''}<div class="action-row"><button class="secondary-button" id="resetOffer">Clear offer and start again ↻</button></div><p class="source-note">Clear your saved offer and setup answers. Your prospects, pitches and follow-ups stay saved.</p>${offerDetails(p)}<p class="offer-note">Fuse uses this exact scope and price. A new project or different deliverables require your approval. Portfolio links are saved as proof references; Fuse does not claim to have watched your videos.</p><button class="chrome-button" data-setup>Edit my offer</button>${source(p.portfolio,'Open my portfolio ↗')}</section>`}
async function load(){const data=await api({action:'load'});if(data.locked){$('app').innerHTML=window.renderFuseAgentLocked();return;}state.portfolio=data.portfolio||{};state.followups=data.followups||[];state.profile=normalizeProfile(data.profile);state.prospects=data.prospects;state.jobs=data.jobs;state.credits=data.credits;state.cost=data.research_cost;rewriteCost=data.rewrite_cost??1;render();schedulePoll()}
function schedulePoll(){clearTimeout(pollTimer);if(active(currentJob()))pollTimer=setTimeout(()=>poll(),8000)}
async function poll(manual=false){if(state.polling)return;const job=currentJob();if(!active(job))return;state.polling=true;try{const r=await api({action:'status',id:job.id});const i=state.jobs.findIndex(x=>x.id===job.id);state.jobs[i]=r.job;if(!active(r.job)){await load();toast(r.job.status==='completed'?'Your research is ready to review.':'Research stopped. Your credit refund is saved.')}else {if(!$('setupDialog').open&&!$('prospectDialog').open)render();if(manual)toast(r.job.message)}}catch{if(manual)toast('Could not refresh progress. Your saved job is still available.')}finally{state.polling=false;schedulePoll()}}
async function startResearch(){
  if(state.starting||active(currentJob()))return;const query=$('searchQuery')?.value.trim(),instructions=$('searchInstructions')?.value.trim()||'',market=(state.session?.user?.user_metadata?.client_markets?.join(', ')||state.profile?.market||'').trim();if(!query)return toast('Enter what you want to search for.');if(!ready()){openSetup();return}if(!market)return toast('Add a target market to your profile first.');
  if(state.credits<state.cost)return toast('You need '+state.cost+' credits. Open Pricing at the top to add credits.');
  saveSearchPrefs({query,instructions,recent:[query,...(searchPrefs().recent||[]).filter(x=>x!==query)].slice(0,3)});
  requestKey=requestKey||crypto.randomUUID();state.starting=true;render();
  try{const r=await api({action:'start',market,query,instructions,request_key:requestKey});state.jobs=[r.job,...state.jobs.filter(x=>x.id!==r.job.id)];state.credits=r.credits;requestKey=null;state.starting=false;render();schedulePoll();toast('Research saved. You can leave and come back.')}catch(e){state.starting=false;render();toast(e.message)}
}
async function resetOffer(){
  if(!confirm('Clear your offer and all setup answers? Your saved prospects, pitches, follow-ups and uploaded media will remain.'))return;
  const button=$('resetOffer');if(button){button.disabled=true;button.textContent='Clearing offer…';}
  try{
    await api({action:'reset-profile'});
    try{localStorage.removeItem('fuse_agent_draft_'+state.session.user.id)}catch{}
    state.profile=null;state.draft={currency:'USD',projects:[]};state.step=0;state.view='discover';
    render();openSetup();toast('Offer cleared. Start fresh from Step 1.');
  }catch(e){toast(e.message);if(button){button.disabled=false;button.textContent='Clear offer and start again ↻';}}
}
function openSetup(){
  state.step=0;state.draft=structuredClone(state.profile||{currency:'USD',projects:[]});state.draft.approved=false;
  try{const saved=JSON.parse(localStorage.getItem('fuse_agent_draft_'+state.session.user.id)||'null');if(saved)state.draft={...state.draft,...saved,approved:false}}catch{}
  renderSetup();$('setupDialog').showModal();
}
function rememberDraft(){try{localStorage.setItem('fuse_agent_draft_'+state.session.user.id,JSON.stringify(state.draft))}catch{}}
function collect(){const form=$('setupForm');if(!form)return;for(const input of form.querySelectorAll('[name]')){const key=input.name;if(key.startsWith('project_')){const [,i,prop]=key.split('_');state.draft.projects||=[];state.draft.projects[i]||={};state.draft.projects[i][prop]=input.value}else if(input.type==='checkbox')state.draft[key]=input.checked;else state.draft[key]=input.value}rememberDraft()}
function projectFields(p,i){const x=p.projects?.[i]||{};return `<section class="project-edit"><h3>Project ${i+1}${i===0?' · strongest relevant proof':' · optional'}</h3>${field('project_'+i+'_title','Project title',x.title)}<label class="field upload-field"><span>Upload a video or image</span><input type="file" data-upload-project="${i}" accept="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp,image/gif,image/avif"><small>Videos up to 100 MB · Images up to 20 MB. Uploaded work gets a shareable link for your pitches.</small></label><p id="uploadStatus${i}" class="inline-status" role="status" aria-live="polite"></p>${projectMedia(x)}${field('project_'+i+'_url','Or paste a video, image or project link',x.url,'url')}${field('project_'+i+'_description','What you personally created and what it demonstrates',x.description,'textarea','Describe the work honestly. No unverified sales claims.')}<label class="field"><span>Project type</span><select name="project_${i}_kind"><option value="concept" ${x.kind!=='client'?'selected':''}>Practice / uncommissioned concept</option><option value="client" ${x.kind==='client'?'selected':''}>Commissioned client work</option></select></label></section>`}
function renderSetup(){
  const p=state.draft,step=state.step,titles=['Show Fuse what you can create.','What should a client hire you for?','Where should Fuse look?','Review your agent.'];
  let content='';
  if(step===0)content=`<p class="wizard-description">Tell Fuse what you create and add your strongest work. Already have notes about your service? Paste them below to save time.</p><details class="assignment-box"><summary>Use my existing service notes · optional</summary>${field('day1','My skills and strongest work',p.day1,'textarea')}${field('day2','My target customer and service offer',p.day2,'textarea')}<button type="button" class="secondary-button" id="organizeAnswers">Organize my answers</button><p>Fuse extracts a draft for you to review. It will not invent missing details or inspect your videos.</p><p id="organizeStatus" class="inline-status" aria-live="polite"></p></details>${field('name','Your professional name',p.name)}${field('skill','What can you confidently create?',p.skill,'textarea','e.g. AI presenter videos and product commercials')}${field('portfolio','Your portfolio link · optional',p.portfolio,'url')}${field('upwork','Upwork profile · optional',p.upwork,'url')}<h3>Your strongest work</h3><p class="source-note">Add one to three projects. Your descriptions help Fuse choose relevant proof. Video playback is not automatically reviewed.</p>${projectFields(p,0)}<details class="assignment-box"><summary>Add more proof · optional</summary>${[1,2].map(i=>projectFields(p,i)).join('')}</details>`;
  if(step===1)content=`<p class="wizard-description">Keep one clear offer. Review every field—especially anything extracted from your notes.</p>${field('buyer','Who is your buyer?',p.buyer,'text','e.g. founder-led education businesses')}${field('purpose','What would they use your work for?',p.purpose,'textarea')}${field('offer_title','Name your service',p.offer_title)}${field('deliverables','Exact deliverables',p.deliverables,'textarea','Number of items, versions and variations')}<div class="two-col">${field('length','Length / size of each deliverable',p.length)}${field('formats','Formats / aspect ratios',p.formats)}</div>${field('included','What you handle',p.included,'textarea')}${field('client_inputs','What the client must provide',p.client_inputs,'textarea')}${field('turnaround','Turnaround and when the clock starts',p.turnaround,'text','e.g. 3 business days after script approval and assets')}${field('revisions','Revision limit',p.revisions)}<div class="two-col">${field('price_amount','Your package price',p.price_amount,'number')}<label class="field"><span>Currency</span><select name="currency">${['USD','NGN','GBP','EUR','CAD','AUD','AED'].map(v=>`<option ${p.currency===v?'selected':''}>${v}</option>`).join('')}</select></label></div>${p.legacy_price?`<p class="inline-alert">Your earlier price was ${escape(p.legacy_price)}. Enter the exact package price above.</p>`:''}${field('exclusions','What is not included? · optional',p.exclusions,'textarea')}`;
  if(step===2)content=`<p class="wizard-description">A city helps local searches. For online brands or founders, a country or region is enough.</p>${field('market','Country, region or worldwide',p.market,'text','e.g. United Kingdom')}<section class="evidence-card"><h3>Let Fuse choose the discovery channels.</h3><p>Local businesses: Maps and directories. Brands and founders: official websites, LinkedIn, social pages, public launches and accessible ad sources.</p></section><details class="assignment-box"><summary>Advanced preferences · optional</summary>${field('channels','Preferred channels',p.channels,'text','e.g. Google Maps, LinkedIn, Instagram')}${field('excluded_businesses','Businesses or categories to exclude',p.excluded_businesses,'textarea')}</details><p class="offer-note">Up to three verified prospects per search. The next screen lets you approve your profile; it does not start a paid search.</p>`;
  if(step===3)content=`<p class="wizard-description">This is the profile Fuse will use. Go back to correct anything that does not match your actual service.</p><h3>${escape(p.offer_title)}</h3>${offerDetails(p)}<p class="offer-note">Fuse will look for ${escape(p.buyer)} in ${escape(p.market)} and match opportunities to your supplied projects. Your scope and price stay unchanged.</p>${source(p.portfolio,'Check my portfolio link ↗')}<label class="check-label"><input type="checkbox" name="approved" ${p.approved?'checked':''}><span>I have checked the details, can deliver this service, and approve this offer for research and outreach.</span></label>`;
  $('setupContent').innerHTML=`<header class="dialog-head"><div><p class="kicker">${step<3?'STEP '+(step+1)+' OF 3':'FINAL REVIEW'}</p><h2 id="setupTitle">${titles[step]}</h2></div><button type="button" class="close-button" data-close-setup aria-label="Save draft and close">×</button></header><div class="dialog-body"><div class="step-dots" aria-hidden="true">${[0,1,2].map(i=>`<span class="${i<=step?'active':''}"></span>`).join('')}</div><form id="setupForm">${content}</form><p id="setupError" class="inline-status" aria-live="polite"></p></div><footer class="wizard-actions">${step?'<button class="secondary-button" id="setupPrevious">← Back</button>':'<span></span>'}<button class="chrome-button" id="setupContinue">${step===3?'Confirm my offer →':step===2?'Review my agent →':'Continue →'}</button></footer>`;
  document.querySelector('[data-close-setup]').onclick=()=>{if(uploadingProject)return;collect();$('setupDialog').close()};
  document.querySelectorAll('[data-upload-project]').forEach(input=>input.onchange=()=>uploadProject(Number(input.dataset.uploadProject),input.files[0]));
  $('setupPrevious')?.addEventListener('click',()=>{collect();state.step--;renderSetup();$('setupDialog').scrollTop=0});
  $('setupContinue').onclick=continueSetup;
  $('organizeAnswers')?.addEventListener('click',organizeAnswers);
  $('setupForm').addEventListener('submit',e=>{e.preventDefault();continueSetup()});
}
async function organizeAnswers(){
  collect();const button=$('organizeAnswers');button.disabled=true;button.textContent='Organizing…';
  try{const r=await api({action:'organize',day1:state.draft.day1,day2:state.draft.day2});for(const [key,value] of Object.entries(r.fields||{}))if(value!==null&&value!=='')state.draft[key]=value;rememberDraft();renderSetup();$('organizeStatus').textContent='Draft fields filled. Review your skill and the offer in Step 2.';toast('Your notes are organized. Review every field before confirming.')}catch(e){$('organizeStatus').textContent=e.message}finally{if($('organizeAnswers')){$('organizeAnswers').disabled=false;$('organizeAnswers').textContent='Organize my answers'}}
}
async function continueSetup(){
  collect();const p=state.draft;let missing=[];
  if(state.step===0){missing=['skill'].filter(k=>!p[k]?.trim());if(p.portfolio&&!url(p.portfolio))missing.push('a valid portfolio URL');if(!(p.projects||[]).some(x=>x.title&&url(x.url)&&x.description))missing.push('one project with a title, valid link and description')}
  if(state.step===1){missing=['buyer','purpose','offer_title','deliverables','formats','included','client_inputs','turnaround','revisions'].filter(k=>!p[k]?.trim());if(!(Number(p.price_amount)>0))missing.push('a package price greater than zero')}
  if(state.step===2&&!p.market?.trim())missing.push('your target market');
  if(missing.length){$('setupError').textContent='Please add: '+missing.map(x=>x.replaceAll('_',' ')).join(', ');$('setupError').scrollIntoView({block:'nearest'});return}
  if(state.step<3){state.step++;renderSetup();$('setupDialog').scrollTop=0;return}
  if(!p.approved){$('setupError').textContent='Tick the approval box after reviewing your offer.';return}
  const button=$('setupContinue');button.disabled=true;button.textContent='Saving…';
  try{const r=await api({action:'profile',profile:p});state.profile=r.profile;try{localStorage.removeItem('fuse_agent_draft_'+state.session.user.id)}catch{}$('setupDialog').close();state.view='discover';render();toast('Your approved offer is saved.')}catch(e){$('setupError').textContent=e.message;button.disabled=false;button.textContent='Confirm my offer →'}
}
function openProspect(id){state.selected=state.prospects.find(x=>x.id===id);if(!state.selected)return;state.detailTab=state.view==='tracker'?'track':'opportunity';renderDetail();$('prospectDialog').showModal()}
function evidenceCard(e,label){return `<section class="evidence-card"><h3>${escape(label)}</h3>${e.summary?`<p>${escape(e.summary)}</p>`:''}<p class="evidence-quote">“${escape(e.quote)}”</p>${source(e.source_url)}<p class="job-meta">${e.date?date(e.date):'Activity date not published'} · Source checked ${date(e.checked_at)}</p></section>`}
function contacts(p){const m=q(p);if(m.version===2)return m.contacts||[];return [{kind:'email',value:p.email},{kind:'website',value:p.website},{kind:'instagram',value:p.instagram}].filter(x=>x.value)}
function verifiedInformation(p){
  const m=q(p);
  const verified=contacts(p).filter(c=>c.checked_at&&c.source_url&&c.value);
  const rows=(label, entries)=>`<div><dt>${label}</dt><dd>${entries.length?entries.join(''):'Not publicly verified'}</dd></div>`;
  const values=kinds=>verified.filter(c=>kinds.includes(c.kind)).map(c=>
    `<div class="verified-value">${url(c.value)?source(c.value,c.label||(c.kind==='whatsapp'?'WhatsApp · '+c.value:c.value)):escape(c.value)}</div>`);
  const founder=founderTitle(p)!==p.brand_name?m.person:null;
  return `<section class="verified-information" aria-label="Verified Information"><h3>Verified Information</h3><dl>
    ${rows('Brand name',[escape(p.brand_name)])}
    ${rows("Founder’s name",founder?[escape(founder.name)]:[])}
    ${rows('Location',p.location?[escape(p.location)]:[])}
    ${rows('Phone &amp; WhatsApp',values(['phone','whatsapp']))}
    ${rows('Emails',values(['email']))}
    ${rows('Socials',values(['instagram','linkedin','tiktok','youtube','facebook','pinterest','x','threads']))}
    ${rows('Website',url(p.website)?[source(p.website,p.website)]:[])}
    ${verified.some(c=>['research_link','contact_form'].includes(c.kind))?rows('Contact &amp; research links',values(['contact_form','research_link'])):''}
  </dl></section>`;
}
function renderDetail(){
  const p=state.selected,m=q(p),v2=m.version===2;
  const rewritten=rewrittenEmails.get(p.id);
  let content='';
  if(state.detailTab==='opportunity')content=`<section class="prospect-overview"><h3>About the brand</h3>
    <p>${escape(m.description||p.brand_name)}</p>
    ${p.current_activity?`<p>${escape(p.current_activity)}</p>`:''}
    ${m.buyer_fit||m.opportunity?`<h3>Why your offer fits</h3><p>${escape(m.buyer_fit||m.opportunity)}</p>`:''}
    </section>${verifiedInformation(p)}
    <button type="button" id="openProspectPitch" class="chrome-button full">Send pitch to this brand</button>`;
  if(state.detailTab==='contacts')content=`<section class="evidence-card"><button id="enrichContacts" class="chrome-button">Research missing contacts ↗</button><p>Checks About, Contact and Team pages plus targeted business searches. Your pitches and tracking stay saved.</p>${m.contact_research?`<small>Last checked: ${escape(date(m.contact_research.checked_at))} · ${escape(({verified:'Source-verified details found',incomplete:'Some pages could not be checked',inaccessible:'Website could not be opened',not_publicly_found:'No matching public details found'})[m.contact_research.status]||'Checked')}</small>`:''}</section><section class="evidence-card"><h3>Decision maker</h3><p>${escape(m.person?.name||p.founder_name||'Not found')}${m.person?.role?' · '+escape(m.person.role):''}</p>${m.person?`<details><summary>View role evidence</summary><p class="evidence-quote">“${escape(m.person.quote)}”</p>${source(m.person.source_url,'Role source ↗')}</details>`:''}</section><div class="contact-list">${contacts(p).map((c,i)=>`<section class="contact-item"><b>${escape(c.kind.replaceAll('_',' '))}${c.checked_at?' · source checked':' · recheck before use'}</b><p>${escape(c.value)}</p>${c.quote?`<details><summary>View evidence</summary><p class="evidence-quote">${escape(c.quote)}</p>${source(c.source_url)}</details>`:''}<div class="contact-actions"><button data-copy-contact="${i}">Copy</button>${c.kind==='email'?`<a href="mailto:${escape(c.value)}">Open email ↗</a>`:c.kind==='phone'?`<a href="tel:${escape(c.value.replace(/[^\d+]/g,''))}">Call ↗</a>`:url(c.value)?`<a href="${escape(url(c.value))}" target="_blank" rel="noopener noreferrer">Open ↗</a>`:''}</div>${source(c.source_url)}</section>`).join('')}</div><p class="offer-note">A published phone number is not automatically a WhatsApp contact. Use only the channel the business actually provides.</p>`;
  if(state.detailTab==='pitch')content=`${m.project?`<section class="evidence-card"><h3>Your relevant proof</h3><p>${escape(m.project.title)} · ${m.project.kind==='client'?'Client work':'Concept work'}</p><p>${escape(m.project_match)}</p>${source(m.project.url,'Open project ↗')}</section>`:''}${initialPitches(p).length||p.last_contacted_at?'':`<section id="pitchRewritePanel" class="evidence-card"><h3>Rewrite Pitch Message</h3><label class="field pitch-field" for="rewriteEmailNotes"><span>What would you like to add?</span><textarea id="rewriteEmailNotes" maxlength="2000" rows="3" placeholder="I made a video for your brand. Here’s the link: …">${escape(rewritten?.notes||'')}</textarea></label><button type="button" id="rewriteEmail" class="chrome-button" ${rewritingEmails.has(p.id)?'disabled':''}>${rewritingEmails.has(p.id)?'Rewriting…':`Rewrite <span aria-hidden="true">✧</span> ${rewriteCost} credit${rewriteCost===1?'':'s'}`}</button></section>`}${field('emailSubject','Email subject',rewritten?.subject||m.subject||'An idea for '+p.brand_name)}<label class="field pitch-field"><span>Email draft</span><textarea id="emailDraft">${escape(rewritten?.email||p.pitch_email||'No email draft is saved for this older prospect.')}</textarea></label><div class="action-row"><button class="chrome-button" data-copy-email>Copy email</button>${pitchButton(p,'email')}</div><label class="field pitch-field"><span>Short DM</span><textarea id="dmDraft">${escape(rewritten?.dm||p.pitch_instagram||p.pitch_linkedin||'No DM draft is saved.')}</textarea></label><div class="action-row"><button class="chrome-button" data-copy-dm>Copy DM</button>${pitchButton(p,'dm')}</div>${m.first_question?`<section class="evidence-card"><h3>When they reply</h3><p>${escape(m.first_question)}</p></section>`:''}`;
  if(state.detailTab==='track'){
    const reminder=state.followups.find(x=>x.prospect_id===p.id&&x.status!=='cancelled');
    const assist=m.reply_assist;
    content=`<section class="evidence-card"><h3>Automatic follow-ups</h3><p>${p.next_follow_up?'Next reminder: '+escape(new Date(p.next_follow_up).toLocaleString('en-GB',{timeZone:'Africa/Lagos'}))+' WAT.':(p.follow_up_count>=2?'Two follow-ups recorded. Wait for a response.':'Record a sent message below to start reminders.')}</p><p>First reminder after 3 business days. After you send it, one final reminder after 5 business days. Sent to your account email, with a draft. Fuse does not read your inbox or send messages to brands.</p>${reminder?`<small>${escape(({pending:'Scheduled',working:'Preparing reminder',delivered:'Reminder emailed',failed:'Email delivery failed — please follow up manually'})[reminder.status]||reminder.status)}</small>`:''}<button class="text-button" id="stopFollowups">Stop reminders for this brand</button></section>
    ${reminder?.draft?`<section class="evidence-card"><h3>Your follow-up draft</h3><b>${escape(reminder.draft.subject)}</b><p style="white-space:pre-wrap">${escape(reminder.draft.email)}</p><p style="white-space:pre-wrap">${escape(reminder.draft.dm)}</p><button class="secondary-button" id="copyFollowup">Copy follow-up email</button></section>`:''}
    <label class="field"><span>Current status</span><select id="trackStatus">${['new','asked','replied','sample_ready','sample_sent','proposal_sent','deposit_paid','in_delivery','delivered','won','lost'].map(k=>`<option value="${k}" ${p.status===k?'selected':''}>${k==='replied'?'In conversation':k==='won'?'Won':statusNames[k]}</option>`).join('')}</select></label>
    <label class="field"><span>Their latest reply</span><textarea id="trackReply" placeholder="Paste their actual reply. This pauses reminders.">${escape(p.reply_text||'')}</textarea></label><button class="chrome-button" id="draftReply">Save reply &amp; help me respond</button>
    ${assist?`<section class="evidence-card"><h3>${assist.stop?'Conversation closed':'Suggested reply · review before sending'}</h3><p>${escape(assist.reason)}</p><label class="field"><span>Email reply</span><textarea id="replyDraft">${escape(assist.email)}</textarea></label><label class="field"><span>Short DM reply</span><textarea id="replyDm">${escape(assist.dm)}</textarea></label><button class="secondary-button" id="copyReply">Copy email reply</button><p>${escape(assist.next_step)}</p>${assist.requested_follow_up_at?`<p>Requested follow-up: ${escape(new Date(assist.requested_follow_up_at).toLocaleString('en-GB',{timeZone:'Africa/Lagos'}))} WAT. Used after you record your sent reply.</p>`:''}</section>`:''}
    <section class="evidence-card"><h3>Record what you sent</h3><label class="field"><span>Message type</span><select id="sentKind"><option value="${!p.last_contacted_at?'initial':p.status==='replied'?'reply':'followup'}">${!p.last_contacted_at?'Initial pitch':p.status==='replied'?'Reply to the brand':'Follow-up'}</option></select></label><label class="field"><span>Channel</span><select id="sentChannel"><option value="email">Email</option><option value="instagram">Instagram</option><option value="linkedin">LinkedIn</option><option value="whatsapp">WhatsApp</option><option value="other">Other</option></select></label><label class="field"><span>Paste the message you actually sent</span><textarea id="sentMessage"></textarea></label><button class="chrome-button" id="recordSent">I sent this · schedule follow-up</button></section>
    <label class="field"><span>Your notes and next step</span><textarea id="trackNotes">${escape(p.notes||'')}</textarea></label><button class="secondary-button" id="saveTracking">Save next step</button>
    <details class="evidence-card"><summary>Conversation history</summary>${(p.conversation_json||[]).map(x=>`<p><b>${x.kind==='received'?'Brand':'You'} · ${escape(x.channel)} · ${escape(date(x.at))}</b><br>${escape(x.text)}</p>`).join('')||'<p>No messages recorded yet.</p>'}</details>`;
  }
  $('prospectContent').innerHTML=`<header class="dialog-head"><div><span class="pitch-fit">${escape(pitchFit(p))}</span><h2 id="prospectTitle">${escape(founderTitle(p))}</h2>${prospectMeta(p)}</div><button class="close-button" id="closeProspect" aria-label="Close prospect">×</button></header><div class="dialog-body"><nav class="detail-tabs" aria-label="Prospect details">${[['opportunity','Opportunity'],['pitch','Your Pitch'],['track','Track']].map(([key,label])=>`<button type="button" data-pitch-tab="${key}" aria-pressed="${state.detailTab===key}" class="${state.detailTab===key?'active':''}">${label}</button>`).join('')}</nav>${content}<p id="detailStatus" class="inline-status" aria-live="polite"></p></div>`;
  $('openProspectPitch')?.addEventListener('click',()=>{
    state.detailTab='pitch';
    renderDetail();
    $('prospectDialog').scrollTop=0;
  });
  document.querySelectorAll('[data-pitch-tab]').forEach(button=>button.onclick=()=>{
    state.detailTab=button.dataset.pitchTab;
    renderDetail();
    $('prospectDialog').scrollTop=0;
    document.querySelector('[data-pitch-tab="'+state.detailTab+'"]')?.focus({preventScroll:true});
  });
  $('closeProspect').onclick=()=>$('prospectDialog').close();
  if($('enrichContacts'))$('enrichContacts').onclick=async()=>{const b=$('enrichContacts');b.disabled=true;b.textContent='Researching contacts…';try{const r=await api({action:'enrich-contacts',id:p.id});state.selected=r.prospect;state.prospects=state.prospects.map(x=>x.id===p.id?r.prospect:x);renderDetail();toast(r.cached?'Showing the latest contact check.':'Contact research saved.')}catch(e){toast(e.message)}finally{if($('enrichContacts')){$('enrichContacts').disabled=false;$('enrichContacts').textContent='Research missing contacts ↗'}}};
  document.querySelectorAll('[data-copy-contact]').forEach(b=>b.onclick=()=>copy(contacts(p)[Number(b.dataset.copyContact)].value));
  $('rewriteEmail')?.addEventListener('click',async event=>{
    const button=event.currentTarget;
    const notes=$('rewriteEmailNotes').value.trim();
    const subjectField=$('prospectContent').querySelector('[name="emailSubject"]');
    const emailField=$('emailDraft'),dmField=$('dmDraft');
    const status=$('detailStatus');
    if(!notes){status.textContent='Add what you’d like to include in the pitch.';return;}
    if(rewritingEmails.has(p.id)||markingPitches.has(p.id))return;
    rewritingEmails.add(p.id);
    const buttonLabel=button.innerHTML;
    button.disabled=true;
    button.textContent='Rewriting…';
    status.textContent='';
    try{
      const draft=await api({action:'rewrite-email',id:p.id,subject:subjectField.value,email:emailField.value,dm:dmField.value,instructions:notes});
      rewrittenEmails.set(p.id,{subject:draft.subject,email:draft.email,dm:draft.dm,notes});
      state.credits=draft.credits;
      if($('menuCredits'))$('menuCredits').textContent=state.credits+' left';
      if(button.isConnected){
        subjectField.value=draft.subject;
        emailField.value=draft.email;
        dmField.value=draft.dm;
        status.textContent='Email and DM rewritten. Review both drafts before sending.';
      }
    }catch(error){
      if(button.isConnected)status.textContent=error.message;
      else toast(error.message);
    }finally{
      rewritingEmails.delete(p.id);
      if(button.isConnected){button.disabled=false;button.innerHTML=buttonLabel;}
      else if(state.selected?.id===p.id&&state.detailTab==='pitch'&&$('prospectDialog').open)renderDetail();
    }
  });
  document.querySelector('[data-copy-email]')?.addEventListener('click',()=>copy('Subject: '+document.querySelector('[name="emailSubject"]').value+'\n\n'+$('emailDraft').value));
  document.querySelector('[data-copy-dm]')?.addEventListener('click',()=>copy($('dmDraft').value));
  const operate=async(button,body)=>{
    button.disabled=true;const label=button.textContent;button.textContent='Working…';
    try{const r=await api({id:p.id,...body});state.selected=r.prospect;await load();renderDetail();toast('Saved. Review the next step in your workspace.')}catch(e){toast(e.message)}finally{if(button.isConnected){button.disabled=false;button.textContent=label}}
  };
  $('refreshPitch')?.addEventListener('click',e=>operate(e.currentTarget,{action:'refresh-pitch'}));
  document.querySelectorAll('[data-mark-pitch]').forEach(button=>button.onclick=async()=>{
    if(rewritingEmails.has(p.id)){toast('Wait for the rewritten drafts before marking sent.');return;}
    if(markingPitches.has(p.id)||pitchSent(state.selected,button.dataset.markPitch))return;
    const email=button.dataset.markPitch==='email';
    const message=$(email?'emailDraft':'dmDraft').value.trim();
    if(!message){toast('Add your sent message first.');return;}
    const channel=email?'email':(['instagram','linkedin','whatsapp'].includes(m.best_channel)?m.best_channel:contacts(p).find(c=>['instagram','linkedin','whatsapp'].includes(c.kind))?.kind||'other');
    const pitchButtons=[...$('prospectContent').querySelectorAll('[data-mark-pitch]')];
    markingPitches.add(p.id);
    pitchButtons.forEach(control=>control.disabled=true);
    button.textContent='Saving…';
    let updated=p;
    try{
      const result=await api({action:'record-message',id:p.id,kind:'initial',channel,message});
      updated=result.prospect;
      state.prospects=state.prospects.map(item=>item.id===p.id?updated:item);
      if(state.selected?.id===p.id){state.selected=updated;$('pitchRewritePanel')?.remove();}
      render();
      toast('Pitch marked as sent and saved to My Proposals.');
    }catch(error){
      toast(error.message||'Could not mark this pitch as sent. Please retry.');
    }finally{
      markingPitches.delete(p.id);
      if(state.selected?.id===p.id){
        $('prospectContent').querySelectorAll('[data-mark-pitch]').forEach(control=>{
          const sent=pitchSent(updated,control.dataset.markPitch);
          control.disabled=sent;
          control.innerHTML=sent?'<span aria-hidden="true">✓</span> SENT':'Mark sent';
        });
      }
    }
  });
  $('stopFollowups')?.addEventListener('click',e=>operate(e.currentTarget,{action:'stop-followups'}));
  $('draftReply')?.addEventListener('click',e=>operate(e.currentTarget,{action:'draft-reply',reply:$('trackReply').value}));
  $('recordSent')?.addEventListener('click',e=>{if(confirm('Confirm this message has already been sent?'))operate(e.currentTarget,{action:'record-message',kind:$('sentKind').value,channel:$('sentChannel').value,message:$('sentMessage').value})});
  $('copyReply')?.addEventListener('click',()=>copy($('replyDraft').value));
  $('copyFollowup')?.addEventListener('click',()=>{const f=state.followups.find(x=>x.prospect_id===p.id&&x.status!=='cancelled');copy('Subject: '+f.draft.subject+'\n\n'+f.draft.email)});
  $('saveTracking')?.addEventListener('click',()=>saveProspect({status:$('trackStatus').value,notes:$('trackNotes').value,reply_text:$('trackReply').value,}));
}
async function copy(text){try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(text);else{const ta=document.createElement('textarea');ta.value=text;const parent=$('prospectDialog').open?$('prospectDialog'):document.body;parent.append(ta);ta.select();if(!document.execCommand('copy'))throw Error();ta.remove()}$('detailStatus').textContent='Copied. Review and send it yourself.'}catch{$('detailStatus').textContent='Could not copy automatically. Select the text and copy it.'}}
async function saveProspect(patch){const button=$('saveTracking')||$('saveDrafts');if(button)button.disabled=true;try{const r=await api({action:'update-prospect',id:state.selected.id,...patch});state.selected=r.prospect;state.prospects=state.prospects.map(x=>x.id===r.prospect.id?r.prospect:x);$('detailStatus').textContent='Saved across your devices.';render()}catch(e){$('detailStatus').textContent=e.message}finally{if(button)button.disabled=false}}
function initAccountMenu(){
  const toggle=$('menuToggle'),menu=$('accountMenu'),shade=$('menuShade');if(!toggle||!menu||!shade)return;
  let previousFocus=null;
  function setMenu(open){menu.hidden=!open;shade.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open){previousFocus=document.activeElement;menu.style.top=(toggle.getBoundingClientRect().bottom+window.scrollY+8)+'px';const user=state.session?.user;$('menuName').textContent=user?.user_metadata?.full_name||user?.email?.split('@')[0]||'Your account';$('menuCourses').textContent='Your Fuse Atelier workspace';$('menuCredits').textContent=state.credits+' left';menu.querySelector('a')?.focus()}else previousFocus?.focus()}
  toggle.onclick=()=>setMenu(menu.hidden);shade.onclick=()=>setMenu(false);
  document.addEventListener('keydown',e=>{if(menu.hidden)return;if(e.key==='Escape')setMenu(false);if(e.key==='Tab'){const links=[...menu.querySelectorAll('a')],first=links[0],last=links.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
}
async function boot(){try{state.session=await FuseExplore.session();if(!state.session){FuseExplore.preview($('app'),{title:'Find your next client with Fuse',description:'Explore how Client Finder helps you research businesses, review opportunities and organize outreach. Your personal workspace needs an account. Course access and research credits are checked after sign-in.',action:'Start using Client Finder',reason:'Create your account to save your offer, research prospects and keep your client pipeline together.'});return;}await load();const params=new URLSearchParams(location.search);if(params.get('setup')==='1')openSetup();if(params.get('prospect')){openProspect(params.get('prospect'));if(state.selected&&params.get('tab')==='track'){state.detailTab='track';renderDetail()}}}catch(error){$('app').innerHTML=`<section class="panel intro-empty"><p class="kicker">YOUR WORKSPACE IS SAFE</p><h1>Let’s reopen your Client Agent.</h1><p>${escape(error.message)}</p><div class="action-row"><button class="chrome-button" id="retryLoad">Try again</button><a class="secondary-button" href="login.html">Sign in</a></div></section>`;$('retryLoad').onclick=boot}}
$('setupDialog').addEventListener('cancel',e=>{if(uploadingProject)e.preventDefault();else collect()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active(currentJob()))poll()});
initAccountMenu();boot();
})();


