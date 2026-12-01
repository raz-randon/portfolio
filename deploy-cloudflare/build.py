#!/usr/bin/env python3
"""Generate a Cloudflare Worker deployment from the site's local source."""
from pathlib import Path
import json, sys, shutil, re, hashlib, base64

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
    s=once(s,'<script src="quote.js?v=3" defer></script>','<script src="quote.js?v=cloudflare-3" defer></script>\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" defer></script>')
    s=once(s,'Ambiente local: as solicitações são registradas neste computador. O canal de contato público será configurado antes da publicação.','As solicitações são registradas de forma privada. Uma confirmação é encaminhada por e-mail; o retorno sobre o projeto será feito após avaliação.')
    s=once(s,'id="quote-form" action=', 'id="quote-form" data-deployment="cloudflare" data-public-host="'+settings['hostname']+'" action=')
    s=once(s,'<div class="form-actions">', '<div class="cf-turnstile" data-sitekey="'+settings['turnstile_sitekey']+'" data-action="orcamento" data-theme="auto" data-size="flexible" data-callback="omegaCaptchaReady" data-expired-callback="omegaCaptchaExpired" data-error-callback="omegaCaptchaError"></div>\n<p id="quote-captcha-error" class="field-error" aria-live="polite"></p>\n<noscript><p class="form-hint">Para enviar o formulário, habilite JavaScript e conclua a verificação de segurança.</p></noscript>\n<div class="form-actions">')
    s=once(s,'Registrar solicitação','Enviar solicitação')
    s=once(s,'Nesta versão local, ficam armazenados neste computador, fora dos arquivos públicos do site, sem envio a serviços de terceiros. A versão publicada terá seus canais de contato e política de privacidade definidos antes de receber solicitações reais. A preferência de aparência permanece apenas no navegador.','Nome, e-mail e informações do briefing são usados exclusivamente para avaliar o pedido, elaborar uma proposta e responder ao contato. A Cloudflare processa o formulário, a verificação de segurança e a hospedagem; o Google auxilia no envio de notificações e confirmações por e-mail. As solicitações ficam em banco privado e são mantidas pelo tempo necessário ao atendimento. Para solicitar acesso, correção ou exclusão, utilize o formulário indicando o pedido de privacidade. Consulte também o <a href="https://www.cloudflare.com/privacypolicy/">aviso de privacidade da Cloudflare</a>. A preferência de aparência permanece apenas no navegador.')
    return s
allowed={'.html','.css','.js','.svg','.webp','.jpg','.jpeg','.png','.ico','.woff2','.woff','.txt'}
for p in sorted(ROOT.rglob('*')):
    relative=p.relative_to(ROOT)
    if any(x.startswith('.') for x in relative.parts) or relative.parts[0]=='deploy-cloudflare' or p.is_symlink() or not p.is_file() or p.suffix.lower() not in allowed: continue
    dst=ASSETS/relative
    dst.parent.mkdir(parents=True,exist_ok=True)
    name=relative.as_posix()
    if name=='index.html': dst.write_text(home(p.read_text()))
    elif name=='quote.js': shutil.copyfile(p,dst)
    elif name.endswith('/index.html'):
        s=p.read_text()
        s=re.sub(r'https://raz-randon\.github\.io/portfolio/((?:advocacia|estetica|infoproduto)/img/og\.jpg)',r'https://'+settings['hostname']+r'/\1',s)
        dst.write_text(s)
    else: shutil.copyfile(p,dst)
# Hash inline scripts; allow external execution only from this site and Turnstile.
hashes=set()
for page in ASSETS.rglob('*.html'):
    for content in re.findall(r'<script(?:\s[^>]*)?>(.*?)</script>',page.read_text(),re.I|re.S):
        if content.strip():
            hashes.add("'sha256-"+base64.b64encode(hashlib.sha256(content.encode()).digest()).decode()+"'")
csp="default-src 'self'; script-src 'self' https://challenges.cloudflare.com "+" ".join(sorted(hashes))+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
(ASSETS/'_headers').write_text('/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()\n  Content-Security-Policy: '+csp+'\n')
(ASSETS/'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /api/\n')
shutil.copyfile(HERE/'worker.mjs',OUT/'worker.mjs')
shutil.copyfile(HERE/'schema.sql',OUT/'schema.sql')
config={'name':settings['name'],'main':'worker.mjs','compatibility_date':'2026-12-01','workers_dev':True,'preview_urls':False,'assets':{'directory':'./assets','binding':'ASSETS','run_worker_first':['/api/*'],'html_handling':'auto-trailing-slash'},'vars':{'PUBLIC_HOST':settings['hostname']},'d1_databases':[{'binding':'DB','database_name':settings['database_name'],'database_id':settings['database_id']}],'observability':{'enabled':False}}
(OUT/'wrangler.json').write_text(json.dumps(config,indent=2)+'\n')
print('Public assets:',sum(p.is_file() for p in ASSETS.rglob('*')))
