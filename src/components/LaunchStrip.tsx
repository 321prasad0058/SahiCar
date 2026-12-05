// "Just launched": the newest launch story, for 7 days after its launch date, on the home page and the guides hub.
// Search engines find a new launch fastest from the pages they visit most; visitors see it too.
import { Link } from 'react-router-dom'
import newsJson from '../data/news.json'

type Story = { slug: string; title: string; date: string; car?: string }
const WEEK = 7 * 864e5

export function LaunchStrip() {
  const now = Date.now()
  const s = (newsJson as Story[]).find((n) => { const d = Date.parse(`${n.date}T00:00:00+05:30`); return now >= d && now < d + WEEK })
  if (!s) return null
  return (
    <div className="wrap">
      <Link to={`/news/${s.slug}`} className="launch-strip card">
        <span className="chip green">Just launched</span>
        <span className="ls-title">{s.title}</span>
        <span className="link-arrow small">Read</span>
      </Link>
    </div>
  )
}
