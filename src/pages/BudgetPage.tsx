// /best-<kind>-under-<n>-lakh — the ten best cars whose trim fits under the cap, ranked by SahiScore for a typical buyer.
import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CarImage } from '../components/CarImage'
import { FaqList, LinkChips, Missing, faqLd, useNoindex, type Faq } from '../components/GuideBits'
import { onroad } from '../data'
import { FUEL_LABEL } from '../data/types'
import { onRoad } from '../engine/costs'
import { budgetBySlug, budgetTitle, dataMonth, fitDesc, fitTitle, guides, PROFILE_NOTE, rankBudget, type BudgetGuide } from '../lib/guides'
import { lakh } from '../lib/format'
import { SITE, crumbs, setSeo } from '../lib/seo'

export default function BudgetPage() {
  const { guide = '' } = useParams()
  const g = budgetBySlug.get(guide)
  useNoindex(!g)
  if (!g) return <Missing what="Page" />
  return <Budget key={g.slug} g={g} />
}

function Budget({ g }: { g: BudgetGuide }) {
  const ranked = useMemo(() => rankBudget(g), [g])
  const title = budgetTitle(g)
  const top = ranked.slice(0, 3)
  const faqs: Faq[] = ranked.length ? [
    { q: `Which is the best ${g.label.replace(/s$/, '')} under ₹${g.cap} lakh?`, a: `For a typical buyer, SahiScore ranks the ${top[0].car.brand} ${top[0].car.model} first (${top[0].variant ?? 'suggested trim'}, ${lakh(top[0].price)} ex-showroom)${top[1] ? `, followed by the ${top[1].car.brand} ${top[1].car.model}` : ''}${top[2] ? ` and the ${top[2].car.brand} ${top[2].car.model}` : ''}.` },
    { q: `How is this list ranked?`, a: `${PROFILE_NOTE} SahiScore weighs 5-year cost of ownership, crash safety, space, features and resale. Only trims priced at or under ₹${g.cap} lakh ex-showroom count. Your own answers in the SahiFit quiz can change the order.` },
    { q: `What will a ₹${g.cap} lakh car cost on-road?`, a: `Road tax, registration and insurance usually add 12–20% to the ex-showroom price for petrol and diesel cars, and much less for EVs in states that waive EV road tax. The on-road figures here are SahiCar estimates for Mumbai.` },
  ] : []

  useEffect(() => {
    setSeo({
      title: fitTitle(title),
      description: fitDesc(`The ${Math.min(10, ranked.length)} best ${g.label} under ₹${g.cap} lakh, ranked on 5-year cost, safety, space and features, with the best variant and on-road price for each.`),
      path: `/${g.slug}`,
      image: ranked[0]?.car.image?.src,
      ld: [
        { '@type': 'ItemList', name: title, itemListOrder: 'https://schema.org/ItemListOrderDescending', itemListElement: ranked.map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/car/${s.car.id}`, name: `${s.car.brand} ${s.car.model}` })) },
        crumbs([['Home', '/'], ['Guides', '/guides'], [title, `/${g.slug}`]]),
        faqLd(faqs),
      ],
    })
  }, [g, ranked])

  const same = guides.budgets.filter((b) => b.kind === g.kind && b.slug !== g.slug)
  const banded = ranked.length > 0 && ranked.every((s) => s.price >= g.cap * 1e5 * 0.6)
  const cheaper = same.filter((b) => b.cap < g.cap).sort((a, b) => b.cap - a.cap)[0]
  const other = guides.budgets.filter((b) => b.kind !== g.kind && b.cap === g.cap)
  return (
    <div className="page guide">
      <div className="wrap">
        <div className="crumbs small dim"><Link to="/guides">Guides</Link> / <span className="muted">Under ₹{g.cap} lakh</span></div>
        <div className="eyebrow">Buying guide · {dataMonth}</div>
        <h1>Best {g.label} under ₹{g.cap} lakh</h1>
        <p className="g-lede">The {ranked.length} best {g.label} you can buy for ₹{g.cap} lakh or less (ex-showroom){banded ? <>, each with the best version priced between <b>₹{(g.cap * 0.6).toFixed(g.cap * 0.6 % 1 ? 1 : 0)} lakh and ₹{g.cap} lakh</b>, so you see what this budget really gets you</> : ', each with the best version inside that budget'}. No sponsored spots. {PROFILE_NOTE}{cheaper && <> Spending less? See the <Link to={`/${cheaper.slug}`}>best {g.label} under ₹{cheaper.cap} lakh</Link>.</>}</p>

        <ol className="g-rank">
          {ranked.map((s, i) => {
            const or = onRoad(onroad, 'MH', s.car.body, s.pt.fuel, s.price, s.pt.cc, s.car.dims.length).total
            return (
              <li key={s.car.id} className="card">
                <span className="g-n">{i + 1}</span>
                <Link to={`/car/${s.car.id}`} className="g-img"><CarImage official={s.car.official} small image={s.car.image} wiki={s.car.wiki} body={s.car.body} alt={`${s.car.brand} ${s.car.model}`} /></Link>
                <div className="g-body">
                  <h2><Link to={`/car/${s.car.id}`}>{s.car.brand} {s.car.model}</Link></h2>
                  <div className="small muted">Best within budget: <b>{s.variant ?? 'suggested trim'}</b> · {FUEL_LABEL[s.pt.fuel]} · {s.gear} · {lakh(s.price)} ex-showroom · about {lakh(or)} on-road (Mumbai)</div>
                  {s.reasons.slice(0, 2).map((r) => <div key={r} className="small">✓ {r}</div>)}
                  {s.caveats[0] && <div className="small amber-t">! {s.caveats[0]}</div>}
                </div>
                <div className="g-score"><b>{s.score.toFixed(0)}</b><span>SahiScore</span></div>
              </li>
            )
          })}
        </ol>
        <p className="small dim">Prices are ex-showroom, checked {dataMonth}; on-road is a SahiCar estimate. Confirm with the dealer before you pay.</p>
        <div className="g-cta card"><b>Your budget, your roads, your family?</b> <span className="muted">Get a ranking made for you in 2 minutes.</span> <Link to="/sahifit" className="btn btn-primary btn-sm">Take the free SahiFit quiz</Link></div>

        <FaqList items={faqs} />
        <LinkChips title={`Best ${g.label} at other budgets`} links={same.map((b) => [`Under ₹${b.cap} lakh`, `/${b.slug}`])} />
        <LinkChips title={`More under ₹${g.cap} lakh`} links={other.map((b) => [`Best ${b.label}`, `/${b.slug}`])} />
      </div>
    </div>
  )
}
