const officeFilm = {
  base: new URL('.', document.currentScript.src),
  fps: 24,
  duration: 1292 / 24,
  endCard: 1186,   // frame where the closing logo card starts to fade in, just before the film's own white one
  frames: [
    { time: 0 / 24, start: 0 / 24, key: "entrance", title: "Arrival", alt: "A drone flies in over the timber-and-glass office, past the Cal Ergonomics truck parked out front, slowly down beside a wide oak, through its leaves, along the path and through the glass doors into the sunlit atrium." },
    { time: 590 / 24, start: 419 / 24, key: "chair", title: "Truly task chair", alt: "A woman in a burgundy jacket walks around a teal OM Seating Truly task chair and sits down." },
    { time: 929 / 24, start: 846 / 24, key: "desk", title: "At the workstation", alt: "She rolls the Truly chair up to her desk and works at a monitor beside a potted plant." },
    { time: 1129 / 24, start: 989 / 24, key: "office", title: "The corporate office", alt: "The camera rises over her shoulder and glides through a bright open office with rows of white workstations, teal task chairs, people at work and tall windows onto trees." },
    { time: 1291 / 24, start: 1229 / 24, key: "logo", title: "Cal Ergonomics", alt: "The office fades into the site's own background colour with a large Cal Ergonomics logo." }
  ],
  sourceTime(frame) { return frame / this.fps; },
  stillEntranceAlt: 'Aerial view of the timber-and-glass office among oaks, with the Cal Ergonomics truck parked on the driveway.',
  indexAt(seconds) {
    const next = this.frames.findIndex((frame, i, frames) =>
      i > 0 && seconds < (frame.start ?? (frames[i - 1].time + frame.time) / 2));
    return next < 0 ? this.frames.length - 1 : next - 1;
  },
  portrait: matchMedia('(max-width: 900px) and (orientation: portrait)'),
  still(key) {
    return new URL(key + (this.portrait.matches ? '-phone.webp?v=flow4' : '.webp?v=flow4'), this.base).href;
  },
  get mp4() {
    return new URL(this.portrait.matches ? 'office-phone.mp4?v=flow11' : 'office-4k.mp4?v=flow11', this.base).href;
  },
  attach(video, onFailure, {widescreen = false, phone = null} = {}) {
    const wideMP4 = new URL('office-4k.mp4?v=flow11', this.base).href;
    let generation = 0, timeout, resumeAt = null, resumePlaying = false;
    let fallback = false;
    function recover() {
      clearTimeout(timeout);
      if (fallback) { onFailure(); return; }
      fallback = true;
      if (video.hasAttribute('src')) video.dispatchEvent(new Event('officefilmfallback'));
      video.src = wideMP4;
    }
    function choose(change) {
      clearTimeout(timeout);
      const current = ++generation;
      if (change && video.readyState >= 1) {
        // Keep the same story position when the phone and wide cuts differ in length.
        resumeAt = video.duration ? video.currentTime / video.duration : 0;
        resumePlaying = !video.paused;
      }
      fallback = false;
      if (officeFilm.portrait.matches && phone) {
        // A dedicated phone cut has its own timeline, so a failure goes to stills.
        fallback = true;
        video.src = phone;
        return;
      }
      if (officeFilm.portrait.matches) {
        video.src = widescreen ? wideMP4 : officeFilm.mp4;
        return;
      }
      const hevc = 'video/mp4; codecs="hvc1.2.4.L153.B0"';
      if (!video.canPlayType(hevc) || !window.isSecureContext || !navigator.serviceWorker) {
        fallback = true;
        video.src = wideMP4;
        return;
      }
      timeout = setTimeout(() => { if (current === generation) recover(); }, 1500);
      openOfficeStream().then(ready => {
        if (current !== generation || fallback) return;
        clearTimeout(timeout);
        if (ready) video.src = new URL('office-master.mp4', officeFilm.base).href;
        else recover();
      }, () => { if (current === generation && !fallback) recover(); });
    }
    function restore() {
      video.dataset.orientation = video.videoWidth < video.videoHeight ? 'portrait' : 'landscape';
      if (resumeAt === null) return;
      video.currentTime = Math.min(resumeAt * video.duration, video.duration);
      resumeAt = null;
      if (resumePlaying) video.play().catch(() => {});
    }
    video.preload = 'auto';
    video.addEventListener('error', recover);
    video.addEventListener('loadedmetadata', restore);
    officeFilm.portrait.addEventListener('change', choose);
    choose();
    return () => {
      generation++;
      clearTimeout(timeout);
      officeFilm.portrait.removeEventListener('change', choose);
      video.removeEventListener('error', recover);
      video.removeEventListener('loadedmetadata', restore);
      video.removeAttribute('src');
      video.load();
    };
  }
};

// The closing logo is drawn over the film in the site's colours (corporate/chapter.css), so it follows
// the colour template and stays sharp. It covers the white logo frames at the end of the video files.
function officeEndCard(before) {
  const logo = new URL('../assets/cal-logo.svg?v=1', officeFilm.base).href;
  const card = document.createElement('div');
  card.className = 'film-end';
  card.setAttribute('aria-hidden', 'true');
  card.innerHTML = `<svg viewBox="20 8 624 126"><use class="end-accent" href="${logo}#sun"/><use class="end-ink" href="${logo}#cal"/><use class="end-accent" href="${logo}#ergonomics"/></svg>`;
  before.after(card);
  const mark = card.firstElementChild;
  const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  // frame: the film frame on screen. start: the first frame of the fade; null hides the card.
  return (frame, start) => {
    const shown = start === null ? 0 : ease((frame - start) / 26);
    card.style.opacity = shown;
    card.style.visibility = shown ? 'visible' : 'hidden';
    mark.style.opacity = start === null ? 0 : ease((frame - start - 22) / 24);
  };
}

async function openOfficeStream() {
  const workers = navigator.serviceWorker;
  const script = new URL('../tech-office-stream-v20.js', officeFilm.base).href;
  if (workers.controller?.scriptURL === script) return true;
  const previous = await workers.getRegistration();
  const knownWorkers = ['v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13', 'v14', 'v15', 'v16', 'v17', 'v18', 'v19', 'v20'].map(version =>
    new URL('../tech-office-stream-' + version + '.js', officeFilm.base).href);
  if (previous?.active && !knownWorkers.includes(previous.active.scriptURL)) return false;
  await workers.register(script);
  await workers.ready;
  if (workers.controller?.scriptURL === script) return true;
  return new Promise(resolve => {
    const changed = () => {
      clearTimeout(timer);
      workers.removeEventListener('controllerchange', changed);
      resolve(workers.controller?.scriptURL === script);
    };
    const timer = setTimeout(changed, 1200);
    workers.addEventListener('controllerchange', changed);
  });
}

// Keep native scrolling, but ease frame requests so a wheel notch doesn't cut between shots.
function easeOfficeProgress(current, target, elapsedMs) {
  const gap = target - current;
  if (Math.abs(gap) < .25 / (officeFilm.fps * officeFilm.duration)) return target;
  const seconds = Math.min(.05, Math.max(0, elapsedMs / 1000));
  const step = Math.abs(gap) * (1 - Math.exp(-seconds / .14));
  // Visible scroll playback in film seconds per second: 2 for gentle scrolling, rising
  // to 9 when the visitor is far ahead, so a fast scroll speeds through the film.
  const rate = Math.min(9, 2 + .6 * Math.abs(gap) * officeFilm.duration);
  const limit = rate * seconds / officeFilm.duration;
  return current + Math.sign(gap) * Math.min(step, limit);
}

function officePlayback({ video, button, restartButton, enabled, setPosition, schedule }) {
  function setButtonLabel(label) {
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  let playing = false;
  let canAutostart = !location.hash && window.scrollY < 2;
  let generation = 0;
  let startScroll = 0;
  const fraction = () => Math.min(1, video.currentTime / (video.duration || officeFilm.duration));
  function stop(sync = true) {
    canAutostart = false;
    if (!playing) return;
    playing = false;
    generation++;
    window.removeEventListener('wheel', takeWheel);
    video.pause();
    setButtonLabel('Play film');
    if (sync) setPosition(fraction());
    schedule();
  }
  async function start(fromBeginning = false) {
    canAutostart = false;
    if (!enabled() || (playing && !fromBeginning)) return;
    if (fromBeginning || video.ended || fraction() >= .999) {
      video.currentTime = 0;
      setPosition(0);
    }
    const attempt = ++generation;
    startScroll = window.scrollY;
    video.muted = true;
    video.playsInline = true;
    playing = true;
    window.addEventListener('wheel', takeWheel, {passive:false});
    setButtonLabel('Pause film');
    schedule();
    try { await video.play(); }
    catch { if (generation === attempt) stop(false); }
  }
  function tryAutoplay() {
    if (canAutostart && !document.hidden && window.scrollY < 2 && enabled()) start();
  }
  restartButton.addEventListener('click', () => start(true));
  button.addEventListener('click', event => {
    if (!enabled() || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (playing) stop(); else start();
  });
  // iOS Safari ignores preload, so loadeddata may never come before the first play().
  video.addEventListener('loadedmetadata', tryAutoplay);
  video.addEventListener('loadeddata', tryAutoplay);
  video.addEventListener('canplay', tryAutoplay);
  video.addEventListener('ended', () => stop());
  video.addEventListener('officefilmfallback', () => { if (playing) stop(); });
  function takeWheel(event) {
    if (!event.deltaY || event.ctrlKey || event.target.closest?.('dialog')) return;
    if (event.cancelable) event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    stop();
    if (event.defaultPrevented) scrollBy({top:event.deltaY * unit, behavior:'instant'});
  }
  window.addEventListener('wheel', event => {
    if (event.deltaY && !event.ctrlKey) canAutostart = false;
  }, {passive:true});
  window.addEventListener('touchmove', () => stop(), {passive:true});
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.target.closest?.('input,textarea,select,button,a,[contenteditable="true"]')) return;
    if (['PageDown','PageUp','ArrowDown','ArrowUp','Home','End',' '].includes(event.key)) stop();
  });
  // Scrollbar drags and anchor navigation already chose a page position.
  window.addEventListener('scroll', () => {
    if (playing && Math.abs(scrollY - startScroll) > 2) stop(false);
    if (scrollY > 2) canAutostart = false;
  }, {passive:true});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) stop(); else tryAutoplay();
  });
  window.addEventListener('pagehide', () => stop(false));
  return { get playing() { return playing; }, fraction, stop };
}
