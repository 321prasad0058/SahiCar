// Weekly inventory update, run by .github/workflows/weekly-update.yml (or by hand: GEMINI_API_KEY=… npm run weekly).
//
// Asks Gemini, with Google Search, three questions about the Indian car market and applies only what comes back with a
// source link:
//   1. Which tracked upcoming cars have now launched? Launched ones leave research/upcoming.json; if the car isn't in
//      the car list yet, Gemini drafts its entry (unknown specs stay null, never guessed).
//   2. Which new launches were announced or confirmed this week? They join research/upcoming.json.
//   3. Are this week's slice of car prices still right? (A different ~15 cars each week, so every car is checked
//      about every two months.)
// Everything it changed, with sources, goes to weekly-summary.md, which becomes the pull request description.
// Nothing reaches the live site until a person reads that pull request and merges it.
//
// Flags: --launch-only  only step 1 (launches), and draft a news story for each launched car (src/data/news.json).
//                       Run every morning by .github/workflows/launch-watch.yml, so a launch is ready to publish the same day.
//        --dry-run  ask Gemini and print the summary, but write nothing
//        --sample   use built-in sample answers instead of Gemini (implies --dry-run): a test of the report and email
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { report } from './weekly-report.mjs'
import { sampleAnswer } from './weekly-sample.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const R = (p) => join(root, p)
const SAMPLE = process.argv.includes('--sample')
const DRY = SAMPLE || process.argv.includes('--dry-run')
const LAUNCH_ONLY = process.argv.includes('--launch-only')
const KEY = process.env.GEMINI_API_KEY?.trim() // a pasted secret often carries a newline or a space
if (!KEY && !SAMPLE) {
  console.error('weekly-update: GEMINI_API_KEY is not set')
  process.exit(1)
}
// the first model that answers wins. On the free plan only gemini-2.5-flash may use Google Search (the newer ones
// answer, but refuse search with a quota error), so it goes first; the others are there in case that changes.
const MODELS = (process.env.GEMINI_MODEL ?? 'gemini-2.5-flash,gemini-3.8-flash,gemini-3.5-flash,gemini-flash-latest').split(',')
const today = new Date().toISOString().slice(0, 10)
const month = today.slice(0, 7)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const lakh = (v) => (v == null ? '—' : `₹${(v / 100000).toFixed(2)} L`)

// ── data, written back with each file's own indentation so diffs stay small

function load(path) {
  const text = readFileSync(R(path), 'utf8')
  // one level of indentation = how far the first entry of the top-level list is indented
  const indent = /^\[\r?\n( +)\{/.exec(text)?.[1].length ?? 2
  return { path, text, indent, eol: text.endsWith('\n') ? '\n' : '', data: JSON.parse(text) }
}
const save = (f) => !DRY && writeFileSync(R(f.path), JSON.stringify(f.data, null, f.indent) + f.eol)

const carsA = load('research/cars-a.json')
const carsB = load('research/cars-b.json')
const allCars = () => [...carsA.data, ...carsB.data]
const carId = (c) => c.id ?? slug(`${c.brand}-${c.model}`)
const upPath = 'research/upcoming.json'
let upText = readFileSync(R(upPath), 'utf8')
const upcoming = JSON.parse(upText)
const upId = (u) => slug(u.id ?? `${u.brand}-${u.model}`)

/** research/upcoming.json is laid out by hand: remove and add entries as text so the rest of the file is untouched. */
function upcomingSpans(src) {
  const spans = []
  let depth = 0, start = 0, inStr = false, esc = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
    } else if (ch === '"') inStr = true
    else if (ch === '{' && ++depth === 1) start = i
    else if (ch === '}' && --depth === 0) spans.push(src.slice(start, i + 1))
  }
  return spans
}
function writeUpcoming(removeIds, add) {
  const keep = upcomingSpans(upText).filter((s) => !removeIds.has(upId(JSON.parse(s))))
  const added = add.map((u) => JSON.stringify(u, null, 2).replace(/\n/g, '\n  '))
  upText = `[\n  ${[...keep, ...added].join(',\n  ')}\n]\n`
  JSON.parse(upText) // never write a broken file
  if (!DRY) writeFileSync(R(upPath), upText)
}

// ── Gemini with Google Search; answers must be JSON inside a ```json block

async function ask(prompt) {
  if (SAMPLE) return realUrls(sampleAnswer(prompt))
  let lastErr
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      console.error(`  asking ${model}${attempt ? ` (retry ${attempt})` : ''}…`)
      let res
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(120000), // a search-backed answer takes seconds; never wait forever
        })
      } catch (e) {
        lastErr = `${model}: ${e.name === 'TimeoutError' ? 'timed out' : e.message}`
        continue
      }
      console.error(`  ${model}: HTTP ${res.status}`)
      if (res.status === 404) break // this model isn't available to the key: try the next
      if (res.status === 429 || res.status >= 500) {
        const body = await res.text()
        lastErr = `${model}: HTTP ${res.status}`
        // "exceeded your current quota" is a plan limit, not a busy minute: waiting won't help, try the next model
        if (res.status === 429 && /current quota|limit: 0/i.test(body)) break
        await sleep(20000 * (attempt + 1)) // busy or rate-limited for a minute: back off and retry
        continue
      }
      const j = await res.json()
      if (j.error) throw new Error(`${model}: ${j.error.message}`)
      const text = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
      const block = /```json\s*([\s\S]*?)```/.exec(text)?.[1] ?? text
      try {
        return await realUrls(JSON.parse(block.trim()))
      } catch {
        lastErr = `${model}: answer was not JSON`
        break
      }
    }
  }
  throw new Error(`Gemini unavailable (${lastErr ?? 'no model answered'})`)
}

/** Search answers cite Google redirect links that hide the site and expire; follow each one to the real page. */
async function realUrls(v) {
  if (typeof v === 'string' && /^https:\/\/vertexaisearch\.cloud\.google\.com\//.test(v)) {
    try {
      const r = await fetch(v, { redirect: 'manual', signal: AbortSignal.timeout(15000) })
      return r.headers.get('location') ?? v
    } catch {
      return v
    }
  }
  if (Array.isArray(v)) return Promise.all(v.map(realUrls))
  if (v && typeof v === 'object') return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await realUrls(x)])))
  return v
}

const RULES = `Today is ${today}. Use Google Search. Only report facts you found on a reliable Indian automotive source (manufacturer site or press release, Autocar India, CarDekho, CarWale, ZigWheels, Rushlane, Team-BHP, Overdrive, Evo India) and give that page's URL. Prices are ex-showroom in rupees as plain integers (₹11.49 lakh = 1149000). If you are not sure, leave the item out. Reply with ONLY a JSON code block.`
const isUrl = (s) => typeof s === 'string' && /^https?:\/\/\S+\.\S+/.test(s) && !s.includes('vertexaisearch.cloud.google.com')

// ── the run

const summary = { launched: [], newCars: [], announced: [], prices: [], review: [] }

// 1. launches: upcoming cars due by now or within a month
const monthIndex = (y, m) => Number(y) * 12 + Number(m)
const now = monthIndex(month.slice(0, 4), month.slice(5, 7))
const due = upcoming.filter((u) => {
  const e = String(u.expected ?? '')
  if (u.status === 'launched-recently') return true
  const m = /^(\d{4})-(\d{2})/.exec(e)
  if (m) return monthIndex(m[1], m[2]) <= now + 1 // overdue, this month or next
  const q = /^(\d{4})-(Q[1-4]|H[12])/.exec(e) // "2026-Q4", "2027-H1": check once the period has started
  if (!q) return false
  const first = { Q1: 1, Q2: 4, Q3: 7, Q4: 10, H1: 1, H2: 7 }[q[2]]
  return monthIndex(q[1], first) <= now
})
const removeIds = new Set()
if (due.length) {
  const list = due.map((u) => `${upId(u)}: ${u.brand} ${u.model} (expected ${u.expected})`).join('\n')
  const ans = await ask(`${RULES}
For each car below, has it been LAUNCHED in India (prices announced, on sale or bookings with prices)? Unveilings without prices don't count.
${list}
Answer: \`\`\`json
[{"id": "<id from the list>", "launched": true|false, "date": "YYYY-MM-DD", "priceMin": 0, "priceMax": 0, "source": "<url>"}]
\`\`\``).catch((e) => (summary.review.push(`Launch check failed: ${e.message}`), []))

  for (const a of Array.isArray(ans) ? ans : []) {
    const u = due.find((x) => upId(x) === a.id)
    if (!u || !a.launched || !isUrl(a.source)) continue
    removeIds.add(a.id)
    const existing = allCars().find((c) => carId(c) === a.id)
    if (existing) {
      existing.lastUpdate = (a.date ?? today).slice(0, 7)
      summary.launched.push({ id: a.id, name: `${u.brand} ${u.model}`, date: a.date, price: [a.priceMin || existing.price.min, a.priceMax || existing.price.max], source: a.source })
      continue
    }
    // a brand-new car: Gemini drafts the entry in our schema; unknowns stay null
    await sleep(6000)
    const example = carsB.data.find((c) => carId(c) === 'kia-ev9') ?? carsB.data[0]
    const entry = await ask(`${RULES}
Write the Indian-market car entry for the ${u.brand} ${u.model}, launched ${a.date}, using EXACTLY this JSON shape (same keys; use null for anything you could not confirm, never guess; prices in rupees; dims in mm; efficiency in kmpl, or km of claimed range for EVs; fuel is one of petrol, diesel, cng, strong-hybrid, mild-hybrid, ev; body is one of hatchback, sedan, suv, compact-suv, mpv, coupe, pickup). Put every page you used in "sources".
Example of the shape: ${JSON.stringify(example)}
Answer: \`\`\`json { ...the entry... } \`\`\``).catch((e) => (summary.review.push(`Couldn't draft ${u.brand} ${u.model}: ${e.message}`), null))
    const ok = entry && entry.brand && entry.model && entry.body && entry.price?.min > 0 && entry.powertrains?.length && entry.variants?.length && entry.sources?.some(isUrl)
    if (!ok) {
      summary.review.push(`${u.brand} ${u.model} launched (${a.source}) but its car entry needs to be written by hand; it was left in upcoming.`)
      removeIds.delete(a.id)
      continue
    }
    entry.id = a.id
    entry.launched = (a.date ?? today).slice(0, 7)
    entry.verifiedOn = month
    entry.wiki = entry.wiki ?? u.wiki ?? null
    carsB.data.push(entry)
    summary.newCars.push({ id: a.id, name: `${u.brand} ${u.model}`, date: a.date, price: [entry.price.min, entry.price.max], sources: entry.sources.filter(isUrl), wiki: entry.wiki, entry })
  }
}

// 2. new announcements not tracked yet (not in a launch-only run)
if (!LAUNCH_ONLY) await sleep(6000)
const known = [...upcoming.map(upId), ...allCars().map(carId)].join(', ')
const news = LAUNCH_ONLY ? [] : await ask(`${RULES}
Which NEW cars were officially announced, confirmed or revealed for an Indian launch in the last 7 days? Leave out anything whose id is already in this list: ${known}
Answer: \`\`\`json
[{"id": "brand-model", "brand": "", "model": "", "body": "suv", "expected": "YYYY-MM", "price": {"min": 0, "max": null}, "fuels": ["petrol"], "status": "confirmed|testing|rumoured", "rivals": ["<ids from the list above>"], "waitAdvice": "one sentence for a buyer", "notes": "what was announced, with dates", "wiki": "<exact English Wikipedia article title for this model, or null>", "sources": ["<url>"]}]
\`\`\``).catch((e) => (summary.review.push(`New-launch check failed: ${e.message}`), []))
const knownIds = new Set(known.split(', '))
const brandKey = (b) => slug(b).split('-')[0] // "JSW Motors" and "JSW" are the same maker
const GENERIC = new Set(['ev', 'suv', 'new', 'facelift', 'next', 'gen', 'electric', 'hybrid', 'phev', 'based', 'the', 'and', 'india', 'model', 'seater'])
const words = (m) => slug(m).split('-').filter((w) => w.length >= 2 && !GENERIC.has(w))
const tracked = [...upcoming, ...allCars()].map((x) => ({ brand: brandKey(x.brand), words: new Set(words(x.model)) }))
const isTracked = (n) => tracked.some((t) => t.brand === brandKey(n.brand) && words(n.model).some((w) => t.words.has(w)))
const add = []
for (const n of Array.isArray(news) ? news : []) {
  if (!n.brand || !n.model || !n.sources?.some(isUrl)) continue
  const id = slug(n.id || `${n.brand}-${n.model}`)
  if (knownIds.has(id) || add.some((x) => x.id === id) || isTracked(n)) continue
  const entry = { id, brand: n.brand, model: n.model, body: n.body ?? 'suv', expected: n.expected ?? null, price: n.price?.min ? n.price : null, fuels: n.fuels ?? [], status: ['confirmed', 'testing', 'rumoured'].includes(n.status) ? n.status : 'rumoured', rivals: (n.rivals ?? []).filter((r) => knownIds.has(r)), waitAdvice: n.waitAdvice ?? '', notes: n.notes ?? '', wiki: n.wiki || null, sources: n.sources.filter(isUrl) }
  add.push(entry)
  summary.announced.push({ id, name: `${n.brand} ${n.model}`, expected: entry.expected, status: entry.status, price: entry.price, notes: entry.notes, advice: entry.waitAdvice, wiki: entry.wiki, sources: entry.sources })
}

// 3. prices: this week's slice of the car list (not in a launch-only run)
if (!LAUNCH_ONLY) await sleep(6000)
const cars = allCars()
const week = Math.floor(Date.now() / (7 * 864e5))
const per = 15
const start = (week * per) % cars.length
const slice = LAUNCH_ONLY ? [] : [...cars, ...cars].slice(start, start + per)
const priced = LAUNCH_ONLY ? [] : await ask(`${RULES}
What is the current ex-showroom price range (lowest and highest variant) in India of each car below?
${slice.map((c) => `${carId(c)}: ${c.brand} ${c.model} (we have ${c.price.min}–${c.price.max})`).join('\n')}
Answer: \`\`\`json
[{"id": "<id>", "min": 0, "max": 0, "source": "<url>"}]
\`\`\``).catch((e) => (summary.review.push(`Price check failed: ${e.message}`), []))
for (const p of Array.isArray(priced) ? priced : []) {
  const c = slice.find((x) => carId(x) === p.id)
  if (!c || !isUrl(p.source) || !(p.min > 0) || !(p.max >= p.min)) continue
  const off = Math.abs(p.min - c.price.min) / c.price.min > 0.01 || Math.abs(p.max - c.price.max) / c.price.max > 0.01
  if (!off) continue
  // a swing over 25% is more likely a wrong page than a price change: flag it, don't apply it
  if (Math.abs(p.min - c.price.min) / c.price.min > 0.25 || Math.abs(p.max - c.price.max) / c.price.max > 0.25) {
    summary.review.push(`${c.brand} ${c.model}: Gemini says ${lakh(p.min)}–${lakh(p.max)}, we have ${lakh(c.price.min)}–${lakh(c.price.max)}. Not applied; check ${p.source}`)
    continue
  }
  summary.prices.push({ id: carId(c), name: `${c.brand} ${c.model}`, from: [c.price.min, c.price.max], to: [p.min, p.max], source: p.source })
  c.price = { min: p.min, max: p.max }
  c.verifiedOn = month
  c.sources = [...new Set([...(c.sources ?? []), p.source])]
}

// ── photos: a free one from Wikipedia / Wikimedia Commons where it exists, otherwise a render request

const imgPath = 'research/images.json'
const images = JSON.parse(readFileSync(R(imgPath), 'utf8'))
const UA = { 'User-Agent': 'SahiCar/0.1 (free car advisor; weekly update; images credited to Wikimedia Commons)' }
async function wikiPhoto(title) {
  if (!title) return null
  const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}?redirect=true`, { headers: UA, signal: AbortSignal.timeout(20000) }).catch(() => null)
  if (!r?.ok) return null
  const j = await r.json()
  const t = j.thumbnail?.source ?? j.originalimage?.source
  // only a photograph (not a logo or diagram) from an article about a vehicle
  if (!t || !/\.jpe?g/i.test(t) || j.type === 'disambiguation') return null
  if (!/\b(car|cars|vehicle|automobile|suv|crossover|sedan|saloon|hatchback|mpv|minivan|pickup|coupé|coupe|electric|motor)\b/i.test(`${j.description ?? ''} ${j.extract ?? ''}`)) return null
  return { src: t.replace(/\/(\d+)px-/, '/960px-'), page: j.content_urls?.desktop?.page ?? '' }
}
/** The model's own Wikipedia article first; failing that, the closest article whose title still names the model. */
async function findPhoto(brand, model, wiki) {
  const direct = (await wikiPhoto(wiki)) ?? (await wikiPhoto(`${brand} ${model}`))
  if (direct) return direct
  const word = slug(model).split('-').find((w) => w.length >= 2 && !GENERIC.has(w))
  if (!word) return null
  const q = `${brand.replace(/ Suzuki| Motors| \(.*\)/g, '')} ${model}`
  const r = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json`, { headers: UA, signal: AbortSignal.timeout(20000) }).catch(() => null)
  const make = slug(brand).split('-')[0]
  for (const hit of r?.ok ? ((await r.json()).query?.search ?? []) : []) {
    const t = slug(hit.title)
    if (!t.includes(word) || !t.includes(make)) continue // the title must name both the maker and the model
    const p = await wikiPhoto(hit.title)
    if (p) return p
  }
  return null
}
/** What a car's picture is today: our studio render, a Wikimedia photo, or nothing. */
const photoOf = (key) => (images[key]?.ai ? { kind: 'render', ...images[key] } : images[key] ? { kind: 'wiki', ...images[key] } : { kind: 'none' })

for (const n of summary.newCars) {
  if (!images[n.id]) {
    const p = await findPhoto(n.entry.brand, n.entry.model, n.wiki)
    if (p) images[n.id] = p
  }
  n.photo = photoOf(n.id)
}
for (const a of summary.announced) {
  const u = add.find((x) => x.id === a.id)
  const p = await findPhoto(u.brand, u.model, a.wiki)
  if (p) images[`upcoming:${a.id}`] = p
  a.photo = photoOf(`upcoming:${a.id}`)
}
for (const l of summary.launched) l.photo = photoOf(l.id) // already a car: a Wikimedia photo may show the old design
for (const p of summary.prices) p.photo = photoOf(p.id)

// ── launch stories: a short, factual news story for each car that launched, published with the car's page

const newsPath = 'src/data/news.json'
const newsList = JSON.parse(readFileSync(R(newsPath), 'utf8'))
const drafted = []
for (const l of [...summary.launched, ...summary.newCars]) {
  if (newsList.some((n) => n.car === l.id)) continue
  const car = allCars().find((c) => carId(c) === l.id)
  await sleep(6000)
  const story = await ask(`${RULES}
Write a short, factual launch news story in plain English for Indian car buyers about the ${l.name}, launched in India on ${l.date ?? today}. Use only facts you found (launch date, ex-showroom prices per variant, engine or battery, claimed mileage or range, key features, what is missing, deliveries). No hype, no guesses; leave out anything you could not confirm. 350-550 words.
Answer: \`\`\`json
{"title": "<70-110 chars: '<Brand Model> launched in India at ₹X lakh: price, …'>", "description": "<one sentence, 140-170 chars>", "body": [{"p": "<opening paragraph>"}, {"h2": "<Brand Model> price"}, {"ul": ["<Variant>: ₹X lakh"]}, {"h2": "…"}, {"p": "…"}], "sources": ["<url>"]}
\`\`\``).catch((e) => (summary.review.push(`Couldn't draft the launch story for ${l.name}: ${e.message}`), null))
  const ok = story && typeof story.title === 'string' && story.title.length > 20 && typeof story.description === 'string' && Array.isArray(story.body) && story.body.length >= 3 && story.sources?.some(isUrl)
    && story.body.every((b) => (typeof b.p === 'string') || (typeof b.h2 === 'string') || (Array.isArray(b.ul) && b.ul.every((x) => typeof x === 'string')))
  if (!ok) { summary.review.push(`Launch story for ${l.name} needs writing by hand (Gemini's draft was unusable).`); continue }
  const img = images[l.id]
  const entry = {
    slug: slug(`${l.name} launched price`).slice(0, 80), title: story.title, description: story.description,
    date: (l.date ?? today).slice(0, 10), updated: today, car: l.id,
    image: img?.ai ? img.src : null, youtube: null,
    rivals: [], body: story.body.map((b) => (b.ul ? { ul: b.ul } : b.h2 ? { h2: b.h2 } : { p: b.p })), sources: story.sources.filter(isUrl),
  }
  if (car && !entry.body.some((b) => b.p?.includes('SahiCar'))) entry.body.push({ p: `See the ${l.name}'s on-road price for your city, its best-value variant and our verdict on SahiCar.` })
  newsList.unshift(entry)
  drafted.push(entry)
  summary.review.push(`New launch story drafted, read it before merging: "${entry.title}" (/news/${entry.slug})`)
}
if (drafted.length && !DRY) writeFileSync(R(newsPath), JSON.stringify(newsList, null, 1) + '\n')

// ── write

const changed = summary.launched.length + summary.newCars.length + summary.announced.length + summary.prices.length
if (changed) {
  save(carsA)
  save(carsB)
  if (removeIds.size || add.length) writeUpcoming(removeIds, add)
  if (!DRY) writeFileSync(R(imgPath), JSON.stringify(images, null, 1))
}

// ── report: the pull request description (what GitHub's email shows) and a designed HTML email

const { markdown, html } = report({ date: today, summary, checked: slice.map((c) => `${c.brand} ${c.model}`), changed, sample: SAMPLE })
writeFileSync(R('weekly-summary.md'), markdown)
writeFileSync(R('weekly-email.html'), html)
console.log(markdown)
console.log(`\nweekly-update: ${changed} change(s)${DRY ? ' (dry run, nothing written)' : ''}`)
