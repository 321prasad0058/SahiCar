// /guides — every brand price list, budget guide, comparison and news story in one place (also how crawlers find them).
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { LaunchStrip } from '../components/LaunchStrip'
import { carById } from '../data'
import { dataMonth, guides, news } from '../lib/guides'
import { crumbs, setSeo } from '../lib/seo'

const KIND_TITLE: Record<string, string> = { all: 'Best cars', suv: 'Best SUVs', hatchback: 'Best hatchbacks', sedan: 'Best sedans', seven: 'Best 7-seaters', ev: 'Best electric cars', automatic: 'Best automatic cars' }

export default function GuidesHub() {
  useEffect(() => {
    setSeo({
      title: 'Car buying guides India: price lists, best cars by budget, comparisons · SahiCar',
      description: `Honest car buying guides for India (${dataMonth}): every brand's price list, the best cars, SUVs, 7-seaters, EVs and automatics under each budget, and head-to-head comparisons.`,
      path: '/guides',
      ld: [crumbs([['Home', '/'], ['Guides', '/guides']])],
    })
  }, [])
  const kinds = [...new Set(guides.budgets.map((b) => b.kind))]
  return (
    <div className="page guide">
      <div className="wrap">
        <div className="eyebrow">Guides · {dataMonth}</div>
        <h1>Car buying guides</h1>
        <p className="g-lede">Price lists, the best cars for every budget and head-to-head comparisons. Ranked by SahiScore, with no sponsored spots.</p>
      </div>
      <LaunchStrip />
      <div className="wrap">

        <section className="g-links"><h2>Best cars by budget</h2>
          {kinds.map((k) => (
            <div key={k} className="g-row"><b>{KIND_TITLE[k]}</b>
              <div className="g-chips">{guides.budgets.filter((b) => b.kind === k).map((b) => <Link key={b.slug} to={`/${b.slug}`} className="chip">Under ₹{b.cap} lakh</Link>)}</div>
            </div>
          ))}
        </section>

        <section className="g-links"><h2>Price lists by brand</h2>
          <div className="g-chips">{guides.brands.map((b) => <Link key={b.slug} to={`/brand/${b.slug}`} className="chip">{b.name} cars ({b.count})</Link>)}</div>
        </section>

        {news.length > 0 && (
          <section className="g-links"><h2>Latest launches</h2>
            <ul className="g-ul">{news.map((n) => <li key={n.slug}><Link to={`/news/${n.slug}`}>{n.title}</Link></li>)}</ul>
          </section>
        )}

        <section className="g-links"><h2>Comparisons</h2>
          <div className="g-chips">{guides.pairs.map((p) => { const a = carById.get(p.a), b = carById.get(p.b); return a && b ? <Link key={p.slug} to={`/compare/${p.slug}`} className="chip">{a.brand} {a.model} vs {b.brand} {b.model}</Link> : null })}</div>
        </section>
      </div>
    </div>
  )
}
