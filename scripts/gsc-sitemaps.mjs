// Re-submit our sitemaps to Google Search Console after a deploy, through its API, so Google re-reads them now
// instead of on its own schedule. (Google has no API to index a page on request; a fresh sitemap is the supported way.)
// Needs GSC_SA: a Google Cloud service account's JSON key, with that account added as a user of the Search Console
// property (Settings → Users and permissions, "Full"). Skips quietly when GSC_SA isn't set.
import { SITE, gscToken } from './lib/gsc.mjs'

const token = await gscToken().catch((e) => { console.log(`gsc: ${e.message}`); process.exit(1) })
if (!token) { console.log('gsc: GSC_SA not set, skipping'); process.exit(0) }
const tok = { access_token: token }

let failed = 0
for (const map of ['sitemap.xml', 'news-sitemap.xml']) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/sitemaps/${encodeURIComponent(SITE + map)}`
  const r = await fetch(url, { method: 'PUT', headers: { authorization: `Bearer ${tok.access_token}` } })
  console.log(`gsc: ${map} → ${r.status}${r.ok ? ' submitted' : ` ${(await r.text()).slice(0, 160)}`}`)
  if (!r.ok) failed++
}
if (failed) process.exitCode = 1
