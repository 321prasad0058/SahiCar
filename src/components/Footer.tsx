import { Link } from 'react-router-dom'
import { openFeedback } from '../lib/feedback'
import { openGetApp, standalone } from '../lib/install'
import { Logo } from './Logo'

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-in">
        <div>
          <Logo size={30} />
          <p className="muted small">India’s free, unbiased car advisor. No dealer leads, no sponsored rankings, no selling your number.</p>
        </div>
        <div className="footer-cols">
          <div>
            <h4>Decide</h4>
            <Link to="/sahifit">SahiFit quiz</Link>
            <Link to="/explore">All cars</Link>
            <Link to="/compare">Compare</Link>
            <Link to="/upcoming">Upcoming</Link>
            {!standalone && <button className="footer-link" onClick={() => openGetApp('footer')}>Get the app</button>}
          </div>
          <div>
            <h4>Guides</h4>
            <Link to="/best-cars-under-10-lakh">Best cars under ₹10 lakh</Link>
            <Link to="/best-suv-under-15-lakh">Best SUVs under ₹15 lakh</Link>
            <Link to="/best-7-seater-under-20-lakh">Best 7-seaters under ₹20 lakh</Link>
            <Link to="/best-electric-car-under-20-lakh">Best EVs under ₹20 lakh</Link>
            <Link to="/news">New launches</Link>
            <Link to="/guides">All guides and price lists</Link>
          </div>
          <div>
            <h4>Trust</h4>
            <Link to="/how-we-score">How we score</Link>
            <Link to="/about">How SahiScore works</Link>
            <Link to="/about#data">Where our data comes from</Link>
            <Link to="/about#promise">Our no-bias promise</Link>
            <button className="footer-link" onClick={() => openFeedback()}>Send feedback</button>
          </div>
        </div>
      </div>
      <div className="wrap footer-fine dim">
        Prices are ex-showroom Delhi and on-road estimates; confirm with the dealer before you pay. Crash ratings from Bharat NCAP and Global NCAP.
        Photos from Wikimedia Commons under their licences, or the manufacturer’s own (credited). 3D cars are SahiCar’s own models, without logos.
      </div>
    </footer>
  )
}
