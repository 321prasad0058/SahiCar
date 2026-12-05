// Writes public/sitemap.xml (every page and every car), public/robots.txt, and src/data/guides.json: the list of
// search-landing pages built from the car data (brand price lists, "best cars under ₹X lakh", rival comparisons),
// so the app's routes and the sitemap always name the same pages.
// SITE can point it at a custom domain later: SITE=https://sahicar.in npm run build
import { readFileSync, writeFileSync } from 'node:fs'

const SITE = (process.env.SITE ?? 'https://sahicar-in.web.app').replace(/\/$/, '')
const cars = JSON.parse(readFileSync(new URL('../src/data/cars.json', import.meta.url), 'utf8'))
const news = JSON.parse(readFileSync(new URL('../src/data/news.json', import.meta.url), 'utf8'))
const today = new Date().toISOString().slice(0, 10)
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// ── brands with their models
const brands = [...new Set(cars.map((c) => c.brand))].sort().map((name) => ({ slug: slug(name), name, count: cars.filter((c) => c.brand === name).length }))

// ── "best … under ₹X lakh": only the combinations with at least four cars to rank
const isAuto = (t) => t !== 'MT' && t !== 'iMT'   // AT, CVT, DCT, e-CVT, AMT and EVs' single-speed
const KINDS = {
  all: { label: 'cars', caps: [5, 6, 7, 8, 10, 12, 15, 20, 25, 30], fits: (c, max) => c.price.min <= max },
  suv: { label: 'SUVs', caps: [8, 10, 12, 15, 20, 25, 30], fits: (c, max) => (c.body === 'suv' || c.body === 'compact-suv') && c.price.min <= max },
  hatchback: { label: 'hatchbacks', caps: [5, 6, 7, 8, 10], fits: (c, max) => c.body === 'hatchback' && c.price.min <= max },
  sedan: { label: 'sedans', caps: [8, 10, 12, 15], fits: (c, max) => c.body === 'sedan' && c.price.min <= max },
  seven: { label: '7-seaters', caps: [10, 12, 15, 20, 30], fits: (c, max) => Math.max(...c.seats) >= 7 && c.price.min <= max },
  ev: { label: 'electric cars', caps: [10, 12, 15, 20, 25, 30], fits: (c, max) => c.variants.some((v) => v.fuel === 'ev' && v.price <= max) },
  automatic: { label: 'automatic cars', caps: [7, 8, 10, 12, 15], fits: (c, max) => c.variants.some((v) => isAuto(v.transmission) && v.price <= max) },
}
const KIND_SLUG = { all: 'cars', suv: 'suv', hatchback: 'hatchback', sedan: 'sedan', seven: '7-seater', ev: 'electric-car', automatic: 'automatic-car' }
const budgets = []
for (const [kind, k] of Object.entries(KINDS)) for (const cap of k.caps) {
  const n = cars.filter((c) => k.fits(c, cap * 1e5)).length
  if (n >= 4) budgets.push({ slug: `best-${KIND_SLUG[kind]}-under-${cap}-lakh`, kind, cap, label: k.label, count: n })
}

// ── rival comparisons: each car with its closest same-body rivals by price, the closest pairs first
const RIVAL_BODIES = new Set(['hatchback', 'sedan', 'compact-suv', 'suv', 'mpv'])
const pool = cars.filter((c) => RIVAL_BODIES.has(c.body) && c.price.min && c.price.min <= 4000000)
const isEv = (c) => c.powertrains.every((p) => p.fuel === 'ev')
const OFFROAD = new Set(['mahindra-thar', 'mahindra-thar-roxx', 'maruti-jimny', 'force-gurkha', 'toyota-hilux'])
// the rivalries people search for most, always included (when both cars are in the data)
const CLASSIC = [['hyundai-creta', 'kia-seltos'], ['hyundai-creta', 'maruti-grand-vitara'], ['hyundai-creta', 'tata-curvv'], ['hyundai-creta', 'honda-elevate'], ['kia-seltos', 'maruti-victoris'],
  ['tata-nexon', 'maruti-brezza'], ['hyundai-venue', 'kia-sonet'], ['tata-nexon', 'mahindra-xuv-3xo'], ['maruti-brezza', 'hyundai-venue'], ['skoda-kylaq', 'tata-nexon'], ['maruti-fronx', 'toyota-urban-cruiser-taisor'],
  ['maruti-baleno', 'hyundai-i20'], ['maruti-swift', 'hyundai-exter'], ['tata-punch', 'hyundai-exter'], ['maruti-swift', 'tata-punch'], ['tata-tiago', 'maruti-wagon-r'], ['maruti-alto-k10', 'renault-kwid'],
  ['maruti-dzire', 'honda-amaze'], ['maruti-dzire', 'hyundai-aura'], ['honda-city', 'hyundai-verna'], ['maruti-grand-vitara', 'toyota-urban-cruiser-hyryder'],
  ['mahindra-xuv-7xo', 'tata-safari'], ['tata-harrier', 'mahindra-xuv-7xo'], ['mahindra-scorpio-n', 'mahindra-xuv-7xo'], ['toyota-innova-hycross', 'maruti-ertiga'], ['maruti-ertiga', 'kia-carens-clavis'], ['mahindra-thar-roxx', 'mahindra-scorpio-n'], ['toyota-fortuner', 'mahindra-xuv-7xo'],
  ['tata-nexon-ev', 'mahindra-xuv-3xo'], ['tata-punch-ev', 'tata-nexon-ev'], ['mg-windsor-ev', 'tata-nexon-ev'], ['hyundai-creta-electric', 'tata-curvv-ev'], ['hyundai-creta-electric', 'mahindra-be-6'],
  ['honda-0-alpha', 'hyundai-creta-electric'], ['honda-0-alpha', 'tata-curvv-ev'], ['honda-0-alpha', 'mahindra-be-6'], ['honda-0-alpha', 'tata-sierra-ev']]
const seen = new Map()
const ids = new Set(cars.map((c) => c.id))
for (const [p, q] of CLASSIC) if (ids.has(p) && ids.has(q)) { const [x, y] = [p, q].sort(); seen.set(`${x}-vs-${y}`, { slug: `${x}-vs-${y}`, a: x, b: y, d: -1 }) }
for (const a of pool) {
  const near = pool
    .filter((b) => b.id !== a.id && b.body === a.body && isEv(b) === isEv(a) && OFFROAD.has(b.id) === OFFROAD.has(a.id) && b.price.min / a.price.min > 0.75 && b.price.min / a.price.min < 1.33)
    .map((b) => [b, Math.abs(Math.log(b.price.min / a.price.min)) + 0.5 * Math.abs(Math.log((b.price.max || b.price.min) / (a.price.max || a.price.min))) + (b.brand === a.brand ? 0.4 : 0) + (b.segment === a.segment ? 0 : 0.3)])
    .sort((x, y) => x[1] - y[1]).slice(0, 3)
  for (const [b, d] of near) {
    const [x, y] = [a.id, b.id].sort(), key = `${x}-vs-${y}`
    if (!seen.has(key) || seen.get(key).d > d) seen.set(key, { slug: key, a: x, b: y, d })
  }
}
const pairs = [...seen.values()].sort((p, q) => p.d - q.d).slice(0, 150).map(({ slug, a, b }) => ({ slug, a, b }))

const updated = cars.map((c) => c.verifiedOn ?? '').filter((v) => /^\d{4}-\d{2}/.test(v)).sort().pop() ?? today.slice(0, 7)
writeFileSync(new URL('../src/data/guides.json', import.meta.url), JSON.stringify({ updated: today, dataMonth: updated.slice(0, 7), brands, budgets, pairs }, null, 1) + '\n')

const pages = [
  ['/', '1.0'],
  ['/sahifit', '0.9'],
  ['/explore', '0.8'],
  ['/emi', '0.8'],
  ['/guides', '0.8'],
  ['/how-we-score', '0.7'],
  ['/upcoming', '0.7'],
  ['/news', '0.7'],
  ['/compare', '0.5'],
  ['/about', '0.5'],
  ['/app', '0.5'],
  ...cars.map((c) => [`/car/${c.id}`, '0.8', /^\d{4}-\d{2}$/.test(c.verifiedOn ?? '') ? `${c.verifiedOn}-01` : today]),
  ...brands.map((b) => [`/brand/${b.slug}`, '0.7']),
  ...budgets.map((b) => [`/${b.slug}`, '0.7']),
  ...pairs.map((p) => [`/compare/${p.slug}`, '0.6']),
  ...news.map((n) => [`/news/${n.slug}`, '0.7', n.updated ?? n.date]),
]
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, pr, lm]) => `  <url><loc>${SITE}${p}</loc><lastmod>${lm ?? today}</lastmod><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`
writeFileSync(new URL('../public/sitemap.xml', import.meta.url), xml)
writeFileSync(
  new URL('../public/robots.txt', import.meta.url),
  `User-agent: *\nAllow: /\nDisallow: /garage\nDisallow: /login\nDisallow: /results\nDisallow: /dev/\nDisallow: /shell.html\n\nSitemap: ${SITE}/sitemap.xml\nSitemap: ${SITE}/news-sitemap.xml\n`,
)

// ── launch stories, for fast discovery: a Google News sitemap (stories from the last 2 days, as Google asks) and an
// RSS feed that names a WebSub hub (deploy.yml pings the hub, so feed readers and Google hear about a story at once)
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const sorted = [...news].sort((a, b) => (a.date < b.date ? 1 : -1))
const fresh = sorted.filter((n) => Date.now() - Date.parse(`${n.date}T00:00:00+05:30`) < 2 * 864e5)
writeFileSync(new URL('../public/news-sitemap.xml', import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${fresh.map((n) => `  <url><loc>${SITE}/news/${n.slug}</loc><news:news><news:publication><news:name>SahiCar</news:name><news:language>en</news:language></news:publication><news:publication_date>${n.date}</news:publication_date><news:title>${x(n.title)}</news:title></news:news></url>`).join('\n')}
</urlset>
`)
const rfc = (d) => new Date(`${d}T09:00:00+05:30`).toUTCString()
writeFileSync(new URL('../public/news.xml', import.meta.url), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>SahiCar: new car launches, explained honestly</title>
  <link>${SITE}/news</link>
  <description>New car launches in India: price, on-road cost, real range or mileage and the variant worth buying.</description>
  <language>en-in</language>
  <atom:link href="${SITE}/news.xml" rel="self" type="application/rss+xml" />
  <atom:link href="https://pubsubhubbub.appspot.com/" rel="hub" />
${sorted.slice(0, 30).map((n) => `  <item><title>${x(n.title)}</title><link>${SITE}/news/${n.slug}</link><guid isPermaLink="true">${SITE}/news/${n.slug}</guid><pubDate>${rfc(n.date)}</pubDate><description>${x(n.description)}</description></item>`).join('\n')}
</channel>
</rss>
`)

// ── smart links for bios and video descriptions: /ig (Instagram bio) and /ytv (YouTube descriptions) open the newest
// launch story for 7 days after its launch date, then the home page. Decided in the visitor's browser, so the switch
// back happens on time even without a deploy. Counted in analytics with the same utm tags as before.
const smart = (src, medium, campaign, content) => {
  const utm = `utm_source=${src}&utm_medium=${medium}&utm_campaign=${campaign}&utm_content=${content}`
  const list = JSON.stringify(sorted.slice(0, 5).map((n) => ({ s: n.slug, d: n.date })))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SahiCar</title>
<script>(function(){var L=${list},t='/?${utm}',n=Date.now();for(var i=0;i<L.length;i++){var d=Date.parse(L[i].d+'T00:00:00+05:30');if(n>=d&&n<d+7*864e5){t='/news/'+L[i].s+'?${utm}&utm_term=launch';break}}location.replace(t)})()</script>
<noscript><meta http-equiv="refresh" content="0;url=/?${utm}"></noscript></head><body></body></html>
`
}
writeFileSync(new URL('../public/ig.html', import.meta.url), smart('instagram', 'social', 'profile', 'bio_link'))
writeFileSync(new URL('../public/ytv.html', import.meta.url), smart('youtube', 'social', 'video', 'description_link'))
console.log(`sitemap: ${pages.length} urls (${brands.length} brands, ${budgets.length} budget guides, ${pairs.length} comparisons, ${news.length} news) → public/sitemap.xml, robots.txt, src/data/guides.json`)
