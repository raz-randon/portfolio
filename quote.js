/* Real local quote capture. The form remains a native POST without JS. */
(() => {
  const form = document.getElementById('quote-form');
  if (!form) return;
  const service = document.getElementById('quote-service');
  const status = document.getElementById('quote-status');
  const submit = form.querySelector('[type=submit]');
  const download = document.getElementById('download-quote');
  const contactMode = document.getElementById('contact-mode');
  let sending = false;
  const show = (message, state) => {
    status.textContent = message;
    status.dataset.state = state;
  };
  document.querySelectorAll('[data-service]').forEach(link => {
    link.addEventListener('click', () => { service.value = link.dataset.service; });
  });
  download.hidden = false;
  download.addEventListener('click', () => {
    // A local draft does not constitute a submission or require storage consent.
    const fields = [...form.querySelectorAll('input:not([type=checkbox]),select,textarea')];
    for (const field of fields) {
      if (!field.reportValidity()) return;
    }
    const data = new FormData(form);
    const content = [
      'OMEGA — Briefing de projeto',
      'Nome: ' + data.get('nome'),
      'E-mail: ' + data.get('email'),
      'Serviço: ' + service.selectedOptions[0].textContent,
      'Investimento: ' + document.getElementById('quote-budget').selectedOptions[0].textContent,
      '', 'Descrição:', data.get('descricao'),
      '', 'Prazo de entrega: a combinar. Valor e prazo sujeitos à aprovação do escopo.',
      'Este arquivo é um rascunho e não foi enviado.'
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], {type:'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'omega-briefing.txt';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    show('Briefing baixado. Nenhuma solicitação foi enviada por esta ação.', 'success');
  });
  // Prevent a static-only host from falsely promising delivery.
  const isLocal = ['127.0.0.1', 'localhost'].includes(location.hostname);
  if (!isLocal) {
    submit.disabled = true;
    contactMode.textContent = 'O canal de contato ainda não está configurado. Você pode preencher e baixar o briefing.';
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || !isLocal || !form.reportValidity()) return;
    sending = true;
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    show('Registrando sua solicitação…', 'pending');
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new URLSearchParams(new FormData(form)),
        headers: { 'Accept': 'application/json' },
        credentials: 'same-origin',
        signal: AbortSignal.timeout(12000)
      });
      const result = await response.json();
      if (!response.ok || !result.id) throw new Error(result.error || 'Não foi possível registrar a solicitação.');
      form.reset();
      show('Solicitação registrada neste computador. Protocolo: ' + result.id + '. Nenhum e-mail foi enviado.', 'success');
    } catch (error) {
      show('Não foi possível confirmar o registro. Seus dados foram mantidos no formulário; tente novamente ou baixe o briefing.', 'error');
    } finally {
      sending = false;
      submit.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
})();
