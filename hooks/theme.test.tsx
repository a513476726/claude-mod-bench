import { expect, test } from 'claude-code/testing'

import { cellsOf, endClip, padCells } from './format'
import {
  DEFAULT_THEME_ID,
  THEME_LIST,
  THEME_REGISTRY,
  calcVisibleListRows,
  resolveTheme,
  statusBadgeOf,
} from './theme'

const IDS = ['lazygit-focus', 'gruvbox-warm', 'charm-crush'] as const

test('an unknown, missing or corrupt theme falls back to the default', () => {
  for (const raw of [null, undefined, '', 'nope', 'V05', 42, {}, 'lazygit-focus ']) {
    const resolved = resolveTheme(raw, undefined, 80)

    expect(resolved.id).toBe(DEFAULT_THEME_ID)
    expect(resolved.surface).toBe('dark')
    expect(resolved.innerCols).toBe(76)
    expect(resolved.useFrame).toBe(true)
  }

  expect(DEFAULT_THEME_ID).toBe('lazygit-focus')
})

test('only light is light; every other surface reads dark', () => {
  expect(resolveTheme('gruvbox-warm', 'light', 80).surface).toBe('light')
  expect(resolveTheme('gruvbox-warm', 'auto', 80).surface).toBe('dark')
  expect(resolveTheme('gruvbox-warm', 'weird', 80).surface).toBe('dark')
  expect(resolveTheme('gruvbox-warm', undefined, 80).surface).toBe('dark')
})

test('a framed theme keeps its frame at 56 and drops it below 56', () => {
  for (const id of ['lazygit-focus', 'charm-crush'] as const) {
    const at56 = resolveTheme(id, 'dark', 56)

    expect(at56.useFrame).toBe(true)
    expect(at56.innerCols).toBe(52)
    expect(at56.frameRows).toBe(2)

    for (const columns of [55, 40, 24]) {
      const narrow = resolveTheme(id, 'dark', columns)

      expect(narrow.useFrame).toBe(false)
      expect(narrow.innerCols).toBe(columns)
      expect(narrow.frameRows).toBe(0)
    }
  }
})

test('the frameless theme never draws a frame and keeps every column', () => {
  for (const columns of [24, 40, 56, 80, 120]) {
    const resolved = resolveTheme('gruvbox-warm', 'dark', columns)

    expect(resolved.useFrame).toBe(false)
    expect(resolved.innerCols).toBe(columns)
    expect(resolved.frameRows).toBe(0)
  }
})

test('the status badge is six cells in every theme and both languages', () => {
  for (const id of IDS) {
    const theme = resolveTheme(id, 'dark', 80)

    for (const word of ['进行', 'RUN ']) {
      expect(cellsOf(statusBadgeOf(theme, word))).toBe(6)
    }
  }

  // The badge has no trailing space of its own: the column gap is the row's job.
  expect(statusBadgeOf(resolveTheme('lazygit-focus', 'dark', 80), '进行')).toBe('[进行]')
  expect(statusBadgeOf(resolveTheme('gruvbox-warm', 'dark', 80), '进行')).toBe('[进行]')
  expect(statusBadgeOf(resolveTheme('charm-crush', 'dark', 80), '进行')).toBe(' 进行 ')
})

test('a clipped mixed CJK row never exceeds the inner width', () => {
  const line = '一个很长的变更名称-fix-signmanager-full-down-payment-20260920'

  for (const id of IDS) {
    for (const columns of [24, 40, 56, 80]) {
      const theme = resolveTheme(id, 'dark', columns)
      const row = padCells(endClip(line, theme.innerCols), theme.innerCols)

      expect(cellsOf(row)).toBe(theme.innerCols)
      expect(cellsOf(row)).toBeLessThanOrEqual(columns)
    }
  }
})

test('the height budget keeps three rows and counts the frame and the rails', () => {
  const framed = resolveTheme('lazygit-focus', 'dark', 80)
  const frameless = resolveTheme('gruvbox-warm', 'dark', 80)

  // 12 rows: tabs 1 + rules 3 + footer 1 = 5; rail 3; frame 2; branch 1.
  expect(calcVisibleListRows(12, framed.frameRows, 3, 1)).toBe(3)
  expect(calcVisibleListRows(12, frameless.frameRows, 3, 1)).toBe(3)
  expect(calcVisibleListRows(30, framed.frameRows, 3, 1)).toBe(19)
  expect(calcVisibleListRows(30, framed.frameRows, 1, 0)).toBe(22)
  // A tiny window still shows at least three rows.
  expect(calcVisibleListRows(5, framed.frameRows, 3, 4)).toBe(3)
})

test('every theme carries both palettes with every colour field', () => {
  const paletteKeys = [
    'bgCanvas',
    'bgSurface',
    'bgSelected',
    'bgRibbon',
    'bgCode',
    'fgPrimary',
    'fgSecondary',
    'fgMuted',
    'fgInverse',
    'borderPrimary',
    'borderSubtle',
    'accentPrimary',
    'accentSecondary',
  ] as const
  const statusKeys = ['running', 'ready', 'anomaly', 'done', 'muted'] as const
  const diffKeys = ['addFg', 'addBg', 'delFg', 'delBg', 'hunkFg'] as const

  expect(THEME_LIST.map(one => one.id)).toEqual([...IDS])
  expect(Object.keys(THEME_REGISTRY)).toEqual([...IDS])

  for (const id of IDS) {
    const def = THEME_REGISTRY[id]

    expect(def.label.zh).not.toBe('')
    expect(def.label.en).not.toBe('')

    for (const surface of ['dark', 'light'] as const) {
      const palette = def.palette[surface]

      for (const key of paletteKeys) {
        expect(palette[key]).toMatch(/^#[0-9A-Fa-f]{6}$/)
      }

      for (const key of statusKeys) {
        expect(palette.status[key].fg).toMatch(/^#[0-9A-Fa-f]{6}$/)
        expect(palette.status[key].bg).toMatch(/^#[0-9A-Fa-f]{6}$/)
      }

      for (const key of diffKeys) {
        expect(palette.diff[key]).toMatch(/^#[0-9A-Fa-f]{6}$/)
      }
    }
  }
})

test('ASCII falls back to safe structure and a rounded frame can be squared', () => {
  const ascii = resolveTheme('charm-crush', 'dark', 80, { asciiOnly: true })

  expect(ascii.glyphs.cornerTL).toBe('+')
  expect(ascii.glyphs.vRule).toBe('|')
  expect(ascii.glyphs.hRule).toBe('-')
  expect(ascii.glyphs.activeMarker).toBe('>')

  const squared = resolveTheme('charm-crush', 'dark', 80, { noRoundedCorners: true })

  expect(squared.glyphs.cornerTL).toBe('┌')
  expect(squared.glyphs.cornerBR).toBe('┘')
  expect(squared.glyphs.hRule).toBe('─')
})

test('the three themes differ only by the frame width, not by badge or marker', () => {
  const v05 = resolveTheme('lazygit-focus', 'dark', 80)
  const v09 = resolveTheme('gruvbox-warm', 'dark', 80)
  const v08 = resolveTheme('charm-crush', 'dark', 80)

  expect(v05.innerCols).toBe(76)
  expect(v08.innerCols).toBe(76)
  expect(v09.innerCols).toBe(80)

  for (const theme of [v05, v09, v08]) {
    expect(cellsOf(statusBadgeOf(theme, '进行'))).toBe(6)
    expect(theme.glyphs.activeMarker).toBe('>')
  }
})
