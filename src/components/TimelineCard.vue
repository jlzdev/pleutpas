<script setup lang="ts">
import { computed } from 'vue'
import { departAt, dest, frameMs, nowTick, setDepartAt, trip, tripMin } from '../store'
import { clockParts, fmtDayHM, fmtHM, fmtMinutes, STEP_5MIN_MS, timelineCells, type TimelineCell } from '../lib/meteo'

const cells = computed<TimelineCell[]>(() => timelineCells(trip.value, frameMs.value, tripMin.value))
const SKELETON: TimelineCell[] = Array.from({ length: 24 }, (_, i) => ({ start: i, wet: false, color: null, title: '' }))
const shown = computed(() => (cells.value.length ? cells.value : SKELETON))
const tripMode = computed(() => dest.value !== null)
const departNow = computed(() => frameMs.value === nowTick.value)
const title = computed(() => {
  const c = cells.value
  if (departNow.value || !c.length) return tripMode.value ? 'Si tu pars dans les 2 prochaines heures' : 'Les 2 prochaines heures'
  const from = fmtDayHM(frameMs.value, nowTick.value)
  const to = fmtHM(c[c.length - 1].start + STEP_5MIN_MS)
  return tripMode.value ? 'Si tu pars entre ' + from + ' et ' + to : 'De ' + from + ' à ' + to
})

const picked = computed(() => {
  const c = cells.value
  if (departAt.value === null || !c.length) return -1
  const i = Math.floor((departAt.value - c[0].start) / STEP_5MIN_MS)
  return i >= 0 && i < c.length ? i : -1
})

const canPick = computed(() => departNow.value && cells.value.length > 0)

function onPick(e: MouseEvent): void {
  if (!canPick.value) return
  const c = cells.value
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const i = Math.min(c.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * c.length)))
  const tooSoon = c[i].start < Date.now() + STEP_5MIN_MS
  setDepartAt(i === picked.value || tooSoon ? null : c[i].start)
}

const rainMarks = computed(() => {
  const c = cells.value
  const marks: { i: number; label: string; left: string }[] = []
  const firstWet = c.findIndex(x => x.wet)
  if (firstWet < 0) return marks
  const push = (i: number) => {
    if (i >= 1 && i <= c.length - 2 && !marks.some(m => Math.abs(m.i - i) < 3)) {
      marks.push({ i, label: fmtHM(c[i].start), left: (i / c.length) * 100 + '%' })
    }
  }
  if (firstWet > 0) {
    push(firstWet)
    let lastWet = c.length - 1
    while (!c[lastWet].wet) lastWet--
    if (lastWet < c.length - 1) push(lastWet + 1)
  } else {
    const calm = c.findIndex(x => !x.wet)
    if (calm > 0) push(calm)
  }
  return marks
})

const ticks = computed(() => cells.value
  .map((c, i) => ({ start: c.start, i }))
  .filter(({ start, i }) => i >= 2 && i <= 21 && clockParts(start).m % 30 === 0
    && !rainMarks.value.some(m => Math.abs(m.i - i) < 3))
  .map(({ start, i }) => ({ label: fmtHM(start), left: (i / cells.value.length) * 100 + '%' })))

function tripNote(c: TimelineCell[], horizon: string): string {
  const firstWet = c.findIndex(x => x.wet)
  if (firstWet < 0) return 'Trajet au sec quelle que soit l\'heure de départ ' + horizon + '.'
  let lastWet = c.length - 1
  while (!c[lastWet].wet) lastWet--
  if (firstWet === 0) {
    const calm = c.findIndex(x => !x.wet)
    return calm < 0
      ? 'Pluie sur le trajet quelle que soit l\'heure de départ ' + horizon + '.'
      : 'Pluie sur le trajet si tu pars ' + (departNow.value ? 'maintenant' : 'à ' + fmtHM(frameMs.value)) + ', départ au sec à partir de ' + fmtHM(c[calm].start) + '.'
  }
  const from = fmtHM(c[firstWet].start)
  return lastWet === c.length - 1
    ? 'Départ au sec jusqu\'à ' + from + ', pluie sur le trajet ensuite.'
    : 'Départ au sec jusqu\'à ' + from + ', pluie sur le trajet pour un départ entre ' + from + ' et ' + fmtHM(c[lastWet].start + STEP_5MIN_MS) + '.'
}

const note = computed(() => {
  const c = cells.value
  if (!c.length) return 'Pas de données pour le moment.'
  const horizon = c.length >= 24
    ? (departNow.value ? 'sur les 2 prochaines heures' : 'sur ces 2 heures')
    : 'd\'ici ' + fmtHM(c[c.length - 1].start + STEP_5MIN_MS)
  if (tripMode.value) return tripNote(c, horizon)
  const firstWet = c.findIndex(x => x.wet)
  if (firstWet < 0) return 'Pas de pluie prévue ' + horizon + '.'
  if (firstWet === 0) {
    const calm = c.findIndex(x => !x.wet)
    const start = departNow.value ? 'Pluie en ce moment' : 'Pluie à ' + fmtHM(frameMs.value)
    return calm < 0
      ? start + ', sans interruption ' + horizon + '.'
      : start + ', accalmie vers ' + fmtHM(c[calm].start) + '.'
  }
  const startMs = c[firstWet].start
  const mins = Math.max(1, Math.round((startMs - nowTick.value) / 60000))
  let lastWet = c.length - 1
  while (!c[lastWet].wet) lastWet--
  const head = departNow.value ? 'Pluie dans ' + fmtMinutes(mins) + ',' : 'Pluie'
  return lastWet === c.length - 1
    ? head + ' à partir de ' + fmtHM(startMs) + '.'
    : head + ' de ' + fmtHM(startMs) + ' à ' + fmtHM(c[lastWet].start + STEP_5MIN_MS) + '.'
})
</script>

<template>
  <section class="card">
    <h2 class="hdr">{{ title }}</h2>
    <template v-if="shown.length">
      <div v-if="departNow" class="mb-1.5 text-[11px] text-dim">Touche une case pour partir à cette heure.</div>
      <div class="relative">
        <span
          v-if="picked >= 0" class="pointer-events-none absolute -top-[5px] h-0 w-0 -translate-x-1/2 border-x-[5px] border-t-[5px] border-x-transparent border-t-ink"
          :style="{ left: ((picked + 0.5) / shown.length) * 100 + '%' }" aria-hidden="true"
        ></span>
        <div class="flex h-7 gap-px overflow-hidden rounded-ctl desk:h-9" :class="{ 'cursor-pointer': canPick }" role="img" :aria-label="note" @click="onPick">
          <span
            v-for="(c, i) in shown" :key="i" :title="c.title"
            class="flex-1" :class="{ 'shadow-[inset_0_0_0_2px_var(--color-ink)]': i === picked }" :style="{ background: c.color ?? 'var(--color-line)' }"
          ></span>
        </div>
      </div>
      <div class="relative mt-1 h-5">
        <template v-for="t in ticks" :key="t.label">
          <span class="absolute top-0 h-1.5 w-px bg-dim" :style="{ left: t.left }"></span>
          <span class="absolute top-1.5 -translate-x-1/2 text-[10px] text-dim desk:text-xs" :style="{ left: t.left }">{{ t.label }}</span>
        </template>
        <template v-for="m in rainMarks" :key="m.i">
          <span class="absolute top-0 h-1.5 w-px bg-ink" :style="{ left: m.left }"></span>
          <span class="absolute top-1.5 -translate-x-1/2 text-[10px] font-bold text-ink desk:text-xs" :style="{ left: m.left }">{{ m.label }}</span>
        </template>
      </div>
      <div class="mt-3.5 flex overflow-hidden rounded-ctl text-center text-[10px] font-semibold leading-tight text-[#06121f] desk:text-xs">
        <span class="flex flex-1 items-center justify-center bg-traces py-0.5">Traces</span>
        <span class="flex flex-1 items-center justify-center bg-bruine py-0.5">Bruine</span>
        <span class="flex flex-1 items-center justify-center bg-legere py-0.5">Légère</span>
        <span class="flex flex-1 items-center justify-center bg-modere py-0.5">Modérée</span>
        <span class="flex flex-1 items-center justify-center bg-fort py-0.5">Forte</span>
        <span class="flex flex-1 items-center justify-center bg-tresfort py-0.5">Très forte</span>
        <span class="flex flex-1 items-center justify-center bg-grele py-0.5">Grêle</span>
      </div>
    </template>
    <div class="mt-2 text-[13px] desk:text-sm" :class="cells.some(c => c.wet) ? 'text-ink' : 'text-dim'">{{ note }}</div>
  </section>
</template>
