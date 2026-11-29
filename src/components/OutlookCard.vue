<script setup lang="ts">
import { computed } from 'vue'
import { dest, forecast, forecastDest, nowTick, trip, tripMin } from '../store'
import { fmtDay, OUTLOOK_HOURS, outlookDays, type OutlookCell } from '../lib/meteo'

const MIN_DAYS = 2
const HEADS = ['Matin', 'Soir']
const WORD: Record<OutlookCell['state'], string> = { oui: 'OUI', bof: 'BRUINE', pluie: 'PLUIE', inconnu: '?' }
const SHOWER_STYLE = { backgroundImage: 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-legere) 25%, var(--color-line)) 0 2px, transparent 2px 5px)' }

const days = computed(() => (forecast.value ? outlookDays(trip.value, [forecast.value.proba, forecastDest.value?.proba ?? null], tripMin.value, nowTick.value) : []))
const heads = OUTLOOK_HOURS.map((h, i) => HEADS[i] + ', ' + h + 'h')

function word(c: OutlookCell): string {
  if (!c.shower) return WORD[c.state]
  return c.showerMaxMm ? '0 à ' + c.showerMaxMm + '\u00a0mm' : 'Averses ?'
}

function look(c: OutlookCell): string {
  if (c.shower || c.state === 'inconnu') return 'bg-line ' + (c.shower ? 'text-ink' : 'text-dim')
  return (c.state === 'oui' ? 'v-oui' : c.state === 'bof' ? 'v-bof' : 'v-pluie') + ' text-white'
}
</script>

<template>
  <section v-if="days.length >= MIN_DAYS" class="card">
    <h2 class="hdr">Les prochains jours{{ dest ? ' sur le trajet' : '' }}</h2>
    <div class="mb-1.5 text-[11px] text-dim">Tendance pour un départ à {{ OUTLOOK_HOURS[0] }}h et à {{ OUTLOOK_HOURS[1] }}h. Hachuré : averses possibles.</div>
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)] items-center gap-x-2 gap-y-1.5">
      <span></span>
      <span v-for="h in heads" :key="h" class="text-center text-[11px] text-dim">{{ h }}</span>
      <template v-for="d in days" :key="d.time">
        <span class="truncate text-sm font-semibold first-letter:uppercase">{{ fmtDay(d.time, nowTick) }}</span>
        <span
          v-for="(c, i) in d.cells" :key="c.time"
          class="flex h-8 items-center justify-center whitespace-nowrap rounded-ctl text-[13px] font-bold tracking-wide"
          :class="look(c)" :style="c.shower ? SHOWER_STYLE : undefined"
        ><span class="sr-only">{{ heads[i] }} : {{ c.showerMaxMm ? 'averses possibles, ' : '' }}</span>{{ word(c) }}</span>
      </template>
    </div>
  </section>
</template>
