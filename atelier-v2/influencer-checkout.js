(()=>{'use strict';
const launch=Date.now()<Date.parse('2027-01-05T00:00:00+01:00');const q=new URLSearchParams(location.search),plan=q.get('plan'),plans={core:{name:'Core',pack:'academy-influencer',amount:launch?25000:35000,description:'Full course, lifetime access, weekly updates, bonuses and 50 starter Fuse Credits.'},pro:{name:'Pro',pack:'academy-influencer-pro',amount:launch?40000:55000,description:'Everything in Core with 150 starter Fuse Credits and private community access.'}},chosen=plans[plan],status=document.getElementById('status'),retry=document.getElementById('retry');
const testToken=q.get('test_checkout')||'';if(plan==='core'&&/^[a-f0-9]{48}$/.test(testToken)){chosen.amount=500;chosen.name='Core — Private payment test';} 
if(!chosen||!Object.hasOwn(plans,plan)){status.textContent='Choose a valid plan from the character course page.';return;}
document.getElementById('title').textContent='AI Character '+chosen.name;document.getElementById('price').textContent='₦'+chosen.amount.toLocaleString('en-NG');document.getElementById('benefits').textContent=chosen.description;
const sb=window.supabase.createClient('https://rgbweaimkcndjznlazho.supabase.co','sb_publishable_S3IEOR8vkWkXEdGtx8fGjw_nH8c4fV3',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const form=document.getElementById('guest'),input=document.getElementById('email'),submit=form.querySelector('button');
let busy=false;
form.onsubmit=e=>{e.preventDefault();checkout(input.value.trim().toLowerCase())};
async function checkout(email){if(busy)return;busy=true;retry.hidden=true;try{
 const session=email?null:(await sb.auth.getSession().catch(()=>({}))).data?.session;
 if(!session&&!email){
   if(testToken){location.replace('/login?next='+encodeURIComponent(location.pathname+location.search));return}
   form.hidden=false;busy=false;
   status.textContent='Pay first. We’ll unlock the course on this email and create your account if needed. Use an email you can open for your sign-in code.';
   return;
 }
 submit.disabled=true;
 status.textContent='Opening secure Paystack checkout…';
 const r=await fetch('/api/paystack-init',{method:'POST',headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({pack:chosen.pack,...(email?{guest_email:email}:{}),expected_amount_naira:chosen.amount,...(testToken?{test_checkout:testToken}:{})})});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to start payment.');
 const u=new URL(d.authorization_url);if(u.protocol!=='https:'||u.hostname!=='checkout.paystack.com')throw Error('Invalid payment link. Please try again.');location.assign(u.href);
}catch(e){busy=false;status.textContent=e.message||'Could not start checkout. Please try again.';submit.disabled=false;retry.hidden=!form.hidden;}}
retry.addEventListener('click',()=>checkout());checkout();
})();