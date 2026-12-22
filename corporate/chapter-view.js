// Both the homepage and standalone link render the same office chapter.
const officeAssetBase = new URL('.', document.currentScript.src);
const productHost = document.getElementById('chapter-products');
const officeHost = productHost || document.getElementById('office-chapter');
const officeHeading = productHost ? 'h2' : 'h1'; // the standalone page has no other main heading
const officeTemplate = document.createElement('template');
officeTemplate.innerHTML = `<section class="journey" aria-labelledby="chapter-title">
  <div class="stage">
    <div class="stage-heading"><${officeHeading} class="scene-title" id="chapter-title"><span>Corporate &amp; Technology</span></${officeHeading}><a class="skip-film" href="#furniture">View furniture ↓</a></div>
    <div class="screen">
      <canvas class="film-ambient" width="128" height="4" aria-hidden="true"></canvas>
      <img id="still" src="${officeFilm.still('entrance')}" alt="Aerial view of the timber-and-glass office among oaks, with the Cal Ergonomics truck parked on the driveway.">
      <video id="film" muted playsinline preload="none" aria-hidden="true"></video>
      <div class="film-actions" hidden><button type="button" class="film-restart" aria-controls="film" aria-label="Play from beginning" title="Play from beginning"></button></div>
    </div>
    <div class="controls">
      <div class="frame-nav" role="group" aria-label="Office film keyframes">
        <button type="button" id="previous-frame" aria-label="Previous keyframe">←</button>
        <label class="sr-only" for="frame-picker">Choose a keyframe</label>
        <select id="frame-picker"></select>
        <button type="button" id="next-frame" aria-label="Next keyframe">→</button>
      </div>
      <div class="transport"><span id="film-time" aria-hidden="true"></span><a class="watch" id="watch" href="../tech-office-film-v19/office-4k.mp4" aria-label="Play film" title="Play film"></a></div>
    </div>
    <div class="meter" aria-hidden="true"><i></i></div>
  </div>
</section>
<section class="furniture" id="furniture" tabindex="-1" aria-labelledby="collection-title">
  <h2 id="collection-title">Explore corporate furniture</h2>
  <div class="products">
    <article>
      <a class="product-photo" href="../catalogue/index.html#truly/inspect"><picture><source media="(max-width: 900px) and (orientation: portrait)" srcset="${new URL('truly-reference-mobile.webp', officeAssetBase).href}"><img loading="lazy" src="truly-reference.webp" width="272" height="320" alt="Manufacturer photograph of the turquoise Truly. TY64a8 with matching slotted back and a silver base."></picture></a>
      <div><p>OM Seating · Task seating</p><h3>Truly. <small>TY64a8</small></h3><a href="../catalogue/index.html#truly/inspect">Explore the chair →</a><p class="chair-details">Slotted polyback, padded armrests, upholstered seat and five-star base. Designed by Phidesign for OM Seating.</p></div>
    </article>
${productHost ? `    <article>
      <a class="product-photo" href="https://www.flexxform.co/products/sol"><picture><source media="(max-width: 900px) and (orientation: portrait)" srcset="${new URL('sol-reference-mobile.webp?v=c2', officeAssetBase).href}"><img loading="lazy" src="sol-reference.webp?v=c2" width="272" height="320" alt="Flexxform Sol armless two-seat lounge module."></picture></a>
      <div><p>Flexxform · Lounge seating</p><h3>Sol <small>SOL248</small></h3><a href="https://www.flexxform.co/products/sol">Explore the lounge seating →</a><p class="chair-details">Armless two-seat lounge module in the office's reception and breakout areas. Combines with corner and ottoman modules from the same family.</p></div>
    </article>` : `    <article>
      <a class="product-photo" href="../catalogue/index.html#yes/inspect"><picture><source media="(max-width: 900px) and (orientation: portrait)" srcset="${new URL('yes-reference-mobile.webp', officeAssetBase).href}"><img loading="lazy" src="yes-reference.webp" width="272" height="320" alt="OM Seating’s Yes YS78 with a black mesh back and ochre upholstered seat."></picture></a>
      <div><p>OM Seating · Project seating</p><h3>Yes <small>YS78</small></h3><a href="../catalogue/index.html#yes/inspect">Explore the chair →</a></div>
    </article>`}
  </div>
${productHost ? `  <div class="plan-tools" aria-label="Plan this office">
    <a href="${new URL('../spaces/spec.html?space=corporate', officeAssetBase).href}"><strong>Selection schedule</strong><span>Every piece in this office by zone and manufacturer, with options to compare. Print or save a preliminary schedule.</span></a>
    <button type="button" data-open-board><strong>Project board</strong><span>Shortlist products, add quantities and notes, and share the list with your rep.</span></button>
  </div>` : ''}
  <nav class="collection-links" aria-label="Browse corporate furniture"><a class="directory-link" href="../catalogue/index.html">Explore the five-chair catalogue →</a>
<a class="directory-link" href="https://cal-ergonomics.com/corporate/">Explore the Corporate &amp; Technology directory ↗</a></nav>
</section>`;
for (const element of officeTemplate.content.querySelectorAll('[src], [href]')) {
  for (const attribute of ['src', 'href']) {
    const path = element.getAttribute(attribute);
    if (path && !path.startsWith('#')) element.setAttribute(attribute, new URL(path, officeAssetBase).href);
  }
}
if (productHost) officeTemplate.content.querySelector('.journey').remove();
if (!officeHost.hasAttribute('data-inline')) {
  const heading = officeTemplate.content.querySelector('#chapter-title');
  const title = document.createElement('h1');
  title.className = heading.className;
  title.id = heading.id;
  title.append(...heading.childNodes);
  heading.replaceWith(title);
}
officeHost.append(officeTemplate.content);
// "Project board" opens the shared board when the page has one.
officeHost.querySelector('[data-open-board]')?.addEventListener('click', () => window.calBoard?.open());
