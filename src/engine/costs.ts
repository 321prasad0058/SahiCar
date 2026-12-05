// Money: on-road price, real-world running cost, the loan, resale, and the total cost of owning the car.
// Every number here is an estimate with its assumptions written down, so the UI can show its working.
import type { Answers } from './answers.ts'
import type { Body, Car, Fuel, OnRoadData, Powertrain, StateTax } from '../data/types.ts'

export interface OnRoad {
  exShowroom: number
  roadTax: number
  roadTaxPct: number
  /** true when the state charges road tax on the price before GST */
  preGst: boolean
  /** GST rate assumed for the car (GST 2.0), used to find the pre-GST price */
  gstPct: number
  registration: number
  insurance: number
  tcs: number
  fastag: number
  /** state levies outside road tax, e.g. Goa's infrastructure cess, Uttarakhand's green cess */
  extras: { label: string; amount: number }[]
  /** low-confidence state data, or a fuel the state lists no rate for */
  uncertain: boolean
  total: number
}

const FALLBACK_STATE: StateTax = {
  code: 'XX',
  name: 'India (average)',
  roadTax: [{ fuel: 'ev', upTo: null, pct: 0 }, { fuel: 'any', upTo: 1000000, pct: 9 }, { fuel: 'any', upTo: null, pct: 11 }],
  registrationFee: 600,
  fuel: { petrol: 101, diesel: 90, cng: 85, electricity: 7.5 },
}

export const stateOf = (data: OnRoadData, code: string) => data.states.find((s) => s.code === code) ?? data.states[0] ?? FALLBACK_STATE

/** GST 2.0 (from 22 Sep 2025): EVs 5%; small cars 18% (under 4 m, petrol/CNG/hybrid up to 1200 cc or diesel up to 1500 cc);
 *  the rest 40%. An unknown length or engine size counts as 40%. */
export function gstPct(fuel: Fuel, lengthMm: number | null = null, cc: number | null = null) {
  if (fuel === 'ev') return 5
  if (lengthMm == null || cc == null || lengthMm >= 4000) return 40
  return cc <= (fuel === 'diesel' ? 1500 : 1200) ? 18 : 40
}

/** States levy road tax by fuel and price slab. Fuel-specific rows win over "any" rows; strong hybrids use "hybrid" rows
 *  where a state has them, otherwise hybrids count as petrol. A fuel with neither its own nor an "any" row falls back to
 *  the petrol rate and is flagged. A few states (Rajasthan) slab by engine size instead of price; `exUpTo` is a ceiling
 *  on the GST-inclusive ex-showroom price in states whose slabs are otherwise on the pre-GST price. */
function taxRow(state: StateTax, fuel: Fuel, price: number, cc: number | null, exShowroom: number) {
  const hybrid = fuel === 'mild-hybrid' || fuel === 'strong-hybrid'
  const key = fuel === 'strong-hybrid' && state.roadTax.some((r) => r.fuel === 'hybrid') ? 'hybrid' : hybrid ? 'petrol' : fuel
  const pick = (f: string) =>
    state.roadTax
      .filter((r) => r.fuel === f)
      .sort((a, b) => (a.exUpTo ?? Infinity) - (b.exUpTo ?? Infinity) || (a.upTo ?? Infinity) - (b.upTo ?? Infinity) || (a.ccUpTo ?? Infinity) - (b.ccUpTo ?? Infinity))
  let rows = pick(key)
  let fallback = false
  if (!rows.length) rows = pick('any')
  if (!rows.length && key !== 'petrol') {
    rows = pick('petrol')
    fallback = true
  }
  if (!rows.length) return { pct: 10, fallback: true }
  const row =
    rows.find((r) => (r.upTo == null || price <= r.upTo) && (r.exUpTo == null || exShowroom <= r.exUpTo) && (r.ccUpTo == null || (cc ?? 1200) <= r.ccUpTo)) ??
    rows[rows.length - 1]
  return { pct: row.pct, fallback }
}

/** Road tax % for a price on the state's tax base (the pre-GST price in 'preGst' states). */
export function roadTaxPct(state: StateTax, fuel: Fuel, price: number, cc: number | null = null, exShowroom = price) {
  return taxRow(state, fuel, price, cc, exShowroom).pct
}

/** Flat one-time state charges outside road tax, matched by fuel and ex-showroom slab. */
export function extraCharges(state: StateTax, fuel: Fuel, exShowroom: number) {
  const key = fuel === 'mild-hybrid' || fuel === 'strong-hybrid' ? 'hybrid' : fuel
  return (state.extraCharges ?? []).flatMap((c) => {
    if (c.fuels && !c.fuels.includes(key)) return []
    const slab = [...c.slabs].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity)).find((s) => s.upTo == null || exShowroom <= s.upTo)
    return slab && slab.amount > 0 ? [{ label: c.label, amount: slab.amount }] : []
  })
}

/** `cc` and `lengthMm` set the GST rate, which matters where road tax is charged on the pre-GST price. */
export function onRoad(data: OnRoadData, stateCode: string, body: Body, fuel: Fuel, exShowroom: number, cc: number | null = null, lengthMm: number | null = null): OnRoad {
  const st = stateOf(data, stateCode)
  const preGst = st.taxBase === 'preGst'
  const gst = gstPct(fuel, lengthMm, cc)
  const base = preGst ? exShowroom / (1 + gst / 100) : exShowroom
  const { pct, fallback } = taxRow(st, fuel, base, cc, exShowroom)
  const roadTax = Math.round(Math.min((base * pct) / 100, st.taxCap ?? Infinity))
  const pctOf = (k: string) => (typeof data.insurancePct[k] === 'number' ? (data.insurancePct[k] as number) : undefined)
  const insPct = fuel === 'ev' ? pctOf('ev') ?? 3.6 : exShowroom > 4000000 ? pctOf('luxury') ?? 2.8 : pctOf(body) ?? 3.4
  const insurance = Math.round((exShowroom * insPct) / 100)
  const tcs = exShowroom > 1000000 ? Math.round((exShowroom * (data.tcsPctAbove10L ?? 1)) / 100) : 0
  // battery cars pay no registration fee anywhere in India (MoRTH G.S.R. 525(E), 2 Aug 2021)
  const registration = fuel === 'ev' ? 0 : st.registrationFee ?? 600
  const fastag = data.fastag ?? 500
  const extras = extraCharges(st, fuel, exShowroom)
  const extra = extras.reduce((s, e) => s + e.amount, 0)
  return {
    exShowroom, roadTax, roadTaxPct: pct, preGst, gstPct: gst, registration, insurance, tcs, fastag, extras,
    uncertain: fallback || st.confidence === 'low',
    total: exShowroom + roadTax + registration + insurance + tcs + fastag + extra,
  }
}

/** "Road tax (9%)", or "Road tax (10% of price before GST)" where the state taxes the pre-GST price */
export const roadTaxLabel = (o: OnRoad) => `Road tax (${o.roadTaxPct}%${o.preGst ? ' of price before GST' : ''})`

/** The caveat shown under an on-road figure when the state's rules are not fully confirmed. */
export function onRoadNote(data: OnRoadData, stateCode: string, o: OnRoad) {
  return o.uncertain ? `Estimate: road tax rules for ${stateOf(data, stateCode).name} couldn't be fully confirmed; check with the RTO or dealer.` : null
}

// ── real-world efficiency

/** Claimed figures are lab numbers. These factors bring them to what Indian owners report, by city/highway mix. */
export function realFactor(fuel: Fuel, highwayShare: number) {
  const h = Math.min(1, Math.max(0, highwayShare))
  switch (fuel) {
    case 'diesel': return 0.75 + 0.12 * h
    case 'cng': return 0.75 + 0.1 * h
    case 'strong-hybrid': return 0.88 - 0.1 * h // hybrids shine in traffic and fade at highway speeds
    case 'ev': return 0.78 - 0.1 * h
    default: return 0.68 + 0.17 * h
  }
}

const FALLBACK_EFF: Record<Fuel, number> = { petrol: 16, 'mild-hybrid': 18, diesel: 19, cng: 24, 'strong-hybrid': 24, ev: 400 }

/** Rupees per kilometre for fuel or electricity. */
export function energyPerKm(pt: Powertrain, a: Answers, st: StateTax) {
  const claimed = pt.efficiency ?? (pt.fuel === 'ev' && pt.batteryKwh ? pt.batteryKwh * 6.5 : FALLBACK_EFF[pt.fuel])
  const real = claimed * realFactor(pt.fuel, a.highwayShare)
  // a fuel price the state data lacks falls back to the national average
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  const p = { ...FALLBACK_STATE.fuel }
  for (const k of ['petrol', 'diesel', 'cng', 'electricity'] as const) if (ok(st.fuel?.[k])) p[k] = st.fuel[k]
  switch (pt.fuel) {
    case 'ev': {
      const kwhPerKm = ((pt.batteryKwh ?? claimed / 6.5) / real) * 1.12 // charging losses
      const tariff = a.charging === 'home' ? p.electricity : a.charging === 'work' ? (p.electricity + 18) / 2 : 19 // public DC
      return { perKm: kwhPerKm * tariff, real, unit: 'km per charge' }
    }
    case 'cng': {
      // roughly a tenth of running is on petrol (cold starts, refills); a CNG car does ~0.77x its CNG figure on petrol
      const perKm = 0.9 * (p.cng / real) + 0.1 * (p.petrol / (real * 0.77))
      return { perKm, real, unit: 'km/kg' }
    }
    case 'diesel': return { perKm: p.diesel / real, real, unit: 'kmpl' }
    default: return { perKm: p.petrol / real, real, unit: 'kmpl' }
  }
}

// ── loan

export function emi(principal: number, ratePct: number, years: number) {
  if (principal <= 0) return 0
  const r = ratePct / 1200
  const n = Math.round(years * 12)
  if (r === 0) return principal / n
  return (principal * r * (1 + r) ** n) / ((1 + r) ** n - 1)
}

// ── resale

/** Share of the ex-showroom price a car fetches after `years`. */
export function retention(car: Car, fuel: Fuel, years: number, annualKm: number, stateCode: string) {
  let r = 0.88 * 0.86 ** years
  r *= 1 + 0.07 * ((car.resale ?? 3) - 3)
  if (fuel === 'ev') r *= 0.88 // used-EV buyers still discount for battery uncertainty
  if (fuel === 'strong-hybrid') r *= 1.03
  // Delhi-NCR deregisters diesel cars at 10 years, which crushes their value late in life
  if (fuel === 'diesel' && ['DL', 'HR', 'UP'].includes(stateCode) && years >= 7) r *= 0.65
  if (annualKm > 12000) r *= Math.max(0.75, 1 - (0.012 * (annualKm - 12000)) / 1000)
  return Math.max(0.08, Math.min(0.85, r))
}

// ── insurance renewals

const IDV = [0.95, 0.85, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3]
function thirdParty(pt: Powertrain) {
  if (pt.fuel === 'ev') return (pt.batteryKwh ?? 30) > 30 ? 2800 : 1800
  const cc = pt.cc ?? 1200
  return cc < 1000 ? 2094 : cc <= 1500 ? 3416 : 7897
}

// ── maintenance

const SERVICE_PER_10K = [0, 5500, 7500, 10000, 14000, 22000]

export interface Tco {
  years: number
  totalKm: number
  onRoad: OnRoad
  energy: number
  maintenance: number
  tyres: number
  insurance: number
  interest: number
  emi: number
  resale: number
  total: number
  perKm: number
  perMonth: number
  energyPerKm: number
  realEfficiency: number
  efficiencyUnit: string
}

export function tco(car: Car, pt: Powertrain, exShowroom: number, a: Answers, data: OnRoadData): Tco {
  const st = stateOf(data, a.state)
  const years = Math.max(1, a.years)
  const annualKm = a.dailyKm * 330
  const totalKm = annualKm * years
  const or = onRoad(data, a.state, car.body, pt.fuel, exShowroom, pt.cc, car.dims?.length ?? null)

  const e = energyPerKm(pt, a, st)
  const energy = e.perKm * totalKm

  const svcIdx = Math.min(5, Math.max(1, Math.round(car.serviceCost ?? 3)))
  let svcYear = SERVICE_PER_10K[svcIdx] * Math.max(0.7, annualKm / 10000) ** 0.8
  if (pt.fuel === 'ev') svcYear *= 0.55
  else if (pt.fuel === 'diesel') svcYear *= 1.15
  else if (pt.fuel === 'strong-hybrid') svcYear *= 0.95
  const maintenance = svcYear * years
  const tyreSet = 14000 + exShowroom * 0.004
  const tyres = Math.floor(totalKm / 45000) * tyreSet

  let insurance = 0
  for (let y = 2; y <= years; y++) insurance += exShowroom * IDV[Math.min(y - 1, IDV.length - 1)] * 0.02 + thirdParty(pt)

  let interest = 0
  let monthly = 0
  if (a.payment === 'loan') {
    const principal = Math.max(0, or.total - a.downPayment)
    monthly = emi(principal, a.rate, a.tenureYears)
    interest = Math.max(0, monthly * a.tenureYears * 12 - principal)
  }

  const resale = exShowroom * retention(car, pt.fuel, years, annualKm, a.state)
  // TCS is adjusted against income tax, so it is not a cost of ownership
  const total = or.total - or.tcs + energy + maintenance + tyres + insurance + interest - resale
  return {
    years,
    totalKm,
    onRoad: or,
    energy,
    maintenance,
    tyres,
    insurance,
    interest,
    emi: monthly,
    resale,
    total,
    perKm: total / Math.max(1, totalKm),
    perMonth: total / (years * 12),
    energyPerKm: e.perKm,
    realEfficiency: e.real,
    efficiencyUnit: e.unit,
  }
}
