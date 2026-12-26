import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.95.0';
import { checkScan } from './payload.ts';
// Krever docs/2027/sql/forslag/0002_lagre_maaling.sql i databasen før den deployes.
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
const response=(status:number,payload:unknown)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}});
Deno.serve(async(request)=>{
  if(request.method!=='POST')return response(405,{error:'POST only'});
  const token=request.headers.get('x-ministaut-token')||'';
  if(!/^[A-Za-z0-9_-]{30,200}$/.test(token))return response(401,{error:'Unauthorized'});
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(n=>n.toString(16).padStart(2,'0')).join('');
  const identity=await admin.from('ministaut_scanner_tokens').select('token_name').eq('token_hash',hash).eq('enabled',true).maybeSingle();
  // En databasefeil er ikke et ugyldig token: skanneren skal prøve igjen.
  if(identity.error)return response(503,{error:'Token lookup failed'});
  if(!identity.data)return response(401,{error:'Unauthorized'});
  const reference=await admin.from('ministaut_sections').select('section_code,capacity');
  if(reference.error||reference.data?.length!==60)return response(503,{error:'Reference missing'});
  const checked=checkScan(await request.json().catch(()=>null),new Map(reference.data.map(s=>[s.section_code,s.capacity])));
  if('error' in checked)return response(checked.status,{error:checked.error});
  const {data,error}=await admin.rpc('ministaut_save_scan',{p:checked.scan});
  if(error)return response(500,{error:'Scan save failed'});
  if(data.outcome==='conflict')return response(409,{error:'Run ID collision'});
  const sum=checked.scan.available_seated as number;
  return response(200,{ok:true,available_seated:sum,estimated_unavailable:21423-sum,outcome:data.outcome});
});
