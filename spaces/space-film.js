// Scroll film for every non-corporate space on the homepage.
// If a space has a rendered Kling film (film.video), scrolling through the
// chapter scrubs that film full frame, like the Corporate film; portrait
// phones get film.phoneVideo (a 9:16 cut, with phonePoster as its still) when there is one. Spaces without
// a film fall back to a camera moving over the still between beats[].cam.
(() => {
  const spaces = window.calSpaces;
  const chapter = document.getElementById('office-chapter');
  if (!spaces || !chapter) return;
  const hero = chapter.querySelector('.hero');
  const intro = hero.querySelector('.intro');
  const headline = intro.querySelector('h1');
  const lede = intro.querySelector('p');
  const original = {headline: headline.innerHTML, lede: lede.textContent};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const base = new URL('.', document.currentScript.src);

  const canvas = document.createElement('canvas');
  canvas.id = 'space-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const caption = document.createElement('div');
  caption.className = 'space-beat';
  caption.setAttribute('aria-live', 'polite');
  caption.innerHTML = '<p class="space-beat-step"></p><h3></h3><p class="space-beat-text"></p><a class="space-beat-skip" href="#space-room">Explore the room ↓</a>';
  const meter = document.createElement('div');
  meter.className = 'space-meter';
  meter.setAttribute('aria-hidden', 'true');
  meter.innerHTML = '<i></i>';
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.setAttribute('aria-hidden', 'true');
  hero.querySelector('.shade').before(canvas);
  hero.append(caption, meter);
  const ctx = canvas.getContext('2d');

  let space = null, photo = null, raf = 0, lastBeat = -1, frameReady = false;
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
  const ease = x => x * x * (3 - 2 * x);
  const lerp = (a, b, t) => a + (b - a) * t;

  function activate() {
    shown = null;
    const slug = chapter.dataset.activeSpace;
    space = slug !== 'corporate' && spaces[slug] && spaces[slug].film ? spaces[slug] : null;
    chapter.toggleAttribute('data-space-film', !!space && !reduced.matches);
    chapter.style.setProperty('--space-film-h', ((space && space.film.scroll) || 640) + 'svh');
    canvas.hidden = caption.hidden = meter.hidden = !space;
    lastBeat = -1;
    if (!space) {
      headline.innerHTML = original.headline;
      lede.textContent = original.lede;
      intro.style.opacity = ''; intro.inert = false;
      return;
    }
    headline.innerHTML = space.headline;
    lede.textContent = space.blurb;
    photo = new Image();
    photo.decoding = 'async';
    const still = phone() && space.film.phonePoster ? space.film.phonePoster : space.image;
    photo.src = new URL(still, base).href;
    photo.onload = schedule;
    const file = phone() && space.film.phoneVideo ? space.film.phoneVideo : space.film.video;
    if (file) {
      const src = new URL(file, base).href;
      if (video.src !== src) { frameReady = false; video.src = src; }
      video.onseeked = schedule;
      video.onloadeddata = () => { frameReady = true; schedule(); };
    } else video.removeAttribute('src');
    schedule();
  }

  const phone = () => matchMedia('(max-width: 760px) and (orientation: portrait)').matches;

  function progress() {
    if (!chapter.hasAttribute('data-space-film')) return 0;
    const box = chapter.getBoundingClientRect();
    const sticky = chapter.firstElementChild.getBoundingClientRect().height;
    return clamp(-box.top / Math.max(1, box.height - sticky));
  }

  // Each beat holds for the first part of its segment, then the camera eases on.
  function camera(p) {
    const beats = space.film.beats;
    if (!beats[0].cam) {
      // Film beats start at beats[].at (share of the scroll), or evenly.
      let beat = 0;
      beats.forEach((b, i) => { if (p >= (b.at ?? i / beats.length)) beat = i; });
      return {cam: null, beat};
    }
    const t = p * (beats.length - 1);
    const i = Math.min(beats.length - 2, Math.floor(t));
    const f = ease(clamp((t - i - .4) / .6));
    const a = beats[i].cam, b = beats[i + 1].cam;
    return {cam: [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)], beat: f < .5 ? i : i + 1};
  }

  function draw() {
    raf = 0;
    if (!space) return;
    // Ease toward the scroll position so a wheel notch or a fast flick
    // becomes a short glide through the film instead of a jump cut.
    const target = progress(), now = performance.now();
    const dt = Math.min(.1, (now - (lastDraw || now)) / 1000);
    lastDraw = now;
    if (shown === null || Math.abs(target - shown) < .0006 || reduced.matches) shown = target;
    else shown += (target - shown) * (1 - Math.exp(-dt / .12));
    if (shown !== target) schedule();
    const p = shown;
    const {cam, beat} = camera(p);
    const box = hero.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.round(box.width * dpr), ch = Math.round(box.height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    // Once the film has shown a frame it stays on screen: while a seek is
    // decoding, the last frame is held instead of flashing the still.
    if (video.readyState >= 2) frameReady = true;
    const film = !!space.film.video && frameReady;
    const holding = film && (video.readyState < 2 || video.seeking);
    if (film) {
      const time = p * Math.max(0, (video.duration || 0) - .05);
      if (Math.abs(video.currentTime - time) > .04 && !video.seeking) video.currentTime = time;
    }
    if (holding) schedule();
    else if (cam) drawCamera(film ? video : photo, cam, beat, cw, ch, dpr);
    else {
      // Full-frame film (or its still until the film loads), cover-fitted.
      // focusX keeps the catalogue pieces in view when a wide frame is
      // cropped narrow; the phone cut is already framed.
      const source = film ? video : photo;
      const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
      if (sw && sh) {
        const fx = sw < sh ? .5 : focusAt(p, cw < ch);
        let w = sw, h = sw * ch / cw;
        if (h > sh) { h = sh; w = sh * cw / ch; }
        const sx = clamp(fx * sw - w / 2, 0, sw - w), sy = (sh - h) / 2;
        ctx.drawImage(source, sx, sy, w, h, 0, 0, cw, ch);
      }
    }
    // shown or gone, never half-faded over a moving picture
    intro.style.opacity = p < .06 ? '1' : '0'; intro.inert = p >= .06;
    meter.firstElementChild.style.transform = `scaleX(${p})`;
    if (beat !== lastBeat) {
      lastBeat = beat;
      const item = space.film.beats[beat];
      caption.querySelector('.space-beat-step').textContent = `${space.name} · ${beat + 1} of ${space.film.beats.length}`;
      caption.querySelector('h3').textContent = item.title;
      caption.querySelector('.space-beat-text').textContent = item.text;
      caption.toggleAttribute('data-first', beat === 0);
      const skip = caption.querySelector('.space-beat-skip');
      skip.textContent = (item.cta || 'Explore the room') + ' ↓';
      skip.dataset.spot = item.spot || '';
    }
  }
  // Horizontal focus of the cover crop. On portrait screens a film can give a
  // track of [progress, x] points so the crop follows the furniture.
  function focusAt(p, portrait) {
    const track = space.film.focus;
    if (!portrait || !track) return space.film.focusX ?? .5;
    let i = 0;
    while (i < track.length - 2 && p > track[i + 1][0]) i++;
    const [p0, x0] = track[i], [p1, x1] = track[i + 1];
    return lerp(x0, x1, ease(clamp((p - p0) / Math.max(.001, p1 - p0))));
  }
  // Camera move over a still (spaces with beats[].cam but no film).
  function drawCamera(source, cam, beat, cw, ch, dpr) {
    const W = space.width, H = space.height;
    // Camera rectangle in photo pixels, widened or cropped to the canvas shape.
    let w = cam[2] * W, h = w * H / W;
    const cx = cam[0] * W + w / 2, cy = cam[1] * H + h / 2;
    if (cw / ch > w / h) h = w * ch / cw; else w = h * cw / ch;
    if (w > W) { h *= W / w; w = W; }
    if (h > H) { w *= H / h; h = H; }
    const sx = clamp(cx - w / 2, 0, W - w), sy = clamp(cy - h / 2, 0, H - h);
    if (source.complete !== false && (source.naturalWidth || source.videoWidth)) {
      const scaleX = (source.naturalWidth || source.videoWidth) / W;
      ctx.drawImage(source, sx * scaleX, sy * scaleX, w * scaleX, h * scaleX, 0, 0, cw, ch);
    }
    // Outline the piece the current beat is about, so the film points at
    // the same hotspots the room below uses.
    const spot = space.film.beats[beat] && space.film.beats[beat].hotspot;
    const target = spot && space.hotspots.find(item => item.id === spot);
    if (target) {
      const k = cw / w;
      ctx.save();
      ctx.lineWidth = 2.2 * dpr;
      ctx.strokeStyle = 'rgba(214,255,240,.95)';
      ctx.fillStyle = 'rgba(190,255,236,.13)';
      ctx.shadowColor = 'rgba(120,223,203,.9)';
      ctx.shadowBlur = 10 * dpr;
      for (const poly of target.polys) {
        ctx.beginPath();
        for (let n = 0; n < poly.length; n += 2) ctx[n ? 'lineTo' : 'moveTo']((poly[n] - sx) * k, (poly[n + 1] - sy) * k);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }
  let shown = null, lastDraw = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(draw); }

  // A caption's link jumps to the room below and lights the piece it names.
  caption.querySelector('.space-beat-skip').addEventListener('click', event => {
    const spot = event.currentTarget.dataset.spot;
    if (spot) setTimeout(() => document.dispatchEvent(new CustomEvent('space-spot', {detail: spot})), 450);
  });
  addEventListener('scroll', schedule, {passive: true});
  let wasPhone = phone();
  addEventListener('resize', () => {
    // Swap between the wide film and the phone cut on rotation.
    if (phone() !== wasPhone) { wasPhone = phone(); activate(); } else schedule();
  });
  reduced.addEventListener('change', activate);
  chapter.addEventListener('spacechange', activate);
  activate();
})();
