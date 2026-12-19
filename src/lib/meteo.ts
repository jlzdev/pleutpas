import { ref } from 'vue'
import palette from './palette.json'

export interface Place {
  name: string
  lat: number
  lon: number
}

export interface Slot {
  start: number
  end: number
  mm: number
}

export interface ConditionSpan {
  start: number
  end: number
  tempC: number
  feelsC: number
  windKmh: number
  gustKmh: number
  windFrom: number | null
}

export interface ProbaSpan {
  start: number
  end: number
  pct: number
}

export interface PointForecast {
  source: 'mf' | 'open-meteo'
  timezone: string | null
  rain: Slot[]
  conditions: ConditionSpan[]
  proba: ProbaSpan[]
}

export interface MfEntry {
  start: number
  end: number
  level: number
  desc: string
}

export interface MfHour {
  start: number
  end: number
  snowCm: number
  desc: string
}

export interface MfHazard {
  start: number
  end: number
  freezingPct: number
}

export interface MfForecast {
  dept: string | null
  country: string | null
  hours: MfHour[]
  hazards: MfHazard[]
  point: PointForecast
}

export interface InfoText {
  text: string
  strong: boolean
}

export type WeatherKind = 'orage' | 'verglacant' | 'neige' | 'risque' | 'brouillard'

export interface WeatherNote extends InfoText {
  kind: WeatherKind
}

export interface WeatherNoteInfo {
  kind: WeatherKind
  time: number
  now: boolean
  pct: number
  until?: number
  level?: number
  word?: string
}

export interface VerdictView {
  state: 'oui' | 'bof' | 'pluie' | 'neige' | 'inconnu'
  big: string
  sub: string
  detail: string
}

export interface Conditions {
  tempC: number
  feelsC: number
  windKmh: number
  windFrom: number | null
  gustKmh: number
}

export interface ConditionsText {
  temp: string
  wind: string
  strong: boolean
}

export interface FrameSample {
  time: number
  past: boolean
  mm: (number | null)[]
}

export interface Trip {
  positions: Place[]
  hasDest: boolean
  mf: [MfEntry[] | null, MfEntry[] | null]
  slots: [Slot[], Slot[]]
  samples: FrameSample[] | null
  hours?: [MfHour[] | null, MfHour[] | null]
}

export const TRIP_POSITIONS = 25
export type TravelMode = 'pied' | 'velo' | 'vae' | 'moto'
export const TRAVEL_MODES: { value: TravelMode; label: string; by: string; kmh: number }[] = [
  { value: 'pied', label: 'À pied', by: 'à pied', kmh: 5 },
  { value: 'velo', label: 'À vélo', by: 'à vélo', kmh: 15 },
  { value: 'vae', label: 'Vélo électrique', by: 'en vélo électrique', kmh: 22 },
  { value: 'moto', label: 'À moto', by: 'à moto', kmh: 45 },
]
export const DEFAULT_TRAVEL_MODE: TravelMode = 'velo'

export function travelModeOf(v: unknown): (typeof TRAVEL_MODES)[number] {
  return TRAVEL_MODES.find((m) => m.value === v) ?? TRAVEL_MODES.find((m) => m.value === DEFAULT_TRAVEL_MODE)!
}
export const MAX_TRIP_MIN = 120
export const MIN_TRIP_MIN = 5

export function estimatedTripMin(a: Place, b: Place, kmh: number): number {
  return Math.round((distanceKm(a, b) / kmh) * 60 / 5) * 5
}

export function tripPositions(a: Place, b: Place | null): Place[] {
  if (!b) return [a]
  const out: Place[] = []
  for (let i = 0; i < TRIP_POSITIONS; i++) {
    const f = i / (TRIP_POSITIONS - 1)
    out.push({ name: '', lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f })
  }
  return out
}

export function distanceKm(a: Place, b: Place): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function bearingDeg(a: Place, b: Place): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLon = toRad(b.lon - a.lon)
  const y = Math.sin(dLon) * Math.cos(toRad(b.lat))
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(dLon)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

// unite d'intensite de toute l'app : mm par pas de 15 min (seuils, palette, images)
export const INTENSITY_MIN = palette.slotMin
export const WET_MM = palette.wetMm
export const LIGHT_MAX_MM = palette.lightMaxMm
// bbox des frames Meteo-France (France metro et abords immediats), limite de la recherche,
// de la geolocalisation et du deplacement de la carte
export const FRANCE_BOUNDS: [[number, number], [number, number]] = [[41, -5.5], [51.5, 10]]

// convention des libelles d'adresse : "Rue, Commune"
export function placeTown(p: Place): string {
  const i = p.name.lastIndexOf(', ')
  return i > 0 ? p.name.slice(i + 2) : p.name
}

function placeStreet(p: Place): string {
  const town = placeTown(p)
  return p.name.endsWith(', ' + town) ? p.name.slice(0, -(town.length + 2)) : p.name
}

export function routeLabels(a: Place, b: Place | null): [string, string | null] {
  if (!b) return [placeTown(a), null]
  const same = placeTown(a) === placeTown(b)
  return same ? [placeStreet(a), placeStreet(b)] : [placeTown(a), placeTown(b)]
}

export function routeLabel(a: Place, b: Place | null): string {
  const [x, y] = routeLabels(a, b)
  return y ? x + ' vers ' + y : x
}

export function placeUrl(place: Place, dest: Place | null = null): string {
  const base = 'https://pleutpas.fr/?lat=' + place.lat + '&lon=' + place.lon + '&nom=' + encodeURIComponent(place.name)
  return dest ? base + '&alat=' + dest.lat + '&alon=' + dest.lon + '&anom=' + encodeURIComponent(dest.name) : base
}

export interface SentencePart { text: string; strong: boolean; sep: string }

export function sentenceParts(items: InfoText[]): SentencePart[] {
  const list = items.filter((n) => n.text)
  return list.map((n, i) => {
    const text = n.text.replace(/\.$/, '').replace(/ : /g, '\u00a0: ')
    return {
      text: i ? text.charAt(0).toLowerCase() + text.slice(1) : text,
      strong: n.strong,
      sep: i === list.length - 1 ? '.' : ', ',
    }
  })
}

export const headlineParts = (v: VerdictView): SentencePart[] =>
  sentenceParts([{ text: v.sub, strong: true }, { text: v.detail, strong: false }])

export function verdictText(v: VerdictView, label: string, whenMs: number, nowMs: number): string {
  const line = headlineParts(v).map((p) => p.text + p.sep).join('').replace(/\u00a0/g, ' ')
  return label + ', ' + fmtDayHM(whenMs, nowMs) + ' : ' + v.big + (line ? ', ' + line.charAt(0).toLowerCase() + line.slice(1) : '.')
}

export const SHARE_DECIMALS = 2

export function publicPlace(p: Place): Place {
  return { name: placeTown(p), lat: Number(p.lat.toFixed(SHARE_DECIMALS)), lon: Number(p.lon.toFixed(SHARE_DECIMALS)) }
}

export function coordsName(lat: number, lon: number): string {
  return lat.toFixed(2) + ' ' + lon.toFixed(2)
}

export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return ''
  return v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60)
}

export function inFranceBounds(lat: number, lon: number): boolean {
  const [[south, west], [north, east]] = FRANCE_BOUNDS
  return lat >= south && lat <= north && lon >= west && lon <= east
}

export const HOUR_MS = 3600000
const STALE_MS = HOUR_MS
export const STEP_5MIN_MS = 5 * 60 * 1000
const TIMELINE_CELLS = 24

export function timelineEndMs(nowMs: number): number {
  return Math.floor(nowMs / STEP_5MIN_MS) * STEP_5MIN_MS + TIMELINE_CELLS * STEP_5MIN_MS
}

// fuseau du lieu consulte (fourni par Open-Meteo), undefined = celui de l'appareil ;
// les heures affichees sont celles du lieu, comme sur toute app meteo
export const displayZone = ref<string | undefined>(undefined)
export const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone

const clockFormats = new Map<string, Intl.DateTimeFormat>()

function clockFormat(): Intl.DateTimeFormat {
  const key = displayZone.value ?? ''
  let f = clockFormats.get(key)
  if (!f) {
    const opts: Intl.DateTimeFormatOptions = {
      hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'long',
    }
    try {
      f = new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: displayZone.value })
    } catch {
      f = new Intl.DateTimeFormat('fr-FR', opts)
    }
    clockFormats.set(key, f)
  }
  return f
}

export interface ClockParts {
  year: number
  month: number
  day: number
  h: number
  m: number
  weekday: string
}

export function clockParts(t: number | Date): ClockParts {
  const out: Record<string, string> = {}
  for (const p of clockFormat().formatToParts(new Date(t))) out[p.type] = p.value
  return {
    year: Number(out.year), month: Number(out.month), day: Number(out.day),
    h: Number(out.hour), m: Number(out.minute), weekday: out.weekday,
  }
}

export function fmtMinutes(min: number): string {
  if (min < 60) return min + ' min'
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? h + ' h ' + String(m).padStart(2, '0') : h + ' h'
}

// forme francaise collee ("4h15", "23h"), le format 4:15 est un anglicisme
export function fmtHM(t: number | Date): string {
  const { h, m } = clockParts(t)
  return h + 'h' + (m ? String(m).padStart(2, '0') : '')
}

export function fmtDay(tMs: number, nowMs: number): string {
  const t = clockParts(tMs)
  const n = clockParts(nowMs)
  const days = Math.round((Date.UTC(t.year, t.month - 1, t.day) - Date.UTC(n.year, n.month - 1, n.day)) / 86400000)
  if (days <= 0) return ''
  if (days === 1) return 'demain'
  return t.weekday
}

export function fmtDayHM(tMs: number, nowMs: number): string {
  const d = fmtDay(tMs, nowMs)
  return d ? d + ' ' + fmtHM(tMs) : fmtHM(tMs)
}

export function zonedTimeMs(year: number, month: number, day: number, h: number, m: number): number {
  let t = Date.UTC(year, month - 1, day, h, m)
  for (let i = 0; i < 2; i++) {
    const p = clockParts(t)
    t += Date.UTC(year, month - 1, day, h, m) - Date.UTC(p.year, p.month - 1, p.day, p.h, p.m)
  }
  return t
}

export function departureMs(hhmm: string, nowMs: number): number | null {
  const mt = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!mt) return null
  const h = Number(mt[1])
  const m = Number(mt[2])
  if (h > 23 || m > 59) return null
  const n = clockParts(nowMs)
  let t = zonedTimeMs(n.year, n.month, n.day, h, m)
  if (t <= nowMs) {
    const next = new Date(Date.UTC(n.year, n.month - 1, n.day + 1))
    t = zonedTimeMs(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), h, m)
  }
  return t
}

export function spanAt<T extends { start: number; end: number }>(list: T[], tMs: number): T | null {
  let lo = 0
  let hi = list.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (list[mid].start <= tMs) lo = mid
    else hi = mid - 1
  }
  const s = list[lo]
  return s && s.start <= tMs && tMs < s.end ? s : null
}

const FEELS_DIFF_C = 2
const CALM_KMH = 10
const GUST_MIN_KMH = 35
const GUST_RATIO = 1.5
const STRONG_GUST_KMH = 50
const WIND_FROM = ['du nord', 'de nord-est', "d'est", 'de sud-est', 'du sud', 'de sud-ouest', "d'ouest", 'de nord-ouest']

export function conditionsAt(conditions: ConditionSpan[], nowMs: number): Conditions | null {
  const c = spanAt(conditions, nowMs)
  if (!c) return null
  return { tempC: c.tempC, feelsC: c.feelsC, windKmh: c.windKmh, windFrom: c.windFrom, gustKmh: c.gustKmh }
}

export function windWord(deg: number): string {
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8
  return WIND_FROM[i]
}

function round5(v: number): number {
  return Math.round(v / 5) * 5
}

function fmtTempC(v: number): string {
  return Math.round(v) + ' °C'
}

export function relativeWindWord(windFrom: number, headingDeg: number): string {
  const apart = Math.abs((((windFrom - headingDeg) % 360) + 540) % 360 - 180)
  if (apart <= 45) return 'de face'
  if (apart >= 135) return 'de dos'
  return 'de travers'
}

export function fmtConditions(c: Conditions, headingDeg: number | null = null): ConditionsText {
  const feels = Math.abs(c.feelsC - c.tempC) >= FEELS_DIFF_C ? ', ressenti ' + Math.round(c.feelsC) : ''
  const temp = fmtTempC(c.tempC) + feels
  const wind = round5(c.windKmh)
  const gust = round5(c.gustKmh)
  const strong = c.gustKmh >= STRONG_GUST_KMH
  const gusts = c.gustKmh >= GUST_MIN_KMH && c.gustKmh >= GUST_RATIO * c.windKmh ? ', rafales ' + gust : ''
  if (wind < CALM_KMH && !gusts) return { temp, wind: 'calme', strong: false }
  const from = c.windFrom === null || strong ? ''
    : (headingDeg === null ? windWord(c.windFrom) : relativeWindWord(c.windFrom, headingDeg)) + ' '
  return { temp, wind: from + Math.max(wind, CALM_KMH) + ' km/h' + gusts, strong }
}

export function shortNote(text: string): string {
  const t = text.replace(/\.$/, '').replace(/^Risque de verglas/, 'verglas').replace(/^(Nuit|Jour)( demain| [a-z]+)? à /, '$1$2 ')
  return t.charAt(0).toLowerCase() + t.slice(1)
}

export const FREEZING_MIN_PCT = 30
export const FREEZING_STRONG_PCT = 60
const NOTE_RANK: Record<WeatherNoteInfo['kind'], number> = { brouillard: 1, risque: 2, neige: 4, verglacant: 5, orage: 6 }
const STORM_RISK_RANK = 3
const FOG_WORDS = ['', 'Bancs de brouillard', 'Brouillard', 'Brouillard dense']
const FOG_PLAIN = 2

function fogLevel(h: MfHour): number {
  const d = h.desc.toLowerCase()
  if (!d.includes('brouillard') || d.startsWith('brume')) return 0
  return d.includes('dense') ? 3 : d.includes('bancs') ? 1 : FOG_PLAIN
}

const isStormRisk = (h: MfHour): boolean => h.desc.toLowerCase().startsWith('risque')
const noteRank = (w: WeatherNoteInfo): number => (w.kind === 'orage' && w.level === 0 ? STORM_RISK_RANK : NOTE_RANK[w.kind])

export const isSnowHour = (h: MfHour): boolean => h.snowCm > 0 || h.desc.toLowerCase().includes('neige')

function tripHours(trip: Trip, pos: number): MfHour[] | null {
  const hours = trip.hours
  if (!hours) return null
  return (trip.hasDest && pos > (TRIP_POSITIONS - 1) / 2 ? hours[1] : hours[0]) ?? null
}

function snowAtTrip(trip: Trip, pos: number, tMs: number): boolean {
  const h = tripHours(trip, pos)?.find((x) => x.start <= tMs && tMs < x.end)
  return !!h && isSnowHour(h)
}

function snowOnTrip(trip: Trip, ends: number[], fromMs: number, endMs: number): boolean {
  return ends.some((e) => (trip.hours?.[e] ?? []).some((h) => h.end > fromMs && h.start < endMs && isSnowHour(h)))
}

export function weatherNoteAt(fc: MfForecast, fromMs: number): WeatherNoteInfo | null {
  const endMs = timelineEndMs(fromMs)
  const hours = fc.hours.filter((h) => h.end > fromMs && h.start < endMs)
  const info = (h: MfHour, kind: WeatherNoteInfo['kind']): WeatherNoteInfo => ({ kind, time: Math.max(h.start, fromMs), now: h.start <= fromMs, pct: 0 })
  const storms = hours.filter((h) => h.desc.toLowerCase().includes('orage'))
  const storm = storms.find((h) => !isStormRisk(h))
  if (storm) return info(storm, 'orage')
  const ice = hours.find((h) => h.desc.toLowerCase().includes('vergla'))
  if (ice) return info(ice, 'verglacant')
  const snow = hours.find(isSnowHour)
  if (snow) return info(snow, 'neige')
  if (storms.length) return { ...info(storms[0], 'orage'), level: 0 }
  let worst: MfHazard | null = null
  for (const hz of fc.hazards) {
    if (hz.end > fromMs && hz.start < endMs && (!worst || hz.freezingPct > worst.freezingPct)) worst = hz
  }
  if (worst && worst.freezingPct >= FREEZING_MIN_PCT) return { kind: 'risque', time: worst.start, now: true, pct: worst.freezingPct }
  const level = Math.max(0, ...hours.map(fogLevel))
  const fog = hours.find((h) => level > 0 && fogLevel(h) === level)
  if (!fog) return null
  const word = fog.desc.toLowerCase().includes('givrant') ? 'Brouillard givrant' : FOG_WORDS[level]
  if (level < FOG_PLAIN) return { ...info(fog, 'brouillard'), level, word }
  let last = fc.hours.indexOf(fog)
  while (last + 1 < fc.hours.length && fogLevel(fc.hours[last + 1]) >= level && fc.hours[last + 1].start === fc.hours[last].end) last++
  const lifts = last + 1 < fc.hours.length ? fc.hours[last].end : undefined
  return { ...info(fog, 'brouillard'), until: lifts, level, word }
}

function worseNote(a: WeatherNoteInfo, b: WeatherNoteInfo): boolean {
  if (noteRank(b) !== noteRank(a)) return noteRank(b) > noteRank(a)
  if (b.kind === 'risque') return b.pct > a.pct
  if (b.kind === 'brouillard' && b.level !== a.level) return (b.level ?? 0) > (a.level ?? 0)
  if (b.now !== a.now) return b.now
  return b.time < a.time
}

export function fmtWeatherNote(w: WeatherNoteInfo, nowMs: number, where = ''): InfoText {
  if (w.kind === 'risque') {
    return { text: 'Risque de verglas' + where + ' ' + Math.round(w.pct) + ' %.', strong: w.pct >= FREEZING_STRONG_PCT }
  }
  const stormRisk = w.kind === 'orage' && w.level === 0
  const word = { orage: stormRisk ? 'Risque d\'orage' : 'Orage', verglacant: 'Pluie verglaçante', neige: 'Neige', brouillard: w.word ?? FOG_WORDS[FOG_PLAIN] }[w.kind]
  const isNow = w.now && w.time <= nowMs + STEP_5MIN_MS
  const when = w.kind === 'brouillard' && w.now && w.until !== undefined ? ' jusqu\'à ' + fmtDayHM(w.until, nowMs)
    : isNow ? ' en ce moment' : ' vers ' + fmtDayHM(w.time, nowMs)
  return { text: word + where + when + '.', strong: w.kind === 'verglacant' || (w.kind === 'orage' && !stormRisk) }
}

export function weatherNote(a: MfForecast | null, b: MfForecast | null, hasDest: boolean, fromMs: number, nowMs = fromMs): WeatherNote | null {
  const wa = a ? weatherNoteAt(a, fromMs) : null
  const wb = hasDest && b ? weatherNoteAt(b, fromMs) : null
  const noted = (w: WeatherNoteInfo, where: string): WeatherNote => ({ ...fmtWeatherNote(w, nowMs, where), kind: w.kind })
  if (wa && wb) {
    return worseNote(wa, wb) ? noted(wb, ' à l\'arrivée') : noted(wa, ' au départ')
  }
  if (wa) return noted(wa, hasDest ? ' au départ' : '')
  if (wb) return noted(wb, ' à l\'arrivée')
  return null
}

export const MF_MIN_HOURLY_H = 12

// fin de la zone au pas horaire (ou plus fin) qui couvre maintenant sans trou
export function hourlyEndMs(rain: Slot[], nowMs: number): number {
  const first = spanAt(rain, nowMs)
  if (!first) return 0
  let end = first.end
  for (let i = rain.indexOf(first) + 1; i < rain.length; i++) {
    const s = rain[i]
    if (s.start !== end || s.end - s.start > HOUR_MS) break
    end = s.end
  }
  return end
}

export function isMfPointUsable(fc: MfForecast, nowMs: number): boolean {
  return !!fc.country && fc.country.startsWith('FR') && hourlyEndMs(fc.point.rain, nowMs) >= nowMs + MF_MIN_HOURLY_H * HOUR_MS
}

function slotsEndMs(slots: Slot[]): number {
  return slots.length ? slots[slots.length - 1].end : 0
}

function mfEntryAt(mf: MfEntry[] | null, tMs: number): MfEntry | null {
  return mf ? spanAt(mf, tMs) : null
}

function slotAt(slots: Slot[], tMs: number): Slot | null {
  return spanAt(slots, tMs)
}

// niveaux MF pluie dans l'heure (1 sec, 2 faible, 3 moderee, 4 forte) ramenes a l'echelle
// mm / 15 min de la palette, seule unite du verdict et de la timeline
export function mfLevelMm(level: number): number {
  const table = palette.mfLevelMm
  return table[Math.max(0, Math.min(level, table.length - 1))]
}

function mmAtMs(slots: Slot[], mf: MfEntry[] | null, tMs: number): number | null {
  const e = mfEntryAt(mf, tMs)
  if (e) return mfLevelMm(e.level)
  const s = slotAt(slots, tMs)
  return s ? s.mm : null
}

const FRAME_TOL_MS = 7.5 * 60000

function sampleNear(samples: FrameSample[] | null, tMs: number): FrameSample | null {
  if (!samples || !samples.length) return null
  let lo = 0
  let hi = samples.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (samples[mid].time < tMs) lo = mid + 1
    else hi = mid
  }
  let best = samples[lo]
  if (lo > 0 && Math.abs(samples[lo - 1].time - tMs) < Math.abs(best.time - tMs)) best = samples[lo - 1]
  return Math.abs(best.time - tMs) <= FRAME_TOL_MS ? best : null
}

function posIndex(trip: Trip, k: number, n: number): number {
  const last = trip.positions.length - 1
  return last === 0 || n === 0 ? 0 : Math.round((k / n) * last)
}

function endOf(trip: Trip, pos: number): 0 | 1 | null {
  const last = trip.positions.length - 1
  if (pos === 0) return 0
  if (pos === last) return 1
  return null
}

function mmAtTrip(trip: Trip, pos: number, tMs: number): number | null {
  const end = endOf(trip, pos)
  if (end !== null) return mmAtMs(trip.slots[end], trip.mf[end], tMs)
  const f = sampleNear(trip.samples, tMs)
  const mm = f ? f.mm[pos] : null
  if (mm !== null && mm !== undefined) return mm
  const near = pos * 2 < trip.positions.length - 1 ? 0 : 1
  const s = slotAt(trip.slots[near], tMs)
  return s ? s.mm : null
}

export interface WindowMax {
  mm: number
  pos: number
  time: number
}


// le premier pas MF demarre au prochain multiple de 5 min : il compte pour le depart
function startStepMm(trip: Trip, fromMs: number, endMs: number): number | null {
  const t = next5min(fromMs)
  return t < endMs ? mmAtTrip(trip, 0, t) : null
}

function maxMmWindow(trip: Trip, startMs: number, durMin: number): WindowMax | null {
  const n = Math.max(1, Math.round(durMin / 5))
  const endMs = startMs + durMin * 60000
  const start = startStepMm(trip, startMs, endMs)
  let best: WindowMax | null = null
  for (let k = 0; k <= n; k++) {
    const t = k < n ? startMs + k * STEP_5MIN_MS : endMs - 1
    const pos = posIndex(trip, k, n)
    const mm = mmAtTrip(trip, pos, t)
    if (mm === null) return null
    if (!best || mm > best.mm) best = { mm, pos, time: k < n ? t : endMs }
  }
  if (!best) return null
  if (start !== null && start > best.mm) best = { mm: start, pos: 0, time: next5min(startMs) }
  return best
}

function isDryWindowMs(trip: Trip, startMs: number, durMin: number): boolean {
  const w = maxMmWindow(trip, startMs, durMin)
  return w !== null && w.mm < WET_MM
}

function next5min(t: number): number {
  return (Math.floor(t / STEP_5MIN_MS) + 1) * STEP_5MIN_MS
}

function endsEndMs(trip: Trip): number {
  return Math.max(slotsEndMs(trip.slots[0]), trip.hasDest ? slotsEndMs(trip.slots[1]) : 0)
}

function firstWetMs(trip: Trip, fromMs: number): number {
  const endMs = Math.min(fromMs + 48 * HOUR_MS, endsEndMs(trip))
  for (let t = fromMs; t < endMs; t = next5min(t)) {
    const a = mmAtMs(trip.slots[0], trip.mf[0], t)
    if (a !== null && a >= WET_MM) return t
    if (trip.hasDest) {
      const b = mmAtMs(trip.slots[1], trip.mf[1], t)
      if (b !== null && b >= WET_MM) return t
    }
  }
  return -1
}

function firstWetOnTrip(trip: Trip, fromMs: number, durMin: number): WindowMax | null {
  const n = Math.max(1, Math.round(durMin / 5))
  const endMs = fromMs + durMin * 60000
  const probes: number[] = []
  for (let t = fromMs; t < endMs; t = next5min(t)) probes.push(t)
  probes.push(endMs - 1)
  for (const t of probes) {
    const k = t === endMs - 1 ? n : Math.min(n, Math.round((t - fromMs) / STEP_5MIN_MS))
    const pos = posIndex(trip, k, n)
    const mm = mmAtTrip(trip, pos, t)
    if (mm !== null && mm >= WET_MM) return { mm, pos, time: k === n ? endMs : t }
    if (pos !== 0 && t === next5min(fromMs)) {
      const start = mmAtTrip(trip, 0, t)
      if (start !== null && start >= WET_MM) return { mm: start, pos: 0, time: t }
    }
  }
  return null
}

function nextWetDepartureMs(trip: Trip, fromMs: number, durMin: number): number {
  const endMs = Math.min(fromMs + 48 * HOUR_MS, endsEndMs(trip))
  for (let t = fromMs; t < endMs; t = next5min(t)) {
    const w = maxMmWindow(trip, t, durMin)
    if (w === null) return -1
    if (w.mm >= WET_MM) return t
  }
  return -1
}

function nextDryDepartureMs(trip: Trip, fromMs: number, durMin: number): number {
  const endMs = Math.min(fromMs + 48 * HOUR_MS, endsEndMs(trip))
  for (let t = fromMs; t < endMs; t = next5min(t)) {
    if (isDryWindowMs(trip, t, durMin)) return t
  }
  return -1
}

// lame d'eau quasi observee au-dessus du depart : derniere frame passee, confirmee par la
// precedente (une pluie reelle persiste d'une image a l'autre, un parasite isole non)
export function radarNowMm(samples: FrameSample[] | null): number | null {
  if (!samples) return null
  const past = samples.filter((f) => f.past)
  const last = past[past.length - 1]
  if (!last) return null
  const mm = last.mm[0]
  if (mm === null || mm === undefined) return null
  const prev = past[past.length - 2]
  if (mm >= WET_MM && prev) {
    const confirm = prev.mm[0]
    if (confirm !== null && confirm !== undefined && confirm < WET_MM) return confirm
  }
  return mm
}

function whereWord(trip: Trip, pos: number): string {
  if (!trip.hasDest) return ''
  const end = endOf(trip, pos)
  return end === 0 ? ' au départ' : end === 1 ? ' à l\'arrivée' : ' en route'
}

function stepName(mm15: number): string | null {
  let name: string | null = null
  for (const s of palette.steps) {
    if (mm15 >= s.mm) name = s.name
  }
  return name
}

export function intensityColor(mm15: number): string | null {
  const name = stepName(mm15)
  return name ? 'var(--color-' + name + ')' : null
}

export function intensityHex(mm15: number): string | null {
  const name = stepName(mm15)
  return palette.steps.find((s) => s.name === name)?.hex ?? null
}


const INTENSITY_WORDS: Record<string, string> = {
  traces: 'traces', bruine: 'bruine', legere: 'pluie légère', modere: 'pluie modérée',
  fort: 'pluie forte', tresfort: 'pluie très forte', grele: 'grêle',
}

export function intensityWord(mm15: number): string {
  return INTENSITY_WORDS[stepName(mm15) ?? ''] ?? 'sec'
}

export function fmtMm(v: number): string {
  return (v >= 10 ? Math.round(v).toString() : v.toFixed(1)).replace('.', ',') + '\u00a0mm'
}

function cellTitle(t: number, mm15: number): string {
  return fmtHM(t) + ' à ' + fmtHM(t + STEP_5MIN_MS) + ' : ' + intensityWord(mm15)
    + (mm15 >= WET_MM ? ', ' + fmtMm(mm15) + ' par quart d\'heure' : '')
}

export interface TimelineCell {
  start: number
  mm: number
  wet: boolean
  color: string | null
  title: string
}

// vue unique des 2 prochaines heures en cases de 5 min, memes sources et meme priorite
// que le verdict (MF pluie dans l'heure d'abord, Open-Meteo au-dela), pour que la carte
// timeline ne puisse jamais contredire le OUI/NON
export function timelineCells(trip: Trip, nowMs: number, tripMin: number): TimelineCell[] {
  const firstMs = Math.floor(nowMs / STEP_5MIN_MS) * STEP_5MIN_MS
  const cells: TimelineCell[] = []
  if (trip.hasDest) {
    for (let i = 0; i < TIMELINE_CELLS; i++) {
      const t = firstMs + i * STEP_5MIN_MS
      const w = maxMmWindow(trip, i === 0 ? nowMs : t, tripMin)
      if (!w) break
      cells.push({
        start: t,
        mm: w.mm,
        wet: w.mm >= WET_MM,
        color: intensityColor(w.mm),
        title: 'Départ à ' + fmtHM(t) + ' : ' + intensityWord(w.mm) + (w.mm >= WET_MM ? ', au plus ' + fmtMm(w.mm) + ' par quart d\'heure sur le trajet' : ' sur tout le trajet'),
      })
    }
    return cells
  }
  const [slots, mf] = [trip.slots[0], trip.mf[0]]
  for (let i = 0; i < TIMELINE_CELLS; i++) {
    const t = firstMs + i * STEP_5MIN_MS
    const e = mfEntryAt(mf, t)
    if (e) {
      const mm = mfLevelMm(e.level)
      cells.push({ start: t, mm, wet: mm >= WET_MM, color: intensityColor(mm), title: fmtHM(t) + ' à ' + fmtHM(t + STEP_5MIN_MS) + ' : ' + e.desc.toLowerCase() + ' (Météo-France pluie dans l\'heure)' })
      continue
    }
    const s = slotAt(slots, t)
    if (!s) break
    cells.push({
      start: t,
      mm: s.mm,
      wet: s.mm >= WET_MM,
      color: intensityColor(s.mm),
      title: cellTitle(t, s.mm),
    })
  }
  return cells
}

export interface DayCell {
  start: number
  mm: number
  maxMm15: number
  wetAt: number | null
  pct: number
  probaStart: number
  showerKnown: boolean
}

export function nextWetSlotMs(rain: Slot[], fromMs: number, untilMs: number): number {
  for (const s of rain) {
    if (s.end <= fromMs) continue
    if (s.start >= untilMs) break
    if (s.mm >= WET_MM) return Math.max(s.start, fromMs)
  }
  return -1
}

// prend le relais de la timeline 2 h : cumuls horaires recalcules depuis les memes slots
// que lit le verdict au-dela de l'heure MF, coherence par construction
export function dayCells(fc: PointForecast | null, nowMs: number): DayCell[] {
  if (!fc) return []
  const firstHourMs = Math.floor(timelineEndMs(nowMs) / HOUR_MS) * HOUR_MS
  const cells: DayCell[] = []
  for (let i = 0; i < 24; i++) {
    const h0 = firstHourMs + i * HOUR_MS
    const h1 = h0 + HOUR_MS
    let mm = 0
    let maxMm15 = 0
    let covered = 0
    let wetAt: number | null = null
    for (const s of fc.rain) {
      if (s.end <= h0 || s.start >= h1) continue
      const overlapMin = (Math.min(s.end, h1) - Math.max(s.start, h0)) / 60000
      covered += overlapMin
      mm += s.mm * overlapMin / INTENSITY_MIN
      maxMm15 = Math.max(maxMm15, s.mm)
      if (wetAt === null && s.mm >= WET_MM) wetAt = Math.max(s.start, h0)
    }
    if (covered < 60) break
    const proba = spanAt(fc.proba, h0)
    const tranche = proba ?? { start: h0, end: h1 }
    cells.push({
      start: h0, mm, maxMm15, wetAt, pct: proba?.pct ?? 0, probaStart: tranche.start,
      showerKnown: showerKnown(fc.rain, tranche.start, tranche.end),
    })
  }
  return cells
}

export const OUTLOOK_DAYS = 4
export const OUTLOOK_DEFAULT_MIN = [8 * 60, 18 * 60]
const OUTLOOK_STEP_MIN = 30
const OUTLOOK_RANGES = [[4 * 60, 12 * 60], [12 * 60 + 30, 23 * 60]]
export const OUTLOOK_CHOICES = OUTLOOK_RANGES.map(([from, to]) =>
  Array.from({ length: (to - from) / OUTLOOK_STEP_MIN + 1 }, (_, i) => from + i * OUTLOOK_STEP_MIN))
export const SHOWER_KNOWN_MM = 0.05
const OUTLOOK_SHOWER_SPAN_MS = 3 * HOUR_MS
const OUTLOOK_SHOWER_PCT = 40
const OUTLOOK_SHOWER_PCT_LONG = 60
const OUTLOOK_WET_CUMUL_MM = 0.3
const OUTLOOK_RAIN_CUMUL_MM = 3

export interface OutlookCell {
  time: number
  state: VerdictView['state']
  showerMaxMm: number
}

export interface OutlookDay {
  time: number
  cells: OutlookCell[]
}

export function fmtClockMin(min: number): string {
  const m = min % 60
  return Math.floor(min / 60) + 'h' + (m ? String(m).padStart(2, '0') : '')
}

export function outlookMinutesOf(raw: unknown): number[] {
  return OUTLOOK_CHOICES.map((choices, i) => {
    const v = Array.isArray(raw) ? raw[i] : null
    return choices.includes(v) ? v : OUTLOOK_DEFAULT_MIN[i]
  })
}

const isTranche = (s: Slot) => s.end - s.start > HOUR_MS

function cumulMm(slots: Slot[], fromMs: number, toMs: number, wholeTranches = false): number {
  let mm = 0
  for (const s of slots) {
    const overlap = Math.min(s.end, toMs) - Math.max(s.start, fromMs)
    if (overlap <= 0) continue
    mm += (s.mm * (wholeTranches && isTranche(s) ? s.end - s.start : overlap)) / (INTENSITY_MIN * 60000)
  }
  return mm
}

// une tranche Meteo-France de 3 ou 6 h compte pour son cumul entier : au prorata, le meme cumul
// passerait ou non le seuil selon l'heure choisie a l'interieur de la tranche
export function showerKnown(slots: Slot[], fromMs: number, toMs: number): boolean {
  return cumulMm(slots, fromMs, toMs, true) >= SHOWER_KNOWN_MM
}

const STATE_RANK: VerdictView['state'][] = ['oui', 'bof', 'pluie']

// au-dela d'environ 36 h Meteo-France donne la pluie par tranches de 3 puis 6 h : l'intensite
// d'un creneau y est une moyenne, on juge donc la tranche sur son cumul et non sur les seuils du verdict
function outlookState(trip: Trip, ends: number[], time: number, tripMin: number): VerdictView['state'] {
  const endMs = time + tripMin * 60000
  const spans = ends.flatMap((e) => trip.slots[e].filter((s) => s.end > time && s.start < endMs))
  const tranches = spans.filter(isTranche)
  let rank = 0
  if (tranches.length < spans.length || !spans.length) {
    const w = maxMmWindow(trip, time, tripMin)
    if (!w) return 'inconnu'
    rank = w.mm < WET_MM ? 0 : w.mm < LIGHT_MAX_MM ? 1 : 2
  }
  if (tranches.length) {
    const cumul = Math.max(...tranches.map((s) => cumulMm([s], s.start, s.end)))
    rank = Math.max(rank, cumul < OUTLOOK_WET_CUMUL_MM ? 0 : cumul < OUTLOOK_RAIN_CUMUL_MM ? 1 : 2)
  }
  return STATE_RANK[rank]
}

export function outlookDays(
  trip: Trip,
  probas: (ProbaSpan[] | null)[],
  tripMin: number,
  nowMs: number,
  minutes = OUTLOOK_DEFAULT_MIN,
): OutlookDay[] {
  const today = clockParts(nowMs)
  const ends = trip.hasDest ? [0, 1] : [0]
  const days: OutlookDay[] = []
  for (let d = 1; d <= OUTLOOK_DAYS; d++) {
    const cells = minutes.map((min): OutlookCell => {
      const time = zonedTimeMs(today.year, today.month, today.day + d, Math.floor(min / 60), min % 60)
      const rainState = outlookState(trip, ends, time, tripMin)
      const state = rainState !== 'oui' && rainState !== 'inconnu' && snowOnTrip(trip, ends, time, time + tripMin * 60000) ? 'neige' : rainState
      const until = time + OUTLOOK_SHOWER_SPAN_MS
      const shower = state === 'oui' && ends.some((e) => (probas[e] ?? []).some((p) =>
        p.end > time && p.start < until
        && p.pct >= (p.end - p.start > OUTLOOK_SHOWER_SPAN_MS ? OUTLOOK_SHOWER_PCT_LONG : OUTLOOK_SHOWER_PCT)
        && showerKnown(trip.slots[e], Math.max(p.start, time), Math.min(p.end, until))))
      const cumul = Math.max(...ends.map((e) => cumulMm(trip.slots[e], time, until)))
      return { time, state, showerMaxMm: shower ? Math.max(1, Math.round(cumul)) : 0 }
    })
    if (cells.every((c) => c.state === 'inconnu')) break
    days.push({ time: cells[0].time, cells })
  }
  return days
}

function soonWord(wetT: number, nowMs: number, departNow: boolean): string {
  const delayMin = Math.round((wetT - nowMs) / 60000)
  return departNow && delayMin >= 1 && delayMin <= TIMELINE_CELLS * 5
    ? 'Dans ' + fmtMinutes(delayMin) + ', vers ' + fmtDayHM(wetT, nowMs)
    : 'Prévue vers ' + fmtDayHM(wetT, nowMs)
}

export function computeVerdict(
  trip: Trip,
  tripMin: number,
  nowMs: number,
  fetchedAtMs: number | null,
  departMs = nowMs,
): VerdictView {
  const stale = fetchedAtMs !== null && nowMs - fetchedAtMs > STALE_MS
  const departNow = departMs < nowMs + STEP_5MIN_MS
  if (slotsEndMs(trip.slots[0]) <= departMs || stale) {
    if (!stale && !departNow && slotsEndMs(trip.slots[0]) > nowMs) {
      return { state: 'inconnu', big: '?', sub: 'Pas de prévision si loin', detail: 'Choisis un départ plus proche.' }
    }
    return {
      state: 'inconnu',
      big: '?',
      sub: stale ? 'Données trop anciennes' : 'Pas de données',
      detail: 'Actualise quand tu as du réseau.',
    }
  }
  // MF pluie dans l'heure (radar controle qualite par Meteo-France) fait autorite sur le
  // "maintenant" : l'echantillonnage de la lame d'eau (frames PIAF passees) ne sert de
  // detecteur de pluie que quand MF ne repond pas.
  // Le premier pas MF demarre au prochain multiple de 5 min, d'ou la tolerance en amont
  const mf = trip.mf[0]
  const mfCoversNow = !!mf && mf.length > 0
    && departMs >= mf[0].start - 2 * STEP_5MIN_MS && departMs < mf[mf.length - 1].end
  const radarMm = mfCoversNow || !departNow ? null : radarNowMm(trip.samples)
  const tripW = maxMmWindow(trip, departMs, tripMin)
  if (tripW === null) {
    return {
      state: 'inconnu',
      big: '?',
      sub: 'Données incomplètes',
      detail: 'Il manque la prévision sur une partie du trajet, actualise dans un moment.',
    }
  }
  const tripMm = tripW.mm
  const worstMm = Math.max(tripMm, radarMm ?? 0)
  const firstWet = trip.hasDest ? nextWetDepartureMs(trip, departMs, tripMin) : firstWetMs(trip, departMs)
  if (worstMm < WET_MM) {
    return {
      state: 'oui',
      big: 'OUI',
      sub: '',
      detail: firstWet < 0 ? '' : 'Sec jusqu\'à ' + fmtDayHM(firstWet, nowMs) + ' environ.',
    }
  }
  const nowMm = Math.max(mmAtTrip(trip, 0, departMs) ?? 0, startStepMm(trip, departMs, departMs + tripMin * 60000) ?? 0, radarMm ?? 0)
  const rainingNow = nowMm >= WET_MM
  const wet = firstWetOnTrip(trip, departMs, tripMin)
  const wetT = wet ? wet.time : firstWet
  const where = wet ? whereWord(trip, wet.pos) : ''
  const depMs = nextDryDepartureMs(trip, departMs, tripMin)
  const noDryWindow = 'Pas de fenêtre sèche trouvée d\'ici ' + fmtDayHM(endsEndMs(trip), nowMs) + ' (fin des prévisions).'
  // bruine ou pluie faible seulement sur le trajet : ca se roule avec une veste, l'etat
  // PLUIE est reserve a la vraie pluie
  const radarOnly = tripMm < WET_MM
  const unforeseen = 'Averse non prévue, reviens voir quand elle passe.'
  const sub = rainingNow || wetT < 0
    ? (departNow ? 'En ce moment' : 'Au départ')
    : soonWord(wetT, nowMs, departNow) + where
  const snow = rainingNow || wetT < 0 || !wet ? snowAtTrip(trip, 0, departMs) : snowAtTrip(trip, wet.pos, Math.min(wetT, departMs + tripMin * 60000 - 1))
  const asSnow = (v: VerdictView): VerdictView => (snow ? { ...v, state: 'neige', big: 'NEIGE' } : v)
  if (worstMm < LIGHT_MAX_MM) {
    return asSnow({
      state: 'bof',
      big: 'BRUINE',
      sub,
      detail: radarOnly ? unforeseen
        : depMs < 0 ? noDryWindow : 'Prochain départ au sec : ' + fmtDayHM(depMs, nowMs) + '.',
    })
  }
  if (radarOnly) {
    return asSnow({
      state: 'pluie',
      big: 'PLUIE',
      sub: 'En ce moment, vue au radar',
      detail: unforeseen,
    })
  }
  if (depMs < 0) {
    return asSnow({ state: 'pluie', big: 'PLUIE', sub, detail: noDryWindow })
  }
  return asSnow({
    state: 'pluie',
    big: 'PLUIE',
    sub,
    detail: 'Prochain départ au sec : ' + fmtDayHM(depMs, nowMs) + '.',
  })
}
