import { describe, expect, it } from 'vitest'
import { verdictFileName, VERDICT_COLORS } from './shareImage'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8')

const input = (label: string, when: string) => ({ verdict: { state: 'oui' as const, big: 'OUI', sub: '', detail: '' }, label, when, cells: [], snowy: false })

describe('image de partage', () => {
  it('nomme le fichier avec le lieu et l\'heure, sans accent ni espace', () => {
    expect(verdictFileName(input('Besançon vers Vesoul', '8h05'))).toBe('pleutpas-besancon-vers-vesoul-8h05.png')
    expect(verdictFileName(input('Ivry-sur-Seine', 'demain 7h30'))).toBe('pleutpas-ivry-sur-seine-demain-7h30.png')
    expect(verdictFileName(input('', ''))).toBe('pleutpas-verdict.png')
  })
  it('reprend les aplats du verdict de style.css', () => {
    for (const [cls, hex] of [['v-oui', VERDICT_COLORS.oui], ['v-bof', VERDICT_COLORS.bof], ['v-pluie', VERDICT_COLORS.pluie], ['v-inconnu', VERDICT_COLORS.inconnu]]) {
      expect(css).toMatch(new RegExp('\\.' + cls + '\\s*\\{\\s*background-color:\\s*' + hex))
    }
  })
})
