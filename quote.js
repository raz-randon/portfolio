/* Shared local/production quote flow. Validation is repeated by the server. */
(() => {
  const form = document.getElementById('quote-form');
  if (!form) return;
  const byId = id => document.getElementById(id);
  const service = byId('quote-service'), status = byId('quote-status'), summary = byId('quote-summary');
  const submit = form.querySelector('[type=submit]'), download = byId('download-quote');
  const contactMode = byId('contact-mode'), receipt = byId('quote-receipt'), key = byId('quote-request-key');
  const retryNew = byId('quote-retry-new');
  const fields = [...form.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(f=>f.id.startsWith('quote-'));
  const touched = new Set(), serverErrors = new Map();
  const deploy = form.dataset.deployment || 'local';
  const isCloud = deploy === 'cloudflare';
  const isNetlify = deploy === 'netlify';
  const ready = isCloud ? location.hostname === form.dataset.publicHost : isNetlify ? !form.hasAttribute('data-netlify') && !!form.querySelector('input[name="form-name"]') : ['127.0.0.1','localhost'].includes(location.hostname);
  const buttonText = submit.textContent.trim();
  let sending = false;
  form.noValidate = true; // Native HTML constraints remain the no-script fallback.
  function setKey() {
    if (globalThis.crypto?.randomUUID) key.value = crypto.randomUUID();
    else if (globalThis.crypto?.getRandomValues) {
      const bytes=crypto.getRandomValues(new Uint8Array(16)); bytes[6]=bytes[6]&15|64; bytes[8]=bytes[8]&63|128;
      const h=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
      key.value=h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
    }
  }
  setKey();
  function show(message, state, focus=false) {
    status.textContent = message;
    if(state)status.dataset.state=state;else delete status.dataset.state;
    if(focus){status.focus({preventScroll:true});status.scrollIntoView({block:'center',behavior:'auto'});}
  }
  function message(field) {
    const value=field.value.trim();
    switch(field.name) {
      case 'nome':
        if(!value)return 'Informe seu nome.';
        if(value.length>100)return 'Use até 100 caracteres no nome.';
        break;
      case 'email':
        if(!value)return 'Informe seu e-mail.';
        if(value.length>254 || field.validity.typeMismatch || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(value))return 'Informe um e-mail válido, como nome@exemplo.com.';
        break;
      case 'servico':
        if(!value)return 'Selecione o serviço desejado.';
        if(!Array.from(field.options).some(o=>o.value===value))return 'Selecione uma opção da lista.';
        break;
      case 'investimento':
        if(!Array.from(field.options).some(o=>o.value===value))return 'Selecione uma opção de investimento.';
        break;
      case 'descricao':
        if(!value)return 'Descreva o que precisa.';
        if(value.length<20)return 'Acrescente mais detalhes: faltam '+(20-value.length)+' caracteres para o mínimo de 20.';
        if(value.length>3000)return 'A descrição deve ter até 3.000 caracteres.';
        break;
      case 'consentimento':
        if(!field.checked)return 'Autorize o uso dos dados para enviar a solicitação.';
        break;
    }
    return '';
  }
  function renderError(field, error) {
    const target=byId(field.id+'-error');
    if(target&&target.textContent!==error)target.textContent=error;
    if(error)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid');
  }
  function validate(field) {
    const value=field.type==='checkbox'?String(field.checked):field.value;
    const prior=serverErrors.get(field);
    if(prior&&prior.value!==value)serverErrors.delete(field);
    const error=serverErrors.get(field)?.message||message(field);
    renderError(field,error);
    return !error;
  }
  function focusField(field) {
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center',behavior:'auto'});
  }
  function refreshSummary() {
    if(!summary.textContent)return;
    const n=fields.filter(f=>f.getAttribute('aria-invalid')==='true').length;
    summary.textContent=n ? 'Confira '+n+' '+(n===1?'campo destacado abaixo.':'campos destacados abaixo.') : '';
  }
  function validateAll(skipConsent=false) {
    const invalid=[];
    for(const field of fields) {
      if(skipConsent&&field.name==='consentimento')continue;
      touched.add(field);
      if(!validate(field))invalid.push(field);
    }
    summary.textContent=invalid.length?'Confira '+invalid.length+' '+(invalid.length===1?'campo destacado abaixo.':'campos destacados abaixo.') : '';
    if(invalid.length){focusField(invalid[0]);return false;}
    return true;
  }
  for(const field of fields) {
    field.addEventListener('blur',()=>{if(!sending){touched.add(field);validate(field);refreshSummary();}});
    field.addEventListener('input',()=>{if(!sending&&touched.has(field)){validate(field);refreshSummary();}});
    field.addEventListener('change',()=>{if(!sending){touched.add(field);validate(field);refreshSummary();}});
  }
  function clearValidation() {
    touched.clear();serverErrors.clear();for(const f of fields)renderError(f,'');
    summary.textContent='';show('','');retryNew.hidden=true;
    const cap=byId('quote-captcha-error');if(cap)cap.textContent='';
  }
  function openForm(selected) {
    if(!receipt.hidden){receipt.hidden=true;form.hidden=false;form.reset();clearValidation();setKey();try{window.turnstile?.reset();}catch{}}
    if(selected){service.value=selected;if(touched.has(service))validate(service);refreshSummary();}
  }
  document.querySelectorAll('[data-service]').forEach(link=>link.addEventListener('click',()=>openForm(link.dataset.service)));
  byId('receipt-new').addEventListener('click',()=>{openForm();focusField(byId('quote-name'));});
  retryNew.addEventListener('click',()=>{setKey();retryNew.hidden=true;show('Nova tentativa preparada. Revise os dados antes de enviar.','success');});
  byId('receipt-copy').addEventListener('click',async()=>{
    const output=byId('receipt-copy-status'),protocol=byId('receipt-protocol').textContent;
    try {await navigator.clipboard.writeText(protocol);output.textContent='Protocolo copiado.';}
    catch {output.textContent='Selecione e copie o código do protocolo acima.';}
  });
  function displayReceipt(result,email) {
    const mail=byId('receipt-mail'),title=byId('receipt-mail-title'),detail=byId('receipt-mail-detail');
    byId('receipt-protocol').textContent=result.id||'Não informado';
    byId('receipt-copy').hidden=!result.id;byId('receipt-copy-status').textContent='';
    if(isCloud) {
      const state=result.emailStatus?.customer;
      mail.dataset.state=state==='sent'?'sent':'pending';
      if(state==='sent'){
        title.textContent='E-mail de confirmação encaminhado';
        detail.textContent='A confirmação foi enviada para '+email+'. Se não a localizar, verifique a pasta de spam.';
      } else {
        title.textContent='Solicitação registrada; confirmação por e-mail pendente';
        detail.textContent=state==='limited'?'O limite temporário de confirmações foi atingido. Guarde seu protocolo; não é necessário enviar o pedido novamente.':state==='failed'?'Não foi possível encaminhar o e-mail de confirmação. Seu pedido foi registrado: guarde o protocolo.':'Não foi possível confirmar o envio do e-mail neste momento. Seu pedido está registrado; guarde o protocolo.';
      }
    } else if(isNetlify) {
      mail.dataset.state='local';title.textContent='Solicitação encaminhada';detail.textContent='O retorno será realizado pelo e-mail informado.';
    } else {
      mail.dataset.state='local';title.textContent='Registro local concluído';detail.textContent='Esta é a prévia local. Nenhum e-mail foi enviado por ela.';
    }
    form.reset();clearValidation();form.hidden=true;receipt.hidden=false;
    byId('receipt-title').focus({preventScroll:true});receipt.scrollIntoView({block:'center',behavior:'auto'});
  }
  download.hidden=false;
  download.addEventListener('click',()=>{
    if(!validateAll(true))return;
    const data=new FormData(form);
    const content=['OMEGA — Briefing de projeto','Nome: '+data.get('nome'),'E-mail: '+data.get('email'),'Serviço: '+service.selectedOptions[0].textContent,'Investimento: '+byId('quote-budget').selectedOptions[0].textContent,'','Descrição:',data.get('descricao'),'','Prazo de entrega: a combinar. Valor e prazo sujeitos à aprovação do escopo.','Este arquivo é um rascunho e não foi enviado.'].join('\n');
    const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='omega-briefing.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    show('Briefing baixado. Nenhuma solicitação foi enviada por esta ação.','success',true);
  });
  if(!ready){submit.disabled=true;contactMode.textContent='O canal de envio está disponível apenas na versão configurada. Você pode baixar o briefing.';}
  function captchaError(text) {
    const node=byId('quote-captcha-error');if(node)node.textContent=text;
  }
  window.omegaCaptchaReady=()=>captchaError('');
  window.omegaCaptchaExpired=()=>captchaError('A verificação expirou. Conclua-a novamente antes de enviar.');
  window.omegaCaptchaError=()=>captchaError('Não foi possível carregar a verificação. Confira sua conexão e tente novamente.');
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending||!ready)return;
    show('','');retryNew.hidden=true;
    if(!validateAll())return;
    const data=new FormData(form),email=String(data.get('email')).trim();
    if(isCloud&&!data.get('cf-turnstile-response')){
      captchaError('Conclua a verificação de segurança antes de enviar.');
      show('Falta concluir a verificação de segurança.','error',true);return;
    }
    sending=true;submit.disabled=true;download.disabled=true;for(const field of fields)field.disabled=true;
    form.setAttribute('aria-busy','true');submit.textContent='Enviando…';
    show('Registrando sua solicitação… Aguarde alguns segundos.','pending');
    try {
      const response=await fetch(isNetlify?'/':form.action,{method:'POST',body:new URLSearchParams(data),headers:isNetlify?{'Content-Type':'application/x-www-form-urlencoded'}:{Accept:'application/json'},credentials:'same-origin',signal:AbortSignal.timeout(isCloud?30000:12000)});
      let result={};
      if(!isNetlify){try{result=await response.json();}catch{}}
      if(!response.ok||(!isNetlify&&!result.id)){
        const invalid=[];
        for(const [name,error] of Object.entries(result.fieldErrors||{})){
          if(name==='cf-turnstile-response'){captchaError(String(error));continue;}
          const field=fields.find(f=>f.name===name);if(field){touched.add(field);serverErrors.set(field,{value:field.type==='checkbox'?String(field.checked):field.value,message:String(error)});renderError(field,String(error));invalid.push(field);}
        }
        const explanation=typeof result.error==='string'?result.error:'O servidor não confirmou o registro (HTTP '+response.status+').';
        show(explanation+' Seus dados permanecem no formulário.','error',!invalid.length);
        if(response.status===409)retryNew.hidden=false;
        if(invalid.length){summary.textContent='Confira os campos indicados.';for(const f of fields)f.disabled=false;focusField(invalid[0]);}
        return;
      }
      displayReceipt(result,email);
    } catch(error) {
      const timeout=error.name==='TimeoutError'||error.name==='AbortError';
      show((timeout?'O servidor demorou mais que o esperado.':'Não foi possível estabelecer a conexão.')+' Não conseguimos confirmar o registro. Seus dados foram mantidos; você pode repetir a mesma tentativa.','error',true);
    } finally {
      if(isCloud){try{window.turnstile?.reset();}catch{}}
      sending=false;submit.disabled=!ready;download.disabled=false;for(const field of fields)field.disabled=false;form.removeAttribute('aria-busy');submit.textContent=buttonText;
    }
  });
})();
