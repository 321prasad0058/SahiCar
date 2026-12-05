// /brand/:slug — "<Brand> cars price list in India": every model with price, body, safety and best-value variant.
import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CarCard } from '../components/CarCard'
import { FaqList, LinkChips, Missing, faqLd, useNoindex, type Faq } from '../components/GuideBits'
import { cars, upcoming } from '../data'
import { BODY_LABEL, FUEL_LABEL } from '../data/types'
import { brandBySlug, dataMonth, fitDesc, guides, neutralScores, onRoadFrom, PROFILE_NOTE } from '../lib/guides'
import { lakh, priceRange } from '../lib/format'
import { SITE, crumbs, setSeo } from '../lib/seo'

export default function BrandPage() {
  const { slug = '' } = useParams()
  const brand = brandBySlug.get(slug)
  useNoindex(!brand)
  const list = useMemo(() => (brand ? cars.filter((c) => c.brand === brand.name).sort((a, b) => a.price.min - b.price.min) : []), [brand])
  const scores = useMemo(() => (list.length ? neutralScores(list) : new Map()), [list])
  const soon = useMemo(() => (brand ? upcoming.filter((u) => u.brand === brand.name) : []), [brand])
  const pick = [...scores.values()].sort((a, b) => b.score - a.score)[0]
  const safest = [...list].filter((c) => c.safety.adult).sort((a, b) => (b.safety.adult ?? 0) - (a.safety.adult ?? 0) || (b.safety.child ?? 0) - (a.safety.child ?? 0))[0]
  const cheap = list[0], dear = [...list].sort((a, b) => b.price.max - a.price.max)[0]

  const faqs: Faq[] = brand && list.length ? [
    { q: `What is the cheapest ${brand.name} car in India?`, a: `The ${cheap.brand} ${cheap.model}, from ${lakh(cheap.price.min)} ex-showroom${onRoadFrom(cheap) ? ` (about ${lakh(onRoadFrom(cheap)!)} on-road in Mumbai)` : ''}.` },
    { q: `How many ${brand.name} cars are on sale in India?`, a: `${list.length} models, priced from ${lakh(cheap.price.min)} to ${lakh(dear.price.max)} ex-showroom: ${list.map((c) => c.model).join(', ')}.` },
    ...(safest ? [{ q: `Which is the safest ${brand.name} car?`, a: `The ${safest.model}, with a ${safest.safety.adult}-star adult${safest.safety.child ? ` and ${safest.safety.child}-star child` : ''} crash rating (${safest.safety.agency === 'BNCAP' ? 'Bharat NCAP' : safest.safety.agency === 'GNCAP' ? 'Global NCAP' : safest.safety.agency}).` }] : []),
    ...(pick ? [{ q: `Which ${brand.name} car should I buy?`, a: `For a typical buyer (Mumbai, 35 km a day, family of four) SahiScore ranks the ${pick.car.model} highest at ${pick.score.toFixed(0)}/100, best as the ${pick.variant ?? 'suggested trim'}. Take the free SahiFit quiz for a ranking based on your own budget and needs.` }] : []),
  ] : []

  useEffect(() => {
    if (!brand || !list.length) return
    const title = `${brand.name} cars price list in India (${dataMonth}) · SahiCar`
    setSeo({
      title,
      description: fitDesc(`${brand.name} car prices in India: ${list.length} models from ${lakh(cheap.price.min)} to ${lakh(dear.price.max)} ex-showroom, with on-road price, best-value variant, safety and which to buy.`),
      path: `/brand/${brand.slug}`,
      image: list.find((c) => c.image?.src)?.image?.src,
      ld: [
        { '@type': 'ItemList', name: `${brand.name} cars in India`, itemListElement: list.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/car/${c.id}`, name: `${c.brand} ${c.model}` })) },
        crumbs([['Home', '/'], ['Guides', '/guides'], [`${brand.name} cars`, `/brand/${brand.slug}`]]),
        faqLd(faqs),
      ],
    })
  }, [brand, list])

  if (!brand || !list.length) return <Missing what="Brand" />
  return (
    <div className="page guide">
      <div className="wrap">
        <div className="crumbs small dim"><Link to="/guides">Guides</Link> / <span className="muted">{brand.name}</span></div>
        <div className="eyebrow">Price list · {dataMonth}</div>
        <h1>{brand.name} cars price list in India</h1>
        <p className="g-lede">
          {brand.name} sells {list.length} {list.length === 1 ? 'model' : 'models'} in India, from {lakh(cheap.price.min)} ({cheap.model}) to {lakh(dear.price.max)} ({dear.model}) ex-showroom.
          {safest ? ` The safest is the ${safest.model} (${safest.safety.adult}★ adult).` : ''}
          {pick ? ` For a typical buyer, SahiScore ranks the ${pick.car.model} highest.` : ''}
        </p>

        <div className="g-table card" role="table">
          <div className="g-tr g-th" role="row"><span>Model</span><span>Price (ex-showroom)</span><span>On-road from*</span><span>Type</span><span>Safety</span><span>Best value</span></div>
          {list.map((c) => (
            <div key={c.id} className="g-tr" role="row">
              <span><Link to={`/car/${c.id}`}><b>{c.model}</b></Link><span className="dim small"> · {[...new Set(c.powertrains.map((p) => FUEL_LABEL[p.fuel]))].join(', ')}</span></span>
              <span>{priceRange(c.price)}</span>
              <span>{onRoadFrom(c) ? lakh(onRoadFrom(c)!) : '—'}</span>
              <span>{BODY_LABEL[c.body]}</span>
              <span>{c.safety.adult ? `${c.safety.adult}★ adult` : c.safety.airbagsStd ? `${c.safety.airbagsStd} airbags` : '—'}</span>
              <span>{c.valueVariant ? `${c.valueVariant.name} · ${lakh(c.valueVariant.price)}` : '—'}</span>
            </div>
          ))}
        </div>
        <p className="small dim">*On-road estimate for the cheapest version in Mumbai (road tax, registration, insurance). {PROFILE_NOTE}</p>

        <div className="card-grid">{list.map((c) => <CarCard key={c.id} car={c} />)}</div>

        {soon.length > 0 && (
          <section className="g-links">
            <h2>Upcoming {brand.name} cars</h2>
            <ul className="g-ul">{soon.map((u) => <li key={u.id}><b>{u.model}</b> · expected {u.expected}{u.price ? ` · ${priceRange(u.price)} (estimate)` : ''}</li>)}</ul>
            <Link to="/upcoming" className="link-arrow">All upcoming cars</Link>
          </section>
        )}

        <FaqList items={faqs} />
        <LinkChips title="Other brands" links={guides.brands.filter((b) => b.slug !== brand.slug).map((b) => [`${b.name} (${b.count})`, `/brand/${b.slug}`])} />
      </div>
    </div>
  )
}
