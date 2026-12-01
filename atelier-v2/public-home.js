(() => {
  const signup = document.querySelector('.public-signup');
  Fuse.client().then(client => client.auth.getSession()).then(async ({data}) => {
    if (!data.session || !signup) return;
    signup.hidden = true;
    const user=data.session.user;
    if(user.email && !sessionStorage.getItem('fuse_synced_'+user.id)){
      try{
        const response=await fetch('/api/public-registration-sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({name:user.user_metadata?.full_name||user.user_metadata?.name||user.email.split('@')[0],marketingOptIn:false})});
        if(response.ok)sessionStorage.setItem('fuse_synced_'+user.id,'1');
      }catch(_){}
    }
  }).catch(() => {});
  // Navigation stays public. Account-required actions handle their own signup.
})();
