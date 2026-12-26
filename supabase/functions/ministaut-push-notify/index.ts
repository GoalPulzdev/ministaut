import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.95.0';
import webpush from 'npm:web-push@3.6.7';
import { deliver } from './deliver.ts';
// Called by pg_cron every 10 minutes. What to send, retries and cleanup are decided in the
// database. Krever docs/2027/sql/forslag/0003_varselko.sql og VAPID_CONTACT før den deployes.
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
const SITE=Deno.env.get('MINISTAUT_SITE_URL')||'https://matchscore.no/ministaut/';
webpush.setVapidDetails('mailto:'+Deno.env.get('VAPID_CONTACT')!,Deno.env.get('VAPID_PUBLIC_KEY')!,Deno.env.get('VAPID_PRIVATE_KEY')!);
const json=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
function safeEqual(a:string,b:string){
  if(!a||a.length!==b.length)return false;
  let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);
  return d===0;
}
Deno.serve(async req=>{
  if(req.method!=='POST')return json(405,{error:'POST required'});
  if(!safeEqual(req.headers.get('x-cron-secret')||'',Deno.env.get('PUSH_CRON_SECRET')||''))return json(401,{error:'Unauthorized'});
  try{
    return json(200,{ok:true,...await deliver({
      site:SITE,
      rpc:async(name,args)=>{
        const {data,error}=await admin.rpc(name,args);
        if(error)throw new Error(name+': '+error.message);
        return data;
      },
      send:async({endpoint,p256dh,auth},payload,ttl)=>{
        try{
          const r=await webpush.sendNotification({endpoint,keys:{p256dh,auth}},JSON.stringify(payload),{TTL:ttl,urgency:'high',timeout:10000});
          return r.statusCode;
        }catch(e){
          const {statusCode,code}=e as {statusCode?:number,code?:string};
          // Bare koden: adressen til nettleseren skal ikke i loggen.
          console.error('push',statusCode||code||'unknown');
          return statusCode||0;
        }
      },
    })});
  }catch(e){
    console.error((e as Error).message);
    return json(500,{error:'Alerts not finished; the queue is kept'});
  }
});
