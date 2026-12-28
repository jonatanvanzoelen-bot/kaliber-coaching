// The page arrives finished (tools/build.mjs). Here: menu, booking, image viewer, and a refresh if the texts are newer than the page.
const $ = (s, el = document) => el.querySelector(s);

async function refresh() {
  const read = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.text(); };
  const [site, results] = await Promise.all([read('content/site.json'), read('content/results.json')]);
  if (Kaliber.hash(site + results) === document.documentElement.dataset.version) return;
  Kaliber.render(document, JSON.parse(site), JSON.parse(results).items || []);
}

// a new image has no small copy until the page is rebuilt: show the original
document.addEventListener('error', e => {
  const i = e.target;
  if (i.tagName === 'IMG' && i.dataset.org) { i.src = i.dataset.org; i.removeAttribute('data-org'); }
}, true);

// one client's images, large, with arrows (and arrow keys) between the angles
function lightbox() {
  const box = $('#lightbox'), pic = $('img', box), count = $('.lb-count', box), page = [...document.body.children].filter(n => n !== box && n.tagName !== 'SCRIPT');
  let imgs = [], name = '', i = 0, from = null, startX = null;
  const show = n => {
    i = (n + imgs.length) % imgs.length;
    pic.src = imgs[i];
    pic.alt = `${name}, före och efter, bild ${i + 1} av ${imgs.length}`;
    count.textContent = imgs.length > 1 ? `${i + 1} av ${imgs.length}` : '';
  };
  const close = () => { box.hidden = true; page.forEach(n => { n.inert = false; }); document.body.style.overflow = ''; if (from) from.focus(); };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-images]'); if (!b) return;
    imgs = JSON.parse(b.dataset.images); name = b.dataset.name; from = b;
    box.querySelectorAll('.lb-nav').forEach(x => { x.hidden = imgs.length < 2; });
    box.setAttribute('aria-label', 'Bilder: ' + name);
    show(0); box.hidden = false; document.body.style.overflow = 'hidden';
    page.forEach(n => { n.inert = true; });
    $('.lb-close', box).focus();
  });
  $('.lb-prev', box).onclick = e => { e.stopPropagation(); show(i - 1); };
  $('.lb-next', box).onclick = e => { e.stopPropagation(); show(i + 1); };
  pic.onclick = e => { e.stopPropagation(); show(i + 1); };
  box.onclick = close;
  box.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - startX; if (imgs.length > 1 && Math.abs(d) > 50) show(i + (d < 0 ? 1 : -1)); });
  document.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight' && imgs.length > 1) show(i + 1);
    if (e.key === 'ArrowLeft' && imgs.length > 1) show(i - 1);
    if (e.key === 'Tab') { // the focus stays inside the viewer
      const f = [...box.querySelectorAll('button:not([hidden])')], n = f.indexOf(document.activeElement);
      e.preventDefault(); f[(n + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
}

// The booking calendar is Calendly's own page in a frame. It loads only when the section is near the screen.
// On phones there is a button to Calendly instead: the frame is slow there and hard to use.
function booking() {
  const box = $('#calendly'), frame = (src, title) => Object.assign(document.createElement('iframe'), { src, title });
  const wait = $('#calWait'), wide = matchMedia('(min-width: 761px)');
  new IntersectionObserver((entries, io) => {
    if (!entries[0].isIntersecting || !wide.matches) return; // hidden on phones, so it starts if the window gets wider
    io.disconnect();
    const url = $('#calendlyFallback').href;
    const f = frame(url + (url.includes('?') ? '&' : '?') + 'embed_type=Inline&embed_domain=' + location.hostname + '&background_color=17171a&text_color=ffffff&primary_color=d11e3c', 'Boka ett videosamtal');
    setTimeout(() => { wait.textContent = 'Kalendern laddar långsamt. Du kan öppna den i en ny flik med knappen nedanför.'; }, 10000);
    box.append(f);
  }, { rootMargin: '1500px' }).observe(box);
  // when the time is booked the questions for the call appear
  addEventListener('message', e => {
    if (e.origin !== 'https://calendly.com' || !e.data) return;
    if (/^calendly\./.test(e.data.event)) wait.remove(); // the frame counts as loaded long before the calendar shows, its first message does not
    if (e.data.event === 'calendly.page_height') { // the calendar tells how tall it is, so that it never scrolls inside the page
      const h = parseInt(e.data.payload && e.data.payload.height, 10), f = $('iframe', box);
      if (h && f) f.style.height = Math.min(Math.max(h, 700), 1600) + 'px';
    }
    if (e.data.event !== 'calendly.event_scheduled') return;
    const form = $('#afterBooking'), url = $('#tallyLink').getAttribute('href');
    if (!form.hidden || !/^https:\/\/tally\.so\//.test(url)) return;
    $('#tallyFrame').replaceChildren(frame(url.replace('/r/', '/embed/') + '?hideTitle=1&transparentBackground=1', 'Frågor inför samtalet'));
    form.hidden = false; $('#tallyLink').hidden = true;
  });
}

function nav() {
  const bar = $('#nav'), burger = $('#burger'), links = $('#navLinks');
  const onScroll = () => bar.classList.toggle('scrolled', scrollY > 20);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const toggle = open => { links.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Stäng menyn' : 'Öppna menyn'); };
  burger.addEventListener('click', () => toggle(!links.classList.contains('open')));
  links.addEventListener('click', e => e.target.closest('a') && toggle(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && links.classList.contains('open')) { toggle(false); burger.focus(); } });
  // the fixed button on phones: after the hero, but not on top of the booking itself
  const stick = $('#stickyCta'), seen = { hero: true, boka: false };
  const io = new IntersectionObserver(es => { es.forEach(e => { seen[e.target.dataset.zone] = e.isIntersecting; }); stick.classList.toggle('show', !seen.hero && !seen.boka); });
  [['.hero .cta-row', 'hero'], ['#boka', 'boka']].forEach(([s, z]) => { const n = $(s); n.dataset.zone = z; io.observe(n); });
  document.querySelectorAll('[data-strip]').forEach(b => b.addEventListener('click', () => { const r = $('#resultsStrip'); r.scrollBy({ left: Number(b.dataset.strip) * r.clientWidth * .8, behavior: 'smooth' }); }));
}

function reveal() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .08 });
  document.querySelectorAll('.section h2, .intro, .steps li, .offer-list li, .process li, .checks li, .punch, .about-photo, .prose, .faq details, .results .result, .shots').forEach(n => {
    if (n.getBoundingClientRect().top < innerHeight) return; // already on screen: no flicker
    n.classList.add('reveal'); io.observe(n);
  });
}

nav(); lightbox(); booking();
// smooth only for clicks on the page: a link straight to #boka should land there at once
addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('smooth'), 300));
$('#year').textContent = new Date().getFullYear();
refresh().catch(err => console.error('Kunde inte läsa innehållet', err)).finally(reveal);
