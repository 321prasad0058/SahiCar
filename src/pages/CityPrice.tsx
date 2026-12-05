// /car/:id/on-road-price-in-:city — every version of a car with its on-road price in one city: road tax, registration,
// insurance, TCS and FASTag, the best-value version, the EMI, and the same car in other cities.
import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CarImage } from '../components/CarImage'
import { FaqList, LinkChips, Missing, faqLd, useNoindex, type Faq } from '../components/GuideBits'
import { carById, onroad } from '../data'
import { FUEL_LABEL, type Car, type Variant } from '../data/types'
import { emi, onRoad, onRoadNote, stateOf } from '../engine/costs'
import { brandSlug, cityBySlug, dataMonth, fitDesc, fitTitle, guides, otherIn, pairsFor, type City } from '../lib/guides'
import { inr, lakh } from '../lib/format'
import { SITE, crumbs, setSeo } from '../lib/seo'

export default function CityPrice() {
  const { id = '', sub = '' } = useParams()
  const car = carById.get(id)
  const city = sub.startsWith('on-road-price-in-') ? cityBySlug.get(sub.slice('on-road-price-in-'.length)) : undefined
  const ok = !!car && !!city && guides.cityCars.includes(id)
  useNoindex(!ok)
  if (!ok) return <Missing what="Page" />
  return <View key={`${id}-${city.slug}`} car={car} city={city} />
}

function View({ car, city }: { car: Car; city: City }) {
  const name = `${car.brand} ${car.model}`
  const st = stateOf(onroad, city.state)
  const rows = useMemo(() => [...car.variants].sort((a, b) => a.price - b.price).map((v: Variant) => {
    const pt = car.powertrains.find((p) => p.fuel === v.fuel) ?? car.powertrains[0]
    return { v, o: onRoad(onroad, city.state, car.body, v.fuel, v.price, pt?.cc ?? null, car.dims.length) }
  }), [car, city])
  const lo = rows[0], hi = rows[rows.length - 1]
  const vv = car.valueVariant ? rows.find((r) => r.v.name === car.valueVariant!.name) : undefined
  const loanEmi = (total: number) => emi(total * 0.8, 9.25, 5)
  const others = guides.cities.filter((c) => c.slug !== city.slug).map((c) => {
    const pt = car.powertrains.find((p) => p.fuel === lo.v.fuel) ?? car.powertrains[0]
    return { c, total: onRoad(onroad, c.state, car.body, lo.v.fuel, lo.v.price, pt?.cc ?? null, car.dims.length).total }
  }).sort((a, b) => a.total - b.total)
  const evNote = car.powertrains.every((p) => p.fuel === 'ev') && st.evNote
  // state levies outside road tax (green cess, infrastructure cess) get their own column when any version pays one
  const extraLabel = [...new Set(rows.flatMap((r) => r.o.extras.map((e) => e.label)))].join(' + ')
  const note = rows.map((r) => onRoadNote(onroad, city.state, r.o)).find(Boolean)
  const faqs: Faq[] = [
    { q: `What is the on-road price of the ${name} in ${city.name}?`, a: `From about ${lakh(lo.o.total)} for the ${lo.v.name} to ${lakh(hi.o.total)} for the ${hi.v.name}, including road tax (${lo.o.roadTaxPct}%), registration, first-year insurance and FASTag${lo.o.tcs ? ', plus 1% TCS you can claim back in your income tax return' : ''}.` },
    ...(vv ? [{ q: `Which ${name} variant is the best value in ${city.name}?`, a: `The ${vv.v.name}: ${lakh(vv.v.price)} ex-showroom, about ${lakh(vv.o.total)} on-road in ${city.name}. ${car.valueVariant!.reason}` }] : []),
    { q: `What is the EMI for the ${name} in ${city.name}?`, a: `With 20% down and a 5-year loan at 9.25%, about ${inr(loanEmi(lo.o.total))} a month for the ${lo.v.name} and ${inr(loanEmi(hi.o.total))} for the ${hi.v.name}.` },
    { q: `Where is the ${name} cheapest on-road?`, a: `Of the cities we track, ${others[0].c.name} is cheapest at about ${lakh(others[0].total)} for the ${lo.v.name}, and ${others[others.length - 1].c.name} the dearest at ${lakh(others[others.length - 1].total)}. Road tax is the main difference.` },
  ]

  useEffect(() => {
    setSeo({
      title: fitTitle(`${name} on-road price in ${city.name} (${dataMonth})`),
      description: fitDesc(`${name} on-road price in ${city.name}: ${lakh(lo.o.total)} to ${lakh(hi.o.total)} for all ${rows.length} versions, with road tax, registration, insurance, EMI and the best-value variant.`),
      path: `/car/${car.id}/on-road-price-in-${city.slug}`,
      image: car.image?.src,
      ld: [
        { '@type': 'Car', name, brand: { '@type': 'Brand', name: car.brand }, model: car.model, url: `${SITE}/car/${car.id}`, offers: { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: Math.round(lo.o.total), highPrice: Math.round(hi.o.total), offerCount: rows.length, areaServed: { '@type': 'City', name: city.name } } },
        crumbs([['Home', '/'], [`${car.brand} cars`, `/brand/${brandSlug(car.brand)}`], [name, `/car/${car.id}`], [`On-road price in ${city.name}`, `/car/${car.id}/on-road-price-in-${city.slug}`]]),
        faqLd(faqs),
      ],
    })
  }, [car, city])

  return (
    <div className="page guide">
      <div className="wrap">
        <div className="crumbs small dim"><Link to={`/brand/${brandSlug(car.brand)}`}>{car.brand}</Link> / <Link to={`/car/${car.id}`}>{car.model}</Link> / <span className="muted">{city.name}</span></div>
        <div className="eyebrow">On-road price · {dataMonth}</div>
        <h1>{name} on-road price in {city.name}</h1>
        <div className="g-city-head">
          <div className="g-city-img"><CarImage official={car.official} image={car.image} wiki={car.wiki} body={car.body} alt={name} eager /></div>
          <p className="g-lede">
            The {name} costs <b>{lakh(lo.o.total)}</b> to <b>{lakh(hi.o.total)}</b> on-road in {city.name}, across {rows.length} versions.
            That includes {st.name} road tax of {lo.o.roadTaxPct}%{lo.o.preGst ? ' of the price before GST' : ''} for the cheapest version, registration, first-year insurance{extraLabel ? `, ${extraLabel.toLowerCase()}` : ''} and FASTag.
            {vv ? ` Our pick is the ${vv.v.name} at about ${lakh(vv.o.total)} on-road.` : ''}
            {evNote ? ` ${evNote}` : ''}
          </p>
        </div>

        {note && <p className="small dim">{note}</p>}
        <div className={`g-table card g-city${extraLabel ? ' g-extra' : ''}`} role="table">
          <div className="g-tr g-th" role="row"><span>Version</span><span>Ex-showroom</span><span>Road tax</span>{extraLabel && <span>{extraLabel}</span>}<span>Registration</span><span>Insurance</span><span>On-road</span></div>
          {rows.map(({ v, o }) => (
            <div key={v.name + v.fuel + v.transmission} className={`g-tr${vv && vv.v === v ? ' g-pick' : ''}`} role="row">
              <span><b>{v.name}</b><span className="dim small"> · {FUEL_LABEL[v.fuel]} · {v.transmission}</span>{vv && vv.v === v && <span className="chip amber small"> Best value</span>}</span>
              <span>{lakh(v.price)}</span>
              <span>{inr(o.roadTax)}</span>
              {extraLabel && <span>{inr(o.extras.reduce((s, e) => s + e.amount, 0))}</span>}
              <span>{inr(o.registration)}</span>
              <span>{inr(o.insurance)}</span>
              <span><b>{lakh(o.total)}</b></span>
            </div>
          ))}
        </div>
        <p className="small dim">SahiCar estimate for a private registration in {city.name}, {dataMonth}. FASTag {inr(lo.o.fastag)}{lo.o.tcs ? '; 1% TCS above ₹10 lakh is included and can be claimed back in your ITR' : ''}. Dealer charges (handling, accessories, extended warranty) are extra and negotiable. Confirm with the dealer before you pay.</p>

        <div className="g-cta card"><b>Is the {car.model} the right car for you?</b> <span className="muted">See its 5-year cost, safety and our verdict.</span> <Link to={`/car/${car.id}`} className="btn btn-primary btn-sm">{car.model} review and verdict</Link></div>

        <FaqList items={faqs} title={`${name} in ${city.name}: questions buyers ask`} />
        <LinkChips title={`${car.model} on-road price in other cities`} links={others.map(({ c, total }) => [`${c.name} · from ${lakh(total)}`, `/car/${car.id}/on-road-price-in-${c.slug}`])} />
        <LinkChips title={`Compare the ${car.model}`} links={pairsFor(car.id).slice(0, 8).map((p) => { const o = carById.get(otherIn(p, car.id)); return [`${car.model} vs ${o?.model ?? ''}`, `/compare/${p.slug}`] })} />
      </div>
    </div>
  )
}
