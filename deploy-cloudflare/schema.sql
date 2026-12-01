CREATE TABLE IF NOT EXISTS orcamentos (
  id TEXT PRIMARY KEY NOT NULL,
  criado_em TEXT NOT NULL,
  nome TEXT NOT NULL,
  email TEXT NOT NULL,
  servico TEXT NOT NULL,
  investimento TEXT NOT NULL,
  descricao TEXT NOT NULL,
  consentimento TEXT NOT NULL CHECK (consentimento = 'sim')
);

CREATE TABLE IF NOT EXISTS orcamento_emails (
  id TEXT PRIMARY KEY NOT NULL REFERENCES orcamentos(id),
  atualizado_em TEXT NOT NULL,
  owner_status TEXT NOT NULL,
  customer_status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orcamento_chaves (
  chave TEXT PRIMARY KEY NOT NULL,
  id TEXT NOT NULL UNIQUE REFERENCES orcamentos(id),
  digest TEXT NOT NULL
);
