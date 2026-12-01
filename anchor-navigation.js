/* Align native hash navigation to the section's introductory label/title,
   not the decorative padding around its content. */
(() => {
  const root = document.documentElement;
  const header = document.querySelector('body > header');
  const gap = 8;
  const sections = [...document.querySelectorAll('main section[id]')];
  const initialHash = location.hash;
  let interacted = false;
  let frame = 0;

  function layoutTop(node) {
    let y = 0;
    while (node) {
      y += node.offsetTop;
      node = node.offsetParent;
      if (node) y += node.clientTop;
    }
    return y;
  }

  function align() {
    const headerHeight = header ? header.getBoundingClientRect().height : 0;
    root.style.scrollPaddingTop = `${Math.ceil(headerHeight) + gap}px`;
    for (const section of sections) {
      const title = section.querySelector('h2');
      if (!title) continue;
      const label = title.previousElementSibling;
      const anchor = label?.matches('.eyebrow, .kicker') ? label : title;

      // offsetTop measures layout (not reveal transforms). Temporarily
      // neutralize sticky positioning to read the original document position.
      const changed = [];
      for (let node = anchor; node && node !== section; node = node.parentElement) {
        if (getComputedStyle(node).position === 'sticky') {
          changed.push([node, node.style.position, node.style.top]);
          node.style.position = 'relative';
          node.style.top = 'auto';
        }
      }
      const offset = layoutTop(anchor) - layoutTop(section);
      for (const [node, position, top] of changed) {
        node.style.position = position;
        node.style.top = top;
      }
      section.style.scrollMarginTop = `${-Math.round(offset)}px`;
    }
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(align);
  }

  function initialAlignment() {
    align();
    if (!interacted && initialHash && location.hash === initialHash) {
      const target = document.getElementById(initialHash.slice(1));
      if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }

  // Use normal browser hash navigation so deep links, history and keyboard
  // navigation remain available. Refresh offsets immediately before a click.
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href^="#"]');
    if (link) align();
    interacted = true;
  });
  addEventListener('wheel', () => { interacted = true; }, { passive: true, once: true });
  addEventListener('touchstart', () => { interacted = true; }, { passive: true, once: true });
  addEventListener('keydown', () => { interacted = true; }, { once: true });
  addEventListener('resize', schedule, { passive: true });
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(schedule);
    if (header) observer.observe(header);
    for (const section of sections) observer.observe(section);
  }

  align();
  document.fonts?.ready.then(initialAlignment);
  addEventListener('load', initialAlignment, { once: true });
})();
