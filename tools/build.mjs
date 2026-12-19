// Builds the finished index.html from content/*.json, and the black and white copies of the result images.
// Run: npm ci && npm run build. The GitHub Action does it after every change in the admin panel.
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import '../js/render.js';
const { render, variant, rel, hash } = globalThis.Kaliber;
const read = f => fs.readFileSync(f, 'utf8').replace(/\r/g, '');

const siteText = read('content/site.json'), resultsText = read('content/results.json');
const site = JSON.parse(siteText), results = JSON.parse(resultsText).items || [];

// Greyscale, but the crimson logo at the top keeps its colour
async function greyscale(file, out, width) {
  const { data, info } = await sharp(file).rotate().resize({ width, withoutEnlargement: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let p = 0; p < data.length; p += 3) {
    const [r, g, b] = [data[p], data[p + 1], data[p + 2]], y = Math.floor(p / 3 / info.width) / info.height;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), hue = max === min ? 0 : max === r ? (((g - b) / (max - min)) % 6 + 6) % 6 * 60 : 0;
    if (y < .27 && hue >= 335 && hue <= 358 && (max - min) / max > .6 && max > 60) continue;
    data[p] = data[p + 1] = data[p + 2] = Math.round(.299 * r + .587 * g + .114 * b);
  }
  await sharp(data, { raw: info }).webp({ quality: 78 }).toFile(out);
}
const all = process.argv.includes('--images');
const pictures = results.map(r => (r.images && r.images.length ? r.images : [r.image]).filter(Boolean).map(rel));
for (const [img, first] of pictures.flatMap(p => p.map((f, i) => [f, i === 0]))) {
  if (!fs.existsSync(img)) { console.warn('Bilden saknas:', img); continue; }
  for (const [v, w] of [['sv', 1080], ...(first ? [['liten', 648]] : [])]) { // only the first picture is shown small
    const out = variant(img, v);
    if (all || !fs.existsSync(out)) { await greyscale(img, out, w); console.log('bild', out); }
  }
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
  <url><loc>https://kalibercoaching.se/integritet/</loc></url>
</urlset>
`);
console.log('klart', version);
