/* Lightweight scroll progress and section location; no scroll hijacking. */
(() => {
  const header = document.querySelector('header.top');
  const links = [...header.querySelectorAll('nav a[href^="#"]')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  let frame = 0;
  function update() {
    frame = 0;
    const limit = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty('--progress', limit > 0 ? Math.min(1, scrollY / limit) : 0);
    const line = header.getBoundingClientRect().bottom + 90;
    let current = -1;
    sections.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= line) current = index;
    });
    links.forEach((link, index) => {
      if (index === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  update();
})();

/* Trace the same continuous monogram with a geometrically tapered light trail. */
(() => {
  const trace = document.getElementById('omega-trace');
  const trail = document.querySelector('.omega-highlight');
  const spark = document.querySelector('.omega-spark');
  const gradient = document.getElementById('omega-trail-gradient');
  const emblem = document.querySelector('.hero-emblem');
  if (!trace || !trail || !spark || !gradient || !emblem) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const length = trace.getTotalLength();
  const duration = 9000;
  const trailLength = 50;
  const segments = 28;
  const started = performance.now() - 1400;
  let frame = 0;
  let visible = true;

  // Sample the static curve once. Interpolation avoids dozens of SVG
  // geometry queries on every animation frame, especially on mobile.
  const sampleCount = Math.ceil(length / .7);
  let samples;
  function point(distance) {
    if (!samples) {
      samples = Array.from({ length: sampleCount + 1 }, (_, i) =>
        trace.getPointAtLength(length * i / sampleCount));
    }
    const scaled = Math.max(0, Math.min(sampleCount, distance / length * sampleCount));
    const index = Math.min(sampleCount - 1, Math.floor(scaled));
    const blend = scaled - index;
    const a = samples[index], b = samples[index + 1];
    return { x: a.x + (b.x - a.x) * blend, y: a.y + (b.y - a.y) * blend };
  }
  const coords = p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  const middle = (a, b) => [(a[0] + b[0]) * .5, (a[1] + b[1]) * .5];

  function paint(now) {
    const phase = ((now - started) % duration) / duration;
    const headDistance = phase * length;
    const tailDistance = Math.max(0, headDistance - trailLength);
    const head = point(headDistance);
    const tail = point(tailDistance);
    const left = [], right = [];

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const distance = tailDistance + (headDistance - tailDistance) * u;
      const p = point(distance);
      const before = point(distance - .4);
      const after = point(distance + .4);
      const dx = after.x - before.x, dy = after.y - before.y;
      const magnitude = Math.hypot(dx, dy) || 1;
      // Zero width at the tail, smoothly widening toward the luminous head.
      const width = 2.1 * Math.pow(u, .85);
      const nx = -dy / magnitude * width, ny = dx / magnitude * width;
      left.push([p.x + nx, p.y + ny]);
      right.push([p.x - nx, p.y - ny]);
    }

    // Join the two sides with smooth quadratic curves, including around bends.
    const outline = left.concat(right.reverse());
    let path = `M${coords(middle(outline[outline.length - 1], outline[0]))}`;
    outline.forEach((p, i) => {
      path += `Q${coords(p)} ${coords(middle(p, outline[(i + 1) % outline.length]))}`;
    });
    trail.setAttribute('d', path + 'Z');
    gradient.setAttribute('x1', tail.x);
    gradient.setAttribute('y1', tail.y);
    gradient.setAttribute('x2', head.x);
    gradient.setAttribute('y2', head.y);
    spark.setAttribute('transform', `translate(${head.x} ${head.y})`);

    const opacity = Math.max(0, Math.min(1, phase / .045, (1 - phase) / .065));
    trail.style.opacity = opacity;
    spark.style.opacity = opacity;
    frame = requestAnimationFrame(paint);
  }

  function sync() {
    if (reduced.matches || document.hidden || !visible) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    if (!frame) frame = requestAnimationFrame(paint);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      sync();
    }).observe(emblem);
  }
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
})();
