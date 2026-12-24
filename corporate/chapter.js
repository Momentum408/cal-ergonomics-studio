const journey = officeHost.querySelector('.journey');
const stage = officeHost.querySelector('.stage');
const video = officeHost.querySelector('#film');
const still = officeHost.querySelector('#still');
const meter = officeHost.querySelector('.meter i');
const picker = officeHost.querySelector('#frame-picker');
const previousFrame = officeHost.querySelector('#previous-frame');
const nextFrame = officeHost.querySelector('#next-frame');
const watch = officeHost.querySelector('#watch');
const filmActions = officeHost.querySelector('.film-actions');
const timeDisplay = officeHost.querySelector('#film-time');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let detachFilm;
const { frames, duration, fps } = officeFilm;
const endCard = officeEndCard(video);
// The card follows the picture on screen, not the scroll position, which can be ahead of a seek.
function paintEndCard() {
  if (!stillMode && (video.seeking || video.readyState < 2)) return;
  endCard((stillMode ? progress * duration : video.currentTime) * fps, officeFilm.endCard);
}
const ambient = journey.querySelector('.film-ambient').getContext('2d', {alpha: false});
function paintAmbient() {
  if (!ambient || !officeFilm.portrait.matches) return;
  const source = !stillMode && video.readyState >= 2 ? video : still;
  if (source === still && (!still.complete || !still.naturalWidth)) return;
  const width = source.videoWidth || source.naturalWidth;
  const height = source.videoHeight || source.naturalHeight;
  ambient.drawImage(source, 0, 0, width, 1, 0, 0, ambient.canvas.width, 2);
  ambient.drawImage(source, 0, height - 1, width, 1, 0, 2, ambient.canvas.width, 2);
}
still.addEventListener('load', paintAmbient);
for (const event of ['loadeddata', 'timeupdate', 'seeked']) video.addEventListener(event, paintAmbient);
officeFilm.portrait.addEventListener('change', paintAmbient);
const mast = document.querySelector('.chapter-header');
function sizeHeader() {
  document.documentElement.style.setProperty('--chapter-mast', mast.offsetHeight + 'px');
  schedule();
}
function clockTime(seconds) {
  const whole = Math.floor(seconds + .02);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

let selected = 0;
let stillMode = false;
let mediaFailed = false;
let previousTick = 0;
let nearStage = !officeHost.hasAttribute('data-inline');
let queued = false;
let progress = 0;

frames.forEach((frame, i) => picker.add(new Option(String(i + 1).padStart(2, '0') + ' · ' + frame.title, String(i))));

function selectFrame(index) {
  selected = index;
  const key = stillMode && index === 0 ? 'entrance-still' : frames[index].key;
  const path = officeFilm.still(key);
  if (still.src !== path && (stillMode || !video.classList.contains('ready'))) {
    still.src = path;
  }
  const description = stillMode && index === 0 ? officeFilm.stillEntranceAlt : frames[index].alt;
  if (still.alt !== description) still.alt = description;
  if (still.dataset.index !== String(index)) still.dataset.index = String(index);
  picker.value = String(index);
  previousFrame.disabled = index === 0;
  nextFrame.disabled = index === frames.length - 1;
}

function renderPosition() {
  const seconds = progress * duration;
  selectFrame(officeFilm.indexAt(seconds));
  meter.style.transform = 'scaleX(' + progress + ')';
  const time = clockTime(Math.min(seconds, duration)) + ' / ' + clockTime(duration);
  if (timeDisplay.textContent !== time) timeDisplay.textContent = time;
}

function seekFilm() {
  if (playback.playing || stillMode || video.seeking || video.readyState < 2 || !Number.isFinite(video.duration)) return;
  const lastFrame = Math.round(video.duration * fps) - 1;
  const frame = Math.round(progress * lastFrame);
  if (Math.floor(video.currentTime * fps) !== frame) video.currentTime = (frame + 0.4) / fps;
}

function readScroll() {
  queued = false;
  const now = performance.now(), elapsed = previousTick ? now - previousTick : 16;
  previousTick = now;
  if (!stillMode && !playback.playing) {
    const bounds = journey.getBoundingClientRect();
    const travel = Math.max(bounds.height - stage.clientHeight, 1);
    const target = Math.min(1, Math.max(0, ((parseFloat(getComputedStyle(stage).top) || 0) - bounds.top) / travel));
    progress = bounds.bottom > 0 ? easeOfficeProgress(progress, target, elapsed) : target;
    if (progress !== target) schedule();
  }
  if (playback.playing) {
    progress = playback.fraction();
    schedule();
  }
  renderPosition();
  paintEndCard();
  seekFilm();
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(readScroll);
}

function scrollToProgress(fraction) {
  const start = scrollY + journey.getBoundingClientRect().top - (parseFloat(getComputedStyle(stage).top) || 0);
  window.scrollTo({ top: start + fraction * (journey.offsetHeight - stage.offsetHeight), behavior: 'instant' });
}

const playback = officePlayback({
  video, button: watch, restartButton: filmActions.querySelector('.film-restart'),
  enabled: () => !stillMode && nearStage,
  setPosition(fraction) { progress = fraction; scrollToProgress(fraction); }, schedule
});

function setMedia() {
  if (playback.playing) playback.stop(false);
  stillMode = mediaFailed || reduceMotion.matches || navigator.connection?.saveData === true;
  document.documentElement.classList.toggle('still-mode', stillMode);
  watch.href = officeFilm.mp4;
  filmActions.hidden = stillMode || !nearStage;
  if (stillMode) {
    video.classList.remove('ready');
    if (detachFilm) { detachFilm(); detachFilm = null; }
    progress = frames[selected].time / duration;
  } else if (nearStage && !detachFilm) {
    detachFilm = officeFilm.attach(video, () => { mediaFailed = true; setMedia(); });
  }
  schedule();
}

function moveTo(index) {
  if (index < 0 || index >= frames.length) return;
  playback.stop(false);
  progress = index === frames.length - 1 ? 1 : frames[index].time / duration;
  if (!stillMode) scrollToProgress(progress);
  renderPosition();
  schedule();
}

picker.addEventListener('change', () => moveTo(Number(picker.value)));
previousFrame.addEventListener('click', () => moveTo(selected - 1));
nextFrame.addEventListener('click', () => moveTo(selected + 1));
video.addEventListener('timeupdate', () => {
  if (playback.playing) {
    progress = playback.fraction();
    renderPosition();
  }
});
officeHost.querySelector('.skip-film').addEventListener('click', () => playback.stop(false));
video.addEventListener('loadeddata', () => {
  if (stillMode) return;
  video.classList.add('ready');
  schedule();
});
video.addEventListener('seeked', () => { paintEndCard(); seekFilm(); });
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
reduceMotion.addEventListener('change', setMedia);
officeFilm.portrait.addEventListener('change', () => {
  still.src = officeFilm.still(stillMode && selected === 0 ? 'entrance-still' : frames[selected].key);
  watch.href = officeFilm.mp4;
  schedule();
});
new ResizeObserver(sizeHeader).observe(mast);
sizeHeader();
if (!nearStage) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.intersectionRatio >= .15)) return;
    nearStage = true;
    observer.disconnect();
    setMedia();
  }, { threshold: .15 });
  observer.observe(stage);
}
setMedia();
