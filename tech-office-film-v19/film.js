const officeFilm = {
  base: new URL('.', document.currentScript.src),
  fps: 24,
  duration: 769 / 24,
  frames: [
    { time: 0 / 24, start: 0 / 24, key: "entrance", title: "Comfort, engineered for performance.", alt: "“Comfort, engineered for performance.” appears over the sunlit glass atrium, then dissolves into particles." },
    { time: 203 / 24, start: 80 / 24, key: "chair", title: "Truly task chair", alt: "A woman in a red jacket lowers herself into a teal Truly task chair beside a long table." },
    { time: 268 / 24, start: 214 / 24, key: "details", title: "Truly by OM Seating", alt: "Labels point to the slotted backrest, padded armrests, upholstered seat and five-star caster base." },
    { time: 384 / 24, start: 290 / 24, key: "desk", title: "At the workstation", alt: "A woman in a turquoise chair faces a monitor displaying a sunlit office building." },
    { time: 446 / 24, start: 434 / 24, key: "delivery", title: "Office delivery", alt: "A white Cal Ergonomics delivery truck travels along a tree-lined road." },
    { time: 639 / 24, start: 506 / 24, key: "office", title: "The tech office", alt: "A teal OM Seating Truly task chair in an open office with felt ceiling baffles, an acoustic cloud, felt wall panels, lounge seating, workstations and two phone booths." },
    { time: 768 / 24, start: 660 / 24, key: "logo", title: "Cal Ergonomics", alt: "The Cal Ergonomics logo fades in over the furnished office." }
  ],
  // Match the original camera time used to render the extended standing shot.
  sourceTime(frame) {
    if (frame <= 94) return frame / this.fps;
    if (frame >= 168) return (frame - 48) / this.fps;
    const elapsed = frame - 94;
    const rampFrames = 16;
    const ramp = Math.min(elapsed, rampFrames);
    const slowRate = 17 / 65;
    const easedFrames = (ramp + (rampFrames / Math.PI) * Math.sin(Math.PI * ramp / rampFrames)) / 2;
    return (94 + slowRate * elapsed + (1 - slowRate) * easedFrames) / this.fps;
  },
  stillEntranceAlt: 'A woman stands beside a turquoise task chair in the sunlit office.',
  indexAt(seconds) {
    const next = this.frames.findIndex((frame, i, frames) =>
      i > 0 && seconds < (frame.start ?? (frames[i - 1].time + frame.time) / 2));
    return next < 0 ? this.frames.length - 1 : next - 1;
  },
  portrait: matchMedia('(max-width: 900px) and (orientation: portrait)'),
  still(key) {
    return new URL(key + (this.portrait.matches ? '-phone.webp?v=truly2' : '.webp?v=truly2'), this.base).href;
  },
  get mp4() {
    return new URL(this.portrait.matches ? 'office-phone.mp4?v=truly2' : 'office-4k.mp4?v=truly2', this.base).href;
  },
  attach(video, onFailure, {widescreen = false, phone = null} = {}) {
    const wideMP4 = new URL('office-4k.mp4?v=truly2', this.base).href;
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

async function openOfficeStream() {
  const workers = navigator.serviceWorker;
  const script = new URL('../tech-office-stream-v19.js', officeFilm.base).href;
  if (workers.controller?.scriptURL === script) return true;
  const previous = await workers.getRegistration();
  const knownWorkers = ['v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13', 'v14', 'v15', 'v16', 'v17', 'v18', 'v19'].map(version =>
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
  // Limit visible scroll playback in film seconds, including during a fast swipe.
  const limit = 2 * seconds / officeFilm.duration;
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
