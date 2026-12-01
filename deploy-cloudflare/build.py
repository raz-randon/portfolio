#!/usr/bin/env python3
"""Generate a Cloudflare Worker deployment from the site's local source."""
from pathlib import Path
import json, sys, shutil, re

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
settings=json.loads((HERE/'settings.json').read_text())
OUT=Path(sys.argv[1]).resolve()
if OUT.exists() and any(OUT.iterdir()):
    raise SystemExit('Use an empty destination directory.')
ASSETS=OUT/'assets'
ASSETS.mkdir(parents=True,exist_ok=True)
def once(s,old,new):
    assert s.count(old)==1,old[:100]
    return s.replace(old,new,1)
def home(s):
    s=once(s,'content="noindex,nofollow"','content="index,follow"')
    s=once(s,'content="img/og.jpg"','content="https://'+settings['hostname']+'/img/og.jpg"')
    s=once(s,'<script src="quote.js?v=2" defer></script>','<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>\n<script src="quote.js?v=cloudflare-2" defer></script>')
    s=once(s,'Ambiente local: as solicitações são registradas neste computador. O canal de contato público será configurado antes da publicação.','As solicitações são registradas de forma privada. Uma confirmação é encaminhada por e-mail; o retorno sobre o projeto será feito após avaliação.')
    s=once(s,'<div class="form-actions">', '<div class="cf-turnstile" data-sitekey="'+settings['turnstile_sitekey']+'" data-action="orcamento" data-theme="auto" data-size="flexible"></div>\n<noscript><p class="form-hint">Para enviar o formulário, habilite JavaScript e conclua a verificação de segurança.</p></noscript>\n<div class="form-actions">')
    s=once(s,'Registrar solicitação','Enviar solicitação')
    s=once(s,'Nesta versão local, ficam armazenados neste computador, fora dos arquivos públicos do site, sem envio a serviços de terceiros. A versão publicada terá seus canais de contato e política de privacidade definidos antes de receber solicitações reais. A preferência de aparência permanece apenas no navegador.','Nome, e-mail e informações do briefing são usados exclusivamente para avaliar o pedido, elaborar uma proposta e responder ao contato. A Cloudflare processa o formulário, a verificação de segurança e a hospedagem; o Google auxilia no envio de notificações e confirmações por e-mail. As solicitações ficam em banco privado e são mantidas pelo tempo necessário ao atendimento. Para solicitar acesso, correção ou exclusão, utilize o formulário indicando o pedido de privacidade. Consulte também o <a href="https://www.cloudflare.com/privacypolicy/">aviso de privacidade da Cloudflare</a>. A preferência de aparência permanece apenas no navegador.')
    return s
def public_js(s):
    s=once(s,'/* Real local quote capture. The form remains a native POST without JS. */','/* Cloudflare quote capture, verified by Turnstile. */')
    start=s.index('  // Prevent a static-only host')
    end=s.index("  form.addEventListener('submit'",start)
    s=s[:start]+'''  // Accept only on the published site; keep the draft download available.
  const ready = location.hostname === '''+json.dumps(settings['hostname'])+''';
  if (!ready) {
    submit.disabled = true;
    contactMode.textContent = 'O canal de envio está disponível apenas no site publicado.';
  }
'''+s[end:]
    s=once(s,'!isLocal','!ready')
    s=once(s,'    sending = true;','''    if (!new FormData(form).get('cf-turnstile-response')) {
      show('Conclua a verificação de segurança antes de enviar.', 'error');
      return;
    }
    sending = true;''')
    s=once(s,"show('Solicitação registrada neste computador. Protocolo: ' + result.id + '. Nenhum e-mail foi enviado.', 'success');","show('Solicitação registrada. Protocolo: ' + result.id + (result.emailStatus?.customer === 'sent' ? '. Confirmação encaminhada ao e-mail informado.' : '. Guarde o protocolo; a confirmação por e-mail pode estar pendente.'), 'success');")
    s=once(s,'AbortSignal.timeout(12000)','AbortSignal.timeout(26000)')
    s=once(s,'      sending = false;','      try { window.turnstile?.reset(); } catch {}\n      sending = false;')
    return s
allowed={'.html','.css','.js','.svg','.webp','.jpg','.jpeg','.png','.ico','.woff2','.woff','.txt'}
for p in sorted(ROOT.rglob('*')):
    relative=p.relative_to(ROOT)
    if any(x.startswith('.') for x in relative.parts) or relative.parts[0]=='deploy-cloudflare' or p.is_symlink() or not p.is_file() or p.suffix.lower() not in allowed: continue
    dst=ASSETS/relative
    dst.parent.mkdir(parents=True,exist_ok=True)
    name=relative.as_posix()
    if name=='index.html': dst.write_text(home(p.read_text()))
    elif name=='quote.js': dst.write_text(public_js(p.read_text()))
    elif name.endswith('/index.html'):
        s=p.read_text()
        s=re.sub(r'https://raz-randon\.github\.io/portfolio/((?:advocacia|estetica|infoproduto)/img/og\.jpg)',r'https://'+settings['hostname']+r'/\1',s)
        dst.write_text(s)
    else: shutil.copyfile(p,dst)
(ASSETS/'_headers').write_text('/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n')
(ASSETS/'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /api/\n')
shutil.copyfile(HERE/'worker.mjs',OUT/'worker.mjs')
shutil.copyfile(HERE/'schema.sql',OUT/'schema.sql')
config={'name':settings['name'],'main':'worker.mjs','compatibility_date':'2026-12-01','workers_dev':True,'preview_urls':False,'assets':{'directory':'./assets','binding':'ASSETS','run_worker_first':['/api/*'],'html_handling':'auto-trailing-slash'},'vars':{'PUBLIC_HOST':settings['hostname']},'d1_databases':[{'binding':'DB','database_name':settings['database_name'],'database_id':settings['database_id']}],'observability':{'enabled':False}}
(OUT/'wrangler.json').write_text(json.dumps(config,indent=2)+'\n')
print('Public assets:',sum(p.is_file() for p in ASSETS.rglob('*')))
