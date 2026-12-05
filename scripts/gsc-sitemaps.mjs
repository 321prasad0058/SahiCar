// Re-submit our sitemaps to Google Search Console after a deploy, through its API, so Google re-reads them now
// instead of on its own schedule. (Google has no API to index a page on request; a fresh sitemap is the supported way.)
// Needs GSC_SA: a Google Cloud service account's JSON key, with that account added as a user of the Search Console
// property (Settings → Users and permissions, "Full"). Skips quietly when GSC_SA isn't set.
import { createSign } from 'node:crypto'

const SITE = (process.env.SITE ?? 'https://sahicar-in.web.app').replace(/\/$/, '') + '/'
const raw = process.env.GSC_SA?.trim()
if (!raw) { console.log('gsc: GSC_SA not set, skipping'); process.exit(0) }
const sa = JSON.parse(raw)

// a signed JWT for the service account, exchanged for an access token (no client library needed)
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const head = b64({ alg: 'RS256', typ: 'JWT' })
const claim = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key, 'base64url')
const tok = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
}).then((r) => r.json())
if (!tok.access_token) { console.log(`gsc: no access token (${tok.error ?? 'unknown error'})`); process.exit(1) }

let failed = 0
for (const map of ['sitemap.xml', 'news-sitemap.xml']) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/sitemaps/${encodeURIComponent(SITE + map)}`
  const r = await fetch(url, { method: 'PUT', headers: { authorization: `Bearer ${tok.access_token}` } })
  console.log(`gsc: ${map} → ${r.status}${r.ok ? ' submitted' : ` ${(await r.text()).slice(0, 160)}`}`)
  if (!r.ok) failed++
}
if (failed) process.exitCode = 1
