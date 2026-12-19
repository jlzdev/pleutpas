import { clockParts, fmtHM, headlineParts, intensityHex, STEP_5MIN_MS, type SentencePart, type TimelineCell, type VerdictView } from './meteo'

export interface VerdictImageInput {
  verdict: VerdictView
  label: string
  when: string
  cells: TimelineCell[]
  snowy: boolean
}

export const IMAGE_SIZE = 1080
export const VERDICT_COLORS: Record<VerdictView['state'], string> = {
  oui: '#0f7a36',
  bof: '#0b6f67',
  pluie: '#1a57d6',
  neige: '#1a57d6',
  inconnu: '#3d4a5d',
}
const NIGHT = '#0e1420'
const INK = '#e8edf5'
const DIM = '#8fa1b8'
const LINE = '#2a3648'
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const FLAKE_PATH = 'M0 0V-45M0-31l-10-10M0-31l10-10M0-17l-7-7M0-17l7-7'
const FLAKES = [
  { size: 420, x: 20, y: 260, rot: 14 },
  { size: 270, x: 980, y: 420, rot: -8 },
  { size: 170, x: 640, y: 700, rot: 22 },
  { size: 120, x: 330, y: 300, rot: 0 },
]

let logo: Promise<HTMLImageElement | null> | null = null

export function preloadLogo(): void {
  if (logo) return
  logo = new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = '/icons/icon-192.png'
  })
}

export function rainMarks(cells: TimelineCell[]): { i: number; label: string }[] {
  const marks: { i: number; label: string }[] = []
  const firstWet = cells.findIndex((x) => x.wet)
  if (firstWet < 0) return marks
  const push = (i: number) => {
    if (i >= 1 && i <= cells.length - 2 && !marks.some((m) => Math.abs(m.i - i) < 3)) marks.push({ i, label: fmtHM(cells[i].start) })
  }
  if (firstWet > 0) {
    push(firstWet)
    let lastWet = cells.length - 1
    while (!cells[lastWet].wet) lastWet--
    if (lastWet < cells.length - 1) push(lastWet + 1)
  } else {
    const calm = cells.findIndex((x) => !x.wet)
    if (calm > 0) push(calm)
  }
  return marks
}

export function halfHourTicks(cells: TimelineCell[], marks: { i: number }[]): { i: number; label: string }[] {
  return cells
    .map((c, i) => ({ start: c.start, i }))
    .filter(({ start, i }) => i >= 2 && i <= cells.length - 3 && clockParts(start).m % 30 === 0 && !marks.some((m) => Math.abs(m.i - i) < 3))
    .map(({ start, i }) => ({ i, label: fmtHM(start) }))
}

interface Word { text: string; bold: boolean }

function words(parts: SentencePart[]): Word[] {
  const out: Word[] = []
  parts.forEach((p) => {
    const text = (p.text + p.sep).replace(/\u00a0: /g, '\u00a0:\u00a0')
    text.split(' ').filter(Boolean).forEach((w, k, arr) => out.push({ text: w + (k < arr.length - 1 ? ' ' : ''), bold: p.strong }))
    if (p.sep.endsWith(' ') && out.length) out[out.length - 1].text = out[out.length - 1].text.trimEnd() + ' '
  })
  return out
}

function fontOf(bold: boolean, px: number): string {
  return (bold ? '700 ' : '400 ') + px + 'px ' + FONT
}

function wrap(ctx: CanvasRenderingContext2D, ws: Word[], px: number, maxW: number): Word[][] {
  const lines: Word[][] = [[]]
  let width = 0
  for (const w of ws) {
    ctx.font = fontOf(w.bold, px)
    const wW = ctx.measureText(w.text.trimEnd()).width
    const space = ctx.measureText(' ').width
    if (width > 0 && width + wW > maxW) {
      lines.push([])
      width = 0
    }
    lines[lines.length - 1].push(w)
    width += wW + (w.text.endsWith(' ') ? space : 0)
  }
  return lines
}

function drawLine(ctx: CanvasRenderingContext2D, line: Word[], px: number, cx: number, y: number): void {
  const widths = line.map((w) => {
    ctx.font = fontOf(w.bold, px)
    return ctx.measureText(w.text).width
  })
  let x = cx - widths.reduce((a, b) => a + b, 0) / 2
  ctx.textAlign = 'left'
  line.forEach((w, k) => {
    ctx.font = fontOf(w.bold, px)
    ctx.fillText(w.text, x, y)
    x += widths[k]
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function drawFlakes(ctx: CanvasRenderingContext2D): void {
  const path = new Path2D(FLAKE_PATH)
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.13)'
  ctx.lineCap = 'round'
  for (const f of FLAKES) {
    const k = f.size / 100
    ctx.save()
    ctx.translate(f.x, f.y)
    ctx.scale(k, k)
    ctx.lineWidth = 4
    for (let r = 0; r < 360; r += 60) {
      ctx.save()
      ctx.rotate(((f.rot + r) * Math.PI) / 180)
      ctx.stroke(path)
      ctx.restore()
    }
    ctx.restore()
  }
  ctx.restore()
}

async function draw(input: VerdictImageInput): Promise<HTMLCanvasElement> {
  preloadLogo()
  const img = await logo
  const c = document.createElement('canvas')
  c.width = IMAGE_SIZE
  c.height = IMAGE_SIZE
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = NIGHT
  ctx.fillRect(0, 0, IMAGE_SIZE, IMAGE_SIZE)
  ctx.textBaseline = 'alphabetic'
  if (img) ctx.drawImage(img, 64, 56, 72, 72)
  ctx.fillStyle = INK
  ctx.font = fontOf(true, 44)
  ctx.textAlign = 'left'
  ctx.fillText('Pleut pas ?', 152, 108)
  ctx.font = fontOf(false, 34)
  ctx.fillStyle = DIM
  ctx.textAlign = 'right'
  ctx.fillText(input.when, IMAGE_SIZE - 64, 106)
  ctx.textAlign = 'left'
  ctx.fillStyle = INK
  ctx.font = fontOf(true, 40)
  let label = input.label
  while (ctx.measureText(label).width > IMAGE_SIZE - 128 && label.length > 4) label = label.slice(0, -2).trimEnd() + '…'
  ctx.fillText(label, 64, 196)

  const box = { x: 64, y: 236, w: IMAGE_SIZE - 128, h: 500 }
  ctx.save()
  roundRect(ctx, box.x, box.y, box.w, box.h, 24)
  ctx.clip()
  ctx.fillStyle = VERDICT_COLORS[input.verdict.state]
  ctx.fillRect(box.x, box.y, box.w, box.h)
  if (input.snowy) drawFlakes(ctx)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  const lines = wrap(ctx, words(headlineParts(input.verdict)), 38, box.w - 96)
  const textH = lines.length * 50
  const bigY = box.y + (box.h - textH - 40) / 2 + 150 * 0.72
  ctx.font = '800 150px ' + FONT
  ctx.fillText(input.verdict.big, IMAGE_SIZE / 2, bigY)
  lines.forEach((l, k) => drawLine(ctx, l, 38, IMAGE_SIZE / 2, bigY + 64 + k * 50))
  ctx.restore()

  const band = { x: 64, y: 850, w: IMAGE_SIZE - 128, h: 64 }
  ctx.fillStyle = DIM
  ctx.font = fontOf(false, 28)
  ctx.textAlign = 'left'
  ctx.fillText('Les 2 prochaines heures', band.x, band.y - 24)
  const cells = input.cells.length ? input.cells : Array.from({ length: 24 }, (_, i) => ({ start: i * STEP_5MIN_MS, mm: 0, wet: false, color: null, title: '' }))
  const n = cells.length
  const gap = 3
  const cw = (band.w - gap * (n - 1)) / n
  ctx.save()
  roundRect(ctx, band.x, band.y, band.w, band.h, 10)
  ctx.clip()
  cells.forEach((cell, i) => {
    ctx.fillStyle = intensityHex(cell.mm) ?? LINE
    ctx.fillRect(band.x + i * (cw + gap), band.y, cw + 0.5, band.h)
  })
  ctx.restore()
  const marks = rainMarks(cells)
  const ticks = halfHourTicks(cells, marks)
  const xOf = (i: number) => band.x + (i / n) * band.w
  ctx.textAlign = 'center'
  for (const t of ticks) {
    ctx.fillStyle = DIM
    ctx.fillRect(xOf(t.i) - 1, band.y + band.h + 8, 2, 14)
    ctx.font = fontOf(false, 26)
    ctx.fillText(t.label, xOf(t.i), band.y + band.h + 54)
  }
  for (const m of marks) {
    ctx.fillStyle = INK
    ctx.fillRect(xOf(m.i) - 1.5, band.y + band.h + 8, 3, 14)
    ctx.font = fontOf(true, 26)
    ctx.fillText(m.label, xOf(m.i), band.y + band.h + 54)
  }
  if (input.cells.length) {
    ctx.fillStyle = DIM
    ctx.font = fontOf(false, 26)
    ctx.textAlign = 'left'
    ctx.fillText(fmtHM(cells[0].start), band.x, band.y + band.h + 54)
  }

  ctx.fillStyle = DIM
  ctx.font = fontOf(false, 30)
  ctx.textAlign = 'center'
  ctx.fillText('pleutpas.fr', IMAGE_SIZE / 2, IMAGE_SIZE - 48)
  return c
}

export function verdictFileName(input: VerdictImageInput): string {
  const slug = (input.label + ' ' + input.when).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return 'pleutpas-' + (slug || 'verdict') + '.png'
}

export async function renderVerdictImage(input: VerdictImageInput): Promise<Blob> {
  const c = await draw(input)
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'))
}

export async function verdictImageDataUrl(input: VerdictImageInput): Promise<string> {
  return (await draw(input)).toDataURL('image/png')
}
