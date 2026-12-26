import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.95.0';
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
const capacities:Record<string,number>={'VIP':71,'FELT-1':49,'FELT-2':160,'FELT-3':120,'FELT-4':152,'FELT-5':49};
// Krever docs/2027/sql/forslag/0002_lagre_maaling.sql i databasen før den deployes.
// Event must be registered and published for this venue; the sealed geometry stays fixed.
const json=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const deny=(reason:string)=>json(422,{error:reason});
Deno.serve(async req=>{
  if(req.method!=='POST')return json(405,{error:'POST required'});
  const token=req.headers.get('x-ministaut-token')||'';
  if(!(/^[a-f0-9]{64}$/.test(token)||/^[A-Za-z0-9_-]{30,200}$/.test(token)))return json(401,{error:'Unauthorized'});
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).map(v=>v.toString(16).padStart(2,'0')).join('');
  const {data:identity,error:authError}=await admin.from('ministaut_scanner_tokens').select('token_name').eq('token_hash',digest).eq('enabled',true).maybeSingle();
  if(authError)return json(503,{error:'Token lookup failed'});
  if(!identity)return json(401,{error:'Unauthorized'});
  const p=await req.json().catch(()=>null);
  if(!p||typeof p!=='object')return deny('Invalid JSON');
  if(typeof p.event_key!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(p.event_key)||p.venue_id!=='koteng_arena'||p.profile_version!=='koteng-v1.8-geometry-locked-20261026')return deny('Unknown event, stadium or locked profile');
  if(p.quality_status!=='LOCKED_LOCAL_VERIFIED'||p.two_read_coverage_complete!==true||p.local_seated_coverage_verified!==true||p.lock_integrity_verified!==true)return deny('Unverified local scan');
  if(p.public_approved!==false||p.reading_status!=='pending')return deny('Only pending scans accepted');
  if(!/^[A-Za-z0-9_.:-]{8,160}$/.test(String(p.source_run_id||'')))return deny('Invalid run ID');
  const observed=Date.parse(String(p.observed_at||''));
  if(!Number.isFinite(observed)||observed>Date.now()+300000||observed<Date.now()-30*86400000)return deny('Invalid observation time');
  if(!Array.isArray(p.sections)||p.sections.length!==6||!Array.isArray(p.locked_fields)||p.locked_fields.length!==0)return deny('Invalid six-field inventory');
  const seen=new Set<string>();let total=0;
  for(const s of p.sections){
    if(!s||typeof s.section!=='string'||!Object.prototype.hasOwnProperty.call(capacities,s.section)||seen.has(s.section))return deny('Unknown or duplicate section');
    if(!Number.isInteger(s.free)||!Number.isInteger(s.capacity)||s.capacity!==capacities[s.section]||s.free<0||s.free>s.capacity||s.confirmed_passes<2||s.min_free!==s.free||s.max_free!==s.free)return deny('Bad section/unstable observation');
    seen.add(s.section);total+=s.free;
  }
  if(total!==p.available_seated||p.reference_capacity_seated!==601)return deny('Total mismatch');
  const {data,error}=await admin.rpc('ministaut_save_koteng_scan',{p:{
    event_key:p.event_key,source_run_id:p.source_run_id,observed_at:new Date(observed).toISOString(),available_seated:total,
    ticket_category:String(p.ticket_category||'ukjent'),
    sections:p.sections.map((s:{section:string,free:number,capacity:number})=>({section:s.section,free:s.free,capacity:s.capacity}))
  }});
  if(error)return json(500,{error:'Could not save scan'});
  if(data.outcome==='unpublished')return json(503,{error:'Event not published'});
  if(data.outcome==='conflict')return deny('Run ID collision');
  return json(200,{ok:true,scan_id:data.scan_id,status:'observed',available_seated:total,duplicate:data.outcome==='duplicate'});
});
