// /compare/:a-vs-:b — two rivals side by side, the better figure lit up in each row, and a plain verdict.
import { useEffect, useMemo } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { CarImage } from '../components/CarImage'
import { FaqList, LinkChips, Missing, faqLd, useNoindex, type Faq } from '../components/GuideBits'
import { carById } from '../data'
import { BODY_LABEL, FUEL_LABEL, type Car } from '../data/types'
import { brandSlug, dataMonth, efficiencyText, neutralScores, onRoadFrom, pairBySlug, pairsFor, PROFILE_NOTE, safetyText, type Pair } from '../lib/guides'
import { lakh } from '../lib/format'
import { SITE, crumbs, setSeo } from '../lib/seo'

type Row = { k: string; v: (c: Car) => number | string | null; best?: 'max' | 'min'; fmt?: (v: number, c: Car) => string; win?: string }
// an older test (before the facelift, or Global NCAP's pre-2022 protocol) is marked so it isn't read as today's car
const older = (c: Car) => (c.safety.preFacelift || c.safety.oldProtocol || (c.safety.agency === 'GNCAP' && (c.safety.year ?? 2023) < 2022) ? ' (older test)' : '')

const maxPs = (c: Car) => Math.max(...c.powertrains.map((p) => p.powerPs ?? 0)) || null
const ROWS: Row[] = [
  { k: 'Price from (ex-showroom)', v: (c) => c.price.min, best: 'min', fmt: (v) => lakh(v), win: 'costs less to buy' },
  { k: 'Price to (ex-showroom)', v: (c) => c.price.max, fmt: (v) => lakh(v) },
  { k: 'On-road from (Mumbai)*', v: (c) => onRoadFrom(c), best: 'min', fmt: (v) => lakh(v) },
  { k: 'Best-value variant', v: (c) => (c.valueVariant ? `${c.valueVariant.name} · ${lakh(c.valueVariant.price)}` : null) },
  { k: 'Fuels', v: (c) => [...new Set(c.powertrains.map((p) => FUEL_LABEL[p.fuel]))].join(', ') },
  { k: 'Claimed efficiency', v: (c) => efficiencyText(c) || null },
  { k: 'Adult crash rating', v: (c) => c.safety.adult, best: 'max', fmt: (v, c) => `${v}★ ${c.safety.agency === 'BNCAP' ? 'BNCAP' : c.safety.agency}${older(c)}`, win: 'has the better crash rating' },
  { k: 'Child crash rating', v: (c) => c.safety.child, best: 'max', fmt: (v, c) => `${v}★${older(c)}` },
  { k: 'Airbags (standard)', v: (c) => c.safety.airbagsStd, best: 'max', win: 'has more airbags as standard' },
  { k: 'ADAS', v: (c) => (c.safety.adas === 'none' ? 'No' : `Level ${c.safety.adas.slice(1)}`) },
  { k: 'Max power', v: maxPs, best: 'max', fmt: (v) => `${v} PS`, win: 'is more powerful' },
  { k: 'Boot', v: (c) => c.dims.boot, best: 'max', fmt: (v) => `${v} L`, win: 'has the bigger boot' },
  { k: 'Ground clearance', v: (c) => c.dims.groundClearance, best: 'max', fmt: (v) => `${v} mm`, win: 'sits higher for bad roads' },
  { k: 'Wheelbase', v: (c) => c.dims.wheelbase, best: 'max', fmt: (v) => `${v} mm`, win: 'has the longer wheelbase (more cabin room)' },
  { k: 'Length', v: (c) => c.dims.length, fmt: (v) => `${v} mm` },
  { k: 'Seats', v: (c) => c.seats.join('/') },
  { k: 'Resale strength', v: (c) => c.resale, best: 'max', fmt: (v) => '●'.repeat(v), win: 'holds its value better' },
  { k: 'Service network', v: (c) => c.network, best: 'max', fmt: (v) => '●'.repeat(v), win: 'has the wider service network' },
]

export default function ComparePair() {
  const { pair = '' } = useParams()
  const p = pairBySlug.get(pair)
  const A = p ? carById.get(p.a) : undefined, B = p ? carById.get(p.b) : undefined
  // the same two cars in the other order ("nexon-vs-brezza") go to the one address we keep
  const flipped = !p && pair.includes('-vs-') ? pairBySlug.get(pair.split('-vs-').reverse().join('-vs-')) : undefined
  useNoindex(!A || !B)
  if (flipped) return <Navigate to={`/compare/${flipped.slug}`} replace />
  if (!p || !A || !B) return <Missing what="Comparison" />
  return <PairView key={p.slug} p={p} A={A} B={B} />
}

function PairView({ p, A, B }: { p: Pair; A: Car; B: Car }) {
  const scores = useMemo(() => neutralScores([A, B]), [A, B])

  const wins = useMemo(() => {
    const w = new Map<string, string[]>()
    for (const r of ROWS) {
      if (!r.best || !r.win) continue
      const x = r.v(A), y = r.v(B)
      if (typeof x !== 'number' || typeof y !== 'number' || x === y) continue
      const winner = (r.best === 'max' ? x > y : x < y) ? A : B
      w.set(winner.id, [...(w.get(winner.id) ?? []), r.win])
    }
    return w
  }, [A, B])

  const nA = `${A.brand} ${A.model}`, nB = `${B.brand} ${B.model}`
  const sA = scores.get(A.id), sB = scores.get(B.id)
  const lead = sA && sB ? (sA.score >= sB.score ? [A, sA, sB] as const : [B, sB, sA] as const) : null
  const winsText = (c: Car) => (wins.get(c.id) ?? []).join(', ')
  const verdict = lead
    ? `For a typical buyer SahiScore puts the ${lead[0].brand} ${lead[0].model} ahead, ${lead[1].score.toFixed(0)} to ${lead[2].score.toFixed(0)}${Math.abs(lead[1].score - lead[2].score) < 3 ? ', which is close enough that your own needs should decide' : ''}.`
    : ''
  const faqs: Faq[] = [
    { q: `Which is better, ${nA} or ${nB}?`, a: `${verdict} The ${nA} ${winsText(A) || 'matches its rival on most numbers'}; the ${nB} ${winsText(B) || 'matches its rival on most numbers'}.` },
    { q: `Which is cheaper, ${nA} or ${nB}?`, a: `The ${nA} starts at ${lakh(A.price.min)} and the ${nB} at ${lakh(B.price.min)} (ex-showroom). On-road in Mumbai that is about ${lakh(onRoadFrom(A) ?? A.price.min)} and ${lakh(onRoadFrom(B) ?? B.price.min)}.` },
    { q: `Which is safer, ${nA} or ${nB}?`, a: `The ${nA} is ${safetyText(A)}, with ${A.safety.airbagsStd ?? '–'} airbags as standard. The ${nB} is ${safetyText(B)}, with ${B.safety.airbagsStd ?? '–'} airbags as standard.` },
  ]

  useEffect(() => {
    setSeo({
      title: `${nA} vs ${nB}: price, on-road, safety and which to buy · SahiCar`,
      description: `${nA} vs ${nB} compared: ${lakh(A.price.min)} vs ${lakh(B.price.min)} starting price, on-road cost, crash rating, boot, power and resale, with an honest verdict on which to buy.`,
      path: `/compare/${p.slug}`,
      image: A.image?.src ?? B.image?.src,
      ld: [
        { '@type': 'ItemList', name: `${nA} vs ${nB}`, itemListElement: [A, B].map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/car/${c.id}`, name: `${c.brand} ${c.model}` })) },
        crumbs([['Home', '/'], ['Guides', '/guides'], [`${nA} vs ${nB}`, `/compare/${p.slug}`]]),
        faqLd(faqs),
      ],
    })
  }, [p])

  const more = [...pairsFor(A.id), ...pairsFor(B.id)].filter((q) => q.slug !== p.slug)
  const label = (slug: string) => { const q = pairBySlug.get(slug)!; const x = carById.get(q.a)!, y = carById.get(q.b)!; return `${x.model} vs ${y.model}` }
  return (
    <div className="page guide compare">
      <div className="wrap">
        <div className="crumbs small dim"><Link to="/guides">Guides</Link> / <span className="muted">Comparison</span></div>
        <div className="eyebrow">Comparison · {dataMonth}</div>
        <h1>{nA} vs {nB}</h1>
        <p className="g-lede">{BODY_LABEL[A.body]} rivals: the {nA} from {lakh(A.price.min)} and the {nB} from {lakh(B.price.min)} (ex-showroom). {verdict}</p>

        <div className="cmp card" style={{ ['--n' as string]: 2 }}>
          <div className="cmp-row cmp-head">
            <span />
            {[A, B].map((c) => (
              <div key={c.id} className="cmp-car">
                <CarImage official={c.official} small image={c.image} wiki={c.wiki} body={c.body} alt={`${c.brand} ${c.model}`} />
                <Link to={`/car/${c.id}`}><span className="dim small">{c.brand}</span><b>{c.model}</b></Link>
              </div>
            ))}
          </div>
          {sA && sB && (
            <div className="cmp-row"><span className="dim small">SahiScore (typical buyer)</span>
              {[sA, sB].map((s, i) => <span key={i} className={s.score >= Math.max(sA.score, sB.score) ? 'best' : ''}>{s.score.toFixed(0)}</span>)}
            </div>
          )}
          {ROWS.map((r) => {
            const vals = [r.v(A), r.v(B)]
            const nums = vals.filter((v): v is number => typeof v === 'number')
            const best = r.best && nums.length > 1 && nums[0] !== nums[1] ? (r.best === 'max' ? Math.max(...nums) : Math.min(...nums)) : null
            return (
              <div key={r.k} className="cmp-row">
                <span className="dim small">{r.k}</span>
                {vals.map((v, i) => <span key={i} className={v === best ? 'best' : ''}>{v == null || v === '' ? '—' : typeof v === 'number' && r.fmt ? r.fmt(v, [A, B][i]) : String(v)}</span>)}
              </div>
            )
          })}
        </div>
        <p className="small dim">*On-road estimate for the cheapest version in Mumbai. {PROFILE_NOTE}</p>

        <section className="g-verdict">
          <h2>Which one should you buy?</h2>
          <div className="g-two">
            {[A, B].map((c) => (
              <div key={c.id} className="card">
                <h3>Pick the {c.model} if…</h3>
                <ul className="g-ul">
                  {(wins.get(c.id) ?? []).map((w) => <li key={w}>you want the car that {w}</li>)}
                  {c.highlights.slice(0, 2).map((h) => <li key={h}>{h}</li>)}
                </ul>
                {c.weaknesses[0] && <p className="small amber-t">Watch out: {c.weaknesses[0]}</p>}
                <Link to={`/car/${c.id}`} className="link-arrow">{c.brand} {c.model} price and verdict</Link>
              </div>
            ))}
          </div>
          <div className="g-cta card"><b>Still torn?</b> <span className="muted">SahiFit ranks both for your budget, roads and family.</span> <Link to="/sahifit" className="btn btn-primary btn-sm">Take the free quiz</Link></div>
        </section>

        <FaqList items={faqs} />
        <LinkChips title="More comparisons" links={[...new Set(more.map((q) => q.slug))].slice(0, 12).map((s) => [label(s), `/compare/${s}`])} />
        <LinkChips title="Price lists" links={[...new Set([A.brand, B.brand])].map((b) => [`${b} cars`, `/brand/${brandSlug(b)}`])} />
      </div>
    </div>
  )
}

