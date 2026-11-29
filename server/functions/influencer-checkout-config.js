exports.handler=async event=>{
 const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
 if(event.httpMethod!=='GET')return {statusCode:405,headers,body:JSON.stringify({error:'Method not allowed'})};
 const country=String(event.headers?.['x-vercel-ip-country']||'').toUpperCase();
 let internationalUrl='';
 try{
  const url=new URL(process.env.FUSE_INFLUENCER_NESTUGE_URL||'https://nestuge.com/influencer');
  if(url.protocol==='https:'&&!url.username&&!url.password&&(url.hostname==='nestuge.com'||url.hostname.endsWith('.nestuge.com')))internationalUrl=url.href;
 }catch{}
 return {statusCode:200,headers,body:JSON.stringify({country:/^[A-Z]{2}$/.test(country)?country:'',internationalUrl})};
};