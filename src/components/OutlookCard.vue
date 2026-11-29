<script setup lang="ts">
import { computed } from 'vue'
import { dest, forecast, forecastDest, nowTick, outlookMin, setOutlookMin, trip, tripMin } from '../store'
import { fmtClockMin, fmtDay, OUTLOOK_CHOICES, outlookDays, type OutlookCell } from '../lib/meteo'

const MIN_DAYS = 2
const HEADS = ['Matin', 'Soir']
const WORD: Record<OutlookCell['state'], string> = { oui: 'OUI', bof: 'BRUINE', pluie: 'PLUIE', inconnu: '?' }
const SHOWER_STYLE = { backgroundImage: 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-legere) 25%, var(--color-line)) 0 2px, transparent 2px 5px)' }

const days = computed(() => (forecast.value
  ? outlookDays(trip.value, [forecast.value.proba, forecastDest.value?.proba ?? null], tripMin.value, nowTick.value, outlookMin.value)
  : []))
const heads = computed(() => outlookMin.value.map((min, i) => HEADS[i] + ', ' + fmtClockMin(min)))

function onHour(e: Event, i: number): void {
  setOutlookMin(i, Number((e.target as HTMLSelectElement).value))
}

function word(c: OutlookCell): string {
  return c.showerMaxMm ? '0 à ' + c.showerMaxMm + '\u00a0mm' : WORD[c.state]
}

function look(c: OutlookCell): string {
  if (c.showerMaxMm || c.state === 'inconnu') return 'bg-line ' + (c.showerMaxMm ? 'text-ink' : 'text-dim')
  return (c.state === 'oui' ? 'v-oui' : c.state === 'bof' ? 'v-bof' : 'v-pluie') + ' text-white'
}
</script>

<template>
  <section v-if="days.length >= MIN_DAYS" class="card">
    <h2 class="hdr">Les prochains jours{{ dest ? ' sur le trajet' : '' }}</h2>
    <div class="mb-1 text-[11px] text-dim">Touche une heure pour la changer. Hachuré : averses possibles.</div>
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] items-center gap-x-2 gap-y-1.5">
      <span></span>
      <label
        v-for="(h, i) in heads" :key="i"
        class="relative flex h-8 items-center justify-center gap-0.5 whitespace-nowrap rounded-ctl text-[11px] font-semibold text-ink min-[360px]:gap-1 min-[360px]:text-[13px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
      >
        {{ h }}
        <svg class="h-3 w-3 flex-none text-accent min-[360px]:h-3.5 min-[360px]:w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7.5l5 5 5-5"/></svg>
        <select
          class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          :aria-label="'Heure de départ du ' + HEADS[i].toLowerCase()" :value="outlookMin[i]" @change="onHour($event, i)"
        >
          <option v-for="m in OUTLOOK_CHOICES[i]" :key="m" :value="m">{{ fmtClockMin(m) }}</option>
        </select>
      </label>
      <template v-for="d in days" :key="d.time">
        <span class="truncate text-sm font-semibold first-letter:uppercase">{{ fmtDay(d.time, nowTick) }}</span>
        <span
          v-for="(c, i) in d.cells" :key="c.time"
          class="flex h-8 items-center justify-center whitespace-nowrap rounded-ctl text-[13px] font-bold tracking-wide"
          :class="look(c)" :style="c.showerMaxMm ? SHOWER_STYLE : undefined"
        ><span class="sr-only">{{ heads[i] }} : {{ c.showerMaxMm ? 'averses possibles, ' : '' }}</span>{{ word(c) }}</span>
      </template>
    </div>
  </section>
</template>
