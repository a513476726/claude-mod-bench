/**
 * The three built-in themes, as data: every colour, character and structural
 * choice the panel can make, and the one resolver every page reads.
 *
 * Nothing here draws, imports React or touches the store. An unknown, missing
 * or corrupt choice falls back to the default rather than failing a draw.
 */

import type { ResolvedTheme, StatusTone, SurfaceMode, ThemeDefinition, ThemeGlyphs, ThemeId, ThemePalette } from '../types'
import { padCells } from './format'

export type { ResolvedTheme, StatusTone, SurfaceMode, ThemeDefinition, ThemeGlyphs, ThemeId, ThemePalette }

export const DEFAULT_THEME_ID: ThemeId = 'lazygit-focus'

/**
 * The status badge is always six cells: `[进行]` or ` 进行 `, with a four-cell
 * word in the middle. The column width is the same, so no later column moves
 * when a theme or a language changes.
 */
export const STATUS_BADGE_CELLS = 6

const V05: ThemeDefinition = {
  id: 'lazygit-focus',
  label: { zh: 'V05 · Lazygit 焦框', en: 'V05 · Lazygit Active-Border' },
  palette: {
    dark: {
      bgCanvas: '#0D1014', bgSurface: '#13171D', bgSelected: '#133223', bgRibbon: '#131820', bgCode: '#090B0E',
      fgPrimary: '#E5E7EB', fgSecondary: '#9CA3AF', fgMuted: '#6B7280', fgInverse: '#061A10',
      borderPrimary: '#22C55E', borderSubtle: '#2D3748',
      accentPrimary: '#22C55E', accentSecondary: '#38BDF8',
      status: {
        running: { fg: '#FACC15', bg: '#2C2509' },
        ready: { fg: '#4ADE80', bg: '#102B1B' },
        anomaly: { fg: '#F87171', bg: '#331416' },
        done: { fg: '#6B7280', bg: '#1B2028' },
        muted: { fg: '#6B7280', bg: '#171C22' },
      },
      diff: { addFg: '#4ADE80', addBg: '#0E2A1A', delFg: '#F87171', delBg: '#321518', hunkFg: '#38BDF8' },
    },
    light: {
      bgCanvas: '#FFFFFF', bgSurface: '#F8FAFC', bgSelected: '#DCFCE7', bgRibbon: '#F1F5F9', bgCode: '#F8FAFC',
      fgPrimary: '#111827', fgSecondary: '#4B5563', fgMuted: '#9CA3AF', fgInverse: '#FFFFFF',
      borderPrimary: '#16A34A', borderSubtle: '#CBD5E1',
      accentPrimary: '#15803D', accentSecondary: '#0284C7',
      status: {
        running: { fg: '#B45309', bg: '#FEF3C7' },
        ready: { fg: '#15803D', bg: '#DCFCE7' },
        anomaly: { fg: '#DC2626', bg: '#FEE2E2' },
        done: { fg: '#6B7280', bg: '#F3F4F6' },
        muted: { fg: '#9CA3AF', bg: '#F8FAFC' },
      },
      diff: { addFg: '#15803D', addBg: '#DCFCE7', delFg: '#DC2626', delBg: '#FEE2E2', hunkFg: '#0284C7' },
    },
  },
  layout: {
    useOuterFrame: true,
    frameStyle: 'single',
    frameCollapseBelowCols: 56,
    indentCells: 1,
    columnGapCells: 2,
    tabStyle: 'lazygit',
    statusStyle: 'framed',
    buttonStyle: 'brackets',
    doubleHeaderRule: false,
  },
  glyphs: {
    hRule: '─', hSubtle: '─', vRule: '│',
    cornerTL: '┌', cornerTR: '┐', cornerBL: '└', cornerBR: '┘',
    teeL: '├', teeR: '┤', activeMarker: '>',
  },
}

const V09: ThemeDefinition = {
  id: 'gruvbox-warm',
  label: { zh: 'V09 · Gruvbox 复古护眼', en: 'V09 · Gruvbox Retro Craft' },
  palette: {
    dark: {
      bgCanvas: '#1D2021', bgSurface: '#282828', bgSelected: '#3C3836', bgRibbon: '#282828', bgCode: '#161819',
      fgPrimary: '#EBDBB2', fgSecondary: '#BDAE93', fgMuted: '#928374', fgInverse: '#1D2021',
      borderPrimary: '#504945', borderSubtle: '#3C3836',
      accentPrimary: '#FE8019', accentSecondary: '#83A598',
      status: {
        running: { fg: '#FABD2F', bg: '#3B3014' },
        ready: { fg: '#B8BB26', bg: '#2B2E14' },
        anomaly: { fg: '#FB4934', bg: '#3D1916' },
        done: { fg: '#928374', bg: '#2C2927' },
        muted: { fg: '#928374', bg: '#282828' },
      },
      diff: { addFg: '#B8BB26', addBg: '#2B2E14', delFg: '#FB4934', delBg: '#3D1916', hunkFg: '#83A598' },
    },
    light: {
      bgCanvas: '#FBF1C7', bgSurface: '#F2E5BC', bgSelected: '#EBDBB2', bgRibbon: '#EBDBB2', bgCode: '#F2E5BC',
      fgPrimary: '#3C3836', fgSecondary: '#665C54', fgMuted: '#928374', fgInverse: '#FBF1C7',
      borderPrimary: '#BDAE93', borderSubtle: '#D5C4A1',
      accentPrimary: '#AF3A03', accentSecondary: '#076678',
      status: {
        running: { fg: '#B57614', bg: '#F4E2B8' },
        ready: { fg: '#79740E', bg: '#E6E4B8' },
        anomaly: { fg: '#9D0006', bg: '#F4CFC8' },
        done: { fg: '#7C6F64', bg: '#E5D8B3' },
        muted: { fg: '#928374', bg: '#F2E5BC' },
      },
      diff: { addFg: '#79740E', addBg: '#E6E4B8', delFg: '#9D0006', delBg: '#F4CFC8', hunkFg: '#076678' },
    },
  },
  layout: {
    useOuterFrame: false,
    frameStyle: 'single',
    frameCollapseBelowCols: 0,
    indentCells: 2,
    columnGapCells: 2,
    tabStyle: 'brackets',
    statusStyle: 'framed',
    buttonStyle: 'brackets',
    doubleHeaderRule: true,
  },
  glyphs: {
    hRule: '─', hSubtle: '─', vRule: '│',
    cornerTL: '┌', cornerTR: '┐', cornerBL: '└', cornerBR: '┘',
    teeL: '├', teeR: '┤', activeMarker: '>',
  },
}

const V08: ThemeDefinition = {
  id: 'charm-crush',
  label: { zh: 'V08 · Charm 柔彩编排', en: 'V08 · Charm Crush Editorial' },
  palette: {
    dark: {
      bgCanvas: '#14121D', bgSurface: '#1B1826', bgSelected: '#27223B', bgRibbon: '#1E1A2C', bgCode: '#0F0D16',
      fgPrimary: '#EDE9FE', fgSecondary: '#A8A2C2', fgMuted: '#6D6687', fgInverse: '#14121D',
      borderPrimary: '#443C63', borderSubtle: '#2B2540',
      accentPrimary: '#C084FC', accentSecondary: '#F472B6',
      status: {
        running: { fg: '#C084FC', bg: '#2A1D3D' },
        ready: { fg: '#34D399', bg: '#122C24' },
        anomaly: { fg: '#FB7185', bg: '#361722' },
        done: { fg: '#7C7499', bg: '#201C30' },
        muted: { fg: '#6D6687', bg: '#1A1726' },
      },
      diff: { addFg: '#34D399', addBg: '#122C24', delFg: '#FB7185', delBg: '#361722', hunkFg: '#F472B6' },
    },
    light: {
      bgCanvas: '#FBF9FF', bgSurface: '#F3EEFC', bgSelected: '#E9DDFE', bgRibbon: '#EFE8FA', bgCode: '#F5F1FC',
      fgPrimary: '#1E1633', fgSecondary: '#584D75', fgMuted: '#8B81A8', fgInverse: '#FFFFFF',
      borderPrimary: '#C4B5E3', borderSubtle: '#DFD5F2',
      accentPrimary: '#7E22CE', accentSecondary: '#DB2777',
      status: {
        running: { fg: '#7E22CE', bg: '#F3E8FF' },
        ready: { fg: '#059669', bg: '#D1FAE5' },
        anomaly: { fg: '#E11D48', bg: '#FFE4E6' },
        done: { fg: '#716594', bg: '#EDE9F7' },
        muted: { fg: '#8B81A8', bg: '#F3EEFC' },
      },
      diff: { addFg: '#059669', addBg: '#D1FAE5', delFg: '#E11D48', delBg: '#FFE4E6', hunkFg: '#DB2777' },
    },
  },
  layout: {
    useOuterFrame: true,
    frameStyle: 'round',
    frameCollapseBelowCols: 56,
    indentCells: 2,
    columnGapCells: 2,
    tabStyle: 'underline',
    statusStyle: 'block',
    buttonStyle: 'brackets',
    doubleHeaderRule: false,
  },
  glyphs: {
    hRule: '─', hSubtle: '┄', vRule: '│',
    cornerTL: '╭', cornerTR: '╮', cornerBL: '╰', cornerBR: '╯',
    teeL: '├', teeR: '┤',
    // The spec's `▎` is East Asian Ambiguous: it may draw two cells in a CJK
    // terminal and shift every column after it. The safe marker wins.
    activeMarker: '>',
  },
}

export const THEME_REGISTRY: Record<ThemeId, ThemeDefinition> = {
  'lazygit-focus': V05,
  'gruvbox-warm': V09,
  'charm-crush': V08,
}

export const THEME_LIST: readonly ThemeDefinition[] = [V05, V09, V08]

const ASCII_GLYPHS: ThemeGlyphs = {
  hRule: '-', hSubtle: '-', vRule: '|',
  cornerTL: '+', cornerTR: '+', cornerBL: '+', cornerBR: '+',
  teeL: '+', teeR: '+', activeMarker: '>',
}

function safeColumns(columns: number): number {
  return Math.max(24, Math.floor(columns || 80))
}

function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(THEME_REGISTRY, value)
}

/** The columns a theme leaves for page content at this terminal width. */
export function calcInnerCols(def: ThemeDefinition, columns: number): number {
  const safe = safeColumns(columns)
  const framed = def.layout.useOuterFrame && safe >= def.layout.frameCollapseBelowCols

  return framed ? Math.max(20, safe - 4) : safe
}

/**
 * The one theme entry point: never throws, always answers with a theme.
 * Unknown ids fall back to the default; anything but `light` reads dark.
 */
export function resolveTheme(
  rawId: unknown,
  rawSurface: unknown,
  bodyColumns: number,
  options?: { asciiOnly?: boolean; noRoundedCorners?: boolean },
): ResolvedTheme {
  const id: ThemeId = isThemeId(rawId) ? rawId : DEFAULT_THEME_ID
  const def = THEME_REGISTRY[id]
  const surface: SurfaceMode = rawSurface === 'light' ? 'light' : 'dark'
  const safe = safeColumns(bodyColumns)
  const useFrame = def.layout.useOuterFrame && safe >= def.layout.frameCollapseBelowCols
  const innerCols = useFrame ? Math.max(20, safe - 4) : safe

  let glyphs = def.glyphs

  if (options?.asciiOnly === true) {
    glyphs = ASCII_GLYPHS
  } else if (options?.noRoundedCorners === true && glyphs.cornerTL === '╭') {
    glyphs = { ...glyphs, cornerTL: '┌', cornerTR: '┐', cornerBL: '└', cornerBR: '┘' }
  }

  return {
    id,
    def,
    label: def.label,
    surface,
    colors: def.palette[surface],
    layout: def.layout,
    glyphs,
    useFrame,
    innerCols,
    frameRows: useFrame ? 2 : 0,
  }
}

/** The four-cell status word, wrapped in the badge its theme draws: six cells. */
export function statusBadgeOf(theme: ResolvedTheme, word: string): string {
  if (theme.layout.statusStyle === 'block') {
    return ` ${word} `
  }

  if (theme.layout.statusStyle === 'text') {
    return padCells(word, STATUS_BADGE_CELLS)
  }

  return `[${word}]`
}

/**
 * The rows a list may show: the page's fixed chrome (tabs, two rules, the
 * rails, the footer), the frame's own rows, and the branch rail all come out
 * first; three rows are the floor.
 */
export function calcVisibleListRows(bodyRows: number, frameRows: number, railRows: number, branchRows: number): number {
  // Tabs 1 + the three full-width rules + the footer = 5; the rails and the
  // frame come out next, then the branch rail.
  const fixed = 1 + 3 + Math.max(0, railRows) + 1 + Math.max(0, frameRows)

  return Math.max(3, Math.max(0, bodyRows) - fixed - Math.max(0, branchRows))
}
