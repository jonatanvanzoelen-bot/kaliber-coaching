// Builds the finished index.html from content/*.json, and small copies of the result images.
// Run: npm ci && npm run build. The GitHub Action does it after every change in the admin panel.
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import '../js/render.js';
const { render, variant, rel, hash } = globalThis.Kaliber;
const read = f => fs.readFileSync(f, 'utf8').replace(/\r/g, '');

const siteText = read('content/site.json'), resultsText = read('content/results.json');
const site = JSON.parse(siteText), results = JSON.parse(resultsText).items || [];

// a small copy of the first picture of each client, for the cards
for (const r of results) {
  const img = rel((r.images && r.images.length ? r.images : [r.image]).filter(Boolean)[0]);
  if (!img) continue;
  if (!fs.existsSync(img)) { console.warn('Bilden saknas:', img); continue; }
  const out = variant(img, 'liten');
  if (!fs.existsSync(out)) { await sharp(img).rotate().resize({ width: 648, withoutEnlargement: true }).webp({ quality: 80 }).toFile(out); console.log('bild', out); }
}

const dom = new JSDOM(read('index.html')), doc = dom.window.document;
render(doc, site, results);
doc.documentElement.dataset.version = hash(siteText + resultsText);
// the parser moves the line break after </body> into the page, so it is trimmed to give the same file every time
fs.writeFileSync('index.html', dom.serialize().replace(/\s*<\/body>\s*<\/html>\s*$/, '\n</body></html>\n'));

const day = new Date().toISOString().slice(0, 10), old = fs.existsSync('sitemap.xml') ? read('sitemap.xml') : '';
const version = doc.documentElement.dataset.version;
if (!old.includes(version)) fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${version} -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://kalibercoaching.se/</loc><lastmod>${day}</lastmod></url>
  <url><loc>https://kalibercoaching.se/artiklar/darfor-star-du-still/</loc></url>
  <url><loc>https://kalibercoaching.se/integritet/</loc></url>
</urlset>
`);
console.log('klart', version);
