/*
 * Private Apps Script relay. Owner and secret are Script Properties.
 * Only authenticated requests from Omega's Worker can send these two
 * fixed transactional messages. No briefing text is sent by email.
 */
function jsonReply(result) {
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function equalSignature(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function doGet() {
  return jsonReply({ok:false, error:'method'});
}

function doPost(e) {
  var input;
  try {
    if (!e || !e.postData || e.postData.length > 4096) return jsonReply({ok:false,error:'invalid'});
    input = JSON.parse(e.postData.contents);
  } catch (_) { return jsonReply({ok:false,error:'invalid'}); }

  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('OMEGA_SECRET');
  var owner = props.getProperty('OMEGA_OWNER_EMAIL');
  var services = ['ajustes-web','responsividade','assinatura-email','cardapio','landing-page','vetorizacao','refinamento','animacao','diagramacao','arquivos','formulas','planilhas','audio','legendas','outro'];
  if (!secret || !owner || typeof input.id !== 'string' || !/^OMG-[A-F0-9]{12}$/.test(input.id) ||
      typeof input.recipient !== 'string' || input.recipient.length > 254 || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(input.recipient) ||
      services.indexOf(input.service) < 0 || !Number.isSafeInteger(input.timestamp) ||
      Math.abs(Date.now() - input.timestamp) > 5 * 60 * 1000) return jsonReply({ok:false,error:'invalid'});
  var canonical = [input.timestamp,input.id,input.recipient,input.service].join('\n');
  var expected = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(canonical,secret)).replace(/=+$/,'');
  if (!equalSignature(input.signature,expected)) return jsonReply({ok:false,error:'unauthorized'});

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return jsonReply({ok:false,error:'busy'});
  try {
    var day = Utilities.formatDate(new Date(),'UTC','yyyy-MM-dd');
    var key = 'request:'+day+':'+input.id;
    var existing = props.getProperty(key);
    if (existing) return jsonReply(JSON.parse(existing));

    // Retain only a small, seven-day deduplication/rate-limit ledger.
    var cutoff = Utilities.formatDate(new Date(Date.now()-7*86400000),'UTC','yyyy-MM-dd');
    var all = props.getProperties();
    Object.keys(all).forEach(function(k) {
      if (/^(request|daily|recipient):\d{4}-\d{2}-\d{2}/.test(k) && k.split(':')[1] < cutoff) props.deleteProperty(k);
    });

    var dailyKey = 'daily:'+day;
    var hashed = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(input.recipient.toLowerCase(),secret)).replace(/=+$/,'');
    var recipientKey = 'recipient:'+day+':'+hashed;
    var daily = Number(props.getProperty(dailyKey)||'0');
    var recipientCount = Number(props.getProperty(recipientKey)||'0');
    var status = {ok:true,owner:'limited',customer:'limited'};
    // Keep below the consumer MailApp quota; repeated addresses are limited too.
    if (daily >= 40) {
      props.setProperty(key,JSON.stringify(status));
      return jsonReply(status);
    }
    props.setProperty(dailyKey,String(daily+1));

    if (MailApp.getRemainingDailyQuota()>0) {
      status.owner='reserved'; props.setProperty(key,JSON.stringify(status));
      try {
        MailApp.sendEmail({to:owner,subject:'[Omega] Novo orçamento '+input.id,
          body:'Uma solicitação foi registrada no site Omega.\n\nProtocolo: '+input.id+'\nServiço: '+input.service+'\nE-mail informado: '+input.recipient+'\n\nConsulte a solicitação completa no painel privado D1.\n',name:'Omega — Soluções Digitais'});
        status.owner='sent';
      } catch (_) {status.owner='failed';}
    }
    if (recipientCount<2 && MailApp.getRemainingDailyQuota()>0) {
      props.setProperty(recipientKey,String(recipientCount+1));
      status.customer='reserved';props.setProperty(key,JSON.stringify(status));
      try {
        MailApp.sendEmail({to:input.recipient,subject:'[Omega] Solicitação recebida — '+input.id,
          body:'Olá!\n\nRecebemos sua solicitação de orçamento.\nProtocolo: '+input.id+'\n\nVamos analisar o projeto e retornar por e-mail. O prazo e o valor serão combinados na proposta.\n\nCaso não tenha solicitado um orçamento, ignore esta mensagem.\n\nOmega — Soluções Digitais',name:'Omega — Soluções Digitais',replyTo:owner});
        status.customer='sent';
      } catch (_) {status.customer='failed';}
    }
    props.setProperty(key,JSON.stringify(status));
    return jsonReply(status);
  } finally { lock.releaseLock(); }
}
