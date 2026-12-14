// Carrossel coverflow — só roda em páginas que tenham #carouselTrack
document.addEventListener('DOMContentLoaded', () => {
  const container = document.getElementById('carouselContainer');
  const track = document.getElementById('carouselTrack');
  if (!container || !track) return;

  const slides = Array.from(track.querySelectorAll('.slide'));
  const total = slides.length;
  if (!total) return;
  let current = 0;
  let timer = null;
  const INTERVAL = 2000;

  function update() {
    slides.forEach((slide, i) => {
      slide.className = 'slide';
      const diff = (i - current + total) % total;
      if (diff === 0) slide.classList.add('active');
      else if (diff === 1) slide.classList.add('next-1');
      else if (diff === 2 && total >= 5) slide.classList.add('next-2');
      else if (diff === total - 1) slide.classList.add('prev-1');
      else if (diff === total - 2 && total >= 5) slide.classList.add('prev-2');
    });
  }
  const goTo = i => { current = (i + total) % total; update(); };
  const next = () => goTo(current + 1);
  const prev = () => goTo(current - 1);
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => { stop(); timer = setInterval(next, INTERVAL); };

  document.getElementById('prevBtn')?.addEventListener('click', prev);
  document.getElementById('nextBtn')?.addEventListener('click', next);
  slides.forEach((slide, i) => slide.addEventListener('click', () => { if (i !== current) goTo(i); }));

  container.addEventListener('mouseenter', stop);
  container.addEventListener('mouseleave', start);

  let touchX = 0;
  track.addEventListener('touchstart', e => { touchX = e.changedTouches[0].screenX; stop(); }, { passive: true });
  track.addEventListener('touchend', e => {
    const diff = touchX - e.changedTouches[0].screenX;
    if (diff > 40) next();
    if (diff < -40) prev();
    start();
  }, { passive: true });

  document.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { next(); start(); }
    if (e.key === 'ArrowLeft') { prev(); start(); }
  });

  update();
  start();
});
