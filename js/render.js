// Puts the texts and results from content/*.json on the page. Used both in the browser and by tools/build.mjs,
// which saves the finished HTML so that Google and previews see the text without running any script.
(function (root) {
  const SITE = 'https://kalibercoaching.se/';
  const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  // the admin panel writes image paths as /assets/img/...; relative keeps them working in any folder
  const rel = p => (p || '').replace(/^\/+/, '');
  const variant = (p, v) => p.replace(/\.\w+$/, '') + '-' + v + '.webp';
  const hash = s => { let h = 5381; for (const c of s.replace(/\r/g, '')) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };

  function render(doc, c, results) {
    const $ = s => doc.querySelector(s);
    const el = (tag, attrs = {}, kids = []) => {
      const n = doc.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => { if (v === true) n.setAttribute(k, ''); else if (v != null && v !== false) n.setAttribute(k, v); });
      [].concat(kids).forEach(k => n.append(k));
      return n;
    };
    const fill = (sel, kids) => $(sel).replaceChildren(...kids);
    doc.querySelectorAll('[data-k]').forEach(n => { n.textContent = get(c, n.dataset.k) ?? ''; });
    const step = s => el('li', {}, [el('h3', {}, s.name), el('p', {}, s.text)]);

    fill('#heroPhoto', c.hero.image ? [el('img', { src: rel(c.hero.image), alt: 'Jonatan van Zoelen, Kaliber Coaching', width: 800, height: 800, fetchpriority: 'high' })] : []);
    fill('#stats', c.hero.stats.map(s => el('div', { class: 'stat' }, [el('b', {}, s.value), ' ', el('span', {}, s.label)])));
    fill('#problemItems', c.problem.items.map(t => el('li', {}, t)));
    $('.about-grid').classList.toggle('no-photo', !c.about.image);
    fill('#aboutPhoto', c.about.image ? [el('img', { src: rel(c.about.image), alt: 'Jonatan van Zoelen i gymmet', loading: 'lazy', width: 864, height: 1080 })] : []);
    fill('#aboutText', c.about.paragraphs.map(t => el('p', {}, t)));
    fill('#methodSteps', c.method.steps.map(step));
    fill('#offerItems', c.offer.items.map(step));
    fill('#offerShots', c.offer.images.map(i => el('img', { src: rel(i.image), alt: i.alt || '', loading: 'lazy', width: 780, height: 1700 })));
    fill('#processSteps', c.process.steps.map(step));
    fill('#faqItems', c.faq.items.map(f => el('details', {}, [el('summary', {}, f.q), el('p', {}, f.a)])));

    // three cases large, the rest in a row that scrolls sideways
    const card = (r, i, big) => {
      const imgs = (r.images && r.images.length ? r.images : [r.image]).filter(Boolean).map(rel), name = r.name || 'Klient ' + (i + 1);
      if (!imgs.length) return null;
      const btn = el('button', { type: 'button', 'data-images': JSON.stringify(imgs), 'data-name': name, 'aria-label': `${name}: visa ${imgs.length === 1 ? 'bilden' : imgs.length + ' bilder'} i stort` }, [
        el('img', { src: variant(imgs[0], 'liten'), 'data-org': imgs[0], alt: `${name}, före och efter`, loading: 'lazy', width: 648, height: 810 })]);
      if (imgs.length > 1) btn.append(el('span', { class: 'count' }, imgs.length + ' bilder'));
      const text = r.name || r.text ? [el('div', {}, [r.name ? el('h3', {}, r.name) : '', r.text ? el('p', {}, r.text) : ''])] : [];
      return el(big ? 'article' : 'li', { class: 'result' }, [btn, ...text]);
    };
    fill('#resultsGrid', results.slice(0, 3).map((r, i) => card(r, i, true)).filter(Boolean));
    const rest = results.slice(3).map((r, i) => card(r, i + 3, false)).filter(Boolean);
    fill('#resultsStrip', rest);
    $('#moreResults').hidden = !rest.length;

    const q = c.quote || {};
    $('#quote').hidden = !q.text;
    $('#quote').classList.toggle('no-photo', !q.image);
    fill('#quotePhoto', q.image ? [el('img', { src: rel(q.image), alt: q.name || '', loading: 'lazy', width: 600, height: 750 })] : []);

    const s = c.settings, set = (id, href, text) => { const a = $(id); a.setAttribute('href', href || '#'); if (text != null) a.textContent = text; };
    set('#igLink', s.instagram, 'Instagram ' + s.instagram_handle);
    set('#laterLink', s.instagram, c.booking.later); $('#laterLink').hidden = !c.booking.later;
    set('#calendlyFallback', s.calendly); set('#calendlyBtn', s.calendly);
    const shop = !!(s.shop_enabled && s.shop_url);
    set('#shopLink', shop ? s.shop_url : '#', shop ? s.shop_label || 'Merch' : ''); $('#shopLink').hidden = !shop;
    const mail = c.footer.email;
    set('#mailLink', mail ? 'mailto:' + mail : '#', mail || ''); $('#mailLink').hidden = !mail;
    $('#companyLine').hidden = !c.footer.company;

    $('#ld').textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'ProfessionalService', '@id': SITE + '#kaliber', name: 'Kaliber Coaching', url: SITE, image: SITE + 'assets/brand/og.jpg', logo: SITE + 'app/icon-512.png', description: $('meta[name=description]').getAttribute('content'), areaServed: 'SE', availableLanguage: 'sv', founder: { '@id': SITE + '#jonatan' }, sameAs: [s.instagram] },
      { '@type': 'Person', '@id': SITE + '#jonatan', name: 'Jonatan van Zoelen', jobTitle: 'Onlinecoach', worksFor: { '@id': SITE + '#kaliber' } },
      { '@type': 'Service', name: 'Kaliber Coaching online', serviceType: 'Onlinecoachning i träning och kost', provider: { '@id': SITE + '#kaliber' }, areaServed: 'SE', description: c.offer.intro },
      { '@type': 'FAQPage', mainEntity: c.faq.items.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }
    ] }).replace(/</g, '\\u003c');
  }
  root.Kaliber = { render, variant, rel, hash };
})(typeof window !== 'undefined' ? window : globalThis);
