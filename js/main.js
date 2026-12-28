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

// Booking in two steps: a few questions first, then Calendly's own calendar with name and email filled in.
// The answers go to the coach app (Google Apps Script). If they cannot be saved the visitor can still book.
// On phones there is a button to Calendly instead of the frame, which is slow there and hard to use.
function booking() {
  const form = $('#leadForm'), time = $('#leadTime'), box = $('#calendly'), wait = $('#calWait'), status = $('#leadStatus'), wide = matchMedia('(min-width: 761px)');
  const base = $('#calendlyFallback').href, KEY = 'kaliberLead';
  let lead = null, saved = null; // saved: a promise with the personal code, or '' if the answers did not reach the app
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(lead)); } catch (e) {} };
  const post = data => {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 25000);
    // text/plain on purpose: Apps Script cannot answer the extra question browsers ask before sending JSON
    return fetch(form.action, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: stop.signal }).then(r => r.json()).finally(() => clearTimeout(t));
  };
  const link = extra => { const u = new URL(base); if (lead.namn) u.searchParams.set('name', lead.namn); if (lead.epost) u.searchParams.set('email', lead.epost); Object.entries(extra || {}).forEach(([k, v]) => u.searchParams.set(k, v)); return u.href; };

  const calendar = () => {
    $('#calendlyBtn').href = $('#calendlyFallback').href = link();
    if (!wide.matches || time.hidden) return; // hidden on phones, so it starts if the window gets wider
    const src = link({ embed_type: 'Inline', embed_domain: location.hostname, background_color: '17171a', text_color: 'ffffff', primary_color: 'd11e3c' }), old = $('iframe', box);
    if (old && old.src === src) return;
    if (old) old.remove();
    box.append(Object.assign(document.createElement('iframe'), { src, title: 'Boka ett videosamtal' }));
    setTimeout(() => { wait.textContent = 'Kalendern laddar långsamt. Du kan öppna den i en ny flik med knappen nedanför.'; }, 10000);
  };
  wide.addEventListener('change', () => lead && calendar());

  const save = () => {
    status.textContent = 'Sparar dina svar…';
    saved = post(Object.assign({ typ: 'lead' }, lead)).then(r => {
      if (r.falt) { show(false); mark(r.falt, r.fel); return ''; }
      if (!r.ok) throw new Error(r.fel);
      lead.kod = r.kod; keep(); status.textContent = 'Dina svar är sparade.'; return r.kod;
    }).catch(() => {
      status.replaceChildren('Dina svar kunde inte sparas just nu. Du kan boka ändå, så tar vi frågorna i samtalet. ', Object.assign(document.createElement('button'), { type: 'button', className: 'linklike', textContent: 'Försök igen', onclick: save }));
      return '';
    });
  };
  const show = step2 => { form.hidden = step2; time.hidden = !step2; if (step2) calendar(); };
  const mark = (name, text) => {
    const f = form.elements[name], n = f.length ? f[0] : f, holder = n.closest('fieldset') || n.closest('label'), id = 'fel_' + name;
    (f.length ? [...f] : [f]).forEach(x => { x.setAttribute('aria-invalid', 'true'); x.setAttribute('aria-describedby', id); });
    let p = $('.lead-error', holder); if (!p) { p = Object.assign(document.createElement('span'), { className: 'lead-error', id }); holder.append(p); }
    p.textContent = text; return n;
  };
  const clear = name => { const f = form.elements[name], l = f.length ? [...f] : [f], e = $('.lead-error', l[0].closest('fieldset') || l[0].closest('label')); l.forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }); if (e) e.remove(); };
  const need = { namn: 'Skriv ditt namn.', epost: 'Skriv en giltig e-postadress.', still: 'Skriv vad som står still.', testat: 'Skriv vad du har testat.', mal: 'Skriv ditt stora mål.', redo: 'Välj ett av svaren.' };
  form.addEventListener('input', e => { if (need[e.target.name]) clear(e.target.name); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const d = {}; new FormData(form).forEach((v, k) => { d[k] = v.trim(); });
    const bad = Object.keys(need).filter(k => { clear(k); return !d[k] || (k === 'namn' && d[k].length < 2) || (k === 'epost' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d[k])); }).map(k => mark(k, need[k]));
    if (bad.length) { bad[0].focus(); return; }
    const same = lead && lead.kod && Object.keys(d).every(k => d[k] === lead[k]);
    if (!same) { lead = d; keep(); save(); }
    show(true); $('#timeTitle').focus({ preventScroll: true }); $('#boka').scrollIntoView();
  });
  $('#leadEdit').addEventListener('click', () => { show(false); $('#lead_namn').focus(); });

  // after a reload the answers are still there, but only in this tab
  try { lead = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
  if (lead) {
    Object.entries(lead).forEach(([k, v]) => { const f = form.elements[k]; if (f) f.value = v; }); saved = Promise.resolve(lead.kod || '');
    if (lead.kod) { form.hidden = true; time.hidden = false; new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); calendar(); } }, { rootMargin: '1500px' }).observe(time); $('#calendlyBtn').href = $('#calendlyFallback').href = link(); }
  }

  addEventListener('message', e => {
    if (e.origin !== 'https://calendly.com' || !e.data) return;
    if (/^calendly\./.test(e.data.event)) wait.remove(); // the frame counts as loaded long before the calendar shows, its first message does not
    if (e.data.event === 'calendly.page_height') { // the calendar tells how tall it is, so that it never scrolls inside the page
      const h = parseInt(e.data.payload && e.data.payload.height, 10), f = $('iframe', box);
      if (h && f) f.style.height = Math.min(Math.max(h, 700), 1600) + 'px';
    }
    if (e.data.event !== 'calendly.event_scheduled' || !$('#afterBooking').hidden) return;
    $('#afterBooking').hidden = false; $('.lead-head').hidden = true; status.textContent = ''; $('#doneTitle').focus({ preventScroll: true });
    if (saved) saved.then(kod => kod && post({ typ: 'bokad', kod })).catch(() => {});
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
