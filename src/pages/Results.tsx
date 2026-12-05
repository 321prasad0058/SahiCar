import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { CarImage } from '../components/CarImage'
import { Fixes } from '../components/Fixes'
import { Icon } from '../components/Icon'
import { ScoreRing } from '../components/ScoreRing'
import { ShareSheet } from '../components/ShareSheet'
import { toast } from '../components/Toast'
import { cars, onroad, upcoming } from '../data'
import { BODY_LABEL, FUEL_LABEL } from '../data/types'
import { stateOf } from '../engine/costs'
import { affordFor, comfortableBudget } from '../engine/afford'
import { DIM_LABEL, GEAR_LABEL, payHold, relaxations, sahiScore, withStretchHint, type Dim, type Scored } from '../engine/sahiscore'
import { expectedLabel, timingFor } from '../engine/timing'
import { inr, lakh } from '../lib/format'
import { cardPhoto, shareUrl, type CardData } from '../lib/shareCard'
import { openFeedback } from '../lib/feedback'
import { gate, toggleCompareGated, toggleSave } from '../lib/gate'
import { reducedMotion } from '../lib/perf'
import { getRevealPhase, markResultsReady, whenRevealed } from '../lib/reveal'
import { clearRun, runPending } from '../lib/run'
import { track, trackNoMatch } from '../lib/track'
import { gsap } from '../lib/scroll'
import { fb, useAuth } from '../state/auth'
import { useStore } from '../state/store'

const RANK = ['Best match', 'Runner-up', 'Worth a look']

function Pick({ s, i }: { s: Scored; i: number }) {
  const a = useStore((x) => x.answers)
  const saved = useStore((x) => x.garage.includes(s.car.id))
  const timing = useMemo(() => timingFor(s, upcoming, a), [s, a])
  const nav = useNavigate()
  // a tap anywhere on the card opens the car, except on its own buttons and links, or while selecting text
  const open = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('a, button, input, select, label')) return
    if (window.getSelection()?.toString()) return
    nav(`/car/${s.car.id}`)
  }
  return (
    <article className={`pick-card card tap ${i === 0 ? 'first' : ''}`} onClick={open}>
      <div className="pick-rank mono">{String(i + 1).padStart(2, '0')} · {RANK[i]}</div>
      <div className="pick-media">
        <CarImage official={s.car.official} image={s.car.image} wiki={s.car.wiki} body={s.car.body} alt={`${s.car.brand} ${s.car.model}`} eager />
        <div className="pick-ring"><ScoreRing score={s.score} size={i === 0 ? 104 : 88} delay={0.4 + i * 0.15} /></div>
      </div>
      <div className="pick-body">
        <div className="dim small">{s.car.brand}</div>
        <h2 className="pick-name">{s.car.model}</h2>
        <div className="pick-config">
          <span className="chip cyan">{s.variant ?? 'Suggested trim'}</span>
          <span className="chip">{FUEL_LABEL[s.pt.fuel]}</span>
          <span className="chip">{GEAR_LABEL[s.gear]}</span>
          {s.badges.map((b) => <span key={b} className="chip green">{b}</span>)}
        </div>

        <div className="pick-money">
          <div><span className="dim small">On-road</span><b>{lakh(s.cost.onRoad.total)}</b></div>
          {a.payment === 'loan' && <div><span className="dim small">EMI</span><b>{inr(s.cost.emi)}</b></div>}
          <div><span className="dim small">All-in cost</span><b>₹{s.cost.perKm.toFixed(1)}/km</b></div>
          <div><span className="dim small">{s.cost.years}-yr total</span><b>{lakh(s.cost.total)}</b></div>
        </div>

        <ul className="reasons">
          {s.reasons.map((r) => <li key={r}><Icon name="check" size={16} /> {r}</li>)}
        </ul>
        {s.caveats.length > 0 && (
          <ul className="caveats">
            {s.caveats.map((r) => <li key={r}><Icon name="alert" size={16} /> {r}</li>)}
          </ul>
        )}

        <div className={`timing ${timing.verdict}`}>
          <div className="timing-head">
            <Icon name="clock" size={16} />
            <b>{timing.headline}</b>
          </div>
          <p>{timing.detail}</p>
          {timing.launches.slice(0, 2).map((l) => (
            <div key={l.item.id} className="timing-launch small">
              <span>{l.item.brand} {l.item.model}</span>
              <span className="dim">{expectedLabel(l.item.expected)} · {l.item.status}</span>
            </div>
          ))}
        </div>

        <div className="pick-actions">
          <Link to={`/car/${s.car.id}`} className="btn btn-primary btn-sm">Full details <Icon name="arrow" size={16} /></Link>
          <button
            className={`icon-btn ${saved ? 'on' : ''}`}
            aria-label="Save"
            onClick={() => toggleSave(s.car.id, (on) => toast(on ? `${s.car.model} saved` : `${s.car.model} removed`))}
          >
            <Icon name="heart" />
          </button>
          <button className="icon-btn" aria-label="Compare" onClick={() => toggleCompareGated(s.car.id)}>
            <Icon name="compare" />
          </button>
        </div>
      </div>
    </article>
  )
}

/** In place of picks #2 and #3 for visitors who haven't signed in. */
function Unlock({ more }: { more: number }) {
  return (
    <article className="pick-card unlock card">
      <div className="unlock-ghosts" aria-hidden>
        <span>#2</span>
        <span>#3</span>
      </div>
      <h3>{more === 1 ? 'Your #2 pick is ready' : more === 2 ? 'Your #2 and #3 picks are ready' : `Your #2 and #3 picks, and ${more - 2} more cars that fit, are ready`}</h3>
      <p className="muted small">Create a free account to see every car that fits you, save them to your garage and compare them. No dealer calls — we never share your details.</p>
      <button className="btn btn-primary" onClick={() => gate('results', () => {})}>
        Sign in free to see them <Icon name="arrow" size={16} />
      </button>
    </article>
  )
}

function WhyBars({ picks, weights }: { picks: Scored[]; weights: Record<Dim, number> }) {
  const dims = (Object.keys(weights) as Dim[]).sort((x, y) => weights[y] - weights[x])
  return (
    <div className="why card">
      <div className="why-legend">
        {picks.map((p, i) => <span key={p.car.id} className={`lg lg-${i}`}>{p.car.model}</span>)}
      </div>
      {dims.map((d) => (
        <div key={d} className="why-row">
          <div className="why-label">
            <span>{DIM_LABEL[d]}</span>
            <span className="mono dim">{weights[d].toFixed(0)}%</span>
          </div>
          <div className="why-bars">
            {picks.map((p, i) => (
              <div key={p.car.id} className={`bar bar-${i}`} style={{ ['--w' as string]: `${p.dims[d]}%` }} title={`${p.car.model}: ${p.dims[d].toFixed(0)}`} />
            ))}
          </div>
        </div>
      ))}
      <p className="dim small">Bars show how well each car fits you on that dimension (0–100). The % is that dimension’s weight in your SahiScore — set by your priorities and your answers.</p>
    </div>
  )
}

export default function Results() {
  const answers = useStore((s) => s.answers)
  const done = useStore((s) => s.done)
  const user = useAuth((s) => s.user)
  const authReady = useAuth((s) => s.ready)
  const enabled = useAuth((s) => s.enabled)
  // top match free; the rest of the ranking after a free sign-in (decided once the saved session has loaded)
  const locked = enabled && authReady && !user
  const root = useRef<HTMLDivElement>(null)
  const [sharing, setSharing] = useState(false)

  // take-home pay ranks pricier cars lower; the buyer can choose to see the picks without it
  const [ignorePay, setIgnorePay] = useState(false)
  const scored = useMemo(() => (ignorePay && answers.income > 0 ? { ...answers, income: 0 } : answers), [answers, ignorePay])
  const res = useMemo(() => withStretchHint(cars, scored, onroad, sahiScore(cars, scored, onroad)), [scored])
  const hold = useMemo(() => (ignorePay ? null : payHold(cars, answers, onroad, res)), [answers, res, ignorePay])
  // even the best match is too much for the pay given: say so plainly, with what would be comfortable
  const tight = useMemo(() => {
    if (ignorePay || !(answers.income > 0) || !res.picks.length) return null
    const cheapest = res.ranked.reduce((x, y) => (y.cost.onRoad.total < x.cost.onRoad.total ? y : x))
    const pay = affordFor(cheapest.cost, answers)
    return pay.verdict === 'no' ? { car: cheapest, pay, comfy: comfortableBudget(answers.income, answers) } : null
  }, [answers, res, ignorePay])
  const st = stateOf(onroad, answers.state)
  const fixes = useMemo(() => (res.picks.length ? [] : relaxations(cars, scored, onroad)), [res, scored])

  useEffect(() => {
    if (done && !res.picks.length) trackNoMatch('results', 'results', scored, res)
    if (done && res.picks.length) track('results_view', { top: res.picks[0].car.id, fits: res.ranked.length, signed_in: user ? 1 : 0 })
  }, [done, res, answers, user])

  useEffect(() => {
    if (user && done) fb().then((m) => m.saveProfile(user, answers)).catch(() => {})
  }, [user, done, answers])

  // the top 3 they were shown (with or without their pay, as on screen), saved only when it changes
  const savedPicks = useRef('')
  useEffect(() => {
    if (!user || !done || !res.picks.length) return
    const picks = res.picks.slice(0, 3).map((p) => ({
      car: p.car.id,
      variant: p.variant ?? '',
      fuel: p.pt.fuel,
      gear: p.gear,
      score: Math.round(p.score),
      onRoad: Math.round(p.cost.onRoad.total),
    }))
    const key = `${user.uid}|${res.ranked.length}|${picks.map((p) => `${p.car}:${p.variant}:${p.gear}:${p.score}`).join(',')}`
    // a quiz just finished: log it to their history once (cleared first, so a re-render can't log it twice)
    if (runPending()) {
      clearRun()
      fb().then((m) => m.addRun(user.uid, answers, picks, res.ranked.length)).catch(() => {})
    }
    if (key === savedPicks.current) return
    savedPicks.current = key
    fb().then((m) => m.savePicks(user.uid, picks, res.ranked.length)).catch(() => { savedPicks.current = '' })
  }, [user, done, res, answers])

  // tell the reveal (if one is running over us) that the results are on screen behind it — only once we know whether
  // the person is signed in, so it shows the same cars the page does (one when signed out)
  useEffect(() => {
    if (!enabled || authReady) markResultsReady()
  }, [enabled, authReady])

  useLayoutEffect(() => {
    if (reducedMotion || !root.current) return
    // the reveal flies its cards onto ours: then ours simply appear under them as they land
    const landing = getRevealPhase() !== 'idle'
    let off = () => {}
    const ctx = gsap.context(() => {
      // set up hidden, and play the moment the curtain starts to part (or straight away without one)
      const tl = gsap.timeline({ paused: true })
      tl.from('.res-head > *, .res-sub > *', { y: 30, autoAlpha: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out' }, 0)
      if (landing) tl.from('.pick-card', { autoAlpha: 0, duration: 0.25, ease: 'power1.out' }, 0.72)
      else tl.from('.pick-card', { y: 80, autoAlpha: 0, rotateX: -12, transformPerspective: 1000, duration: 1.1, stagger: 0.15, ease: 'expo.out' }, 0.25)
      tl.from('.res-section', { y: 40, autoAlpha: 0, duration: 0.9, stagger: 0.1, ease: 'power3.out' }, 0.9)
      off = whenRevealed(() => tl.play())
    }, root)
    return () => {
      off()
      ctx.revert()
    }
  }, [res])

  const top = res.picks[0]
  const card: CardData | null = useMemo(() => top ? {
    eyebrow: 'My right car is the',
    title: `${top.car.brand} ${top.car.model}`,
    sub: `${top.variant ?? 'Suggested trim'} · ${FUEL_LABEL[top.pt.fuel]} · ${GEAR_LABEL[top.gear]}`,
    body: top.car.body,
    photo: cardPhoto(top.car),
    score: top.score,
    lines: top.reasons.filter((r) => !r.startsWith('Comfortable on your pay')),
  } : null, [top])

  if (!done) return <Navigate to="/sahifit" replace />

  const rest = res.ranked.filter((s) => !res.picks.includes(s)).slice(0, 12)
  return (
    <div className="page results" ref={root}>
      <div className="wrap">
        <header className="res-head">
          <div className="eyebrow">Your SahiScore results</div>
          <h1>{res.picks.length ? <>Your right car is the <span className="grad">{res.picks[0].car.model}</span>.</> : 'Nothing fits — yet.'}</h1>
        </header>

        {/* on phones the #1 car comes straight after the headline, then the notes, the summary and the rest (CSS order) */}
        <div className="res-top">
        <div className="res-sub">
          <p className="muted">
            We scored {res.considered} models and {res.ranked.length} fit your must-haves and budget of {lakh(answers.budget)} on-road in {st.name}.
            {!res.picks.length ? '' : locked || res.picks.length === 1 ? ' Here’s the one that fits your life best.' : res.picks.length === 2 ? ' Here are the two that fit your life best.' : ' Here are the three that fit your life best.'}
          </p>
          <div className="profile-chips">
            <span className="chip">{answers.dailyKm} km/day</span>
            <span className="chip">{answers.people} {answers.people === 1 ? 'person' : 'people'}{answers.kids ? ' + kids' : ''}</span>
            <span className="chip">{answers.roads} roads</span>
            <span className="chip">{answers.charging === 'home' ? 'home charging' : 'no home charging'}</span>
            <span className="chip">{answers.years}-yr ownership</span>
            <Link to="/sahifit" className="chip cyan"><Icon name="edit" size={12} /> Edit answers</Link>
          </div>
          {card && (
            <div className="share-cta">
              <button className="btn share-btn" onClick={() => setSharing(true)}>
                <Icon name="share" size={18} /> Share my match
              </button>
              <span className="muted small">Send it to family before you visit the showroom.</span>
            </div>
          )}
        </div>

        {(tight || hold || (ignorePay && answers.income > 0)) && <div className="res-notes">
        {tight && (
          <div className="res-section pay-hold card">
            <Icon name="wallet" size={22} />
            <div>
              <b>Every car that fits is a lot for your {inr(answers.income)} take-home pay</b>
              <p className="muted small">
                Even the cheapest, the {tight.car.car.brand} {tight.car.car.model} at {lakh(tight.car.cost.onRoad.total)} on-road,
                {answers.payment === 'cash'
                  ? <> costs {(tight.car.cost.onRoad.total / answers.income).toFixed(1)} months of your pay.</>
                  : <> means an EMI of about {inr(Math.round(tight.pay.emi / 100) * 100)}, {Math.round(tight.pay.emiShare * 100)}% of your pay.</>}
                {' '}A comfortable budget on your pay is about {lakh(tight.comfy)}{answers.payment === 'cash' ? '' : ' — a bigger down payment or a longer loan raises it'}.
              </p>
            </div>
            <Link to="/emi" className="btn btn-ghost btn-sm">Check the EMI</Link>
          </div>
        )}
        {hold && !tight && (
          <div className="res-section pay-hold card">
            <Icon name="wallet" size={22} />
            <div>
              <b>Your take-home pay is keeping these picks below your {lakh(answers.budget)} budget</b>
              <p className="muted small">
                Without it, the {hold.car.car.brand} {hold.car.car.model} ({lakh(hold.car.cost.onRoad.total)} on-road) would come first
                {hold.cash
                  ? <> — that’s {hold.months.toFixed(1)} months of your {inr(answers.income)} pay.</>
                  : <> — an EMI of about {inr(Math.round(hold.emi / 100) * 100)}, {Math.round(hold.emiShare * 100)}% of your {inr(answers.income)} pay. We suggest keeping EMIs under 15%.</>}
              </p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setIgnorePay(true)}>Show picks without my pay</button>
          </div>
        )}
        {ignorePay && answers.income > 0 && (
          <div className="res-section pay-hold card">
            <Icon name="wallet" size={22} />
            <div>
              <b>Showing picks without your take-home pay</b>
              <p className="muted small">Ranked on your budget alone. Check the EMI before you commit.</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setIgnorePay(false)}>Use my pay again</button>
          </div>
        )}
        </div>}

        {res.picks.length ? (
          <div className="podium">
            {res.picks.map((s, i) => (locked && i > 0 ? null : <Pick key={s.car.id} s={s} i={i} />))}
            {locked && res.ranked.length > 1 && <Unlock more={res.ranked.length - 1} />}
          </div>
        ) : (
          <div className="card empty-res">
            <p>
              Your choices rule out every car
              {res.eliminated[0] ? <> — mostly <b>{res.eliminated[0].reason.toLowerCase()}</b> ({res.eliminated[0].count} cars)</> : null}. Change one of
              these and your matches appear here straight away:
            </p>
            <Fixes fixes={fixes} />
            <Link to="/sahifit" className="btn btn-ghost">Edit all my answers</Link>
            <button className="link-arrow fb-link" onClick={() => openFeedback('no')}>Tell us what you were looking for</button>
          </div>
        )}
        </div>

        {res.picks.length > 0 && (
          <div className="rate-match card">
            <span><b>Does the {res.picks[0].car.model} make sense for you?</b> <span className="muted small">Your answer makes SahiScore better for everyone.</span></span>
            <span className="rate-btns">
              <button className="pick" onClick={() => openFeedback('yes', res.picks[0].car.id)}>Spot on</button>
              <button className="pick" onClick={() => openFeedback('partly', res.picks[0].car.id)}>Partly</button>
              <button className="pick" onClick={() => openFeedback('no', res.picks[0].car.id)}>Not really</button>
            </span>
          </div>
        )}

        {res.stretchHint && (
          <div className="res-section stretch card">
            <Icon name="spark" size={22} />
            <div>
              <b>Stretch {lakh(res.stretchHint.extra)} and the {res.stretchHint.car.car.brand} {res.stretchHint.car.car.model} takes the top spot</b>
              <p className="muted small">It would score {res.stretchHint.car.score.toFixed(0)} vs {res.picks[0].score.toFixed(0)} — {res.stretchHint.car.reasons[0]?.toLowerCase()}.</p>
            </div>
            <Link to={`/car/${res.stretchHint.car.car.id}`} className="btn btn-ghost btn-sm">See it</Link>
          </div>
        )}

        {res.picks.length > 0 && (
          <section className="res-section">
            <h2 className="h-sec">Why {res.picks[0].car.model} wins</h2>
            <WhyBars picks={locked ? res.picks.slice(0, 1) : res.picks} weights={res.weights} />
          </section>
        )}

        {!locked && rest.length > 0 && (
          <section className="res-section">
            <h2 className="h-sec">Also worth a look</h2>
            <div className="rank-list">
              {rest.map((s, i) => (
                <Link key={s.car.id} to={`/car/${s.car.id}`} className="rank-row card">
                  <span className="mono dim">{String(i + 4).padStart(2, '0')}</span>
                  <span className="rank-name">
                    <b>{s.car.brand} {s.car.model}</b>
                    <span className="dim small">{s.variant ?? 'Suggested trim'} · {FUEL_LABEL[s.pt.fuel]} · {GEAR_LABEL[s.gear]} · {BODY_LABEL[s.car.body]}</span>
                  </span>
                  <span className="rank-money small"><b>{lakh(s.cost.onRoad.total)}</b><span className="dim">₹{s.cost.perKm.toFixed(1)}/km</span></span>
                  <span className="rank-score">{s.score.toFixed(0)}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {res.eliminated.length > 0 && (
          <section className="res-section">
            <h2 className="h-sec">What we ruled out</h2>
            <div className="elim-grid">
              {res.eliminated.map((e) => (
                <div key={e.reason} className="card elim">
                  <b className="mono">{e.count}</b>
                  <span>{e.reason}</span>
                  <span className="dim small">e.g. {e.examples.join(', ')}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="pledge-line small">
          <Icon name="shield" size={14} /> No carmaker pays us. Rankings are never for sale. <Link to="/how-we-score" className="link-arrow">How we score</Link>
        </p>
        <p className="dim small fine">
          Costs use {st.name} road tax and fuel prices (petrol ₹{st.fuel.petrol}/L, diesel ₹{st.fuel.diesel}/L, CNG ₹{st.fuel.cng}/kg,
          power ₹{st.fuel.electricity}/kWh{st.fuelEstimated?.length ? `; ${st.fuelEstimated.map((f) => (f === 'electricity' ? 'power' : f === 'cng' ? 'CNG' : f)).join(', ')} at the national average` : ''}), real-world mileage rather than ARAI claims, and estimated resale after {answers.years} years.
          Prices are ex-showroom Delhi; confirm with the dealer. <Link to="/about" className="link-arrow">How SahiScore works</Link>
        </p>
      </div>
      {sharing && card && top && (
        <ShareSheet
          card={card}
          kind="match"
          item={top.car.id}
          text={`My SahiCar match is the ${top.car.brand} ${top.car.model} (SahiScore ${Math.round(top.score)}/100). Find the right car for you, free — no dealer calls:`}
          url={shareUrl('/', 'match', { m: top.car.id, s: String(Math.round(top.score)) })}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  )
}
