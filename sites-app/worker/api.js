const VIP_LIMIT=10;
const VIP_COMMISSION_CENTS=14850;
const ticketCatalog={'primeiro-lote':{amount:97,attendees:2},vip:{amount:297,attendees:1}};
const vipOccupied=async db=>Number((await db.prepare("SELECT COUNT(*) AS total FROM registrations WHERE ticket_type='vip' AND status<>'cancelled'").first())?.total||0);
const vipRoomSQL="(SELECT COUNT(*) FROM registrations WHERE ticket_type='vip' AND status<>'cancelled')<"+VIP_LIMIT;
const CODE=/^CBE-[A-F0-9]{12}$/;
const uuid=/^[0-9a-f-]{36}$/i;
const iso=()=>new Date().toISOString();
const makeCode=()=>'CBE-'+Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
const textValue=(v,max=120)=>typeof v==='string'?v.trim().slice(0,max):'';
const normalizeCode=v=>{const c=textValue(v,50).toUpperCase();return CODE.test(c)?c:null;};
const specialBySlug=new Map(specialAffiliates.map(a=>[a.slug,a]));
const specialSlugs=specialAffiliates.map(a=>a.slug);
const specialPlaceholders=specialSlugs.map(()=>'?').join(',');
const slugify=value=>textValue(value,100).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const validVIPSlug=slug=>typeof slug==='string'&&slug.length>=3&&slug.length<=80&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
const reservedVIPSlugs=new Set(['admin','creatorsbradmin','api','assets','index','signin-with-chatgpt','signout-with-chatgpt','callback','robots','sitemap','favicon','checkout','inscricao','afiliados','login','logout','well-known','public','dist','static','vercel','vip']);
const unavailableVIPSlug=slug=>reservedVIPSlugs.has(slug)||/^cbe(?:-|$)/.test(slug)||specialBySlug.has(slug);
// Public aliases contain first and last name only. Internal codes never change.
// All routes, named VIP affiliates, existing aliases and internal-code prefixes share a namespace.
const reservedAffiliateSlugs=[...reservedVIPSlugs,...specialSlugs];
const reservedAffiliatePlaceholders=reservedAffiliateSlugs.map(()=>'?').join(',');
function affiliateSlugBase(name){
  const parts=name.trim().split(/\s+/).map(slugify).filter(Boolean);
  const clean=part=>part.slice(0,32).replace(/-+$/g,'');
  let base=parts.length>1?clean(parts[0])+'-'+clean(parts[parts.length-1]):clean(parts[0]||'creator');
  if(base.length<3||/^cbe(?:-|$)/.test(base))base='creator-'+base;
  return base;
}
const affiliateCandidatesSQL=`WITH RECURSIVE candidates(n,slug) AS (
    SELECT 1,? UNION ALL SELECT n+1,?||'-'||(n+1) FROM candidates WHERE n<1000
    UNION ALL SELECT 1001,? FROM candidates WHERE n=1000
  ), available AS (
    SELECT c.slug FROM candidates c
    WHERE c.slug NOT IN (${reservedAffiliatePlaceholders})
      AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.affiliate_slug=c.slug)
      AND NOT EXISTS (SELECT 1 FROM vip_affiliates v WHERE v.slug=c.slug)
      AND NOT EXISTS (SELECT 1 FROM affiliate_link_aliases x WHERE x.slug=c.slug)
    ORDER BY c.n LIMIT 1
  )`;
const affiliateCandidateArgs=(name,code)=>{const base=affiliateSlugBase(name);return [base,base,base+'-'+code.slice(4).toLowerCase(),...reservedAffiliateSlugs]};
function configuredLinks(env){
  // Only server-controlled configuration may authorize a legacy registration to use a special VIP identity.
  if(typeof env.AFFILIATE_LINK_APPROVALS==='string'){try{const items=JSON.parse(env.AFFILIATE_LINK_APPROVALS);return Array.isArray(items)?items:[];}catch{return [];}}
  return approvedAffiliateLinks;
}
async function backfillAffiliateLinks(env){
  if(!env.DB)return;
  const db=env.DB;
  try{
    const approvals=configuredLinks(env).filter(a=>a&&uuid.test(a.registrationId||'')&&specialBySlug.has(a.slug)).slice(0,20);
    for(const a of approvals){
      // Never change an already-assigned ordinary alias or link another registration by name alone.
      await db.prepare("UPDATE OR IGNORE registrations SET linked_vip_slug=?,affiliate_slug=? WHERE id=? AND linked_vip_slug IS NULL AND (affiliate_slug IS NULL OR affiliate_slug=?)").bind(a.slug,a.slug,a.registrationId,a.slug).run();
    }
    const old=await db.prepare("SELECT id,name,affiliate_code FROM registrations WHERE affiliate_slug IS NULL ORDER BY created_at,id LIMIT 25").all();
    const approvedIds=new Set(approvals.map(a=>a.registrationId));
    for(const row of old.results||[]){
      if(approvedIds.has(row.id))continue; // do not silently use a different identity if the approved link failed.
      await db.prepare(`${affiliateCandidatesSQL} UPDATE OR IGNORE registrations SET affiliate_slug=(SELECT slug FROM available) WHERE id=? AND affiliate_slug IS NULL`).bind(...affiliateCandidateArgs(row.name,row.affiliate_code),row.id).run();
    }
  }catch(err){console.error('Affiliate link maintenance failed',err?.name||'Error');}
}
async function affiliateSettings(db,key){
  return db?await db.prepare('SELECT preferred_slug,disabled_at FROM affiliate_link_settings WHERE affiliate_key=?').bind(key).first():null;
}
async function withAffiliateSettings(db,match){
  const settings=await affiliateSettings(db,match.referral);
  return {...match,preferredSlug:settings?.preferred_slug||null,disabled:!!settings?.disabled_at};
}
async function findExactAffiliateSlug(db,slug){
  if(specialBySlug.has(slug))return {slug,referral:slug};
  if(!db||!validVIPSlug(slug)||unavailableVIPSlug(slug))return null;
  return db.prepare('SELECT slug,slug AS referral FROM vip_affiliates WHERE slug=? UNION ALL SELECT affiliate_slug AS slug,COALESCE(linked_vip_slug,affiliate_code) AS referral FROM registrations WHERE affiliate_slug=? UNION ALL SELECT slug,affiliate_key AS referral FROM affiliate_link_aliases WHERE slug=? LIMIT 1').bind(slug,slug,slug).first();
}
async function resolveAffiliateSlug(db,slug){
  const exact=await findExactAffiliateSlug(db,slug);
  if(exact)return withAffiliateSettings(db,{...exact,compact:false});
  if(!db||!validVIPSlug(slug)||unavailableVIPSlug(slug)||slug.includes('-'))return null;
  const matches=new Map(specialAffiliates.filter(a=>a.slug.replaceAll('-','')===slug).map(a=>[a.slug,{slug:a.slug,referral:a.slug}]));
  const rows=await db.prepare(`SELECT MIN(slug) AS slug,referral FROM (
    SELECT affiliate_slug AS slug,COALESCE(linked_vip_slug,affiliate_code) AS referral FROM registrations WHERE REPLACE(affiliate_slug,'-','')=?
    UNION ALL SELECT slug,slug AS referral FROM vip_affiliates WHERE REPLACE(slug,'-','')=?
    UNION ALL SELECT slug,affiliate_key AS referral FROM affiliate_link_aliases WHERE REPLACE(slug,'-','')=?
  ) GROUP BY referral LIMIT 2`).bind(slug,slug,slug).all();
  for(const row of rows.results||[])matches.set(row.referral,row);
  if(matches.size!==1)return null;
  return withAffiliateSettings(db,{...matches.values().next().value,compact:true});
}
async function resolveAffiliateCode(db,code){
  const row=db?await db.prepare('SELECT linked_vip_slug FROM registrations WHERE affiliate_code=?').bind(code).first():null;
  return withAffiliateSettings(db,{slug:code,referral:row?.linked_vip_slug||code,compact:false});
}
async function normalizeReferral(db,value){
  const code=normalizeCode(value);
  const match=code?await resolveAffiliateCode(db,code):await resolveAffiliateSlug(db,slugify(value));
  return match&&!match.disabled?match.referral:null;
}
async function resolveAffiliatePath(db,path){
  if(!/^\/[a-z0-9-]+\/?$/i.test(path))return null;
  return await resolveAffiliateSlug(db,path.replace(/^\/|\/$/g,'').toLowerCase());
}
const missingAffiliatePage='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Link de indicação não encontrado</title><body style="margin:0;background:#08080c;color:#f8f8fc;font:16px/1.6 system-ui,sans-serif;padding:32px;display:grid;min-height:80vh;place-items:center"><main style="max-width:440px"><h1 style="font-size:1.65rem;line-height:1.2">Link de indicação não encontrado</h1><p>Confira o endereço com a pessoa que te convidou. Assim, sua indicação será registrada corretamente.</p><a href="/" style="color:#08080c;background:#d4af37;padding:12px 18px;border-radius:6px;font-weight:700;display:inline-block;text-decoration:none">Ir ao site sem indicação</a></main></body></html>';
const sortNames=(a,b)=>a.name.localeCompare(b.name,'pt-BR',{sensitivity:'base'})||a.affiliate_code.localeCompare(b.affiliate_code);
async function createVIPAffiliate(db,body){
  const name=textValue(body.name,120),slug=textValue(body.slug,120).toLowerCase();
  if(name.length<3)return error('Informe o nome do afiliado VIP.');
  if(!validVIPSlug(slug))return error('O slug deve ter de 3 a 80 caracteres: letras minúsculas, números e hífens, sem espaços.');
  if(unavailableVIPSlug(slug))return error('Este slug já existe ou está reservado. Escolha outro.',409);
  const result=await db.prepare('INSERT OR IGNORE INTO vip_affiliates(slug,name,created_at) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE affiliate_slug=?) AND NOT EXISTS (SELECT 1 FROM affiliate_link_aliases WHERE slug=?)').bind(slug,name,iso(),slug,slug).run();
  if(!result.meta.changes)return error('Este slug já está em uso. Escolha outro.',409);
  return json({ok:true,name,slug,affiliate_code:slug},201);
}
// Admin operations never remove registrations, click history, sales or commission records.
async function manageAffiliateLink(db,body){
  const raw=textValue(body.affiliateKey,100),action=textValue(body.action,20);
  if(!['edit','archive','restore'].includes(action))return error('Ação desconhecida.');
  const code=normalizeCode(raw);
  let key=null;
  if(code){
    const r=await db.prepare('SELECT linked_vip_slug FROM registrations WHERE affiliate_code=?').bind(code).first();
    const draft=await db.prepare('SELECT affiliate_code FROM affiliate_drafts WHERE affiliate_code=?').bind(code).first();
    if(r||draft)key=r?.linked_vip_slug||code;
  }else if(specialBySlug.has(raw)||(validVIPSlug(raw)&&await db.prepare('SELECT slug FROM vip_affiliates WHERE slug=?').bind(raw).first()))key=raw;
  if(!key)return error('Afiliado não encontrado.',404);
  if(action==='archive'||action==='restore'){
    const now=iso();
    await db.prepare('INSERT INTO affiliate_link_settings(affiliate_key,disabled_at,updated_at) VALUES(?,?,?) ON CONFLICT(affiliate_key) DO UPDATE SET disabled_at=excluded.disabled_at,updated_at=excluded.updated_at').bind(key,action==='archive'?now:null,now).run();
    return json({ok:true});
  }
  const slug=textValue(body.slug,120).toLowerCase();
  if(!validVIPSlug(slug)||reservedVIPSlugs.has(slug)||/^cbe(?:-|$)/.test(slug))return error('Use um slug de 3 a 80 caracteres (letras, números e hífens), que não seja reservado.');
  let existing=await findExactAffiliateSlug(db,slug);
  if(existing&&existing.referral!==key)return error('Este slug já está em uso. Escolha outro.',409);
  if(!existing){
    const result=await db.prepare('INSERT OR IGNORE INTO affiliate_link_aliases(slug,affiliate_key,created_at) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE affiliate_slug=?) AND NOT EXISTS (SELECT 1 FROM vip_affiliates WHERE slug=?)').bind(slug,key,iso(),slug,slug).run();
    if(!result.meta.changes){
      existing=await findExactAffiliateSlug(db,slug);
      if(!existing||existing.referral!==key)return error('Este slug já está em uso. Escolha outro.',409);
    }
  }
  await db.prepare('INSERT INTO affiliate_link_settings(affiliate_key,preferred_slug,updated_at) VALUES(?,?,?) ON CONFLICT(affiliate_key) DO UPDATE SET preferred_slug=excluded.preferred_slug,updated_at=excluded.updated_at').bind(key,slug,iso()).run();
  return json({ok:true,slug});
}
const normalizePhone=v=>{let p=textValue(v,35).replace(/\D/g,'');if((p.length===12||p.length===13)&&p.startsWith('55'))p=p.slice(2);return /^\d{10,11}$/.test(p)?p:null;};
const json=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const error=(message,status=400)=>json({error:message},status);
// The event is public; admin authorization is independent of platform sign-in.
function adminConfig(env){
  const email=typeof env.ADMIN_LOGIN_EMAIL==='string'?env.ADMIN_LOGIN_EMAIL.trim().toLowerCase():'';
  const verifier=typeof env.ADMIN_PASSWORD_VERIFIER==='string'?env.ADMIN_PASSWORD_VERIFIER:'';
  if(!email||!/^([a-f0-9]{32}):([a-f0-9]{64})$/.test(verifier))return null;
  const [salt,expected]=verifier.split(':');
  return {email,salt,expected,verifier};
}
const adminSessionOwner=config=>digest('cbe-admin-password-v1:'+config.email+':'+config.verifier);
const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const sessionToken=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-cbe_admin=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
const sessionCookie=(token,age)=>'__Host-cbe_admin='+token+'; Path=/; Max-Age='+age+'; HttpOnly; Secure; SameSite=Strict';
const sameSecret=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
async function isAdmin(request,env) {
  const config=adminConfig(env),token=sessionToken(request);
  if(!config||!token||!env.DB)return false;
  const row=await env.DB.prepare('SELECT owner_id,expires_at FROM admin_sessions WHERE token_hash=?').bind(await digest(token)).first();
  return !!row&&row.owner_id===await adminSessionOwner(config)&&row.expires_at>Date.now();
}
const htmlHeaders={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow'};
async function adminResponse(request,env) {
  if(!['GET','HEAD'].includes(request.method))return error('Método não permitido.',405);
  try{return new Response(request.method==='HEAD'?null:(await isAdmin(request,env)?adminPage:loginPage),{headers:htmlHeaders});}
  catch{return new Response('Painel temporariamente indisponível.',{status:503,headers:htmlHeaders});}
}
async function reserveAdminAttempt(db,key,now,limit){
  const windowStart=now-900000;
  return db.prepare("INSERT INTO admin_login_attempts(owner_id,window_start,attempts) VALUES(?,?,1) ON CONFLICT(owner_id) DO UPDATE SET window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END,attempts=CASE WHEN window_start<=? THEN 1 ELSE attempts+1 END WHERE window_start<=? OR attempts<? RETURNING attempts").bind(key,now,windowStart,windowStart,windowStart,limit).first();
}
async function login(request,env,body){
  const config=adminConfig(env);if(!config)return error('Login não configurado.',503);
  const {email:expectedEmail,salt,expected}=config;
  const db=env.DB,owner=await adminSessionOwner(config),now=Date.now(),windowStart=now-900000;
  // Throttle the source when available; the account-wide cap is enforced even if
  // an untrusted proxy changes its claimed IP. Missing IPs share one source bucket.
  const ip=(request.headers.get('cf-connecting-ip')||'').trim();
  const source=/^[0-9a-f:.]{2,64}$/i.test(ip)?ip:'unknown';
  const accountKey='password-account:'+owner,sourceKey='password-source:'+await digest(owner+':'+source);
  const blocked=()=>error('Muitas tentativas. Aguarde 15 minutos.',429);
  const account=await db.prepare('SELECT window_start,attempts FROM admin_login_attempts WHERE owner_id=?').bind(accountKey).first();
  if(account&&account.window_start>windowStart&&account.attempts>=30)return blocked();
  if(!await reserveAdminAttempt(db,sourceKey,now,5))return blocked();
  if(!await reserveAdminAttempt(db,accountKey,now,30))return blocked();
  const email=textValue(body.email,254).toLowerCase(),password=typeof body.password==='string'&&body.password.length<=256?body.password:'';
  if(!password)return error('E-mail ou senha incorretos.',401);
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(salt.match(/../g),v=>parseInt(v,16)),iterations:100000},key,256);
  const actual=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  if(!sameSecret(actual,expected)||!sameSecret(email,expectedEmail))return error('E-mail ou senha incorretos.',401);
  await db.prepare('DELETE FROM admin_login_attempts WHERE owner_id=? OR owner_id=? OR window_start<=?').bind(sourceKey,accountKey,windowStart).run();
  await db.prepare('DELETE FROM admin_sessions WHERE expires_at<=?').bind(now).run();
  const previous=sessionToken(request);if(previous)await db.prepare('DELETE FROM admin_sessions WHERE token_hash=? AND owner_id=?').bind(await digest(previous),owner).run();
  const token=randomHex(32);
  await db.prepare('INSERT INTO admin_sessions(token_hash,owner_id,expires_at) VALUES(?,?,?)').bind(await digest(token),owner,now+28800000).run();
  const response=json({ok:true});response.headers.set('set-cookie',sessionCookie(token,28800));return response;
}
async function logout(request,env){
  const token=sessionToken(request),config=adminConfig(env);
  if(token&&config)await env.DB.prepare('DELETE FROM admin_sessions WHERE token_hash=? AND owner_id=?').bind(await digest(token),await adminSessionOwner(config)).run();
  const response=json({ok:true});response.headers.set('set-cookie',sessionCookie('',0));return response;
}
const publicFrontendOrigins=new Set(['https://creatorsexperiencebrasil.site','https://www.creatorsexperiencebrasil.site']);
const publicFrontendRoutes=new Set(['/api/registrations','/api/checkout','/api/affiliate/code','/api/affiliate/recover']);
async function readBody(request) {
  const url=new URL(request.url), origin=request.headers.get('origin');
  // Vercel forwards the public POST routes from the two event domains.
  // Administrative routes keep their original strict same-origin check.
  if(origin!==url.origin&&!(publicFrontendRoutes.has(url.pathname)&&publicFrontendOrigins.has(origin)))return null;
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return null;
  const raw=await request.text();
  if(raw.length>12000)return null;
  try{const x=JSON.parse(raw);return x&&typeof x==='object'&&!Array.isArray(x)?x:null;}catch{return null;}
}
async function digest(value) {
  if(!value)return null;
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
async function ensureAffiliateCode(db,hash){
  const registration=await db.prepare('SELECT affiliate_code FROM registrations WHERE client_hash=? ORDER BY created_at LIMIT 1').bind(hash).first();
  if(registration)return registration.affiliate_code;
  const draft=await db.prepare('SELECT affiliate_code FROM affiliate_drafts WHERE client_hash=?').bind(hash).first();
  if(draft)return draft.affiliate_code;
  for(let i=0;i<4;i++){
    const code=makeCode();
    await db.prepare('INSERT OR IGNORE INTO affiliate_drafts(client_hash,affiliate_code,created_at) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM registrations WHERE affiliate_code=?)').bind(hash,code,iso(),code).run();
    const result=await db.prepare('SELECT affiliate_code FROM affiliate_drafts WHERE client_hash=?').bind(hash).first();
    if(result)return result.affiliate_code;
  }
  throw Error('Affiliate allocation failed');
}
async function browserRegistration(db,body) {
  const token=textValue(body.clientToken,80);
  if(!uuid.test(token))return null;
  return db.prepare('SELECT id,name,phone,affiliate_code,affiliate_slug,linked_vip_slug,referral_note,status,ticket_type FROM registrations WHERE client_hash=? ORDER BY created_at LIMIT 1').bind(await digest(token)).first();
}
async function reserveAffiliate(db,body) {
  const row=await browserRegistration(db,body);
  if(!row||row.status==='cancelled')return error('Cadastre-se para liberar seu código de afiliado.',403);
  const settings=await affiliateSettings(db,row.linked_vip_slug||row.affiliate_code);
  if(settings?.disabled_at)return error('Seu link de indicação está desativado.',403);
  return json({affiliateCode:row.affiliate_code,affiliateSlug:settings?.preferred_slug||row.affiliate_slug||null});
}
async function checkoutForBrowser(db,body,env) {
  const row=await browserRegistration(db,body);
  if(!row)return error('Cadastro ainda não realizado neste navegador.',404);
  const settings=await affiliateSettings(db,row.linked_vip_slug||row.affiliate_code);
  const affiliateDisabled=!!settings?.disabled_at,hideAffiliate=affiliateDisabled||row.status==='cancelled';
  const registration={id:row.id,name:row.name,phone:row.phone,referral:row.referral_note||'',status:row.status,ticketType:row.ticket_type,affiliateDisabled,affiliateCode:hideAffiliate?null:row.affiliate_code,affiliateSlug:hideAffiliate?null:settings?.preferred_slug||row.affiliate_slug};
  let payment=null;
  if(row.status==='pending'){
    const vip=row.ticket_type==='vip';
    const email=env.PAYMENT_EMAIL?.trim(),payload=(vip?env.PAYMENT_VIP_PAYLOAD:env.PAYMENT_PAYLOAD)?.trim(),qr=(vip?env.PAYMENT_VIP_QR_BASE64:env.PAYMENT_QR_BASE64)?.trim();
    if(!email||!payload||!qr||! /^[A-Za-z0-9+/=]+$/.test(qr))return error('Pagamento ainda não configurado. Consulte a equipe.',503);
    payment={amount:ticketCatalog[row.ticket_type].amount,email,payload,qr:'data:image/png;base64,'+qr};
  }
  return json({registration,payment});
}
async function createRegistration(db,body,admin=false) {
  const ticketType=body.ticketType===undefined?'primeiro-lote':body.ticketType;
  if(typeof ticketType!=='string'||!Object.hasOwn(ticketCatalog,ticketType))return error('Modalidade de ingresso inválida.');
  const name=textValue(body.name,120),phone=normalizePhone(body.phone);
  const note=textValue(body.referral,100),ref=await normalizeReferral(db,note);
  const token=textValue(body.clientToken,80);
  if(name.length<3||!phone)return error('Informe nome completo e WhatsApp com DDD.');
  if(!admin&&!uuid.test(token))return error('Não foi possível identificar esta inscrição. Recarregue a página.');
  const registeredPhone=await db.prepare('SELECT client_hash,linked_vip_slug FROM registrations WHERE phone=?').bind(phone).first();
  if(registeredPhone&&(admin||registeredPhone.client_hash!==await digest(token)))return error('Já existe uma inscrição com este WhatsApp. Consulte a equipe para recuperar o acesso.',409);
  const hash=admin?(normalizeCode(body.affiliateCode)?(await db.prepare('SELECT client_hash FROM affiliate_drafts WHERE affiliate_code=?').bind(normalizeCode(body.affiliateCode)).first())?.client_hash||null:null):await digest(token);
  const code=admin?(normalizeCode(body.affiliateCode)||makeCode()):await ensureAffiliateCode(db,hash);
  if(ref&&(ref===code||ref===registeredPhone?.linked_vip_slug))return error('O código de indicação não pode ser o seu próprio código.');
  const id=crypto.randomUUID();
  // The same browser session and phone cannot open multiple registrations. New registrations use a fresh random browser token.
  // Allocate the alias in the same atomic statement as the new registration.
  const written=await db.prepare(`${affiliateCandidatesSQL}
  INSERT OR IGNORE INTO registrations (id,name,phone,affiliate_code,referral_code,referral_note,client_hash,status,created_at,ticket_type,affiliate_slug)
  SELECT ?,?,?,?,?,?,?,'pending',?,?,(SELECT slug FROM available)
  WHERE (? IS NULL OR NOT EXISTS (SELECT 1 FROM registrations WHERE client_hash=?)) AND (?<>'vip' OR ${vipRoomSQL})`).bind(...affiliateCandidateArgs(name,code),id,name,phone,code,ref,note||null,hash,iso(),ticketType,hash,hash,ticketType).run();
  if(written.meta.changes>0){
    const saved=await db.prepare('SELECT affiliate_slug FROM registrations WHERE id=?').bind(id).first();
    return json({ok:true,id,affiliateCode:code,affiliateSlug:saved?.affiliate_slug||null},201);
  }
  const existing=await db.prepare('SELECT id,affiliate_code,affiliate_slug,linked_vip_slug,client_hash,status,referral_code FROM registrations WHERE phone=?').bind(phone).first();
  if(!admin&&existing&&existing.client_hash===hash){
    if(existing.status==='pending'){
      if(ref&&(ref===existing.affiliate_code||ref===existing.linked_vip_slug))return error('O código de indicação não pode ser o seu próprio código.');
      const priorDisabled=existing.referral_code&&(await affiliateSettings(db,existing.referral_code))?.disabled_at;
      if(priorDisabled)await db.prepare("UPDATE registrations SET name=? WHERE id=? AND status='pending'").bind(name,existing.id).run();
      else await db.prepare("UPDATE registrations SET name=?,referral_code=?,referral_note=? WHERE id=? AND status='pending'").bind(name,ref,note||null,existing.id).run();
    }
    return json({ok:true,id:existing.id,affiliateCode:existing.affiliate_code,affiliateSlug:existing.affiliate_slug});
  }
  if(ticketType==='vip'&&await vipOccupied(db)>=VIP_LIMIT)return error('As 10 vagas VIP estão reservadas. Consulte a equipe sobre disponibilidade.',409);
  return error('Já existe uma inscrição com este WhatsApp, código ou navegador. Consulte a equipe para recuperar o acesso.',409);
}
async function createRecovery(db,body){
  const id=textValue(body.id,60);if(!uuid.test(id))return error('Inscrição inválida.');
  const token=randomHex(32);
  const r=await db.prepare("UPDATE registrations SET recovery_hash=?,recovery_expires=? WHERE id=? AND status<>'cancelled' RETURNING phone").bind(await digest(token),Date.now()+30*60000,id).first();
  if(!r)return error('Inscrição não encontrada ou cancelada.',404);
  return json({token,phone:r.phone});
}
async function recoverAffiliate(db,body){
  const token=textValue(body.recoveryToken,90),client=textValue(body.clientToken,80);
  if(!/^[a-f0-9]{64}$/.test(token)||!uuid.test(client))return error('Link de recuperação inválido.');
  const hash=await digest(client);
  const r=await db.prepare("UPDATE registrations SET client_hash=?,recovery_hash=NULL,recovery_expires=NULL WHERE recovery_hash=? AND recovery_expires>? AND status<>'cancelled' AND NOT EXISTS (SELECT 1 FROM registrations other WHERE other.client_hash=? AND other.id<>registrations.id) RETURNING affiliate_code").bind(hash,await digest(token),Date.now(),hash).first();
  if(!r)return error('Link inválido, expirado, já utilizado ou navegador associado a outro cadastro. Consulte a equipe.',409);
  return json({affiliateCode:r.affiliate_code});
}
const effectiveReferralSQL='COALESCE(a.linked_vip_slug,r.referral_code)';
const affiliateJoinSQL=`LEFT JOIN registrations a ON r.referral_code=a.affiliate_code LEFT JOIN vip_affiliates v ON v.slug=${effectiveReferralSQL}`;
const eligibleCommissionSQL=`r.status='confirmed' AND (a.id IS NULL OR a.id<>r.id)
 AND (r.linked_vip_slug IS NULL OR r.linked_vip_slug<>${effectiveReferralSQL})
 AND ((a.status='confirmed' AND r.id<>a.id) OR ${effectiveReferralSQL} IN (${specialPlaceholders}) OR v.slug IS NOT NULL)`;
const adminListSQL=`SELECT r.id,r.name,r.phone,r.affiliate_code,r.affiliate_slug,r.linked_vip_slug,${effectiveReferralSQL} AS referral_code,r.referral_note,r.status,r.ticket_type,r.created_at,r.confirmed_at,r.commission_paid_at,r.click_count+COALESCE(d.click_count,0) AS click_count,
 COALESCE(v.name,a.name) AS referrer_name, CASE WHEN ${eligibleCommissionSQL} THEN CASE WHEN r.ticket_type='vip' THEN ${VIP_COMMISSION_CENTS} ELSE 4850 END ELSE 0 END AS commission_cents
 FROM registrations r ${affiliateJoinSQL} LEFT JOIN affiliate_drafts d ON d.affiliate_code=r.affiliate_code ORDER BY r.created_at DESC`;
// Registered codes, existing drafts and named special links accumulate clicks; no visitor identity is stored.
async function countReferralVisit(request,env,url) {
  if(request.method!=='GET'||!env.DB)return;
  const purpose=[request.headers.get('purpose'),request.headers.get('sec-purpose'),request.headers.get('x-purpose')].filter(Boolean).join(' ');
  const ua=request.headers.get('user-agent')||'';
  const dest=request.headers.get('sec-fetch-dest');
  if(/prefetch|prerender|preview/i.test(purpose)||/bot|crawler|spider|slurp|facebookexternalhit|telegrambot|discordbot|linkedinbot|twitterbot/i.test(ua)||/^whatsapp(?:[\s/]|$)/i.test(ua)||(dest&&!['document','iframe'].includes(dest)))return;
  const referralPath=url.pathname.startsWith('/vip/')?url.pathname.slice(4):url.pathname;
  const route=referralPath.match(/^\/(CBE-[A-F0-9]{12})\/?$/i)?.[1]||(/^\/[a-z0-9-]+\/?$/i.test(referralPath)&&referralPath!=='/index.html'?referralPath.replace(/^\/|\/$/g,''):'');
  try {
    const code=await normalizeReferral(env.DB,route||url.searchParams.get('ref'));
    if(!code)return;
    if(!normalizeCode(code)){
      await env.DB.prepare('INSERT INTO special_affiliate_clicks(slug,click_count) VALUES(?,1) ON CONFLICT(slug) DO UPDATE SET click_count=click_count+1').bind(code).run();
      return;
    }
    const hit=await env.DB.prepare('UPDATE registrations SET click_count=click_count+1 WHERE affiliate_code=?').bind(code).run();
    if(!hit.meta.changes)await env.DB.prepare('UPDATE affiliate_drafts SET click_count=click_count+1 WHERE affiliate_code=?').bind(code).run();
  }catch(err){
    // Analytics must never prevent access to the event or checkout.
    console.error('Affiliate analytics error',err?.name||'Error');
  }
}
async function adminAction(db,body) {
  const id=textValue(body.id,60),action=textValue(body.action,40);
  if(!uuid.test(id))return error('Inscrição inválida.');
  const r=await db.prepare("SELECT id,status,affiliate_code,linked_vip_slug,commission_paid_at,ticket_type,referral_code,referral_note FROM registrations WHERE id=?").bind(id).first();
  if(!r)return error('Inscrição não encontrada.',404);
  if(action==='confirm'){
    if(r.status==='confirmed')return json({ok:true});
    const changed=await db.prepare(`UPDATE registrations SET status='confirmed',confirmed_at=? WHERE id=? AND (ticket_type<>'vip' OR status<>'cancelled' OR ${vipRoomSQL})`).bind(iso(),id).run();
    if(!changed.meta.changes)return error('Não há vagas VIP disponíveis para reativar esta inscrição.',409);
  }else if(action==='cancel'||action==='pending'){
    // A confirmed affiliate with paid referrals cannot be cancelled until those payments are reconciled.
    const changed=await db.prepare(`UPDATE registrations SET status=?,confirmed_at=NULL WHERE id=? AND (?='cancelled' OR ticket_type<>'vip' OR status<>'cancelled' OR ${vipRoomSQL}) AND NOT EXISTS (SELECT 1 FROM registrations x WHERE x.commission_paid_at IS NOT NULL AND (x.id=registrations.id OR x.referral_code=registrations.affiliate_code))`).bind(action==='cancel'?'cancelled':'pending',id,action==='cancel'?'cancelled':'pending').run();
    if(!changed.meta.changes&&r.ticket_type==='vip'&&r.status==='cancelled'&&action==='pending'&&await vipOccupied(db)>=VIP_LIMIT)return error('Não há vagas VIP disponíveis para reativar esta inscrição.',409);
    if(!changed.meta.changes)return error('Há comissão marcada como repassada. Concilie o repasse antes de alterar a situação.',409);
  }else if(action==='mark_commission_paid'){
    const result=await db.prepare(`UPDATE registrations SET commission_paid_at=? WHERE id=? AND status='confirmed' AND commission_paid_at IS NULL AND (ticket_type<>'vip' OR ${VIP_COMMISSION_CENTS}>0) AND EXISTS (SELECT 1 FROM registrations r ${affiliateJoinSQL} WHERE r.id=registrations.id AND ${eligibleCommissionSQL})`).bind(iso(),id,...specialSlugs).run();
    if(!result.meta.changes)return error('Comissão não elegível ou já registrada como repassada.',409);
  }else if(action==='unmark_commission_paid'){
    await db.prepare("UPDATE registrations SET commission_paid_at=NULL WHERE id=?").bind(id).run();
  }else if(action==='edit'){
    const name=textValue(body.name,120),phone=normalizePhone(body.phone),refnote=textValue(body.referral,100),ref=refnote===(r.referral_note||r.referral_code||'')?r.referral_code:await normalizeReferral(db,refnote);
    if(name.length<3||!phone)return error('Informe nome completo e WhatsApp com DDD.');
    if(ref&&(ref===r.affiliate_code||ref===r.linked_vip_slug))return error('A indicação não pode ser do próprio participante.');
    if(r.status==='confirmed'||r.commission_paid_at)return error('Para alterar os dados, volte a inscrição para pendente e concilie os repasses.',409);
    try{
      const changed=await db.prepare("UPDATE registrations SET name=?,phone=?,referral_code=?,referral_note=? WHERE id=? AND status<>'confirmed' AND commission_paid_at IS NULL").bind(name,phone,ref,refnote||null,id).run();
      if(!changed.meta.changes)return error('A situação mudou. Atualize a lista antes de editar.',409);
    }catch{return error('WhatsApp já cadastrado em outra inscrição.',409);}
  }else return error('Ação desconhecida.');
  return json({ok:true});
}
async function handleApi(request,env,path) {
  try{
    const admin=path.startsWith('/api/admin/');
    if(!env.DB)return error('Banco de dados indisponível. Tente novamente.',503);
    if(admin&&path!=='/api/admin/login'&&!await isAdmin(request,env))return error('Sessão expirada. Entre novamente.',401);
    if(path==='/api/admin/data'&&request.method==='GET'){
      await backfillAffiliateLinks(env);
      const query=await env.DB.prepare(adminListSQL).bind(...specialSlugs).all();
      const counts=await env.DB.prepare('SELECT slug,click_count FROM special_affiliate_clicks').all();
      const clickMap=new Map((counts.results||[]).map(r=>[r.slug,r.click_count]));
      const vip=await env.DB.prepare('SELECT slug,name FROM vip_affiliates').all();
      const settings=await env.DB.prepare('SELECT affiliate_key,preferred_slug,disabled_at FROM affiliate_link_settings').all();
      const settingMap=new Map((settings.results||[]).map(r=>[r.affiliate_key,r]));
      const decorate=r=>{const setting=settingMap.get(r.linked_vip_slug||r.affiliate_code);return {...r,affiliate_display_slug:setting?.preferred_slug||r.affiliate_slug||r.affiliate_code,affiliate_disabled_at:setting?.disabled_at||null};};
      const registrations=(query.results||[]).map(r=>decorate({...r,referrer_name:specialBySlug.get(r.referral_code)?.name||r.referrer_name}));
      const linked=new Map(registrations.filter(r=>r.linked_vip_slug).map(r=>[r.linked_vip_slug,r]));
      const specials=[...specialAffiliates,...(vip.results||[])].map(a=>{const r=linked.get(a.slug);return decorate({name:a.name,affiliate_code:a.slug,click_count:(clickMap.get(a.slug)||0)+(r?.click_count||0),status:'special',linked_registration_id:r?.id||null,linked_registration_status:r?.status||null,linked_phone:r?.phone||null});}).sort(sortNames);
      const drafts=await env.DB.prepare('SELECT d.affiliate_code,d.click_count,d.created_at FROM affiliate_drafts d WHERE NOT EXISTS (SELECT 1 FROM registrations r WHERE r.affiliate_code=d.affiliate_code) ORDER BY d.created_at DESC').all();
      return json({registrations,affiliateDrafts:(drafts.results||[]).map(decorate),specialAffiliates:specials});
    }
    if(path==='/api/tickets'&&request.method==='GET')return json({vip:{limit:VIP_LIMIT,remaining:Math.max(0,VIP_LIMIT-await vipOccupied(env.DB))}});
    if(request.method!=='POST')return error('Método não permitido.',405);
    const body=await readBody(request);
    if(!body)return error('Solicitação inválida.',400);
    if(path==='/api/admin/login')return await login(request,env,body);
    if(path==='/api/admin/logout')return await logout(request,env);
    if(path==='/api/admin/recovery')return await createRecovery(env.DB,body);
    if(path==='/api/checkout'){await backfillAffiliateLinks(env);return await checkoutForBrowser(env.DB,body,env);}
    if(path==='/api/affiliate/code')return await reserveAffiliate(env.DB,body);
    if(path==='/api/affiliate/recover')return await recoverAffiliate(env.DB,body);
    if(path==='/api/registrations')return await createRegistration(env.DB,body,false);
    if(path==='/api/admin/affiliate-link')return await manageAffiliateLink(env.DB,body);
    if(path==='/api/admin/vip-affiliates')return await createVIPAffiliate(env.DB,body);
    if(path==='/api/admin/registrations')return await createRegistration(env.DB,body,true);
    if(path==='/api/admin/action')return await adminAction(env.DB,body);
    return error('Página não encontrada.',404);
  }catch(err){
    console.error('Registration API error',err?.name||'Error');
    return error('Não foi possível concluir a operação. Tente novamente.',500);
  }
}
