// /news — launch stories; /news/:slug — one story (NewsArticle structured data, the car's page and rivals linked).
import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { LinkChips, Missing, useNoindex } from '../components/GuideBits'
import { carById } from '../data'
import { fitDesc, fitTitle, guides, news, newsBySlug, type Article } from '../lib/guides'
import { ORG, SITE, crumbs, setSeo } from '../lib/seo'

const day = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

export function NewsList() {
  useEffect(() => {
    setSeo({
      title: 'New car launches and news in India · SahiCar',
      description: 'New car launches in India explained honestly: price, on-road cost, real range or mileage, the variant worth buying and whether to buy now or wait.',
      path: '/news',
      ld: [crumbs([['Home', '/'], ['News', '/news']])],
    })
  }, [])
  return (
    <div className="page guide">
      <div className="wrap">
        <div className="eyebrow">News</div>
        <h1>New car launches, explained honestly</h1>
        <div className="g-news">
          {news.map((n) => (
            <Link key={n.slug} to={`/news/${n.slug}`} className="card g-news-item">
              {n.image && <img src={n.image} alt="" loading="lazy" />}
              <div><div className="small dim">{day(n.date)}</div><h2>{n.title}</h2><p className="small muted">{n.description}</p></div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function NewsPage() {
  const { slug = '' } = useParams()
  const n = newsBySlug.get(slug)
  useNoindex(!n)
  if (!n) return <Missing what="Story" />
  return <Story key={n.slug} n={n} />
}

function Story({ n: story }: { n: Article }) {
  const car = story.car ? carById.get(story.car) : undefined
  // a drafted story without its own picture uses the car's
  const n = { ...story, image: story.image ?? car?.image?.src ?? undefined }
  useEffect(() => {
    setSeo({
      title: fitTitle(n.seoTitle ?? n.title),
      description: fitDesc(n.description),
      path: `/news/${n.slug}`,
      image: n.image,
      ld: [
        {
          '@type': 'NewsArticle', headline: n.title, description: n.description, datePublished: n.date, dateModified: n.updated ?? n.date,
          ...(n.image ? { image: [SITE + n.image] } : {}), author: { '@id': ORG['@id'] }, publisher: { '@id': ORG['@id'] }, mainEntityOfPage: `${SITE}/news/${n.slug}`,
          ...(car ? { about: { '@type': 'Car', name: `${car.brand} ${car.model}`, url: `${SITE}/car/${car.id}` } } : {}),
        },
        crumbs([['Home', '/'], ['News', '/news'], [n.title, `/news/${n.slug}`]]),
      ],
    })
  }, [story])
  const pairs = car ? guides.pairs.filter((p) => (p.a === car.id || p.b === car.id)) : []
  return (
    <div className="page guide article">
      <div className="wrap g-article">
        <div className="crumbs small dim"><Link to="/news">News</Link></div>
        <h1>{n.title}</h1>
        <div className="small dim">By SahiCar · {day(n.date)}{n.updated && n.updated !== n.date ? ` · updated ${day(n.updated)}` : ''}</div>
        {n.youtube ? <div className="g-video"><iframe src={`https://www.youtube-nocookie.com/embed/${n.youtube}`} title={n.title} loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowFullScreen /></div> : n.image && <img className="g-hero" src={n.image} alt={car ? `${car.brand} ${car.model}` : ''} fetchPriority="high" decoding="async" width={1280} height={800} />}
        {n.body.map((b, i) => ('h2' in b ? <h2 key={i}>{b.h2}</h2> : 'ul' in b ? <ul key={i} className="g-ul">{b.ul.map((x) => <li key={x}>{x}</li>)}</ul> : <p key={i}>{b.p}</p>))}
        {car && (
          <div className="g-cta card"><b>{car.brand} {car.model}: on-road price for your city</b> <span className="muted">Variants, 5-year cost and our verdict.</span> <Link to={`/car/${car.id}`} className="btn btn-primary btn-sm">See the {car.model}</Link></div>
        )}
        <LinkChips title="Compare it with rivals" links={pairs.map((p) => { const x = carById.get(p.a)!, y = carById.get(p.b)!; return [`${x.model} vs ${y.model}`, `/compare/${p.slug}`] })} />
      </div>
    </div>
  )
}
