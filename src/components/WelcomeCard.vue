<script setup lang="ts">
import { setPlace } from '../store'
import { geolocSupported, useLocate } from '../lib/locate'
import type { GeoResult } from '../lib/api'
import PlaceSearch from './PlaceSearch.vue'

const { locating, message, locateMe, cancel } = useLocate()

const EXAMPLES = [
  { name: 'Paris', lat: 48.8566, lon: 2.3522 },
  { name: 'Strasbourg', lat: 48.5734, lon: 7.7521 },
  { name: 'Grenoble', lat: 45.1885, lon: 5.7245 },
  { name: 'Nantes', lat: 47.2184, lon: -1.5536 },
  { name: 'Bordeaux', lat: 44.8378, lon: -0.5792 },
]

function choose(p: { name: string; lat: number; lon: number }): void {
  cancel()
  setPlace({ name: p.name, lat: p.lat, lon: p.lon })
}

function pickPlace(r: GeoResult): void {
  choose(r)
}
</script>

<template>
  <section class="card">
    <h2 class="hdr">Où pars-tu ?</h2>
    <p class="text-[15px] leading-5 text-ink [text-wrap:pretty]">Pleut pas ? te dit en un coup d'oeil si tu peux partir sans te faire tremper, et sinon à quelle heure.</p>
    <button
      v-if="geolocSupported"
      class="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-ctl border border-accent/60 bg-panel2 px-3 py-3 text-[15px] font-semibold text-ink active:bg-line disabled:cursor-wait"
      :disabled="locating" @click="locateMe()"
    >
      <span v-if="locating" class="block h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink"></span>
      <svg v-else class="h-5 w-5 text-accent" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="5"/><circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none"/><path d="M10 1v3M10 16v3M1 10h3M16 10h3"/></svg>
      Utiliser ma position
    </button>
    <div v-if="message" class="mt-2 text-[13px] text-dim">{{ message }}</div>
    <label class="mb-2 mt-4 block text-sm" for="welcomePlace">{{ geolocSupported ? 'Ou cherche ta ville, ou ta rue et ta ville' : 'Cherche ta ville, ou ta rue et ta ville' }}</label>
    <PlaceSearch id="welcomePlace" @pick="pickPlace" />
    <div class="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-dim">
      <span>Ou essaie avec</span>
      <button
        v-for="e in EXAMPLES" :key="e.name"
        class="cursor-pointer rounded-ctl border border-line bg-panel px-3 py-1 text-[13px] font-semibold text-ink active:bg-panel2"
        @click="choose(e)"
      >{{ e.name }}</button>
    </div>
    <p class="mt-4 text-xs leading-4 text-dim [text-wrap:pretty]">France métropolitaine et pays voisins. Sans compte ni inscription : le lieu reste sur cet appareil, modifiable à tout moment en touchant son nom en haut de l'écran ou avec l'épingle sur la carte.</p>
  </section>
</template>
