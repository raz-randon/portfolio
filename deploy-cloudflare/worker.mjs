const SERVICES = new Set(['ajustes-web','responsividade','assinatura-email','cardapio','landing-page','vetorizacao','refinamento','animacao','diagramacao','arquivos','formulas','planilhas','audio','legendas','outro']);
const BUDGETS = new Set(['nao-definido','ate-100','100-200','200-300','acima-300']);
const MAX_BODY = 24000;
const HEADERS = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
const escapeHTML = s => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function reply(request,status,message,id,emailStatus,fieldErrors) {
  const json = (request.headers.get('Accept') || '').includes('application/json');
  const title = id ? 'Solicitação registrada' : 'Não foi possível registrar';
  const body = json ? JSON.stringify(id ? {id,emailStatus} : {error:message,...(fieldErrors?{fieldErrors}:{})}) :
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | Omega</title><style>body{font:1rem/1.7 system-ui;background:#111118;color:#f4f1f8;padding:clamp(24px,8vw,100px)}main{max-width:650px;margin:auto}a{color:#c6a5ff}</style><main><h1>'+title+'</h1><p>'+escapeHTML(message)+'</p><a href="/#orcamento">Voltar ao site</a></main>';
  return new Response(body,{status,headers:{...HEADERS,'Content-Type':json?'application/json; charset=utf-8':'text/html; charset=utf-8'}});
}
async function parse(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) throw new Error('too-large');
  if (!request.body) throw new Error('invalid');
  const reader = request.body.getReader(), chunks=[];
  let length=0;
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>MAX_BODY){await reader.cancel();throw new Error('too-large');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(length);
  let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const data=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const errors={};
  const labels={nome:'nome',email:'e-mail',servico:'serviço',investimento:'investimento',descricao:'descrição',consentimento:'consentimento','cf-turnstile-response':'verificação de segurança'};
  function one(key,optional=false){
    const values=data.getAll(key);
    if(values.length===1)return values[0].trim();
    if(optional&&values.length===0)return '';
    errors[key]='Confira o campo '+(labels[key]||'indicado')+'.';
    return '';
  }
  const [name,email,service,budget,description,consent,token]=['nome','email','servico','investimento','descricao','consentimento','cf-turnstile-response'].map(k=>one(k));
  const key=one('request_key',true);
  if(!name || name.length>100)errors.nome=!name?'Informe seu nome.':'Use até 100 caracteres no nome.';
  if(!email || email.length>254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email))errors.email=!email?'Informe seu e-mail.':'Informe um e-mail válido, como nome@exemplo.com.';
  if(!SERVICES.has(service))errors.servico='Selecione um serviço da lista.';
  if(!BUDGETS.has(budget))errors.investimento='Selecione uma opção de investimento.';
  if(description.length<20 || description.length>3000)errors.descricao=!description?'Descreva o que precisa.':description.length<20?'A descrição precisa de pelo menos 20 caracteres.':'A descrição deve ter até 3.000 caracteres.';
  if(consent!=='sim')errors.consentimento='Autorize o uso dos dados para enviar a solicitação.';
  if(!token || token.length>2048)errors['cf-turnstile-response']='Conclua a verificação de segurança novamente.';
  if(key&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key))throw new Error('invalid-key');
  if(Object.keys(errors).length){const error=new Error('fields');error.fieldErrors=errors;throw error;}
  return {name,email,service,budget,description,consent,token,key:key||crypto.randomUUID()};
}
async function digestFields(fields){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([fields.name,fields.email,fields.service,fields.budget,fields.description,fields.consent])));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function existingRequest(env,key){
  return env.DB.prepare('SELECT k.id,k.digest,e.owner_status,e.customer_status FROM orcamento_chaves k LEFT JOIN orcamento_emails e ON k.id=e.id WHERE k.chave=?').bind(key).first();
}
function previousReply(request,row,digest){
  if(row.digest!==digest)return reply(request,409,'Uma solicitação anterior já foi registrada nesta tentativa. Para enviar os dados alterados, inicie uma nova tentativa.');
  const mail={owner:row.owner_status||'unknown',customer:row.customer_status||'unknown'};
  return reply(request,200,'Solicitação já registrada. Protocolo: '+row.id+'. '+(mail.customer==='sent'?'A confirmação foi encaminhada.':'Guarde o protocolo; a confirmação por e-mail pode estar pendente.'),row.id,mail);
}
// Authenticated, rate-limited Gmail relay. D1 remains the source of truth.
const DELIVERY = new Set(['sent','failed','limited','reserved','unknown','not_configured']);
async function notify(env,id,fields) {
  let statuses={owner:'not_configured',customer:'not_configured'};
  if(env.EMAIL_RELAY_URL && env.EMAIL_RELAY_SECRET) {
    statuses={owner:'unknown',customer:'unknown'};
    try {
      const timestamp=Date.now();
      const recipient=fields.email;
      const service=fields.service;
      const data=[timestamp,id,recipient,service].join('\n');
      const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.EMAIL_RELAY_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
      const signature=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(data))))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
      const response=await fetch(env.EMAIL_RELAY_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({timestamp,id,recipient,service,signature}),signal:AbortSignal.timeout(15000),redirect:'follow'});
      if(response.ok) {
        const result=await response.json();
        if(result.ok && DELIVERY.has(result.owner) && DELIVERY.has(result.customer)) statuses={owner:result.owner,customer:result.customer};
        else statuses={owner:'failed',customer:'failed'};
      }
    } catch { /* Unknown delivery state; do not retry blindly. */ }
  }
  try {
    await env.DB.prepare('INSERT INTO orcamento_emails (id,atualizado_em,owner_status,customer_status) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET atualizado_em=excluded.atualizado_em,owner_status=excluded.owner_status,customer_status=excluded.customer_status').bind(id,new Date().toISOString(),statuses.owner,statuses.customer).run();
  } catch { /* The original request is already stored. */ }
  return statuses;
}
export default {
 async fetch(request,env) {
   const url=new URL(request.url);
   if(url.pathname!=='/api/orcamentos') {
     if(url.pathname.startsWith('/api/')) return new Response('Not found',{status:404,headers:HEADERS});
     return env.ASSETS.fetch(request);
   }
   if(request.method!=='POST') return new Response('Method not allowed',{status:405,headers:{...HEADERS,'Allow':'POST'}});
   if(url.hostname!==env.PUBLIC_HOST || request.headers.get('Origin')!==url.origin) return reply(request,403,'Origem não autorizada.');
   if((request.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded') return reply(request,415,'Formato não aceito.');
   let fields;
   try{fields=await parse(request);}catch(error){return reply(request,error.message==='too-large'?413:400,error.message==='too-large'?'A solicitação excede o tamanho permitido. Reduza a descrição.':error.message==='invalid-key'?'A sessão do formulário está inválida. Atualize a página antes de tentar novamente.':'Confira os campos indicados e a verificação de segurança.',undefined,undefined,error.fieldErrors);}
   try {
     if(!env.TURNSTILE_SECRET) return reply(request,503,'Canal temporariamente indisponível.');
     const result=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:fields.token}),signal:AbortSignal.timeout(7000)});
     if(!result.ok) return reply(request,503,'Não foi possível verificar a solicitação. Tente novamente.');
     const verified=await result.json();
     if(!verified.success || verified.hostname!==env.PUBLIC_HOST || verified.action!=='orcamento')return reply(request,400,'A verificação de segurança expirou ou não foi aceita. Conclua-a novamente.',undefined,undefined,{'cf-turnstile-response':'Conclua a verificação de segurança novamente.'});
     const digest=await digestFields(fields);
     const previous=await existingRequest(env,fields.key);
     if(previous)return previousReply(request,previous,digest);
     const id='OMG-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
     try {
       // D1 batch is atomic: either both the request and its idempotency key exist, or neither.
       await env.DB.batch([
         env.DB.prepare('INSERT INTO orcamentos (id,criado_em,nome,email,servico,investimento,descricao,consentimento) VALUES (?,?,?,?,?,?,?,?)').bind(id,new Date().toISOString(),fields.name,fields.email,fields.service,fields.budget,fields.description,fields.consent),
         env.DB.prepare('INSERT INTO orcamento_chaves (chave,id,digest) VALUES (?,?,?)').bind(fields.key,id,digest)
       ]);
     } catch(error) {
       const raced=await existingRequest(env,fields.key);
       if(raced)return previousReply(request,raced,digest);
       throw error;
     }
     const mail=await notify(env,id,fields);
     const message='Solicitação registrada. Protocolo: '+id+'. '+(mail.customer==='sent'?'A confirmação foi encaminhada ao e-mail informado.':'Guarde o protocolo; a confirmação por e-mail pode estar pendente.');
     return reply(request,201,message,id,mail);
   } catch { return reply(request,503,'Não foi possível guardar a solicitação. Tente novamente.'); }
 }
};
