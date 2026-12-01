/* Caixa Redondo: JS mínimo (reveal, header, CTA fixo, abrir/fechar módulos). */
(function () {
  var d = document;
  var els = [].slice.call(d.querySelectorAll('.reveal,[data-anim]'));
  var show = function (e) { e.classList.add('in'); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduce || !('IntersectionObserver' in window)) {
    els.forEach(show);
  } else {
    var io = new IntersectionObserver(function (list) {
      list.forEach(function (en) {
        if (en.isIntersecting) { show(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { io.observe(el); });
  }

  var hdr = d.querySelector('header.hdr');
  var onScroll = function () { hdr.classList.toggle('scrolled', window.scrollY > 8); };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* CTA fixo (celular): aparece depois do hero e some quando a oferta ou o CTA final estão na tela */
  var sticky = d.getElementById('sticky');
  if (sticky && 'IntersectionObserver' in window) {
    var seen = { hero: true, oferta: false, final: false };
    var update = function () {
      sticky.classList.toggle('show', !seen.hero && !seen.oferta && !seen.final);
    };
    var watch = function (el, key) {
      if (!el) return;
      new IntersectionObserver(function (l) { seen[key] = l[0].isIntersecting; update(); }).observe(el);
    };
    watch(d.querySelector('.hero-copy'), 'hero');
    watch(d.getElementById('oferta'), 'oferta');
    watch(d.querySelector('.final'), 'final');
  }

  /* Abrir/fechar todos os módulos */
  var btn = d.getElementById('toggleAll');
  var mods = [].slice.call(d.querySelectorAll('#mods .mod'));
  var sync = function () {
    var all = mods.every(function (m) { return m.open; });
    btn.textContent = all ? 'Fechar todos' : 'Abrir todos';
    btn.setAttribute('aria-pressed', String(all));
  };
  if (btn) {
    btn.addEventListener('click', function () {
      var open = !mods.every(function (m) { return m.open; });
      mods.forEach(function (m) { m.open = open; });
      sync();
    });
    mods.forEach(function (m) { m.addEventListener('toggle', sync); });
    sync();
  }
})();
