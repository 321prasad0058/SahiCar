// Small pieces shared by the search-landing pages (brand lists, budget guides, comparisons, news, car FAQs).
import { useEffect } from 'react'
import { Link } from 'react-router-dom'

export interface Faq { q: string; a: string }

/** visible questions and answers; the page adds the same list as FAQPage structured data (faqLd) */
export function FaqList({ items, title = 'Questions buyers ask' }: { items: Faq[]; title?: string }) {
  if (!items.length) return null
  return (
    <section className="g-faq">
      <h2>{title}</h2>
      {items.map((f) => (
        <details key={f.q} className="card">
          <summary><h3>{f.q}</h3></summary>
          <p>{f.a}</p>
        </details>
      ))}
    </section>
  )
}

export const faqLd = (items: Faq[]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
})

/** a list of internal links in tidy chips */
export function LinkChips({ title, links }: { title: string; links: [string, string][] }) {
  if (!links.length) return null
  return (
    <section className="g-links">
      <h2>{title}</h2>
      <div className="g-chips">{links.map(([label, to]) => <Link key={to} to={to} className="chip">{label}</Link>)}</div>
    </section>
  )
}

/** unknown landing address: keep it out of search results */
export function useNoindex(missing: boolean) {
  useEffect(() => {
    let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (missing) {
      if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.appendChild(robots) }
      robots.content = 'noindex'
    } else robots?.remove()
  }, [missing])
}

export function Missing({ what }: { what: string }) {
  return (
    <div className="page"><div className="wrap">
      <h1>{what} not found</h1>
      <p className="muted">That page doesn’t exist. <Link to="/guides" className="link-arrow">See all guides</Link></p>
    </div></div>
  )
}
