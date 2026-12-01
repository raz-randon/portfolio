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
