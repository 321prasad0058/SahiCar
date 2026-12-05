// The shape of SahiCar's car data. research/SCHEMA.md documents the same fields for the people who collect it.

export type Body = 'hatchback' | 'sedan' | 'compact-suv' | 'suv' | 'mpv' | 'pickup' | 'coupe'
export type Fuel = 'petrol' | 'diesel' | 'cng' | 'mild-hybrid' | 'strong-hybrid' | 'ev'

export interface Powertrain {
  fuel: Fuel
  engine: string | null
  cc: number | null
  powerPs: number | null
  torqueNm: number | null
  transmissions: string[]
  /** kmpl for petrol/diesel/hybrids, km/kg for CNG, claimed km of range for EVs */
  efficiency: number | null
  batteryKwh: number | null
  priceFrom: number | null
}

export interface Variant {
  name: string
  fuel: Fuel
  transmission: string
  price: number
}

export interface Car {
  id: string
  brand: string
  model: string
  body: Body
  segment: string
  launched: string | null
  lastUpdate: string | null
  price: { min: number; max: number }
  seats: number[]
  dims: {
    length: number | null
    width: number | null
    height: number | null
    wheelbase: number | null
    groundClearance: number | null
    boot: number | null
    kerbWeight: number | null
    fuelTank: number | null
    turningRadius: number | null
  }
  safety: {
    agency: string
    adult: number | null
    child: number | null
    year: number | null
    airbagsStd: number | null
    airbagsMax: number | null
    esc: boolean | null
    adas: 'none' | 'L1' | 'L2'
    /** the rating comes from the model before its latest facelift */
    preFacelift?: boolean
    /** Global NCAP's pre-2022 protocol, not comparable with today's scores */
    oldProtocol?: boolean
    source?: string
  }
  /** the cheapest variant with 6 airbags, a touchscreen with Android Auto/CarPlay and a rear camera */
  valueVariant?: { name: string; fuel: string | null; transmission: string | null; price: number; reason: string; source: string | null }
  powertrains: Powertrain[]
  variants: Variant[]
  features: string[]
  highlights: string[]
  weaknesses: string[]
  serviceCost: number
  resale: number
  network: number
  wiki: string | null
  oemUrl: string | null
  image?: { src: string; page: string; artist?: string; license?: string; ai?: boolean } | null
  /** the manufacturer's own image, self-hosted; preferred over the Wikimedia photo */
  official?: Official | null
  /** paint colours offered in India, with the maker's own names (research/colours.json) */
  colours?: Paint[]
  sources: string[]
  verifiedOn: string
}

export interface Official {
  src: string
  sm: string
  transparent: boolean
  page: string
  brand: string
}

export interface Upcoming {
  id: string
  brand: string
  model: string
  body: Body
  expected: string
  price: { min: number; max: number } | null
  fuels: Fuel[]
  status: 'launched-recently' | 'confirmed' | 'testing' | 'rumoured'
  rivals: string[]
  waitAdvice: string
  notes: string
  wiki: string | null
  sources: string[]
}

export interface TimingEvent {
  title: string
  when: string
  impact: string
  advice: string
  sources: string[]
}

export interface StateTax {
  code: string
  name: string
  /** upTo: price ceiling (on the tax base); exUpTo: ceiling on the GST-inclusive ex-showroom price; ccUpTo: engine size */
  roadTax: { fuel: string; upTo: number | null; exUpTo?: number | null; ccUpTo?: number | null; pct: number }[]
  /** 'preGst': road tax and its slabs apply to the price before GST (ex-showroom / (1 + GST)) */
  taxBase?: 'preGst' | 'exShowroom'
  /** most road tax a state charges on one car, in ₹ */
  taxCap?: number
  /** one-time flat charges outside road tax (green cess, infrastructure cess), by fuel and ex-showroom slab */
  extraCharges?: { label: string; fuels?: string[]; slabs: { upTo: number | null; amount: number }[] }[]
  evExpiry?: string
  /** fuels whose price is unknown for this state and uses the national average instead */
  fuelEstimated?: string[]
  city?: string
  confidence?: string
  notes?: string
  evNote?: string
  registrationFee?: number
  fuel: { petrol: number; diesel: number; cng: number; electricity: number }
}

export interface OnRoadData {
  states: StateTax[]
  tcsPctAbove10L: number
  fastag: number
  insurancePct: Record<string, number | string | object>
  sources: string[]
}

export const BODY_LABEL: Record<Body, string> = {
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  'compact-suv': 'Compact SUV',
  suv: 'SUV',
  mpv: 'MPV / 7-seater',
  pickup: 'Pickup',
  coupe: 'Coupe',
}

export const FUEL_LABEL: Record<Fuel, string> = {
  petrol: 'Petrol',
  diesel: 'Diesel',
  cng: 'CNG',
  'mild-hybrid': 'Mild hybrid',
  'strong-hybrid': 'Strong hybrid',
  ev: 'Electric',
}

export interface Paint {
  name: string
  hex: string
  /** contrasting roof on dual-tone options */
  roof?: string
}
