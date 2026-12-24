(() => {
  const chapter = document.getElementById('office-chapter');
  const stage = chapter.querySelector('.sky-sticky');
  const hero = chapter.querySelector('.hero');
  const phoneLandscape = matchMedia('(orientation: landscape) and (max-height: 520px) and (pointer: coarse)');
  const canvas = document.getElementById('sky-canvas');
  const ctx = canvas.getContext('2d', {alpha: false});
  if (!ctx) return;
  const video = document.getElementById('sky-film');
  const cover = document.getElementById('hero-image');
  const intro = hero.querySelector('.intro');
  const shade = hero.querySelector('.shade');
  const caption = hero.querySelector('.sky-caption');
  const beat = document.getElementById('sky-beat');
  const meter = hero.querySelector('.sky-meter i');
  const endCard = officeEndCard(canvas);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Phones in portrait get their own 9:16 cut of the film with a shorter timeline.
  const phoneFilm = {
    fps: 24,
    duration: 1058 / 24,
    titleEnd: 0,
    endCard: 953,
    frames: [
      { time: 0, start: 0, key: 'entrance', title: officeFilm.frames[0].title, alt: officeFilm.frames[0].alt },
      { time: 610 / 24, start: 546 / 24, key: 'chair', title: officeFilm.frames[1].title, alt: officeFilm.frames[1].alt },
      { time: 820 / 24, start: 796 / 24, key: 'desk', title: officeFilm.frames[2].title, alt: officeFilm.frames[2].alt },
      { time: 965 / 24, start: 900 / 24, key: 'office', title: officeFilm.frames[3].title, alt: officeFilm.frames[3].alt },
      { time: 1057 / 24, start: 1022 / 24, key: 'logo', title: officeFilm.frames[4].title, alt: officeFilm.frames[4].alt }
    ],
    sourceTime(frame) { return frame / this.fps; },
    indexAt: officeFilm.indexAt,
    stillEntranceAlt: officeFilm.frames[0].alt
  };
  const phoneMP4 = new URL('office-mobile.mp4?v=flow11', officeFilm.base).href;
  const film = () => officeFilm.portrait.matches ? phoneFilm : officeFilm;
  const fps = officeFilm.fps;
  const lastFrame = () => Math.round(film().duration * fps) - 1;
  let last = lastFrame();
  const stills = new Map();
  let raf = 0, pendingFrame = null, decodedFrame = -1, paintedFrame = -1;
  let videoFailed = false, lastDescription = '', lastSource = '';
  const clamp = (x, low=0, high=1) => Math.max(low, Math.min(high, x));
  const ease = x => x*x*(3-2*x);
  function schedule() { if (!raf) raf = requestAnimationFrame(render); }

  function place(image, frame, source) {
    const time = frame / fps;
    const f = film(), isPhone = f === phoneFilm, titleEnd = f.titleEnd ?? 0;
    const shotTime = f.sourceTime(frame);
    const entry = f.frames[f.indexAt(time)];
    const w = image.videoWidth || image.naturalWidth, h = image.videoHeight || image.naturalHeight;
    if (!w || !h) return;
    const cw=canvas.width, ch=canvas.height;
    // Keep the wide composition visible as the shot reveals the chair callouts and closing logo.
    const coverScale = Math.max(cw/w, ch/h), fitScale = Math.min(cw/w, ch/h);
    const titleOpening = motionEnabled() && shotTime < titleEnd;
    // The film carries no titles or callouts, so it always fills the hero.
    const blend = 0;
    // A portrait edit has its own framing. Keep its title and end mark inside
    // their safe area even on extra-tall phones or with the browser chrome open.
    const portrait = w < h;
    // The phone cut always fills the hero edge to edge, with no bars.
    const scale = isPhone ? coverScale : (portrait || officeFilm.portrait.matches || phoneLandscape.matches) ? fitScale : coverScale + (fitScale - coverScale) * blend;
    ctx.fillStyle = titleOpening ? '#0a0b09' : '#19211b';
    ctx.fillRect(0, 0, cw, ch);
    const dw = w * scale, dh = h * scale, left = (cw - dw) / 2, top = (ch - dh) / 2;
    // Fit the dedicated phone composition without stretching or cropping it.
    // The canvas background stays solid in any unused screen area.
    ctx.drawImage(image, left, top, dw, dh);
    canvas.hidden=false;
    canvas.dataset.shot=entry.key;canvas.dataset.sample=String(frame);canvas.dataset.time=time.toFixed(3);
    canvas.dataset.source=source;
    endCard(frame, f.endCard);
    paintedFrame=frame;lastSource=source;
    const description = !motionEnabled() && entry.key === 'entrance' ? f.stillEntranceAlt : entry.alt;
    if (lastDescription!==description) {
      canvas.setAttribute('aria-label',description);lastDescription=description;
    }
    const progress=frame/last;
    const copyOpacity = motionEnabled() ? ease(clamp((shotTime - titleEnd) / .5)) : 1;
    const opacity = motionEnabled() ? 1 - ease(clamp((shotTime - 6) / (20 / 24))) : 1 - ease(clamp(progress / .09));
    hero.style.setProperty('--office-copy-opacity', String(copyOpacity));
    intro.style.opacity=opacity;shade.style.opacity=opacity*copyOpacity;
    intro.inert=opacity<.04;intro.style.visibility=intro.inert?'hidden':'';
    caption.hidden = opacity > .04 || titleOpening || entry.key === 'logo';
    if (beat.textContent !== entry.title) beat.textContent = entry.title;
    meter.style.transform='scaleX('+progress+')';
  }
  function paintStill(frame) {
    const f=film(), shot=f.frames[f.indexAt(frame/fps)].key;
    if (shot==='entrance' && motionEnabled()) {
      if (cover.complete && cover.naturalWidth) place(cover,frame,'poster');
      return;
    }
    const key=f===phoneFilm ? 'mobile-' + shot : shot==='entrance' ? 'entrance-still' : shot;
    const url = new URL(key + '.webp?v=flow4', officeFilm.base).href;
    let image=stills.get(url);
    if (!image) {
      image=new Image();image.decoding='async';image.onload=schedule;
      image.src=url;stills.set(url,image);
    }
    if (image.complete && image.naturalWidth) place(image,frame,shot==='entrance' ? 'poster' : 'still');
  }
  let detachFilm;
  let position = 0, previousTick = 0, holdArmed = false, holding = false, touchY = 0;
  const actions = chapter.querySelector('.film-actions');
  const motionEnabled = () => chapter.dataset.activeSpace === 'corporate' &&
    !reduced.matches && !navigator.connection?.saveData && !videoFailed;
  function setPosition(fraction) {
    position = fraction;
    const start = scrollY + chapter.getBoundingClientRect().top - (parseFloat(getComputedStyle(stage).top) || 0);
    scrollTo({top: start + fraction * (chapter.offsetHeight - stage.offsetHeight), behavior:'instant'});
    schedule();
  }
  const playback = officePlayback({
    video, button:actions.querySelector('.film-toggle'), restartButton:actions.querySelector('.film-restart'),
    enabled:motionEnabled, setPosition, schedule
  });
  let frameCallback = null;
  function presentVideoFrame(now, metadata) {
    frameCallback = null;
    if (!playback.playing || !motionEnabled()) return;
    if (video.readyState >= 2 && !video.seeking) {
      const frame = Math.min(last, Math.round(metadata.mediaTime * fps));
      place(video, frame, 'film');
      decodedFrame = frame;
    }
    frameCallback = video.requestVideoFrameCallback(presentVideoFrame);
  }
  function render() {
    raf=0;
    const now = performance.now(), elapsed = previousTick ? now - previousTick : 16;
    previousTick = now;
    actions.hidden = !motionEnabled();
    if (chapter.dataset.activeSpace!=='corporate') {
      canvas.hidden=true;endCard(0,null);caption.hidden=true;intro.inert=false;intro.style.opacity='';
      intro.style.visibility='';shade.style.opacity='';paintedFrame=-1;meter.style.transform='scaleX(0)';
      return;
    }
    const top=parseFloat(getComputedStyle(stage).top)||0;
    const distance=Math.max(1,chapter.offsetHeight-stage.offsetHeight);
    const scrolled=top-chapter.getBoundingClientRect().top;
    // Sticky offsets can fall between CSS pixels on mobile.
    const progress=scrolled <= 1.5 ? 0 : scrolled >= distance-1.5 ? 1 : clamp(scrolled/distance);

    const ratio=Math.min(devicePixelRatio||1,3840/hero.clientWidth,3840/hero.clientHeight);
    const w=Math.round(hero.clientWidth*ratio),h=Math.round(hero.clientHeight*ratio);
    if (!w||!h) return;
    if (canvas.width!==w || canvas.height!==h) {
      canvas.width=w;canvas.height=h;paintedFrame=-1;
    }
    if (!reduced.matches && !navigator.connection?.saveData && !videoFailed && !detachFilm) {
      detachFilm = officeFilm.attach(video, () => { playback.stop(false); videoFailed=true; paintedFrame=-1; schedule(); }, {widescreen: true, phone: phoneMP4});
    }
    if (playback.playing) {
      position = playback.fraction();
      // Composite the decoded picture and its overlays on the same presentation tick.
      if (video.requestVideoFrameCallback) {
        if (frameCallback === null) frameCallback = video.requestVideoFrameCallback(presentVideoFrame);
        return;
      }
      const frame = Math.min(last, Math.floor(video.currentTime * fps));
      if (video.readyState >= 2 && !video.seeking && (frame !== paintedFrame || lastSource !== 'film')) {
        place(video, frame, 'film');
        decodedFrame = frame;
      }
      schedule();
      return;
    }
    if (frameCallback !== null) {
      video.cancelVideoFrameCallback(frameCallback);
      frameCallback = null;
    }
    // A fast scroll past the film is held at its last screen while the film speeds through,
    // instead of skipping to the rest of the page. Links (View furniture, menu) are not held.
    if (motionEnabled() && progress > 0 && progress < 1) holdArmed = true;
    holding = holdArmed && motionEnabled() && position < .995 && scrolled >= distance - 2;
    if (holding && scrolled > distance + 1) scrollTo({top: scrollY - (scrolled - distance), behavior:'instant'});
    if (holdArmed && (position >= .995 || progress <= 0)) holdArmed = holding = false;
    position = motionEnabled() && (holding || stage.getBoundingClientRect().bottom > 0)
      ? easeOfficeProgress(position, holding ? 1 : progress, elapsed) : progress;
    if (position !== progress) schedule();
    const frame = Math.min(last, Math.round(position * last));
    if (reduced.matches || navigator.connection?.saveData || videoFailed) {
      if (frame!==paintedFrame || lastSource==='film') paintStill(frame);
      return;
    }
    // A seek already in flight can finish after the visitor reverses direction.
    const between = decodedFrame >= Math.min(frame, paintedFrame) && decodedFrame <= Math.max(frame, paintedFrame);
    if (decodedFrame >= 0 && video.readyState >= 2 && !video.seeking &&
        (lastSource !== 'film' || (decodedFrame !== paintedFrame && between))) {
      place(video,decodedFrame,'film');
    }
    if (video.readyState>=2 && !video.seeking && pendingFrame===null && decodedFrame!==frame) {
      pendingFrame=frame;
      video.currentTime=(frame+.4)/fps;
    }
    if (decodedFrame<0 && frame!==paintedFrame) paintStill(frame);
  }
  video.addEventListener('seeked',()=>{
    if (pendingFrame!==null) decodedFrame=pendingFrame;
    pendingFrame=null;schedule();
  });
  for(const event of ['loadedmetadata','loadeddata','canplay']) video.addEventListener(event,schedule);
  video.addEventListener('emptied',()=>{pendingFrame=null;decodedFrame=-1;paintedFrame=-1;schedule();});
  cover.addEventListener('load',()=>{if(lastSource==='poster')paintedFrame=-1;schedule();});
  function jumpTo(seconds) {
    playback.stop(false);
    setPosition(seconds / film().duration);
  }
  document.getElementById('explore').addEventListener('click',event=>{
    if (chapter.dataset.activeSpace!=='corporate'||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
    event.preventDefault();jumpTo(film().frames.find(frame => frame.key === 'chair').time);
  });
  for (const link of document.querySelectorAll('a[href="#space-picker"]')) {
    link.addEventListener('click',event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      event.preventDefault();jumpTo(0);document.getElementById('space-picker').focus({preventScroll:true});document.getElementById('space-picker').click();
    });
  }
  chapter.dataset.scrollReady='';
  chapter.addEventListener('spacechange',()=>{playback.stop(false); position=0; paintedFrame=-1; cancelAnimationFrame(raf); render();});
  for (const link of chapter.querySelectorAll('a[href="#tech-office"]')) {
    link.addEventListener('click', () => playback.stop(false));
  }
  reduced.addEventListener('change',()=>{
    if (reduced.matches) playback.stop(false);
    if (reduced.matches && detachFilm) { detachFilm(); detachFilm=null; }
    paintedFrame=-1;schedule();
  });
  officeFilm.portrait.addEventListener('change', () => { last=lastFrame(); paintedFrame=-1; schedule(); });
  // Phones (iOS Safari, Low Power Mode) may refuse to buffer or autoplay the film,
  // which leaves scroll scrubbing on stills. A first touch is a user gesture, so use
  // it to load the film's frames, then hand control back to scrolling.
  let primed = false;
  function primeFilm() {
    if (primed || !detachFilm || !motionEnabled() || video.readyState >= 2) return;
    primed = true;
    video.muted = true; video.playsInline = true;
    const attempt = video.play();
    if (attempt) attempt.then(() => { if (!playback.playing) video.pause(); schedule(); }, () => { primed = false; });
  }
  for (const type of ['touchstart', 'pointerdown']) window.addEventListener(type, primeFilm, {passive:true, capture:true});
  // While held, swallow further downward scrolling; upward scrolling always works.
  addEventListener('wheel', e => { if (holding && e.deltaY > 0) e.preventDefault(); }, {passive:false});
  addEventListener('touchstart', e => { touchY = e.touches[0]?.clientY ?? 0; }, {passive:true});
  addEventListener('touchmove', e => {
    const y = e.touches[0]?.clientY ?? 0;
    if (holding && y < touchY) e.preventDefault();
    touchY = y;
  }, {passive:false});
  addEventListener('keydown', e => {
    if (holding && /^(ArrowDown|PageDown|End| )$/.test(e.key) && !e.target.closest?.('input,textarea,select,[contenteditable]')) e.preventDefault();
  });
  document.addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]')) holdArmed = holding = false; }, true);
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('pageshow',schedule);
  new ResizeObserver(schedule).observe(hero);
  schedule();
})();
