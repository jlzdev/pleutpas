<script setup lang="ts">
import { computed, ref } from 'vue'
import { departAt, dest, forecast, forecastMF, forecastMFDest, nowTick, refMs, setDepartAt, tripMin, verdict, verdictImageInput } from '../store'
import { bearingDeg, conditionsAt, fmtConditions, fmtDayHM, fmtMinutes, headlineParts, placeUrl, publicPlace, routeLabel, shortNote, verdictText, weatherNote, type Place } from '../lib/meteo'
import { SHARE_SVG } from '../lib/icons'
import { preloadLogo, renderVerdictImage, verdictFileName } from '../lib/shareImage'
import { track } from '../lib/stats'
import { showToast } from '../lib/toast'
import { sunNote } from '../lib/sun'
import DepartSheet from './DepartSheet.vue'
import DurationSheet from './DurationSheet.vue'

const props = defineProps<{ place: Place }>()

const conditions = computed(() => {
  if (!forecast.value || verdict.value.state === 'inconnu') return null
  const c = conditionsAt(forecast.value.conditions, refMs.value)
  if (!c) return null
  const d = dest.value
  return fmtConditions(c, d ? bearingDeg(props.place, d) : null)
})

const note = computed(() => (!forecast.value || verdict.value.state === 'inconnu'
  ? null
  : weatherNote(forecastMF.value, forecastMFDest.value, dest.value !== null, refMs.value, nowTick.value)))
const snowy = computed(() => verdict.value.state === 'neige' || note.value?.kind === 'neige')
const sun = computed(() => (!forecast.value || verdict.value.state === 'inconnu' ? null : sunNote(props.place, refMs.value, tripMin.value, nowTick.value)))

type Icon = 'temp' | 'wind' | 'night' | 'day' | 'alert' | 'snow'
interface Chip { icon: Icon; head: string; text: string }

const chips = computed<Chip[]>(() => {
  const out: Chip[] = []
  const c = conditions.value
  if (c) {
    out.push({ icon: 'temp', head: '', text: c.temp })
    out.push({ icon: 'wind', head: c.strong ? 'vent fort' : '', text: c.wind })
  }
  const n = note.value
  if (n && !(n.kind === 'neige' && verdict.value.state === 'neige')) {
    const text = shortNote(n.text)
    out.push({ icon: n.kind === 'neige' ? 'snow' : 'alert', head: n.strong ? text : '', text: n.strong ? '' : text })
  }
  if (sun.value) out.push({ icon: sun.value.text.startsWith('Jour') ? 'day' : 'night', head: '', text: shortNote(sun.value.text) })
  return out
})

const ICONS: Record<Icon, string> = {
  temp: 'M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z',
  wind: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8a2 2 0 1 1-2 2',
  night: 'M20 15A8 8 0 0 1 9 4a8 8 0 1 0 11 11z',
  day: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  alert: 'M12 3 2 20h20L12 3zm0 7v4m0 3v1',
  snow: 'M12 2v20M2 12h20M5 5l14 14M19 5 5 19',
}

const FLAKES = [
  { size: 150, style: 'left:-58px;top:-52px;transform:rotate(14deg)' },
  { size: 96, style: 'right:-38px;top:6px;transform:rotate(-8deg)' },
  { size: 58, style: 'left:60%;bottom:-20px;transform:rotate(22deg)' },
  { size: 42, style: 'left:30%;top:6px' },
]

const headline = computed(() => headlineParts(verdict.value))

const canShare = computed(() => verdict.value.state !== 'inconnu')

preloadLogo()

async function verdictFile(): Promise<File | null> {
  const input = verdictImageInput()
  if (!input) return null
  try {
    return new File([await renderVerdictImage(input)], verdictFileName(input), { type: 'image/png' })
  } catch {
    return null
  }
}

function download(file: File): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

type Attempt = 'ok' | 'aborted' | 'failed'

async function attempt(fn: () => Promise<void>): Promise<Attempt> {
  try {
    await fn()
    return 'ok'
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'aborted' : 'failed'
  }
}

async function shareVerdict(): Promise<void> {
  if (!canShare.value) return
  const d = dest.value
  const text = verdictText(verdict.value, routeLabel(props.place, d), refMs.value, nowTick.value)
  const url = placeUrl(publicPlace(props.place), d ? publicPlace(d) : null)
  const payload = text + '\n' + url
  const file = await verdictFile()
  if (file && navigator.canShare?.({ files: [file] })) {
    const r = await attempt(() => navigator.share({ files: [file], title: 'Pleut pas ?', text: payload }))
    if (r === 'ok') track('partage-image')
    if (r !== 'failed') return
  }
  if (navigator.share) {
    const r = await attempt(() => navigator.share({ title: 'Pleut pas ?', text, url }))
    if (r === 'ok') track('partage-verdict')
    if (r !== 'failed') return
  }
  if (file) download(file)
  const copied = (await attempt(() => navigator.clipboard.writeText(payload))) === 'ok'
  if (file || copied) track(file ? 'partage-image' : 'partage-verdict')
  showToast({
    text: file
      ? (copied ? 'Image téléchargée, texte copié.' : 'Image téléchargée.')
      : (copied ? 'Verdict copié, colle-le où tu veux.' : 'Partage indisponible sur cet appareil.'),
  })
}

const departText = computed(() => (departAt.value === null ? 'maintenant' : fmtDayHM(departAt.value, nowTick.value)))
const departOpen = ref(false)
const durationOpen = ref(false)
</script>

<template>
  <section
    class="relative flex min-h-[132px] flex-col justify-center overflow-hidden rounded-card px-3.5 py-4 text-center text-white transition-colors desk:min-h-[155px]"
    :class="{ 'v-oui': verdict.state === 'oui', 'v-bof': verdict.state === 'bof', 'v-pluie': verdict.state === 'pluie' || verdict.state === 'neige', 'v-inconnu': verdict.state === 'inconnu' }"
  >
    <template v-if="snowy">
      <svg
        v-for="f in FLAKES" :key="f.size" class="pointer-events-none absolute text-white opacity-[0.13]" :style="f.style"
        :width="f.size" :height="f.size" viewBox="-50 -50 100 100" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"
      >
        <path v-for="r in [0, 60, 120, 180, 240, 300]" :key="r" :transform="'rotate(' + r + ')'" d="M0 0V-45M0-31l-10-10M0-31l10-10M0-17l-7-7M0-17l7-7" />
      </svg>
  </template>
    <button
      v-if="canShare" type="button"
      class="absolute right-1 top-1 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-ctl text-white/80 active:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      aria-label="Partager le verdict" title="Partager le verdict" @click="shareVerdict"
    >
      <svg class="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path :d="SHARE_SVG"/></svg>
    </button>
    <div class="relative flex flex-1 flex-col justify-center">
      <div class="relative text-[clamp(34px,10.5vw,52px)] font-extrabold leading-none tracking-wide desk:text-[60px]">{{ verdict.big }}</div>
      <div v-if="headline.length" class="relative mt-1.5 text-sm leading-snug desk:text-[17px] [text-wrap:pretty]">
        <template v-for="n in headline" :key="n.text"><span :class="{ 'font-bold': n.strong }">{{ n.text }}</span>{{ n.sep }}</template>
      </div>
      <div class="relative mt-1 flex flex-wrap items-center justify-center whitespace-nowrap text-[13px] leading-none desk:text-[15px]">
        <button
          type="button" class="inline-flex cursor-pointer items-center gap-0.5 rounded-ctl px-1 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-white"
          :aria-label="'Heure de départ : ' + departText + ', changer'" @click="departOpen = true"
        >
          Départ {{ departText }}
          <svg class="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>
        </button>
        <button v-if="departAt !== null" type="button" class="inline-flex h-7 w-7 flex-none cursor-pointer items-center justify-center rounded-ctl focus-visible:outline-2 focus-visible:outline-white" aria-label="Revenir à maintenant" title="Revenir à maintenant" @click="setDepartAt(null)">
          <svg class="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg>
        </button>
        <span class="px-0.5" aria-hidden="true">·</span>
        <button
          type="button" class="inline-flex cursor-pointer items-center gap-0.5 rounded-ctl px-1 py-2 focus-visible:outline-2 focus-visible:outline-white"
          :aria-label="'Durée du trajet : ' + fmtMinutes(tripMin) + ', changer'" @click="durationOpen = true"
        >
          <span><span :class="{ 'max-[399px]:hidden': departAt !== null }">trajet de </span>{{ fmtMinutes(tripMin) }}</span>
          <svg class="h-3.5 w-3.5 flex-none" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>
        </button>
      </div>
    </div>
    <div v-if="chips.length" class="relative -mx-3.5 -mb-4 mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 bg-black/20 px-3.5 py-2 text-[13px] leading-4 text-white/90 desk:text-sm">
      <span v-for="(c, i) in chips" :key="c.icon" class="inline-flex items-center gap-1">
        <span v-if="i" class="mr-0.5 opacity-60" aria-hidden="true">·</span>
        <svg class="h-3.5 w-3.5 flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="ICONS[c.icon]"/></svg>
        <span><b v-if="c.head" class="font-bold text-white">{{ c.head }}</b>{{ c.head && c.text ? ' ' : '' }}{{ c.text }}</span>
      </span>
    </div>
    <DepartSheet :open="departOpen" @close="departOpen = false" />
    <DurationSheet :open="durationOpen" :place="place" @close="durationOpen = false" />
  </section>
</template>
