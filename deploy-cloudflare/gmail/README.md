# Relay Gmail de orçamento

Apps Script privado, implantado como web app executado pelo dono. O endpoint aceita somente POST com HMAC e timestamp, protocolo e serviço validados, deduplicação e limites de envio. Não lê a caixa de e-mail. Apenas dois modelos transacionais fixos. Propriedades do script OMEGA_OWNER_EMAIL e OMEGA_SECRET privadas, configuradas uma vez pelo titular mediante autorização de MailApp. Nunca incluir essas propriedades, URL de implantação ou credenciais OAuth no Git.

O Worker registra orçamento antes de solicitar e-mails. A entrega de e-mail não é pré-requisito para manter o protocolo. Registrar o resultado de envio, não expor o e-mail do titular em assets públicos.
