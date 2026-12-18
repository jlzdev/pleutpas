<script setup lang="ts">
import { computed, ref } from 'vue'
import { departAt, dest, forecast, forecastMF, forecastMFDest, nowTick, refMs, setDepartAt, tripMin, verdict } from '../store'
import { bearingDeg, conditionsAt, fmtConditions, fmtDayHM, fmtMinutes, headlineParts, placeUrl, publicPlace, routeLabel, sentenceParts, verdictText, weatherNote, type InfoText, type Place } from '../lib/meteo'
import { SHARE_SVG } from '../lib/icons'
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
const notes = computed<InfoText[]>(() => (note.value && !(note.value.kind === 'neige' && verdict.value.state === 'neige') ? [note.value] : []))
const snowy = computed(() => verdict.value.state === 'neige' || note.value?.kind === 'neige')

const FLAKES = [
  { size: 150, style: 'left:-58px;top:-52px;transform:rotate(14deg)' },
  { size: 96, style: 'right:-38px;top:6px;transform:rotate(-8deg)' },
  { size: 58, style: 'left:60%;bottom:-20px;transform:rotate(22deg)' },
  { size: 42, style: 'left:30%;top:6px' },
]

const headline = computed(() => headlineParts(verdict.value))

const infos = computed(() => {
  const c = conditions.value
  return sentenceParts([...(c ? [{ text: c.temp, strong: false }, { text: c.wind, strong: c.strong }] : []), ...notes.value])
})

const sun = computed(() => (!forecast.value || verdict.value.state === 'inconnu' ? null : sunNote(props.place, refMs.value, tripMin.value, nowTick.value)))

const canShare = computed(() => verdict.value.state !== 'inconnu')

async function shareVerdict(): Promise<void> {
  if (!canShare.value) return
  const d = dest.value
  const text = verdictText(verdict.value, routeLabel(props.place, d), refMs.value, nowTick.value)
  const url = placeUrl(publicPlace(props.place), d ? publicPlace(d) : null)
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Pleut pas ?', text, url })
      return
    }
    await navigator.clipboard.writeText(text + '\n' + url)
    showToast({ text: 'Verdict copié, colle-le où tu veux.' })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return
    showToast({ text: 'Partage indisponible sur cet appareil.' })
  }
}

const departText = computed(() => (departAt.value === null ? 'maintenant' : fmtDayHM(departAt.value, nowTick.value)))
const departOpen = ref(false)
const durationOpen = ref(false)
</script>

<template>
  <section
    class="relative flex min-h-[124px] flex-col justify-center overflow-hidden rounded-card px-3.5 py-4 text-center text-white transition-colors desk:min-h-[150px]"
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
    <div class="relative text-[clamp(34px,10.5vw,52px)] font-extrabold leading-none tracking-wide desk:text-[60px]">{{ verdict.big }}</div>
    <div v-if="headline.length" class="relative mt-1.5 text-sm leading-snug desk:text-[17px] [text-wrap:pretty]">
      <template v-for="n in headline" :key="n.text"><span :class="{ 'font-bold': n.strong }">{{ n.text }}</span>{{ n.sep }}</template>
    </div>
    <div v-if="infos.length" class="relative mt-0.5 text-sm leading-snug desk:text-[17px] [text-wrap:pretty]">
      <template v-for="n in infos" :key="n.text"><span :class="{ 'font-bold': n.strong }">{{ n.text }}</span>{{ n.sep }}</template>
    </div>
    <div v-if="sun" class="relative text-sm leading-snug desk:text-[17px]">{{ sun.text }}</div>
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
    <DepartSheet :open="departOpen" @close="departOpen = false" />
    <DurationSheet :open="durationOpen" :place="place" @close="durationOpen = false" />
  </section>
</template>
