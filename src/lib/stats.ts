declare global {
  interface Window {
    goatcounter?: { count?: (opts: { path: string; title?: string; event?: boolean }) => void }
  }
}

export type StatEvent = 'trajet' | 'favori' | 'depart-choisi' | 'carte-grand' | 'partage-verdict' | 'partage-image'

export function track(name: StatEvent): void {
  try {
    window.goatcounter?.count?.({ path: name, title: name, event: true })
  } catch {
    return
  }
}
