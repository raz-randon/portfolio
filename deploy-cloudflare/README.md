# Publicação Cloudflare — Omega

Código do Worker, esquema SQLite/D1 e geração dos arquivos públicos a partir do site local.
`settings.json` contém somente identificadores públicos e o sitekey do Turnstile, nunca o segredo.
A chave privada TURNSTILE_SECRET fica como segredo do Worker. O banco D1 só é acessado pelo Worker e pelos responsáveis autorizados no painel.
Para atualizar: executar build.py para diretório temporário vazio; usar Wrangler com o config gerado. Não publicar a pasta do repositório inteira. Validar com dry-run e manter o plano gratuito.
Consulta de solicitações pelo painel privado D1 (tabela orcamentos), sem rota pública de leitura. Nunca incluir dados do banco num commit.
