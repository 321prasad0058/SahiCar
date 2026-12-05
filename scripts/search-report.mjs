// Weekly search report from Google Search Console: clicks, impressions and position (last 28 days vs the 28 before),
// top queries and pages, queries close to page 1, sitemap status, and whether our key pages are indexed.
// Writes search-report.md (also shown as the Actions job summary and emailed by .github/workflows/search-report.yml).
import { readFileSync, writeFileSync } from 'node:fs'
import { SITE, gscToken } from './lib/gsc.mjs'

const token = await gscToken()
if (!token) { console.log('search-report: GSC_SA not set'); process.exit(0) }
const H = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
const enc = encodeURIComponent(SITE)
const day = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10)
// Search Console data lags ~2-3 days
const now = { startDate: day(30), endDate: day(3) }, prev = { startDate: day(58), endDate: day(31) }
const query = (body) => fetch(`https://www.googleapis.com/webmasters/v3/sites/${enc}/searchAnalytics/query`, { method: 'POST', headers: H, body: JSON.stringify(body) }).then((r) => r.json())
const total = async (range) => ((await query({ ...range })).rows ?? [{ clicks: 0, impressions: 0, ctr: 0, position: 0 }])[0]
const [t1, t0] = [await total(now), await total(prev)]
const queries = (await query({ ...now, dimensions: ['query'], rowLimit: 250 })).rows ?? []
const pages = (await query({ ...now, dimensions: ['page'], rowLimit: 25 })).rows ?? []
const brand = queries.filter((r) => /sahi\s*car|sahicar/i.test(r.keys[0]))
const near = queries.filter((r) => r.position >= 8 && r.position <= 20 && r.impressions >= 3).sort((a, b) => b.impressions - a.impressions).slice(0, 15)
const sitemaps = (await fetch(`https://www.googleapis.com/webmasters/v3/sites/${enc}/sitemaps`, { headers: H }).then((r) => r.json())).sitemap ?? []

// index status of the pages that matter most (URL Inspection API, read-only)
const news = JSON.parse(readFileSync(new URL('../src/data/news.json', import.meta.url), 'utf8'))
const KEY = ['', 'guides', 'explore', 'best-cars-under-10-lakh', 'best-suv-under-15-lakh', 'compare/hyundai-creta-vs-kia-seltos', 'compare/maruti-brezza-vs-tata-nexon', 'brand/maruti-suzuki', 'car/hyundai-creta', 'car/tata-nexon', 'car/maruti-swift', 'car/honda-0-alpha', 'car/hyundai-creta/on-road-price-in-mumbai', ...news.slice(0, 2).map((n) => `news/${n.slug}`)]
const inspected = []
for (const p of KEY) {
  const r = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { method: 'POST', headers: H, body: JSON.stringify({ inspectionUrl: SITE + p, siteUrl: SITE }) }).then((r) => r.json())
  const s = r.inspectionResult?.indexStatusResult ?? {}
  inspected.push({ p: '/' + p, verdict: s.verdict ?? r.error?.message ?? '?', state: s.coverageState ?? '', crawled: s.lastCrawlTime?.slice(0, 10) ?? '—' })
}

const n = (v) => Math.round(v).toLocaleString('en-IN'), pc = (v) => (v * 100).toFixed(1) + '%', pos = (v) => (v ? v.toFixed(1) : '—')
const delta = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}%` : 'new')
const md = `# SahiCar search report
${now.startDate} to ${now.endDate} (last 28 days, vs the 28 before)

| | Now | Before | Change |
|---|---:|---:|---|
| Clicks | ${n(t1.clicks)} | ${n(t0.clicks)} | ${delta(t1.clicks, t0.clicks)} |
| Impressions | ${n(t1.impressions)} | ${n(t0.impressions)} | ${delta(t1.impressions, t0.impressions)} |
| Click rate | ${pc(t1.ctr)} | ${pc(t0.ctr)} | |
| Avg. position | ${pos(t1.position)} | ${pos(t0.position)} | |

## Brand searches ("sahicar")
${brand.length ? brand.slice(0, 10).map((r) => `- **${r.keys[0]}**: position ${pos(r.position)}, ${n(r.impressions)} impressions, ${n(r.clicks)} clicks`).join('\n') : '- Not showing yet for "sahicar".'}

## Top queries
| Query | Clicks | Impressions | Position |
|---|---:|---:|---:|
${queries.slice(0, 20).map((r) => `| ${r.keys[0]} | ${n(r.clicks)} | ${n(r.impressions)} | ${pos(r.position)} |`).join('\n') || '| (no data yet) | | | |'}

## Close to page 1 (position 8–20): worth improving
${near.length ? near.map((r) => `- ${r.keys[0]}: position ${pos(r.position)}, ${n(r.impressions)} impressions`).join('\n') : '- None yet.'}

## Top pages
| Page | Clicks | Impressions | Position |
|---|---:|---:|---:|
${pages.slice(0, 15).map((r) => `| ${r.keys[0].replace(SITE, '/')} | ${n(r.clicks)} | ${n(r.impressions)} | ${pos(r.position)} |`).join('\n') || '| (no data yet) | | | |'}

## Key pages in Google's index
| Page | Status | Last crawled |
|---|---|---|
${inspected.map((x) => `| ${x.p} | ${x.verdict === 'PASS' ? '✅ ' : '⏳ '}${x.state || x.verdict} | ${x.crawled} |`).join('\n')}

## Sitemaps
${sitemaps.map((s) => `- ${s.path.replace(SITE, '/')}: submitted ${s.lastSubmitted?.slice(0, 10) ?? '—'}, last read ${s.lastDownloaded?.slice(0, 10) ?? 'not yet'}, ${s.contents?.map((c) => `${c.submitted} ${c.type}`).join(', ') ?? ''}${s.errors ? `, ${s.errors} errors` : ''}${s.warnings ? `, ${s.warnings} warnings` : ''}`).join('\n') || '- none'}
`
writeFileSync(new URL('../search-report.md', import.meta.url), md)
console.log(md)
