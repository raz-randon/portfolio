/* Native inputs drive the CSS even without JS; script adds persistence. */
(() => {
  const root = document.documentElement;
  const choices = [...document.querySelectorAll('input[data-theme-color]')];
  const mode = document.querySelector('input[data-theme-mode]');
  if (!choices.length || !mode) return;
  const names = { violet: 'Violeta', gold: 'Dourado', blue: 'Azul elétrico' };
  const status = document.getElementById('theme-status');

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch { /* private/denied storage */ }
  }

  function sync(announce = false) {
    const color = choices.find(input => input.checked)?.value || 'violet';
    const dark = mode.checked;
    root.dataset.accent = color;
    root.dataset.mode = dark ? 'dark' : 'light';
    mode.closest('label').title = dark ? 'Ativar modo claro' : 'Ativar modo escuro';
    if (announce) {
      save('omega-accent', color);
      save('omega-mode', root.dataset.mode);
      if (status) status.textContent = `${names[color]}, modo ${dark ? 'escuro' : 'claro'}.`;
    }

    const palette = getComputedStyle(root);
    const background = palette.getPropertyValue('--bg').trim();
    const accent = palette.getPropertyValue('--accent').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
    const favicon = document.querySelector('link[rel="icon"]');
    const mark = document.getElementById('omega-brand-shape');
    if (favicon && mark) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="13" fill="${background}"/><path d="${mark.getAttribute('d')}" transform="translate(6 10) scale(.27)" fill="${accent}" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/></svg>`;
      favicon.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    }
  }

  choices.forEach(input => input.addEventListener('change', () => sync(true)));
  mode.addEventListener('change', () => sync(true));
  sync();
})();
