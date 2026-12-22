// About page: fade text and boxes in as they scroll into view, word by word for
// headings, and animate the dropdown boxes open and closed.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.getElementById('about');
  if (!root) return;
  if (still || !('IntersectionObserver' in window)) return;
  root.classList.add('ab-anim');
  // Headings fade in word by word.
  root.querySelectorAll('h1[data-reveal], h2[data-reveal]').forEach(h => {
    let i = 0;
    const walk = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const w = document.createElement('span');
            w.className = 'ab-w'; w.style.setProperty('--i', i++); w.textContent = part;
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(h);
  });
  // Stagger boxes within a grid.
  root.querySelectorAll('.ab-grid').forEach(g => [...g.children].forEach((c, i) => c.style.setProperty('--d', (i % 3) * 90 + 'ms')));
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px', threshold: .12 });
  root.querySelectorAll('[data-reveal]').forEach(el => io.observe(el));
  // Smooth open and close for the dropdown boxes.
  root.querySelectorAll('details.ab-box').forEach(d => {
    const s = d.querySelector('summary');
    s.addEventListener('click', ev => {
      ev.preventDefault();
      const start = d.offsetHeight;
      if (d.open) {
        d.classList.add('closing');
        const end = s.offsetHeight + parseFloat(getComputedStyle(d).paddingTop) + parseFloat(getComputedStyle(d).paddingBottom) + 2;
        d.animate({ height: [start + 'px', end + 'px'] }, { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' }).onfinish = () => { d.open = false; d.classList.remove('closing'); };
      } else {
        d.open = true;
        const end = d.offsetHeight;
        d.animate({ height: [start + 'px', end + 'px'] }, { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
    });
  });
})();
