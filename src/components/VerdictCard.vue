<script setup lang="ts">
import { computed, ref } from 'vue'
import { departAt, dest, fetchedAt, forecast, forecastMF, forecastMFDest, frameSamples, nowTick, radarPending, refMs, refreshing, setDepartAt, trip, tripMin } from '../store'
import { bearingDeg, computeVerdict, conditionsAt, fmtConditions, fmtDayHM, fmtMinutes, weatherNote, type InfoText, type Place, type VerdictView } from '../lib/meteo'
import { sunNote } from '../lib/sun'
import DepartSheet from './DepartSheet.vue'
import DurationSheet from './DurationSheet.vue'

const props = defineProps<{ place: Place }>()

const verdict = computed<VerdictView>(() => {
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

interface Part { text: string; strong: boolean; sep: string }

function sentence(items: InfoText[]): Part[] {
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

const headline = computed(() => sentence([{ text: verdict.value.sub, strong: true }, { text: verdict.value.span, strong: false }, { text: verdict.value.detail, strong: false }]))

const infos = computed(() => {
  const c = conditions.value
  return sentence([...(c ? [{ text: c.temp, strong: false }, { text: c.wind, strong: c.strong }] : []), ...notes.value])
})

const sun = computed(() => (!forecast.value || verdict.value.state === 'inconnu' ? null : sunNote(props.place, refMs.value, tripMin.value, nowTick.value)))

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
