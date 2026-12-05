// Search-landing pages built from the car data: brand price lists, "best … under ₹X lakh" and rival comparisons.
// scripts/build-sitemap.mjs writes src/data/guides.json (which pages exist); this file holds what they show.
import guidesJson from '../data/guides.json'
import newsJson from '../data/news.json'
import { cars, onroad } from '../data'
import type { Car, Fuel } from '../data/types'
import { DEFAULT_ANSWERS, type Answers } from '../engine/answers'
import { onRoad } from '../engine/costs'
import { sahiScore, type Scored } from '../engine/sahiscore'

export type BudgetKind = 'all' | 'suv' | 'hatchback' | 'sedan' | 'seven' | 'ev' | 'automatic'
export interface BudgetGuide { slug: string; kind: BudgetKind; cap: number; label: string; count: number }
export interface Pair { slug: string; a: string; b: string }
export interface BrandInfo { slug: string; name: string; count: number }
export type Block = { p: string } | { h2: string } | { ul: string[] }
export interface Article { slug: string; title: string; seoTitle?: string; description: string; date: string; updated?: string; car?: string; image?: string; youtube?: string | null; rivals?: string[]; body: Block[] }

export interface City { slug: string; name: string; state: string }
export const guides = guidesJson as unknown as { updated: string; dataMonth: string; brands: BrandInfo[]; budgets: BudgetGuide[]; pairs: Pair[]; cities: City[]; cityCars: string[] }
export const cityBySlug = new Map(guides.cities.map((c) => [c.slug, c]))
export const hasCityPages = (id: string) => guides.cityCars.includes(id)
export const news = newsJson as unknown as Article[]
export const brandSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const brandBySlug = new Map(guides.brands.map((b) => [b.slug, b]))
export const pairBySlug = new Map(guides.pairs.map((p) => [p.slug, p]))
export const budgetBySlug = new Map(guides.budgets.map((b) => [b.slug, b]))
export const newsBySlug = new Map(news.map((n) => [n.slug, n]))

/** "Dec 2026", from the month the car data was last checked */
export const dataMonth = new Date(guides.dataMonth + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })

/** comparisons a car takes part in, closest rivals first */
export const pairsFor = (id: string) => guides.pairs.filter((p) => p.a === id || p.b === id)
export const otherIn = (p: Pair, id: string) => (p.a === id ? p.b : p.a)

/** the buyer SahiCar ranks for on pages without a SahiFit answer: Mumbai, 35 km a day, a family of four, mixed roads */
export const PROFILE_NOTE = 'Ranked by SahiScore for a typical buyer: Mumbai, 35 km a day, a family of four, mixed roads, 6 years of ownership, on a loan.'

/** neutral SahiScore for one or more cars, with no budget limit */
export function neutralScores(list: Car[]): Map<string, Scored> {
  const top = Math.max(...list.map((c) => c.price.max || c.price.min))
  const a: Answers = { ...DEFAULT_ANSWERS, budget: top * 1.35, stretch: 0.1 }
  return new Map(sahiScore(list, a, onroad).ranked.map((s) => [s.car.id, s]))
}

const isAuto = (t: string) => t !== 'MT' && t !== 'iMT'
/** the best car in each price bracket: SahiScore on the typical buyer, the trim chosen within the cap */
export function rankBudget(g: BudgetGuide): Scored[] {
  const cap = g.cap * 1e5
  const a: Answers = {
    ...DEFAULT_ANSWERS,
    budget: cap * 1.2, stretch: 0,
    bodies: g.kind === 'suv' ? ['suv', 'compact-suv'] : g.kind === 'hatchback' ? ['hatchback'] : g.kind === 'sedan' ? ['sedan'] : [],
    people: g.kind === 'seven' ? 6 : 4,
    gearbox: g.kind === 'automatic' ? 'auto' : 'any',
    charging: g.kind === 'ev' ? 'home' : DEFAULT_ANSWERS.charging,
    avoidFuels: g.kind === 'ev' ? (['petrol', 'diesel', 'cng', 'mild-hybrid', 'strong-hybrid'] as Fuel[]) : [],
  }
  const keep = (s: Scored) => s.price <= cap && (g.kind !== 'automatic' || isAuto(s.gear)) && (g.kind !== 'ev' || s.pt.fuel === 'ev')
  // Each car limited to its versions from 60% of the cap up to the cap, so every budget shows the best trim that
  // actually uses that budget (not the same ₹8 lakh cars on every page). Too few cars in the band: all versions count.
  const band = cars.flatMap((c) => {
    const vs = c.variants.filter((v) => v.price >= cap * 0.6 && v.price <= cap)
    const pts = c.powertrains.filter((p) => vs.some((v) => v.fuel === p.fuel)).map((p) => ({ ...p, priceFrom: Math.min(...vs.filter((v) => v.fuel === p.fuel).map((v) => v.price)) }))
    return vs.length && pts.length ? [{ ...c, variants: vs, powertrains: pts, price: { min: Math.min(...vs.map((v) => v.price)), max: Math.max(...vs.map((v) => v.price)) } }] : []
  })
  const inBand = sahiScore(band, a, onroad).ranked.filter(keep)
  if (inBand.length >= 5) return inBand.slice(0, 10).map((s) => ({ ...s, car: cars.find((c) => c.id === s.car.id)! }))
  return sahiScore(cars.filter((c) => c.price.min <= cap), a, onroad).ranked.filter(keep).slice(0, 10)
}

export const budgetTitle = (g: BudgetGuide) => `Best ${g.label} under ₹${g.cap} lakh in India (${dataMonth})`

/** Mumbai on-road estimate for a car's cheapest version */
export function onRoadFrom(c: Car, state = 'MH') {
  const v = [...c.variants].sort((x, y) => x.price - y.price)[0]
  const pt = c.powertrains.find((p) => p.fuel === v?.fuel) ?? c.powertrains[0]
  return v ? onRoad(onroad, state, c.body, v.fuel, v.price, pt?.cc ?? null, c.dims.length).total : null
}

/** a car's claimed efficiency in words: "502 km range" / "20.9 kmpl" */
export function efficiencyText(c: Car) {
  return [...new Map(c.powertrains.filter((p) => p.efficiency).map((p) => [p.fuel, p])).values()]
    .map((p) => (p.fuel === 'ev' ? `${p.efficiency} km claimed range` : p.fuel === 'cng' ? `${p.efficiency} km/kg (CNG)` : `${p.efficiency} kmpl (${p.fuel})`))
    .join(', ')
}

export const safetyText = (c: Car) => {
  const s = c.safety
  if (s.adult) return `${s.adult}-star adult and ${s.child ?? '–'}-star child rating from ${s.agency === 'BNCAP' ? 'Bharat NCAP' : s.agency === 'GNCAP' ? 'Global NCAP' : s.agency}${s.year ? ` (${s.year})` : ''}${s.preFacelift ? ', tested before the latest facelift' : s.oldProtocol || (s.agency === 'GNCAP' && (s.year ?? 2023) < 2022) ? ' under an older, less strict protocol' : ''}`
  return 'not crash-tested yet'
}

/** a title that fits Google's ~60-character display: the brand suffix only when there is room */
export const fitTitle = (main: string, max = 60) => (main.length + 10 <= max ? `${main} · SahiCar` : main)
/** a meta description cut to ~155 characters at a word boundary */
export const fitDesc = (d: string, max = 155) => (d.length <= max ? d : d.slice(0, d.lastIndexOf(' ', max - 1)).replace(/[,;:·–-]\s*$/, '') + '…')
