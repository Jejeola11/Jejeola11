(()=>{'use strict';
const q=new URLSearchParams(location.search),plan=q.get('plan'),plans={core:{name:'Core',pack:'academy-influencer',amount:15000,description:'Full course and 50 starter Fuse Credits.'},pro:{name:'Pro',pack:'academy-influencer-pro',amount:25000,description:'Full course, 150 starter Fuse Credits and private community access.'}},chosen=plans[plan],status=document.getElementById('status'),retry=document.getElementById('retry');
const testToken=q.get('test_checkout')||'';if(plan==='core'&&/^[a-f0-9]{48}$/.test(testToken)){chosen.amount=500;chosen.name='Core — Private payment test';} 
if(!chosen||!Object.hasOwn(plans,plan)){status.textContent='Choose a valid plan from the influencer page.';return;}
document.getElementById('title').textContent='AI Influencer '+chosen.name;document.getElementById('price').textContent='₦'+chosen.amount.toLocaleString('en-NG');document.getElementById('benefits').textContent=chosen.description;
const sb=window.supabase.createClient('https://rgbweaimkcndjznlazho.supabase.co','sb_publishable_S3IEOR8vkWkXEdGtx8fGjw_nH8c4fV3',{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let busy=false;
async function checkout(){if(busy)return;busy=true;retry.hidden=true;try{
 const {data,error}=await sb.auth.getSession();if(error)throw error;
 if(!data.session){const next=location.pathname+location.search,params=new URLSearchParams({next,return:'/influencer#course-plans'});const ref=q.get('ref');if(ref&&/^[a-z0-9-]{5,80}$/i.test(ref))params.set('ref',ref);location.replace('/signup?'+params);return;}
 status.textContent='Opening secure Paystack checkout…';
 const r=await fetch('/api/paystack-init',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({pack:chosen.pack,expected_amount_naira:chosen.amount,...(testToken?{test_checkout:testToken}:{})})});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to start payment.');
 const u=new URL(d.authorization_url);if(u.protocol!=='https:'||u.hostname!=='checkout.paystack.com')throw Error('Invalid payment link. Please try again.');location.assign(u.href);
}catch(e){busy=false;status.textContent=e.message||'Could not start checkout. Please try again.';retry.hidden=false;}}
retry.addEventListener('click',checkout);checkout();
})();