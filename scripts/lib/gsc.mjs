// Google Search Console API access with a service account (GSC_SA: the account's JSON key). No client library.
import { createSign } from 'node:crypto'
export const SITE = (process.env.SITE ?? 'https://sahicar-in.web.app').replace(/\/$/, '') + '/'
export async function gscToken() {
  const raw = process.env.GSC_SA?.trim()
  if (!raw) return null
  const sa = JSON.parse(raw)
  const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const head = b64({ alg: 'RS256', typ: 'JWT' })
  const claim = b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key, 'base64url')
  const tok = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) }).then((r) => r.json())
  if (!tok.access_token) throw new Error(`no access token (${tok.error ?? 'unknown error'})`)
  return tok.access_token
}
