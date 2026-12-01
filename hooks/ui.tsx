/**
 * The shapes every page is built from in direction D: the three spaces, the
 * greys, the status tag table, the full-width rule, the flat row, the footer
 * and the page title. No page decides for itself what a rule, a gap, a tag or
 * a colour is.
 */

import type { RenderElement } from 'claude-code'

import type { AgentStatus, ResolvedTheme, StatusTone } from '../types'
import { cellsOf, endClip, padCells, wrapName } from './format'
import type { Group } from './scan'
import type { Lang } from './strings'
import { statusBadgeOf } from './theme'

/** The engine's element table for one surface. */
export type Kit = Record<'Box' | 'Text' | 'Button', (props: Record<string, unknown>) => RenderElement>

/** Space, in cells. The only three values any drawing may use. */
export const SP = {
  /** The page's left margin, a row's first indent, a section's body indent. */
  inline: 2,
  /** Between two columns, or two filter items, on one line. */
  group: 2,
  /** The empty row between two detail sections. */
  section: 1,
} as const

/** The greys a structural element may take. Colour is never decoration. */
export const INK = {
  /** Rules, branch bars, table heads: the quietest thing that still shows. */
  frame: 'inactive',
  /** Secondary words: hints, labels, counts that are not a state. */
  muted: 'subtle',
  /** Body text: the theme's own foreground. */
  body: undefined,
  /** The one accent: what is current, selected, or being worked. */
  accent: 'claude',
} as const

/** A state's colour. Same meaning, same key, everywhere. */
export type Tone = 'claude' | 'error' | 'warning' | 'success' | 'subtle'

/**
 * The one status word table. A page never writes a label or picks a colour for
 * a status itself: the rail, the row tag and the detail tag all read this.
 */
export const STATUS_TAG: Record<Group, { full: string; short: string; mini: string; tone: Tone }> = {
  doing: { full: '进行中', short: '进行', mini: '进', tone: 'claude' },
  ready: { full: '待归档', short: '待办', mini: '待', tone: 'warning' },
  broken: { full: '归档异常', short: '异常', mini: '异', tone: 'error' },
  archived: { full: '已归档', short: '完成', mini: '完', tone: 'success' },
  bare: { full: '无任务清单', short: '无单', mini: '无', tone: 'subtle' },
}

/**
 * The four-cell English status words. Chinese's two glyphs are four cells; the
 * English spelling is padded to the same width so a badge never moves.
 */
export const STATUS_WORD_EN: Record<Group, string> = {
  doing: 'RUN ',
  ready: 'RDY ',
  broken: 'ERR ',
  archived: 'DONE',
  bare: 'NONE',
}

/** The status word a badge carries: four cells in either language. */
export function statusWordOf(group: Group, lang: Lang): string {
  return padCells(lang === 'en' ? STATUS_WORD_EN[group] : STATUS_TAG[group].short, 4)
}

/** The theme's semantic state key for a list group. */
export const STATUS_TONE: Record<Group, StatusTone> = {
  doing: 'running',
  ready: 'ready',
  broken: 'anomaly',
  archived: 'done',
  bare: 'muted',
}

export function statusToneOf(group: Group): StatusTone {
  return STATUS_TONE[group]
}

const AGENT_WORD_EN: Record<AgentStatus, string> = {
  pending: 'WAIT',
  running: 'RUN ',
  waiting: 'WAIT',
  idle: 'IDLE',
  completed: 'DONE',
  failed: 'FAIL',
  killed: 'KILL',
}

/** The roster's four-cell status word in either language. */
export function agentStatusWordOf(status: AgentStatus, lang: Lang, zh: string): string {
  return padCells(lang === 'en' ? AGENT_WORD_EN[status] : zh, 4)
}

/** How wide the status column is: six cells above 40 columns, two below. */
export function tagWidth(columns: number): number {
  return columns >= 40 ? 6 : 2
}

/** The status word at this width: two glyphs, or the single-glyph short form. */
export function tagOf(group: Group, columns: number): string {
  return columns >= 40 ? STATUS_TAG[group].short : STATUS_TAG[group].mini
}

/** The colour a stretch speaks with. */
export function toneOf(group: Group): Tone {
  return STATUS_TAG[group].tone
}

/** The cells a page title leaves free at its right end for a floating back button. */
export const BACK_ROOM = 10

/** A full-width rule: the only horizontal structure direction D draws. */
export function ruleOf(columns: number): string {
  return '─'.repeat(Math.max(1, columns))
}

/** One flat row, padded to the page's width. Columns are already clipped. */
export function rowOf(line: string, columns: number): string {
  const width = Math.max(1, columns)

  return padCells(endClip(line, width), width)
}

/**
 * The right side of the footer: counts on the left, key hints on the right, and
 * blanks between them. The left side is never cut to make room for the right.
 */
export function footerOf(left: string, right: string, columns: number): string {
  const width = Math.max(1, columns)

  if (right === '') {
    return endClip(left, width)
  }

  const room = width - cellsOf(left) - cellsOf(` ${right}`)

  return room >= 0 ? `${left}${' '.repeat(room)} ${right}` : padCells(endClip(left, width), width)
}

/**
 * A detail title in as many rows as it needs. The first row keeps `BACK_ROOM`
 * clear on the right for the floating back button; every row keeps the page's
 * left margin. The title is content: it is wrapped, never cut.
 */
export function pageTitleOf(title: string, columns: number, hasBack = true): string[] {
  const room = Math.max(8, columns - SP.inline - (hasBack ? BACK_ROOM : 0))

  return wrapName(title, room)
}


/** The colour a semantic tone speaks with in this theme. */
export function toneColor(theme: ResolvedTheme, tone: Tone | undefined): string | undefined {
  if (tone === undefined) {
    return theme.colors.fgPrimary
  }

  if (tone === 'claude') {
    return theme.colors.accentPrimary
  }

  if (tone === 'warning') {
    return theme.colors.status.running.fg
  }

  if (tone === 'error') {
    return theme.colors.status.anomaly.fg
  }

  if (tone === 'success') {
    return theme.colors.status.ready.fg
  }

  return theme.colors.fgMuted
}

/** The structure a theme paints text with. */
export type InkKey = 'frame' | 'muted' | 'body' | 'accent'

export function inkColor(theme: ResolvedTheme, ink: InkKey): string | undefined {
  if (ink === 'frame') {
    return theme.colors.borderSubtle
  }

  if (ink === 'muted') {
    return theme.colors.fgMuted
  }

  if (ink === 'accent') {
    return theme.colors.accentPrimary
  }

  return theme.colors.fgPrimary
}

/** One status badge: its six-cell (or two-cell narrow) text and colours. */
export type StatusBadge = { text: string; fg: string; bg: string | undefined }

const MINI_EN: Record<Group, string> = {
  doing: 'R',
  ready: 'W',
  broken: 'E',
  archived: 'D',
  bare: 'N',
}

export function statusMiniOf(group: Group, lang: Lang): string {
  return lang === 'en' ? MINI_EN[group] : STATUS_TAG[group].mini
}

export type BadgeMode = 'full' | 'mini' | 'narrow'

/** Which badge a column width draws: two glyphs, one in six cells, or two cells. */
export function badgeModeOf(columns: number): BadgeMode {
  return columns >= 48 ? 'full' : columns >= 40 ? 'mini' : 'narrow'
}

export function statusBadgeFor(
  theme: ResolvedTheme,
  group: Group,
  lang: Lang,
  mode: BadgeMode = 'full',
): StatusBadge {
  const tone = statusToneOf(group)
  const colour = theme.colors.status[tone]

  if (mode === 'narrow') {
    return { text: padCells(statusMiniOf(group, lang), 2), fg: colour.fg, bg: undefined }
  }

  const word = mode === 'mini' ? padCells(statusMiniOf(group, lang), 4) : statusWordOf(group, lang)

  return {
    text: statusBadgeOf(theme, word),
    fg: colour.fg,
    bg: theme.layout.statusStyle === 'block' ? colour.bg : undefined,
  }
}

const AGENT_TONE_KEY: Record<AgentStatus, StatusTone> = {
  pending: 'ready',
  running: 'running',
  waiting: 'ready',
  idle: 'muted',
  completed: 'done',
  failed: 'anomaly',
  killed: 'anomaly',
}

/** One roster status as the same six-cell badge a list row carries. */
export function agentBadgeFor(
  theme: ResolvedTheme,
  status: AgentStatus,
  lang: Lang,
  mode: BadgeMode,
  zh: string,
): StatusBadge {
  const colour = theme.colors.status[AGENT_TONE_KEY[status]]
  const word = agentStatusWordOf(status, lang, zh)

  if (mode === 'narrow') {
    return { text: padCells(word.trim().slice(0, 1), 2), fg: colour.fg, bg: undefined }
  }

  const shown = mode === 'mini' ? padCells(word.trim().slice(0, 1), 4) : word

  return {
    text: statusBadgeOf(theme, shown),
    fg: colour.fg,
    bg: theme.layout.statusStyle === 'block' ? colour.bg : undefined,
  }
}

/** A rule drawn with the theme's own horizontal glyph, exactly this wide. */
export function themeRuleOf(theme: ResolvedTheme, columns: number): string {
  return theme.glyphs.hRule.repeat(Math.max(1, columns))
}

/** A flat row clipped and padded to the theme's inner width. */
export function themeRowOf(theme: ResolvedTheme, line: string, columns: number): string {
  const width = Math.max(1, columns)

  return padCells(endClip(line, width), width)
}

/** The text a tab draws in this theme; underline is applied by the caller. */
export function tabLabelOf(theme: ResolvedTheme, label: string, hint: string): string {
  if (theme.layout.tabStyle === 'lazygit') {
    return `[${hint}]${label}`
  }

  if (theme.layout.tabStyle === 'brackets') {
    return `[${label}]`
  }

  return label
}

/** The Box props that draw this theme's outer frame, or none at all. */
export function framePropsOf(theme: ResolvedTheme): Record<string, unknown> {
  if (!theme.useFrame) {
    return {}
  }

  return {
    borderStyle: theme.layout.frameStyle,
    borderColor: theme.colors.borderPrimary,
    paddingX: 1,
  }
}

/** A column of one list. `fill` takes whatever the fixed columns leave. */
export type Col = { key: string; width?: number; align?: 'left' | 'right'; head?: string }

/**
 * The columns of a list, shared by its heading (if any) and every one of its
 * rows. One `fill` column at most, and it must be last: two of them would eat
 * each other.
 */
export function widthsOf(cols: readonly Col[], inner: number): number[] {
  const fixed = cols.reduce((sum, one) => sum + (one.width ?? 0), 0)
  const gaps = SP.group * Math.max(0, cols.length - 1)

  return cols.map(one => (one.width === undefined ? Math.max(1, inner - fixed - gaps) : one.width))
}

/** One line of a list: each column at its width, joined by `SP.group`. */
export function lineOf(cols: readonly Col[], cells: readonly string[], inner: number): string {
  const widths = widthsOf(cols, inner)

  return cells
    .map((cell, at) => {
      const width = widths[at] ?? 1
      const roomy = endClip(cell, width)

      if (cols[at]?.align === 'right') {
        return `${' '.repeat(Math.max(0, width - cellsOf(roomy)))}${roomy}`
      }

      return padCells(roomy, width)
    })
    .join(' '.repeat(SP.group))
}
