import { computed, ref, watch } from 'vue'
import {
  cleanName,
  computeVerdict,
  coordsName,
  displayZone,
  estimatedTripMin,
  fmtDayHM,
  hourlyEndMs,
  inFranceBounds,
  isMfPointUsable,
  routeLabel,
  MAX_TRIP_MIN,
  MIN_TRIP_MIN,
  STEP_5MIN_MS,
  timelineCells,
  timelineEndMs,
  travelModeOf,
  outlookMinutesOf,
  tripPositions,
  type FrameSample,
  type MfEntry,
  type MfForecast,
  type Place,
  type PointForecast,
  type Slot,
  type TravelMode,
  type Trip,
  type VerdictView,
} from './lib/meteo'
import { track } from './lib/stats'
import { verdictImageDataUrl, type VerdictImageInput } from './lib/shareImage'
import {
  fetchForecastMF,
  fetchFutureRain,
  fetchRain,
  fetchWeather,
  forgetFrameImages,
  loadFrameImage,
  sampleFramePoints,
  type FutureRain,
} from './lib/api'
import { parseHHMM } from './lib/ics'

const KEY_TRIP = 'pleutpas.tripMin'
const KEY_PLACE = 'pleutpas.place'
const KEY_DEST = 'pleutpas.dest'
const KEY_CACHE = 'pleutpas.cache'
const KEY_SAVED = 'pleutpas.saved'
const KEY_RECENTS = 'pleutpas.recents'
const KEY_REMINDER = 'pleutpas.reminderTime'
const KEY_MODE = 'pleutpas.mode'
const KEY_OUTLOOK = 'pleutpas.outlook'
export const MAX_SAVED = 6
const MAX_RECENTS = 5
const FORECAST_TTL_MS = 15 * 60 * 1000

export function lsGet(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

export function lsSet(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* stockage indisponible */ }
}

function lsRemove(key: string): void {
  try { localStorage.removeItem(key) } catch { /* stockage indisponible */ }
}

function parsePlace(raw: unknown): Place | null {
  const p = raw as { name?: unknown; lat?: unknown; lon?: unknown } | null
  if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') return null
  if (!isFinite(p.lat) || !isFinite(p.lon) || !inFranceBounds(p.lat, p.lon)) return null
  const name = cleanName(p.name)
  return name ? { name, lat: p.lat, lon: p.lon } : null
}

function placeFromQuery(q: URLSearchParams, latKey: string, lonKey: string, nameKey: string): Place | null {
  const lat = parseFloat(q.get(latKey) ?? '')
  const lon = parseFloat(q.get(lonKey) ?? '')
  if (!isFinite(lat) || !isFinite(lon) || !inFranceBounds(lat, lon)) return null
  return { name: cleanName(q.get(nameKey)) || coordsName(lat, lon), lat, lon }
}

export interface SavedTrip {
  name: string
  place: Place
  dest: Place | null
  tripMin: number
}

function clampTrip(v: number): number {
  return Math.min(MAX_TRIP_MIN, Math.max(MIN_TRIP_MIN, v))
}

function loadSaved(): SavedTrip[] {
  let raw: unknown = null
  try { raw = JSON.parse(lsGet(KEY_SAVED) ?? 'null') } catch { /* entree corrompue */ }
  if (!Array.isArray(raw)) return []
  const out: SavedTrip[] = []
  for (const item of raw as { name?: unknown; place?: unknown; dest?: unknown; tripMin?: unknown }[]) {
    const place = parsePlace(item?.place)
    const name = cleanName(item?.name)
    if (!place || !name) continue
    out.push({ name, place, dest: parsePlace(item.dest), tripMin: clampTrip(Number(item.tripMin) || 15) })
    if (out.length === MAX_SAVED) break
  }
  return out
}

function loadRecents(): Place[] {
  let raw: unknown = null
  try { raw = JSON.parse(lsGet(KEY_RECENTS) ?? '[]') } catch { /* entree corrompue */ }
  if (!Array.isArray(raw)) return []
  return raw.map(parsePlace).filter((p): p is Place => p !== null).slice(0, MAX_RECENTS)
}

function loadPlaces(): [Place | null, Place | null] {
  const q = new URLSearchParams(location.search)
  const keys = ['lat', 'lon', 'nom', 'alat', 'alon', 'anom', 'fav']
  const fromUrl = keys.some((k) => q.has(k))
  if (fromUrl) history.replaceState(null, '', location.pathname)
  const fav = loadSaved()[parseInt(q.get('fav') ?? '', 10) - 1]
  if (fav) {
    lsSet(KEY_PLACE, JSON.stringify(fav.place))
    if (fav.dest) lsSet(KEY_DEST, JSON.stringify(fav.dest))
    else lsRemove(KEY_DEST)
    lsSet(KEY_TRIP, String(fav.tripMin))
    return [fav.place, fav.dest]
  }
  const urlPlace = placeFromQuery(q, 'lat', 'lon', 'nom')
  if (urlPlace) {
    const urlDest = placeFromQuery(q, 'alat', 'alon', 'anom')
    lsSet(KEY_PLACE, JSON.stringify(urlPlace))
    if (urlDest) lsSet(KEY_DEST, JSON.stringify(urlDest))
    else lsRemove(KEY_DEST)
    return [urlPlace, urlDest]
  }
  let place: Place | null = null
  let dest: Place | null = null
  try { place = parsePlace(JSON.parse(lsGet(KEY_PLACE) ?? 'null')) } catch { /* entree corrompue */ }
  try { dest = parsePlace(JSON.parse(lsGet(KEY_DEST) ?? 'null')) } catch { /* entree corrompue */ }
  if (!place) lsRemove(KEY_DEST)
  return [place, place ? dest : null]
}

const [initialPlace, initialDest] = loadPlaces()

function loadOutlookMin(): number[] {
  let raw: unknown = null
  try { raw = JSON.parse(lsGet(KEY_OUTLOOK) ?? 'null') } catch { /* entree corrompue */ }
  return outlookMinutesOf(raw)
}

function loadTrip(): number {
  return clampTrip(parseInt(lsGet(KEY_TRIP) ?? '', 10) || 15)
}

export const place = ref<Place | null>(initialPlace)
export const dest = ref<Place | null>(initialDest)
export const tripMin = ref(loadTrip())
export const saved = ref<SavedTrip[]>(loadSaved())
export const recents = ref<Place[]>(loadRecents())
export const reminderTime = ref(parseHHMM(lsGet(KEY_REMINDER) ?? '') ? (lsGet(KEY_REMINDER) as string) : '08:00')
export const travelMode = ref<TravelMode>(travelModeOf(lsGet(KEY_MODE)).value)
export const outlookMin = ref(loadOutlookMin())
export const forecast = ref<PointForecast | null>(null)
export const forecastDest = ref<PointForecast | null>(null)
export const fetchedAt = ref<number | null>(null)
export const rainMF = ref<MfEntry[] | null>(null)
export const rainMFDest = ref<MfEntry[] | null>(null)
export const forecastMF = ref<MfForecast | null>(null)
export const forecastMFDest = ref<MfForecast | null>(null)
export const forecastAt = ref<number | null>(null)
let forecastKey = ''
export const frameSamples = ref<FrameSample[] | null>(null)
export const radarPending = ref(false)
export const futureRain = ref<FutureRain | null>(null)
export const refreshing = ref(false)
export const nowTick = ref(Date.now())
export const recenterTick = ref(0)
export const departAt = ref<number | null>(null)
export const refMs = computed(() => (departAt.value !== null && departAt.value > nowTick.value ? departAt.value : nowTick.value))
export const frameMs = computed(() => (departAt.value !== null && departAt.value >= timelineEndMs(nowTick.value) ? departAt.value : nowTick.value))
watch(nowTick, (t) => { if (departAt.value !== null && departAt.value < t + STEP_5MIN_MS) departAt.value = null })

export function setDepartAt(ms: number | null): void {
  const was = departAt.value
  departAt.value = ms !== null && ms >= Date.now() + STEP_5MIN_MS ? ms : null
  if (was === null && departAt.value !== null) track('depart-choisi')
}

export const slots = computed<Slot[]>(() => forecast.value?.rain ?? [])
export const slotsDest = computed<Slot[]>(() => forecastDest.value?.rain ?? [])

export const trip = computed<Trip>(() => {
  const hasDest = dest.value !== null
  const p = place.value
  return {
    positions: p ? tripPositions(p, dest.value) : [],
    hasDest,
    mf: [rainMF.value, hasDest ? rainMFDest.value : rainMF.value],
    slots: [slots.value, hasDest ? slotsDest.value : slots.value],
    samples: frameSamples.value,
    hours: [forecastMF.value?.hours ?? null, (hasDest ? forecastMFDest.value : forecastMF.value)?.hours ?? null],
  }
})

export const verdict = computed<VerdictView>(() => {
  if (!forecast.value) {
    return refreshing.value
      ? { state: 'inconnu', big: '...', sub: 'Chargement', span: '', detail: '' }
      : { state: 'inconnu', big: '?', sub: 'Météo injoignable', span: '', detail: 'Vérifie ta connexion puis actualise.' }
  }
  if (radarPending.value && frameSamples.value === null) {
    return { state: 'inconnu', big: '...', sub: 'Vérification du radar', span: '', detail: '' }
  }
  return computeVerdict(trip.value, tripMin.value, nowTick.value, fetchedAt.value, refMs.value)
})

function hasFuture(fut: FutureRain | null): boolean {
  return !!fut && fut.frames.some(f => f.time * 1000 > Date.now())
}

function cacheKey(p: Place, d: Place | null): string {
  return p.lat + ',' + p.lon + (d ? '|' + d.lat + ',' + d.lon : '')
}

async function sampleFrames(
  fut: FutureRain | null,
  positions: Place[],
  hasDest: boolean,
  tripMin: number,
  publish: (samples: FrameSample[], done: boolean) => boolean,
): Promise<void> {
  if (!fut) {
    publish([], true)
    return
  }
  forgetFrameImages(new Set([...fut.past, ...fut.frames].map((f) => f.url)))
  const now = Date.now()
  const past = fut.past.slice(-2)
  const future = hasDest ? fut.frames.filter((f) => !fut.past.some((p) => p.time === f.time)) : []
  const wanted = [
    ...past.map((f) => ({ f, past: true })),
    ...future.map((f) => ({ f, past: false })),
  ].sort((a, b) => Math.abs(a.f.time * 1000 - now) - Math.abs(b.f.time * 1000 - now))
  wanted.forEach(({ f }) => { loadFrameImage(f.url).catch(() => undefined) })
  const urgentUntil = now + (tripMin + 10) * 60000
  const out: FrameSample[] = []
  let published = false
  for (let i = 0; i < wanted.length; i++) {
    const { f, past: isPast } = wanted[i]
    try {
      out.push({ time: f.time * 1000, past: isPast, mm: await sampleFramePoints(f, positions) })
    } catch { /* image illisible, on passe */ }
    const next = wanted[i + 1]
    if (!published && (!next || next.f.time * 1000 > urgentUntil)) {
      published = true
      if (!publish([...out].sort((a, b) => a.time - b.time), !next)) return
      if (!next) return
    }
  }
  publish(out.sort((a, b) => a.time - b.time), true)
}

let refreshSeq = 0
let lastRefreshAt = 0

export async function refresh(fromButton = false): Promise<void> {
  const seq = ++refreshSeq
  const p = place.value
  if (!p) return
  lastRefreshAt = Date.now()
  const d = dest.value
  const places = d ? [p, d] : [p]
  refreshing.value = true
  radarPending.value = true
  if (fromButton) recenterTick.value++
  const futP = fetchFutureRain().catch(() => null)
  const now = Date.now()
  const key = cacheKey(p, d)
  const settled = <T>(x: PromiseSettledResult<T | null>): T | null => (x.status === 'fulfilled' ? x.value : null)
  const complete = !!forecast.value && (!d || !!forecastDest.value)
  if (!fromButton && complete && forecastKey === key && forecastAt.value !== null && now - forecastAt.value < FORECAST_TTL_MS) {
    const [r, rd] = await Promise.allSettled([fetchRain(p), d ? fetchRain(d) : Promise.resolve(null)])
    if (seq !== refreshSeq) return
    if (r.status === 'fulfilled') rainMF.value = r.value.entries
    if (rd.status === 'fulfilled') rainMFDest.value = rd.value?.entries ?? null
    if (r.status === 'fulfilled' || rd.status === 'fulfilled') fetchedAt.value = Date.now()
  } else {
  const abroad = (m: MfForecast | null) => !!m?.country && !m.country.startsWith('FR')
  const earlyOm = places.filter((_, i) => abroad(i === 0 ? forecastMF.value : forecastMFDest.value))
  const earlyP = earlyOm.length ? fetchWeather(earlyOm, now).catch(() => null) : null
  const [r, rd, f, fd] = await Promise.allSettled([
    fetchRain(p),
    d ? fetchRain(d) : Promise.resolve(null),
    fetchForecastMF(p, now),
    d ? fetchForecastMF(d, now) : Promise.resolve(null),
  ])
  if (seq !== refreshSeq) return
  const rain = settled(r)
  const rainDest = settled(rd)
  const fc = f.status === 'fulfilled' ? f.value : forecastMF.value
  const fcDest = fd.status === 'fulfilled' ? fd.value : forecastMFDest.value
  const points: (PointForecast | null)[] = [fc, fcDest].slice(0, places.length)
    .map((m) => (m && isMfPointUsable(m, now) ? m.point : null))
  const needOm = places.filter((_, i) => !points[i])
  if (needOm.length) {
    const got = new Map<Place, PointForecast>()
    const early = earlyP ? await earlyP : null
    early?.forEach((pt, i) => got.set(earlyOm[i], pt))
    const missing = needOm.filter((pl) => !got.has(pl))
    const om = missing.length ? await fetchWeather(missing, now).catch(() => null) : null
    if (seq !== refreshSeq) return
    om?.forEach((pt, i) => got.set(missing[i], pt))
    points.forEach((pt, i) => { if (!pt) points[i] = got.get(places[i]) ?? null })
  }
  if (points[0]) {
    forecastAt.value = now
    forecastKey = key
    displayZone.value = points[0].timezone ?? undefined
    forecast.value = points[0]
    forecastDest.value = points[1] ?? null
    fetchedAt.value = Date.now()
    lsSet(KEY_CACHE, JSON.stringify({ v: 2, at: fetchedAt.value, key, forecasts: points }))
  } else if (!forecast.value) {
    try {
      const c = JSON.parse(lsGet(KEY_CACHE) ?? 'null')
      if (c && c.v === 2 && Array.isArray(c.forecasts) && c.key === key && c.forecasts[0]) {
        displayZone.value = c.forecasts[0].timezone ?? undefined
        forecast.value = c.forecasts[0]
        forecastDest.value = c.forecasts[1] ?? null
        fetchedAt.value = c.at
      }
    } catch { /* entree corrompue */ }
  }
  rainMF.value = rain?.entries ?? null
  rainMFDest.value = rainDest?.entries ?? null
  forecastMF.value = fc
  forecastMFDest.value = fcDest
  }
  const fut = await futP
  if (seq !== refreshSeq) return
  futureRain.value = hasFuture(fut) ? fut : (hasFuture(futureRain.value) ? futureRain.value : null)
  await sampleFrames(fut, tripPositions(p, d), d !== null, tripMin.value, (samples, done) => {
    if (seq !== refreshSeq) return false
    frameSamples.value = samples
    radarPending.value = false
    nowTick.value = Date.now()
    if (done) refreshing.value = false
    return true
  })
}

function resetData(): void {
  forecast.value = null
  forecastDest.value = null
  fetchedAt.value = null
  frameSamples.value = null
  forecastMF.value = null
  forecastMFDest.value = null
  forecastAt.value = null
  recenterTick.value++
  void refresh(false)
}

function addRecent(p: Place): void {
  recents.value = [p, ...recents.value.filter((r) => !samePlace(r, p))].slice(0, MAX_RECENTS)
  lsSet(KEY_RECENTS, JSON.stringify(recents.value))
}

function estimateTrip(a: Place, b: Place): number {
  return clampTrip(estimatedTripMin(a, b, travelModeOf(travelMode.value).kmh))
}

function adoptSavedTripMin(): void {
  const s = saved.value[savedIndex.value]
  if (s && s.tripMin !== tripMin.value) setTripMin(s.tripMin)
}

export function setPlace(p: Place): void {
  place.value = p
  lsSet(KEY_PLACE, JSON.stringify(p))
  addRecent(p)
  if (dest.value) setTripMin(estimateTrip(p, dest.value))
  adoptSavedTripMin()
  resetData()
}

export function setDest(d: Place | null): void {
  const p = place.value
  if (!p) return
  dest.value = d
  if (d) {
    lsSet(KEY_DEST, JSON.stringify(d))
    addRecent(d)
    setTripMin(estimateTrip(p, d))
    track('trajet')
  } else {
    lsRemove(KEY_DEST)
  }
  adoptSavedTripMin()
  resetData()
}

export function swapPlaces(): void {
  const d = dest.value
  const p = place.value
  if (!d || !p) return
  place.value = d
  dest.value = p
  lsSet(KEY_PLACE, JSON.stringify(d))
  lsSet(KEY_DEST, JSON.stringify(p))
  adoptSavedTripMin()
  resetData()
}

export const samePlace = (a: Place | null, b: Place | null): boolean => (!a && !b) || (!!a && !!b && a.lat === b.lat && a.lon === b.lon)

export const savedIndex = computed(() => saved.value.findIndex((s) => samePlace(s.place, place.value) && samePlace(s.dest, dest.value)))

function writeSaved(list: SavedTrip[]): void {
  saved.value = list
  lsSet(KEY_SAVED, JSON.stringify(list))
}

function patchSaved(i: number, patch: Partial<SavedTrip>): void {
  if (!saved.value[i]) return
  writeSaved(saved.value.map((s, k) => (k === i ? { ...s, ...patch } : s)))
}

export const canSave = computed(() => savedIndex.value < 0 && saved.value.length < MAX_SAVED)

export function saveCurrent(name: string): boolean {
  const p = place.value
  if (!p || !canSave.value) return false
  const entry: SavedTrip = { name: cleanName(name) || routeLabel(p, dest.value), place: p, dest: dest.value, tripMin: tripMin.value }
  writeSaved([...saved.value, entry])
  track('favori')
  return true
}

export function removeSaved(i: number): void {
  writeSaved(saved.value.filter((_, k) => k !== i))
}

export function insertSaved(i: number, s: SavedTrip): boolean {
  if (saved.value.length >= MAX_SAVED) return false
  if (saved.value.some((x) => samePlace(x.place, s.place) && samePlace(x.dest, s.dest))) return false
  const list = [...saved.value]
  list.splice(Math.min(i, list.length), 0, s)
  writeSaved(list)
  return true
}

export function renameSaved(i: number, name: string): void {
  const s = saved.value[i]
  if (s) patchSaved(i, { name: cleanName(name) || routeLabel(s.place, s.dest) })
}

export function setSavedTripMin(i: number, n: number): void {
  const v = clampTrip(n)
  if (i === savedIndex.value) setTripMin(v)
  patchSaved(i, { tripMin: v })
}

export function moveSavedUp(i: number): void {
  if (i < 1 || i >= saved.value.length) return
  const list = [...saved.value]
  ;[list[i - 1], list[i]] = [list[i], list[i - 1]]
  writeSaved(list)
}

export function replaceSavedWithCurrent(i: number): void {
  const p = place.value
  const s = saved.value[i]
  if (!p || !s || savedIndex.value >= 0) return
  const autoNamed = s.name === routeLabel(s.place, s.dest)
  patchSaved(i, { place: p, dest: dest.value, tripMin: tripMin.value, ...(autoNamed ? { name: routeLabel(p, dest.value) } : {}) })
  track('favori')
}

export function setTripMinByUser(n: number): void {
  const v = clampTrip(n)
  setTripMin(v)
  if (savedIndex.value >= 0) patchSaved(savedIndex.value, { tripMin: v })
}

export function setTravelMode(m: TravelMode): void {
  if (m === travelMode.value) return
  travelMode.value = m
  lsSet(KEY_MODE, m)
  if (place.value && dest.value && savedIndex.value < 0) setTripMin(estimateTrip(place.value, dest.value))
}

export function setOutlookMin(i: number, min: number): void {
  const next = outlookMinutesOf(outlookMin.value.map((v, k) => (k === i ? min : v)))
  outlookMin.value = next
  lsSet(KEY_OUTLOOK, JSON.stringify(next))
}

export function setReminderTime(v: string): void {
  if (!parseHHMM(v)) return
  reminderTime.value = v
  lsSet(KEY_REMINDER, v)
}

export function applySaved(i: number): void {
  const s = saved.value[i]
  if (!s) return
  if (samePlace(s.place, place.value) && samePlace(s.dest, dest.value)) {
    if (s.tripMin !== tripMin.value) setTripMin(s.tripMin)
    return
  }
  place.value = s.place
  dest.value = s.dest
  lsSet(KEY_PLACE, JSON.stringify(s.place))
  if (s.dest) lsSet(KEY_DEST, JSON.stringify(s.dest))
  else lsRemove(KEY_DEST)
  setTripMin(s.tripMin)
  resetData()
}

export function setTripMin(n: number): void {
  tripMin.value = n
  lsSet(KEY_TRIP, String(n))
}

const STALE_MS = 5 * 60 * 1000

function maybeRefresh(): boolean {
  if (!place.value || refreshing.value) return false
  const now = Date.now()
  if (now - lastRefreshAt <= STALE_MS) return false
  if (fetchedAt.value !== null && now - fetchedAt.value <= STALE_MS) return false
  void refresh(false)
  return true
}

export function verdictImageInput(): VerdictImageInput | null {
  const p = place.value
  if (!p || verdict.value.state === 'inconnu') return null
  return {
    verdict: verdict.value,
    label: routeLabel(p, dest.value),
    when: fmtDayHM(refMs.value, nowTick.value),
    cells: timelineCells(trip.value, frameMs.value, tripMin.value),
    snowy: verdict.value.state === 'neige',
  }
}

export function initStore(): void {
  lsRemove('pleutpas.basemap')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !maybeRefresh()) nowTick.value = Date.now()
  })
  setInterval(() => {
    nowTick.value = Date.now()
    if (document.visibilityState === 'visible') maybeRefresh()
  }, 60 * 1000)
  if (place.value) void refresh(false)
}

declare global {
  interface Window { __pp: Record<string, unknown> }
}
window.__pp = {
  place, dest, tripMin, forecast, forecastDest, fetchedAt, rainMF, rainMFDest, forecastMF, forecastMFDest,
  frameSamples, radarPending, refreshing, futureRain, slots, slotsDest, trip, nowTick, displayZone, departAt, refMs, forecastAt, saved, savedIndex, canSave, recents,
  refresh, setPlace, setDest, swapPlaces, setDepartAt, saveCurrent, applySaved, removeSaved, isMfPointUsable, hourlyEndMs,
  verdictImage: async () => { const i = verdictImageInput(); return i ? verdictImageDataUrl(i) : null },
}
