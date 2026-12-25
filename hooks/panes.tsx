import type { EngineInterface, PluginOptions, RenderElement, RenderSurface, UiPressArgument } from 'claude-code'

import type { AgentRow, Branch, Meter, ResolvedTheme, ReviewFile, ReviewStore, ScanState, SoundEvent, SoundSettings, SoundSwitchKey, SpecChange, SurfaceChoice, ThemeAtomState } from '../types'
import { statsOf } from './conversation'
import { closeoutOf } from './closeout'
import { type DiffGroup, type DiffShown, type FileShown } from './files'
import { cellsOf, clipBranch, ctxOf, endClip, fitBranch, fold, kmOf, lineWindowOf, padCells, spanOf, timeOf, whenOf, wrapKeep } from './format'
import { windowOf } from './review'
import { failuresOf, groupFailures, isLooping } from './failure'
import { quotaOf, usdOf, type BreakdownRow, type BreakdownStore } from './meter'
import {
  DETAIL_BUDGET,
  GROUP_ORDER,
  SECTION_HEAD,
  STATS_KEYS,
  TOOLS_ROW,
  callDetailOf,
  AGENT_TONE,
  closeoutTallyOf,
  agentItemsOf,
  drillItemsOf,
  filterOf,
  headLineOf,
  itemsOf,
  soundItemsOf,
  takeRows,
  tallyOf,
  type DetailSection,
  type Item,
  type SpecFilter,
  type TabId,
} from './items'
import type { Group } from './scan'
import { firstLineOf, type Prompt } from './prompts'
import { SOUND_EVENTS, assetOf, familyNameOf, pickOf, soundNameOf, soundsByFamily } from './sounds'
import { stringsOf, type Lang } from './strings'
import {
  SP,
  STATUS_TAG,
  footerOf,
  framePropsOf,
  inkColor,
  pageTitleOf,
  agentBadgeFor,
  badgeModeOf,
  statusBadgeFor,
  tabLabelOf,
  tagWidth,
  themeRuleOf,
  toneColor,
  widthsOf,
  type Col,
  type StatusBadge,
  type Tone,
} from './ui'
import { THEME_LIST, calcVisibleListRows, resolveTheme } from './theme'

/**
 * The tail a prompt row draws, and the room its words may take: measured, not
 * guessed. Below 56 columns the scope and launch count go; the copy count, the
 * copy button and the delete button stay.
 */
export function promptTailOf(
  columns: number,
  copies: number,
  launches: number,
  scope: 'global' | 'project',
  pending: boolean,
): {
  scopeText: string
  countText: string
  launchText: string
  askText: string
  showCopy: boolean
  tailCells: number
  room: number
} {
  const wide = columns >= 56
  const scopeText = wide ? `${scope === 'global' ? '全局' : '项目'}  ` : ''
  // The narrowest rows shorten the question and let the copy door and the count
  // go while the delete is being confirmed: the row must still fit its page.
  const countText = pending && columns < 32 ? '' : `×${copies}  `
  const launchText = wide ? `发${launches}  ` : ''
  const askText = pending ? (columns < 40 ? '确认？ ' : '确认删除？ ') : ''
  const showCopy = !(pending && columns < 32)
  const tailCells =
    cellsOf(scopeText) +
    cellsOf(countText) +
    cellsOf(launchText) +
    cellsOf(askText) +
    (showCopy ? cellsOf('复制') : 0) +
    cellsOf('删除') +
    (pending ? 1 + cellsOf('取消') : 0) +
    2

  return { scopeText, countText, launchText, askText, showCopy, tailCells, room: Math.max(1, columns - SP.inline - tailCells) }
}

/** The form a tab draws in below the theme's own label: one character under 40
 * columns, where English short names would overflow a 24-column row, the short
 * name above it. */
export function tabLabelAt(columns: number, label: string, short: string, tiny: string): string {
  return columns < 40 ? tiny : short
}

export function tabTextOf(theme: ResolvedTheme, columns: number, label: string, short: string, tiny: string, hint: string): string {
  return columns < 48 ? tabLabelAt(columns, label, short, tiny) : tabLabelOf(theme, label, hint)
}

/** What the tab row costs in cells at this width, as it is actually drawn: below
 * 64 every tab wears the theme's own label; at 64 and up the unselected ones wear
 * the engine's brackets and the selected one does not. The words are the ones the
 * page draws, so English is measured in English. */
export function tabBarCellsOf(columns: number, words = stringsOf('zh'), theme?: ResolvedTheme): number {
  const resolved = theme ?? resolveTheme('lazygit-focus', 'dark', columns)
  const n = TABS.length
  const labels = columns >= 64
    ? TABS.reduce((sum, one) => sum + cellsOf(words.tabs[one.id].label), 0)
    : TABS.reduce(
        (sum, one) =>
          sum +
          (columns < 48
            ? cellsOf(tabLabelAt(columns, words.tabs[one.id].label, words.tabs[one.id].short, words.tabs[one.id].tiny))
            : cellsOf(tabLabelOf(resolved, words.tabs[one.id].label, one.hint))),
        0,
      )
  // The selected tab leaves the engine's bracket form: the widest theme label is
  // what the row must still hold in its place.
  const selected = TABS.reduce(
    (max, one) => Math.max(max, cellsOf(tabLabelOf(resolved, words.tabs[one.id].label, one.hint)) - cellsOf(words.tabs[one.id].label)),
    0,
  )

  return 2 + labels + (columns >= 48 ? n - 1 : 0) + (columns >= 64 ? 4 * (n - 1) + selected : 0)
}

/** The tab row plus the count when it fits: `showTabCount` reads this one. */
export function tabRowCellsOf(columns: number, count: number, words = stringsOf('zh'), theme?: ResolvedTheme): number {
  return tabBarCellsOf(columns, words, theme) + (columns >= 40 ? cellsOf(`${count} 项`) + 1 : 0)
}

export const TABS = [
  { id: 'conversation', label: '会话', short: '会话', hint: '1' },
  { id: 'review', label: '改动', short: '改动', hint: '2' },
  { id: 'spec', label: '变更', short: '变更', hint: '3' },
  { id: 'agent', label: '代理', short: '代理', hint: '4' },
  { id: 'more', label: '更多', short: '更多', hint: '5' },
] as const

/** The OpenSpec row at its widest; narrower pages drop columns from the right. */
export const LIST_COLS: Col[] = [
  { key: 'cur', width: 2 },
  { key: 'tag', width: 5 },
  { key: 'done', width: 6 },
  { key: 'age', width: 5 },
  { key: 'repo', width: 14 },
  { key: 'name' },
]

export function listColsOf(columns: number): Col[] {
  const cols: Col[] = [
    { key: 'cur', width: 2 },
    { key: 'tag', width: tagWidth(columns) },
  ]

  if (columns >= 48) {
    cols.push({ key: 'done', width: 6 })
  }

  if (columns >= 80) {
    cols.push({ key: 'age', width: 5 })
  }

  if (columns >= 64) {
    cols.push({ key: 'repo', width: 14 })
  }

  cols.push({ key: 'name' })

  return cols
}

export function convColsOf(columns: number): Col[] {
  return [
    { key: 'cur', width: 2 },
    { key: 'tag', width: tagWidth(columns) },
    { key: 'time', width: 5 },
    { key: 'summary' },
  ]
}

export function mcpColsOf(columns: number): Col[] {
  return [
    { key: 'cur', width: 2 },
    { key: 'tag', width: tagWidth(columns) },
    { key: 'count', width: 6 },
    { key: 'name' },
  ]
}

export function soundColsOf(columns: number): Col[] {
  return [
    { key: 'cur', width: 2 },
    { key: 'tag', width: tagWidth(columns) },
    { key: 'name' },
  ]
}

/** The 改动 page's rows: the source drops first, then the repo, then the path clips. */
export function reviewColsOf(columns: number): Col[] {
  const cols: Col[] = [{ key: 'cur', width: 2 }]

  if (columns >= 48) {
    cols.push({ key: 'repo', width: 14 })
  }

  cols.push({ key: 'counts', width: 10 })

  if (columns >= 64) {
    cols.push({ key: 'source', width: 2 })
  }

  cols.push({ key: 'name' })

  return cols
}

/** One optional reading at the end of the conversation rail. */
export type RailPart = { key: 'ctx' | 'five_hour' | 'seven_day' | 'usd'; text: string; tone: Tone }

/**
 * The rail's tail, selected by width. The full head is tried first; within it,
 * parts are kept in display order and dropped in reverse (cost, then the seven-day
 * window, then the five-hour one, then CTX). Only when even the full head alone
 * does not fit are `缓存读 / 缓存写` shortened to `读 / 写` — by then every part is
 * gone, which is the order the spec promises. The row never wraps.
 */
export function railOf(
  base: string,
  narrow: string,
  reading: { text: string; tone: Tone },
  meter: Meter,
  room: number,
): { head: string; parts: RailPart[] } {
  const isFull = cellsOf(base) <= room
  const head = isFull ? base : cellsOf(narrow) <= room ? narrow : endClip(narrow, Math.max(1, room))
  const five = quotaOf(meter, 'five_hour')
  const seven = quotaOf(meter, 'seven_day')
  const candidates: RailPart[] = [
    { key: 'ctx', text: ` · CTX ${reading.text}`, tone: reading.tone },
    ...(five === undefined ? [] : [{ key: 'five_hour' as const, text: ` · 5h ${five.text}`, tone: five.tone as Tone }]),
    ...(seven === undefined ? [] : [{ key: 'seven_day' as const, text: ` · 7d ${seven.text}`, tone: seven.tone as Tone }]),
    { key: 'usd', text: ` · ${usdOf(meter.usd)}`, tone: 'subtle' as Tone },
  ]
  const parts: RailPart[] = []

  if (!isFull) {
    return { head, parts }
  }

  let left = room - cellsOf(head)

  for (const one of candidates) {
    const width = cellsOf(one.text)

    if (width > left) {
      break
    }

    parts.push(one)
    left -= width
  }

  return { head, parts }
}

/** The tab on show, the row the ring is on, and whether that row is open. */
export type PaneState = {
  tab: TabId
  index: number
  isDetail: boolean
  /** The long body shown whole, over the detail it belongs to; null at the detail. */
  fullSection: 'input' | 'answer' | null
  /** The drill-down the person is inside, one id per level; empty at the tab's list. */
  path: string[]
  /** What the OpenSpec list is narrowed to; survives redraws and page switches. */
  filter: SpecFilter
  /** Whether the branch rail shows every repo, or only its first few. */
  isBranchOpen?: boolean
  /** The prompt whose delete waits for a second press; null when none. */
  pendingDelete?: string | null
  /** The event whose sound picker is open on the sounds page; null when none. */
  soundOpen?: SoundEvent | null
  /** What the footer is saying instead of its own line, and which write put it there. */
  flash?: { text: string; token: number } | null
}

/** The live context window: the model's own window, and the input side of the last
 * response once one has come back. */
export type ContextFill = { tokens?: number; window: number }

/** The saved prompts in display order, and why the file could not be read. */
export type PromptStore = { list: Prompt[]; error?: string }

/** Everything the pane draws from: the store's values, and the doors it opens. */
export type PaneData = {
  state: PaneState
  /** Why the OpenSpec list is what it is, so an unread folder never reads as empty. */
  scanState: ScanState
  stored: Parameters<typeof itemsOf>[1]
  /** The context window's fill, as the engine last measured it. */
  ctx: ContextFill
  /** The session's cost and quota windows, read from the same usage call as `ctx`. */
  meter: Meter
  /** The context window by category, read on demand for the breakdown page. */
  breakdown: BreakdownStore
  /** The saved prompts, in display order. */
  prompts: PromptStore
  /** The editor the plugin is set to use, and the choices its config row offers. */
  editor: { current: string; options: string[]; error?: string }
  /** The session's subagents and teammates, in roster order. */
  agents: AgentRow[]
  /** The language the panel speaks. */
  lang: Lang
  /** The theme the panel draws with, and the surface it reads. */
  theme: ThemeAtomState
  /** The transcript read for the open agent's detail. */
  agentMessages: { id: string; lines: string[]; isTruncated?: boolean; error?: string }
  branches: Branch[]
  diff: DiffShown | null
  file: FileShown | null
  /** The 改动 page's rows and the selected file's diff/text. */
  review: ReviewStore
  /** Where the engine's window stood on this page, and how many rows the tree has. */
  scroll: { contentRows: number; page: string }
}

/**
 * A stored page from the five-tab build, moved onto today's four: the old
 * OpenSpec tab becomes 变更, the old MCP tab becomes 会话 with its MCP door
 * open, and the old 提示音 / 其他 tabs become 更多. A page already on the four
 * tabs is left exactly as it was.
 */
export function migrateView(stored: PaneState): PaneState {
  const tab = stored.tab as string
  const base = { ...stored, index: 0, isDetail: false, fullSection: null }

  if (tab === 'openspec') {
    return { ...base, tab: 'spec', path: [] }
  }

  if (tab === 'mcp') {
    return { ...base, tab: 'conversation', path: ['mcp'] }
  }

  if (tab === 'sounds' || tab === 'other') {
    return { ...base, tab: 'more', path: [] }
  }

  return stored
}

/** The page an offset belongs to: a drill level, a diff file, a full body, a list. */
export function pageKeyOf(state: PaneState, diff: DiffShown | null, file: FileShown | null): string {  if (file !== null) {
    return `file:${file.path}`
  }

  if (diff !== null) {
    if (!state.isDetail) {
      return `diff:${diff.repo}:list`
    }

    const group = diff.groups?.[state.index]

    return `diff:${diff.repo}:${group?.rel ?? state.index}:${state.fullSection ?? ''}`
  }

  if (state.path.length > 0) {
    return `path:${state.tab}:${state.path.join('>')}:${state.isDetail ? 'detail' : 'list'}`
  }

  if (state.isDetail) {
    return `detail:${state.tab}:${state.index}:${state.fullSection ?? ''}`
  }

  return `list:${state.tab}`
}

/** What a press in the pane asks of the store, which only the register can write. */
export type PaneActions = {
  setView: (next: PaneState) => Promise<void>
  /** A page change: the view moves and the pane's window returns to the top. */
  navigate: (next: PaneState) => Promise<void>
  /** A tab change: the view moves, and any diff or file page closes with it. */
  navigateTab: (next: PaneState) => Promise<void>
  toggleSound: (key: SoundSwitchKey) => Promise<void>
  /** Play one sound now, whatever its own switch says (the master switch still gates). */
  previewSound: (key: SoundSwitchKey) => Promise<void>
  /** Open or close the sound picker for one event (`null` closes it). */
  toggleSoundPicker: (event: SoundEvent | null) => Promise<void>
  /** Pick the clip an event plays; it is stored and previewed at once. */
  chooseSound: (event: SoundEvent, id: string) => Promise<void>
  closeFile: () => Promise<void>
  closeDiff: () => Promise<void>
  /** Expand one file on the 改动 page; the same file collapses. */
  toggleReviewFile: (path: string) => Promise<void>
  /** Collapse the expanded file and return to the list. */
  collapseReview: () => Promise<void>
  /** `j` / `k`: the next or previous file on the 改动 page. */
  stepReviewFile: (delta: number) => Promise<void>
  /** Open the selected 改动 file in the configured editor (or the pane). */
  openReviewFile: () => Promise<void>
  /** Copy the selected 改动 file's path, saying how it went in the footer. */
  copyReviewPath: (surface: RenderSurface) => Promise<void>
  /** Re-read the 改动 page now. */
  refreshReview: () => Promise<void>
  /** Show one body of the open detail whole, or (`null`) come back to the detail. */
  showSection: (section: 'input' | 'answer' | null) => Promise<void>
  showFile: (repo: string, rel: string) => Promise<void>
  openDiff: (repo: string) => Promise<void>
  editFile: (repo: string, rel: string) => Promise<void>
  /** Enter the prompt shelf, sorted as the person left it. */
  openPrompts: (next: PaneState) => Promise<void>
  /** Open the theme page; a choice applies at once. */
  openTheme: (next: PaneState) => Promise<void>
  chooseTheme: (id: string) => Promise<void>
  chooseSurface: (choice: SurfaceChoice) => Promise<void>
  /** Read the context breakdown, then open its page. */
  showBreakdown: (next: PaneState) => Promise<void>
  /** Read the context breakdown again, staying on its page. */
  refreshBreakdown: () => Promise<void>
  /** Read the editor choices, then open the editor page. */
  openEditor: (next: PaneState) => Promise<void>
  /** Set the plugin's editor option, keeping the page where it is. */
  chooseEditor: (value: string) => Promise<void>
  /** Read one agent's transcript, then open its detail page. */
  openAgent: (next: PaneState, id: string) => Promise<void>
  copyPrompt: (id: string, text: string, surface: RenderSurface) => Promise<void>
  /** Put a prompt in the input box; no box falls back to a copy. */
  launchPrompt: (id: string, text: string, surface: RenderSurface) => Promise<void>
  /** Prefill a command (a change's next step); never submit it. */
  fillPrompt: (text: string) => Promise<void>
  askDelete: (id: string) => Promise<void>
  cancelDelete: () => Promise<void>
  confirmDelete: (id: string) => Promise<void>
}

/** What `$.ui.resolve` hands the drawing: the element table of the surface in force. */
type RenderKit = Record<'Box' | 'Text' | 'Button', (props: Record<string, unknown>) => RenderElement>

type CodeKit = (props: { source: string; format?: 'source' | 'diff'; path?: string; wrap?: 'wrap' | 'truncate-end' }) => RenderElement

type PaneRenderProps = {
  props: { scroll: { offset: number; bodyRows: number }; bodyColumns: number }
}

/** The pane's body, drawn from the store. Throws on a read, and the hook draws that instead. */
export async function drawPane(
  $: EngineInterface,
  e: PaneRenderProps,
  data: PaneData,
  actions: PaneActions,
  options: PluginOptions,
): Promise<RenderElement> {
  const { Box, Text, Button, Code } = $.ui.resolve(e as never) as RenderKit & { Code: CodeKit }
  const { state, stored, branches, diff, file } = data
  const offset = Math.max(0, e.props.scroll.offset)
  const page = pageKeyOf(state, diff, file)
  const contentRows = data.scroll.page === page ? data.scroll.contentRows : 0
  const rows = Math.max(3, e.props.scroll.bodyRows)
  const columns = Math.max(24, e.props.bodyColumns)
  const theme = resolveTheme(data.theme?.id, data.theme?.surfaceChoice, columns)
  const inner = theme.innerCols
  const words = stringsOf(data.lang)
  const isSpec = state.tab === 'spec'
  const now = await $.clock.now()
  const all = state.tab === 'agent'
    ? agentItemsOf(data.agents, now, words.agent.status)
    : itemsOf(
        state.tab,
        stored,
        state.filter,
        now,
        Math.max(8, inner - SP.inline),
        data.editor.current,
        THEME_LIST.find(one => one.id === data.theme.id)?.label[data.lang] ?? '',
      )
  const counts = isSpec ? tallyOf(all) : new Map<Group, number>()
  const items = isSpec && state.filter.status !== 'all'
    ? all.filter(one => one.group === state.filter.status)
    : all
  const index = clampOf(state.index, items.length)
  const open = items[index]
  const tab = TABS.find(one => one.id === state.tab)

  const branchMax = branchLimitOf(rows, columns)
  const branchShown = state.isBranchOpen === true ? branches.length : Math.min(branchMax, branches.length)
  let branchRows = branches.length === 0
    ? 0
    : branchShown + (branches.length > branchMax && state.isBranchOpen !== true ? 1 : 0)
  const railRows = isSpec ? 3 : state.tab === 'conversation' ? (rows < 20 ? 1 : 2) : 1
  let room = calcVisibleListRows(rows, theme.frameRows, railRows, branchRows)
  let showBranchRail = true

  // A short window that cannot also hold every door drops the branch rail first:
  // the fourth door (theme) must not be the one that disappears.
  if (state.tab === 'more' && room < items.length && branchRows > 0) {
    showBranchRail = false
    branchRows = 0
    room = calcVisibleListRows(rows, theme.frameRows, railRows, 0)
  }

  /** One plain line inside a page, padded to its width. */
  const noteAt = (value: string) => (
    <Box flexDirection="column">
      {wrapKeep(value, Math.max(8, inner - SP.inline * 2), 0).map((one, at) => (
        <Text key={`note-${at}`} color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${one}`}</Text>
      ))}
    </Box>
  )

  /** The tab row: the theme's own label shape, one plain button per tab. */
  const tabCount = state.tab === 'review' ? data.review.files.length : items.length
  // A three-digit count beside five tabs is the one thing that can still push a
  // 48-column row past the page; the count steps aside rather than overflow.
  const showTabCount = columns >= 40 && tabRowCellsOf(columns, tabCount, words, theme) <= inner
  const tabBar = (
    <Box flexDirection="row">
      <Text> </Text>
      {TABS.flatMap((one, at) => {
        const isOn = state.tab === one.id
        const plainLabel = columns < 40 ? words.tabs[one.id].short : words.tabs[one.id].label
        const label = tabTextOf(theme, columns, words.tabs[one.id].label, words.tabs[one.id].short, words.tabs[one.id].tiny, one.hint)
        // Choosing the tab already open keeps the ring where it was; another tab starts at its first row.
        const pick = () => actions.navigateTab({ ...state, tab: one.id, index: isOn ? state.index : 0, isDetail: false, fullSection: null, path: [] })

        // The engine draws a hotkey only on its own Button, and only as `[ label ]`.
        // Wide panes keep the 1–5 keys that way; a selected tab, and every tab in
        // a narrow pane, use the theme's own label shape.
        const node = isOn ? (
          <Button key={`tab-${one.id}`} label={` ${label} `} plain onPress={pick}>
            <Text
              color={inkColor(theme, 'accent')}
              bold
              underline={theme.layout.tabStyle === 'underline'}
            >
              {label}
            </Text>
          </Button>
        ) : columns >= 64 ? (
          <Button key={`tab-${one.id}`} label={` ${plainLabel} `} hotkey={one.hint} dimColor onPress={pick} />
        ) : (
          <Button key={`tab-${one.id}`} label={` ${label} `} plain onPress={pick}>
            <Text color={inkColor(theme, 'muted')} dimColor>{label}</Text>
          </Button>
        )

        // Below 48 columns the five short names sit side by side: one cell of gap
        // each would overflow a 24-column pane.
        return at === 0 || columns < 48 ? [node] : [<Text key={`tab-gap-${one.id}`}> </Text>, node]
      })}
      <Box flexGrow={1} />
      {showTabCount ? <Text color={inkColor(theme, 'muted')}>{`${tabCount} 项`}</Text> : null}
      <Text> </Text>
    </Box>
  )

  /** A list page: tabs, rail, rows, footer and the branch rail. */
  const listPage = (rail: RenderElement, body: RenderElement, foot: string, keys: string) => (
    <Box flexDirection="column" width={columns} {...framePropsOf(theme)}>
      {tabBar}
      <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
      {rail}
      <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
      <Box flexDirection="column" flexGrow={1}>{body}</Box>
      <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
      <Text color={inkColor(theme, 'muted')}>{footerOf(foot, keys, inner)}</Text>
      {branchRail()}
    </Box>
  )

  /**
   * A quiet page: the whole title (wrapped, with room for the back), a status
   * line or a custom head, a full rule, the body, and the floating chrome.
   */
  const quietPage = (
    title: string,
    body: RenderElement,
    opts: {
      tag?: string
      tone?: Tone
      badge?: StatusBadge
      aside?: string
      head?: RenderElement
      onBack: () => Promise<void> | void
      isScrollable?: boolean
    },
  ) => (
    <Box flexDirection="column" flexGrow={1} position="relative">
      {pageTitleOf(title, columns).map((one, at) => (
        <Text key={`title-${at}`} color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${one}`}</Text>
      ))}
      {opts.head ?? ((opts.tag === undefined && opts.aside === undefined) ? null : (
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          {opts.badge !== undefined ? (
            <Text color={opts.badge.fg} backgroundColor={opts.badge.bg}>{opts.badge.text}</Text>
          ) : opts.tag === undefined ? null : (
            <Text color={toneColor(theme, opts.tone)}>{opts.tag}</Text>
          )}
          <Box flexGrow={1} />
          {opts.aside === undefined ? null : <Text dimColor>{opts.aside}</Text>}
          <Text> </Text>
        </Box>
      ))}
      <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, columns)}</Text>
      <Box flexDirection="column" flexGrow={0} flexShrink={0}>{body}</Box>
      {state.flash == null ? null : (
        <Text
          color={
            state.flash.text.startsWith('已填入')
              ? toneColor(theme, 'success')
              : state.flash.text.startsWith('已复制')
                ? toneColor(theme, 'warning')
                : toneColor(theme, 'error')
          }
        >
          {`${' '.repeat(SP.inline)}${endClip(state.flash.text, Math.max(4, columns - SP.inline))}`}
        </Text>
      )}
      {detailChrome(Box, Text, Button, opts.onBack, offset, rows, contentRows, columns, true, opts.isScrollable === true)}
    </Box>
  )


  /** One saved prompt: a press launches it, the tail copies or deletes it. */
  const promptRow = (one: Prompt) => {
    const pending = state.pendingDelete === one.id
    const { scopeText, countText, launchText, askText, showCopy, room } = promptTailOf(
      columns,
      one.copies,
      one.launches,
      one.scope,
      pending,
    )
    const first = endClip(firstLineOf(one.text), room)
    const tail = [
      scopeText === '' ? null : <Text key="scope" color={inkColor(theme, 'muted')}>{scopeText}</Text>,
      <Text key="count" color={inkColor(theme, 'muted')}>{countText}</Text>,
      launchText === '' ? null : <Text key="launch" color={inkColor(theme, 'muted')}>{launchText}</Text>,
      askText === '' ? null : <Text key="ask" color={toneColor(theme, 'warning')}>{askText}</Text>,
      showCopy ? (
        <Button
          key={`prompt-copy:${one.id}`}
          label="复制"
          plain
          onPress={(press: UiPressArgument) => void actions.copyPrompt(one.id, one.text, press.surface)}
        >
          <Text dimColor>复制</Text>
        </Button>
      ) : null,
      <Text key="gap"> </Text>,
      pending ? (
        <Button key={`prompt-del-ok:${one.id}`} label="删除" plain onPress={() => void actions.confirmDelete(one.id)}>
          <Text color={toneColor(theme, 'error')}>删除</Text>
        </Button>
      ) : (
        <Button key={`prompt-del:${one.id}`} label="删除" plain onPress={() => void actions.askDelete(one.id)}>
          <Text dimColor>删除</Text>
        </Button>
      ),
      pending ? <Text key="gap-2"> </Text> : null,
      pending ? (
        <Button key={`prompt-del-cancel:${one.id}`} label="取消" plain onPress={() => void actions.cancelDelete()}>
          <Text dimColor>取消</Text>
        </Button>
      ) : null,
      <Text key="tail"> </Text>,
    ]

    return (
      <Box key={`prompt-${one.id}`} flexDirection="row">
        <Button
          key={`prompt:${one.id}`}
          plain
          label={one.text}
          onPress={(press: UiPressArgument) => void actions.launchPrompt(one.id, one.text, press.surface)}
        >
          <Text wrap="truncate-end">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Text>{first}</Text>
          </Text>
        </Button>
        <Box flexGrow={1} />
        {tail}
      </Box>
    )
  }

  /** The prompt shelf: a quiet page, one row a copy, a second press to delete. */
  const promptsPage = () => {
    const list = data.prompts.list
    const flash = state.flash?.text
    const tone = flash === undefined
      ? inkColor(theme, 'muted')
      : flash.startsWith('已填入')
        ? toneColor(theme, 'success')
        : flash.startsWith('已复制')
          ? toneColor(theme, 'warning')
          : toneColor(theme, 'error')
    const foot = endClip(flash ?? `${list.length} 条 · 点行发射`, Math.max(4, columns - SP.inline))

    return quietPage('prompt 收藏', (
      <Box flexDirection="column">
        {data.prompts.error === undefined ? null : noteAt(data.prompts.error)}
        {list.length === 0 ? noteAt('还没有收藏。用 /panel-prompt-add 添加。') : list.map(one => promptRow(one))}
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, columns)}</Text>
        <Text color={tone}>{`${' '.repeat(SP.inline)}${foot}`}</Text>
      </Box>
    ), {
      onBack: () => actions.navigate({ ...state, path: [], pendingDelete: null, index: 0, isDetail: false }),
      isScrollable: list.length > rows,
    })
  }

  /** The status rail: one line, all five states, dropped from the right when tight. */
  const statusRail = () => {
    const compact = columns < 56
    const gap = compact ? ' ' : '  '
    const entries: { key: Group | 'all'; count: number }[] = [
      { key: 'all', count: all.length },
      ...GROUP_ORDER.map(group => ({ key: group, count: counts.get(group) ?? 0 })),
    ]
    const used = inner - SP.inline
    let width = 0
    const nodes: RenderElement[] = []

    for (const one of entries) {
      const badge = one.key === 'all'
        ? { text: '全部', fg: inkColor(theme, 'muted'), bg: undefined }
        : statusBadgeFor(theme, one.key, data.lang, badgeModeOf(columns))
      const text = `${badge.text}${compact ? '' : ' '}${one.count}`
      const add = cellsOf(text) + (nodes.length === 0 ? 0 : cellsOf(gap))

      if (width + add > used) {
        break
      }

      width += add
      const selected = one.key === state.filter.status || (one.key === 'all' && state.filter.status === 'all')
      nodes.push(...(nodes.length === 0 ? [] : [<Text key={`rail-gap-${one.key}`}>{gap}</Text>]), (
        <Button
          key={`rail-${one.key}`}
          label={`${badge.text} ${one.count}`}
          plain
          onPress={() => void actions.setView({
            ...state,
            filter: { ...state.filter, status: one.key as Group | 'all' },
            index: 0,
            isDetail: false,
            path: [],
          })}
        >
          <Text bold={selected}>
            <Text color={badge.fg} backgroundColor={badge.bg}>{badge.text}</Text>
            <Text color={inkColor(theme, 'muted')}>{compact ? '' : ' '}{one.count}</Text>
          </Text>
        </Button>
      ))
    }

    return (
      <Box flexDirection="row">
        <Text> </Text>
        {nodes}
      </Box>
    )
  }

  /** Repo and time, kept as a quiet second line under the status rail. */
  const secondaryFilter = () => {
    const { repo, since } = state.filter
    const narrowed = repo !== 'all' || since !== 'all'
    const set = (next: Partial<SpecFilter>) => void actions.setView({
      ...state,
      filter: { ...state.filter, ...next },
      index: 0,
      isDetail: false,
      path: [],
    })
    const cycleRepo = () => {
      const allRepos = ['all', ...data.scanState.repos]
      const at = allRepos.indexOf(repo)
      set({ repo: allRepos[(at + 1) % allRepos.length] ?? 'all' })
    }
    const cycleSince = () => {
      const at = SINCE_ORDER.indexOf(since)
      set({ since: SINCE_ORDER[(at + 1) % SINCE_ORDER.length] ?? 'all' })
    }

    return (
      <Box flexDirection="row">
        <Text>{' '.repeat(SP.inline)}</Text>
        <Button key="filter-repo" label={repo === 'all' ? '仓库 全部' : `仓库 ${repo}`} plain onPress={cycleRepo}>
          <Text color={repo === 'all' ? inkColor(theme, 'muted') : inkColor(theme, 'accent')}>{`仓库 ${repo === 'all' ? '全部' : repo}`}</Text>
        </Button>
        <Text color={inkColor(theme, 'frame')}>{'  ·  '}</Text>
        <Button key="filter-since" label={`时间 ${SINCE_LABEL[since]}`} plain onPress={cycleSince}>
          <Text color={since === 'all' ? inkColor(theme, 'muted') : inkColor(theme, 'accent')}>{`时间 ${SINCE_LABEL[since]}`}</Text>
        </Button>
        {narrowed ? (
          <Button key="filter-clear" label="清除" plain onPress={() => set({ repo: 'all', since: 'all' })}>
            <Text color={inkColor(theme, 'muted')}>{'  清除'}</Text>
          </Button>
        ) : null}
      </Box>
    )
  }


  /** The four closeout counts, kept to one row; zero counts and the right edge go first. */
  const closeoutRail = () => {
    const tally = closeoutTallyOf(filterOf(stored.changes, state.filter, now), now)
    const entries = [
      { key: 'doing', label: '进行', count: tally.doing },
      { key: 'ready', label: '待收尾', count: tally.ready },
      { key: 'broken', label: '异常', count: tally.broken },
      { key: 'stale', label: '陈旧', count: tally.stale },
    ].filter(one => one.count > 0)
    const used = inner - SP.inline
    let width = 0
    const nodes: RenderElement[] = []

    for (const one of entries) {
      const text = `${one.label} ${one.count}`
      const add = cellsOf(text) + (nodes.length === 0 ? 0 : 3)

      if (width + add > used) {
        break
      }

      width += add
      nodes.push(...(nodes.length === 0 ? [] : [<Text key={`closeout-gap-${one.key}`} color={inkColor(theme, 'frame')}>{' · '}</Text>]), (
        <Text key={`closeout-${one.key}`} color={inkColor(theme, 'muted')}>{text}</Text>
      ))
    }

    return nodes.length === 0 ? null : (
      <Box flexDirection="row">
        <Text>{' '.repeat(SP.inline)}</Text>
        {nodes}
      </Box>
    )
  }

  /** One door on the more page: the prompt shelf, the sounds, or the editor. */
  const moreRow = (item: Item, at: number) => {
    const open = () => {
      if (item.id === 'more-prompts') {
        return actions.openPrompts({ ...state, path: ['prompts'], index: 0, isDetail: false })
      }

      if (item.id === 'more-sounds') {
        return actions.navigate({ ...state, path: ['sounds'], index: 0, isDetail: false, soundOpen: null })
      }

      if (item.id === 'more-theme') {
        return actions.openTheme({ ...state, path: ['theme'], index: 0, isDetail: false })
      }

      return actions.openEditor({ ...state, path: ['editor'], index: 0, isDetail: false })
    }

    return (
      <Box key={`more-${item.id}`} flexDirection="row">
        <Button key={`more:${item.id}`} plain label={item.line} onPress={() => void open()}>
          <Text wrap="truncate-end">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Text color={at === index ? inkColor(theme, 'accent') : undefined}>{at === index ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
            <Text bold={at === index}>{item.name ?? item.line}</Text>
            {item.id === 'more-editor' ? <Text color={inkColor(theme, 'muted')}>{`  ${data.editor.current}`}</Text> : null}
            {item.id === 'more-theme' ? (
              <Text color={inkColor(theme, 'muted')}>
                {`  ${THEME_LIST.find(one => one.id === data.theme.id)?.label[data.lang] ?? ''}`}
              </Text>
            ) : null}
          </Text>
        </Button>
      </Box>
    )
  }

  /** The session rail: one summary line, or two when the pane can afford it. */
  const statsRail = () => {
    const stats = statsOf(stored.turns)
    const failures = groupFailures(stored.turns).reduce((sum, one) => sum + one.count, 0)
    const rounds = stats.models.reduce((sum, one) => sum + one.turns, 0)
    const reading = ctxOf(data.ctx.tokens, data.ctx.window)
    const tokensOf = (one: typeof stats.total, isShort: boolean) =>
      isShort
        ? `入 ${kmOf(one.input)} · 出 ${kmOf(one.output)} · 读 ${kmOf(one.cacheRead)} · 写 ${kmOf(one.cacheWrite)}`
        : `入 ${kmOf(one.input)} · 出 ${kmOf(one.output)} · 缓存读 ${kmOf(one.cacheRead)} · 缓存写 ${kmOf(one.cacheWrite)}`
    const lead = stats.models.length === 0 ? '（暂无用量）' : `${rounds} 轮 · ${stats.models.length} 个模型  `
    const base = stats.models.length === 0 ? lead : `${lead}${tokensOf(stats.total, false)}`
    const narrow = stats.models.length === 0 ? lead : `${lead}${tokensOf(stats.total, true)}`

    // The context reading is a door of its own, so the rail is a row of parts: the
    // session's own words, then CTX, then the quota windows and the cost.
    const room = inner - SP.inline - cellsOf('会话') - SP.inline
    const rail = railOf(base, narrow, reading, data.meter, room)
    // What the row says, without the fixed `会话` tag: the tag is drawn by the button
    // but is not part of the measured body, so a test can hold it to the page width.
    const label = `${rail.head}${rail.parts.map(one => one.text).join('')}`

    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          <Button key="stat-models" label={label} plain onPress={() => void actions.navigate({ ...state, path: [STATS_KEYS.models], index: 0, isDetail: false })}>
            <Text>
              <Text color={inkColor(theme, 'accent')}>会话</Text>
              <Text color={inkColor(theme, 'muted')}>{`  ${rail.head}`}</Text>
            </Text>
          </Button>
          {rail.parts.map(one => one.key === 'ctx' ? (
            <Button
              key="stat-ctx"
              label={`CTX ${reading.text}`}
              plain
              onPress={() => void actions.showBreakdown({ ...state, tab: 'conversation', path: ['ctx'], index: 0, isDetail: false })}
            >
              <Text>
                <Text>{' · '}</Text>
                <Text color={toneColor(theme, one.tone)}>{`CTX ${reading.text}`}</Text>
              </Text>
            </Button>
          ) : (
            <Text key={`stat-${one.key}`} color={toneColor(theme, one.tone)}>{one.text}</Text>
          ))}
        </Box>
        {rows < 20 ? null : (
          <Box flexDirection="row">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Button
              key="stat-tools"
              label={columns < 40 ? `工具 ${stats.toolCalls} 次` : `工具 ${stats.toolKinds} 种 · ${stats.toolCalls} 次`}
              plain
              onPress={() => void actions.navigate({ ...state, path: [STATS_KEYS.tools], index: 0, isDetail: false })}
            >
              <Text>
                <Text color={inkColor(theme, 'accent')}>工具</Text>
                <Text color={inkColor(theme, 'muted')}>{columns < 40 ? ` ${stats.toolCalls} 次` : ` ${stats.toolKinds} 种 · ${stats.toolCalls} 次`}</Text>
              </Text>
            </Button>
            {columns < 56 ? null : (
              <>
                <Text color={inkColor(theme, 'frame')}>{'  ·  '}</Text>
                <Button key="stat-commands" label={`命令 ${stats.commandCalls} 次`} plain onPress={() => void actions.navigate({ ...state, path: [STATS_KEYS.commands], index: 0, isDetail: false })}>
                  <Text>
                    <Text color={inkColor(theme, 'accent')}>命令</Text>
                    <Text color={inkColor(theme, 'muted')}>{` ${stats.commandCalls} 次`}</Text>
                  </Text>
                </Button>
              </>
            )}
            {failures === 0 || columns < 40 ? null : (
              <>
                <Text color={inkColor(theme, 'frame')}>{'  ·  '}</Text>
                <Button key="stat-failures" label={`失败 ${failures} 次`} plain onPress={() => void actions.navigate({ ...state, path: ['failures'], index: 0, isDetail: false })}>
                  <Text>
                    <Text color={inkColor(theme, 'accent')}>失败</Text>
                    <Text color={inkColor(theme, 'muted')}>{` ${failures} 次`}</Text>
                  </Text>
                </Button>
              </>
            )}
            <Text color={inkColor(theme, 'frame')}>{columns < 40 ? ' · ' : '  ·  '}</Text>
            <Button
              key="stat-mcp"
              label={`MCP ${stored.calls.length} 次`}
              plain
              onPress={() => void actions.navigate({ ...state, path: ['mcp'], index: 0, isDetail: false })}
            >
              <Text>
                <Text color={inkColor(theme, 'accent')}>MCP</Text>
                <Text color={inkColor(theme, 'muted')}>{` ${stored.calls.length} 次`}</Text>
              </Text>
            </Button>
          </Box>
        )}
      </Box>
    )
  }

  /** A one-line rail for MCP and sounds. */
  const plainRail = (text: string) => (
    <Box flexDirection="row">
      <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${text}`}</Text>
    </Box>
  )

  /** One OpenSpec row: the tag is the only coloured cell. */
  const listRow = (item: Item, at: number) => {
    const selected = at === index
    const cols = listColsOf(columns)
    const widths = widthsOf(cols, inner - SP.inline)
    const at0 = (key: string) => cols.findIndex(one => one.key === key)
    const cell = (key: string, value: string) => {
      const pos = at0(key)

      return pos === -1 ? '' : padCells(endClip(value, widths[pos] ?? 1), widths[pos] ?? 1)
    }
    const gap = ' '.repeat(SP.group)
    const badge = statusBadgeFor(theme, item.group ?? 'bare', data.lang, badgeModeOf(columns))
    const tag = cell('tag', badge.text)
    const done = cell('done', item.done ?? '—')
    const age = cell('age', item.age ?? '')
    const repo = cell('repo', item.repo ?? '')
    const name = cell('name', item.name ?? item.line)
    const middle = `${gap}${done}${at0('age') === -1 ? '' : `${gap}${age}`}${at0('repo') === -1 ? '' : `${gap}${repo}`}${gap}`

    return (
      <Box key={`row-${item.id}`} flexDirection="row">
        <Button key={`row-${item.id}`} plain label={item.line} onPress={() => void actions.navigate({ ...state, index: at, isDetail: true })}>
          <Text wrap="truncate-end">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Text color={selected ? inkColor(theme, 'accent') : undefined}>{selected ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
            <Text>{gap}</Text>
            <Text color={badge.fg} backgroundColor={badge.bg}>{tag}</Text>
            <Text color={inkColor(theme, 'muted')}>{middle}</Text>
            <Text bold={selected}>{name}</Text>
          </Text>
        </Button>
      </Box>
    )
  }

  /** One conversation row. */
  const convRow = (item: Item, at: number) => {
    const selected = at === index
    const cols = convColsOf(columns)
    const widths = widthsOf(cols, inner - SP.inline)
    const time = padCells(endClip(item.time ?? '', widths[2] ?? 5), widths[2] ?? 5)
    const hint = item.hint === undefined ? '' : ` · ${item.hint}`
    const summary = endClip(item.summary ?? item.line, Math.max(1, (widths[3] ?? 1) - cellsOf(hint)))
    const gap = ' '.repeat(SP.group)

    return (
      <Box key={`conv-${item.id}`} flexDirection="row">
        <Button key={`row-${item.id}`} plain label={item.line} onPress={() => void actions.navigate({ ...state, index: at, isDetail: true })}>
          <Text wrap="truncate-end">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Text color={selected ? inkColor(theme, 'accent') : undefined}>{selected ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
            <Text>{gap}</Text>
            <Text color={toneColor(theme, item.tone)}>{padCells(item.tag ?? '输入', tagWidth(columns))}</Text>
            <Text color={inkColor(theme, 'muted')}>{`${gap}${time}${gap}`}</Text>
            <Text bold={selected}>{summary}</Text>
            {hint === '' ? null : <Text color={inkColor(theme, 'muted')}>{hint}</Text>}
          </Text>
        </Button>
      </Box>
    )
  }

  /** One roster row: status, type, task, parent, how long it ran, its tools. */
  const agentRow = (item: Item, at: number) => {
    const selected = at === index
    const curW = selected ? cellsOf(`${theme.glyphs.activeMarker} `) : 2
    const tagW = tagWidth(columns)
    const typeW = columns >= 40 ? 12 : 0
    const parentW = columns >= 56 ? 14 : 0
    const ageW = columns >= 48 ? 5 : 0
    const tools = columns < 40 ? String(item.count ?? 0) : `${words.agent.tools} ${item.count ?? 0}`
    const fixed =
      SP.inline +
      curW +
      SP.group +
      tagW +
      SP.group +
      (typeW === 0 ? 0 : typeW + SP.group) +
      SP.group +
      (parentW === 0 ? 0 : parentW + SP.group) +
      (ageW === 0 ? 0 : ageW + SP.group) +
      cellsOf(tools)
    const descW = Math.max(1, inner - fixed)
    const desc = padCells(endClip(item.summary ?? '', descW), descW)
    const badge = item.status === undefined
      ? undefined
      : agentBadgeFor(theme, item.status, data.lang, badgeModeOf(columns), item.tag ?? '')

    return (
      <Box key={`agent-${item.id}`} flexDirection="row">
        <Button key={`row-${item.id}`} plain label={item.line} onPress={() => void actions.openAgent({ ...state, index: at, isDetail: true }, item.id)}>
          <Text wrap="truncate-end">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Text color={selected ? inkColor(theme, 'accent') : undefined}>{selected ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
            <Text>{' '.repeat(SP.group)}</Text>
            {badge === undefined ? (
              <Text color={toneColor(theme, item.tone)}>{padCells(endClip(item.tag ?? '', tagW), tagW)}</Text>
            ) : (
              <Text color={badge.fg} backgroundColor={badge.bg}>{padCells(endClip(badge.text, tagW), tagW)}</Text>
            )}
            <Text>{' '.repeat(SP.group)}</Text>
            {typeW === 0 ? null : <Text>{padCells(endClip(item.name ?? '', typeW), typeW)}</Text>}
            {typeW === 0 ? null : <Text>{' '.repeat(SP.group)}</Text>}
            <Text bold={selected}>{desc}</Text>
            <Text>{' '.repeat(SP.group)}</Text>
            {parentW === 0 ? null : <Text color={inkColor(theme, 'muted')}>{padCells(endClip(item.repo ?? '—', parentW), parentW)}</Text>}
            {parentW === 0 ? null : <Text>{' '.repeat(SP.group)}</Text>}
            {ageW === 0 ? null : <Text color={inkColor(theme, 'muted')}>{padCells(item.age ?? '', ageW)}</Text>}
            {ageW === 0 ? null : <Text>{' '.repeat(SP.group)}</Text>}
            <Text color={inkColor(theme, 'muted')}>{tools}</Text>
          </Text>
        </Button>
      </Box>
    )
  }

  /** One sound switch: the text row toggles, the corner buttons pick and preview. */
  const soundRow = (item: Item, at: number) => {
    const selected = at === index
    const previewCol = columns >= 40 ? 8 : 2
    const pickCol = item.sound === 'isOn' ? 0 : columns >= 56 ? 14 : 4
    const rowCols = soundColsOf(columns - previewCol - pickCol - SP.group)
    const widths = widthsOf(rowCols, inner - previewCol - pickCol - SP.group - SP.inline)
    const name = padCells(endClip(item.name ?? item.line, widths[2] ?? 1), widths[2] ?? 1)
    const tag = padCells(item.tag ?? '关', tagWidth(columns))
    const gap = ' '.repeat(SP.group)
    const key = item.sound

    if (key === undefined) {
      return null
    }

    const isEvent = key !== 'isOn'
    const pickId = isEvent ? pickOf(stored.sounds, key) : ''
    const isOpen = isEvent && state.soundOpen === key

    return (
      <Box key={`sound-${item.id}`} flexDirection="row">
        <Button key={item.id} plain label={item.line} onPress={() => void actions.toggleSound(key)}>
          <Text wrap="truncate-end">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Text color={selected ? inkColor(theme, 'accent') : undefined}>{selected ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
            <Text>{gap}</Text>
            <Text color={toneColor(theme, item.tone)}>{tag}</Text>
            <Text color={inkColor(theme, 'muted')}>{gap}</Text>
            <Text bold={selected}>{name}</Text>
          </Text>
        </Button>
        <Box flexGrow={1} />
        {isEvent ? (
          <>
            <Button
              key={`pick-${key}`}
              label={columns >= 56 ? `▾ ${soundNameOf(pickId, data.lang)}` : '▾'}
              plain
              onPress={() => void actions.toggleSoundPicker(isOpen ? null : key)}
            >
              <Text color={isOpen ? inkColor(theme, 'accent') : undefined} bold={isOpen}>
                {columns >= 56 ? `▾ ${soundNameOf(pickId, data.lang)}` : '▾'}
              </Text>
            </Button>
            <Text> </Text>
          </>
        ) : null}
        <Button
          key={`preview-${key}`}
          label={columns >= 40 ? '▶ 试听' : '▶'}
          plain
          onPress={() => void actions.previewSound(key)}
        >
          <Text dimColor>{columns >= 40 ? '▶ 试听' : '▶'}</Text>
        </Button>
        <Text> </Text>
      </Box>
    )
  }

  /** The inline drop-down under one event row: the 24 clips by family, the current one marked. */
  const soundPicker = (event: SoundEvent) => {
    const current = pickOf(stored.sounds, event)

    return (
      <Box key={`sound-picker-${event}`} flexDirection="column">
        {soundsByFamily().map(group => (
          <Box key={`sound-family-${group.id}`} flexDirection="column">
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline * 2)}${familyNameOf(group.id, data.lang)}`}</Text>
            {group.items.map(one => {
              const isOn = one.id === current
              const name = data.lang === 'en' ? one.en : one.zh

              return (
                <Box key={`sound-opt-${event}-${one.id}`} flexDirection="row">
                  <Button
                    key={`sound-opt:${event}:${one.id}`}
                    label={name}
                    plain
                    onPress={() => void actions.chooseSound(event, one.id)}
                  >
                    <Text wrap="truncate-end">
                      <Text>{' '.repeat(SP.inline * 2)}</Text>
                      <Text color={isOn ? inkColor(theme, 'accent') : inkColor(theme, 'muted')}>
                        {isOn ? `${theme.glyphs.activeMarker} ` : '  '}
                      </Text>
                      <Text bold={isOn} color={isOn ? inkColor(theme, 'accent') : undefined}>{name}</Text>
                    </Text>
                  </Button>
                </Box>
              )
            })}
          </Box>
        ))}
      </Box>
    )
  }

  /** The branch rail: no card, one repo a row, the preview at the right. */
  const branchRail = () => {
    if (!showBranchRail || branches.length === 0) {
      return null
    }

    const nameW = columns >= 56 ? 14 : 9
    const limit = branchLimitOf(rows, columns)
    const shown = state.isBranchOpen === true ? branches : branches.slice(0, limit)
    const isCut = state.isBranchOpen !== true && branches.length > limit

    return (
      <Box flexDirection="column">
        {shown.map((one, at) => {
          const isOwn = one.name === '.'
          const label = isOwn ? '根目录' : one.name
          const dirty = one.changes > 0
          const prefix = at === 0 ? `${' '.repeat(SP.inline)}分支  ` : ' '.repeat(SP.inline + 4 + 2)
          const name = clipBranch(label, nameW)
          const branchW = Math.max(6, inner - cellsOf(prefix) - 1 - 1 - nameW - SP.group - (dirty ? cellsOf(` +${one.changes}`) + SP.group + 4 : SP.group))
          const branch = fitBranch(one.branch, branchW)

          return (
            <Box key={`branch-${one.name}`} flexDirection="row">
              <Text color={inkColor(theme, 'muted')}>{prefix}</Text>
              <Text color={isOwn ? inkColor(theme, 'accent') : inkColor(theme, 'frame')}>{isOwn ? '*' : '|'}</Text>
              <Text color={inkColor(theme, 'muted')}>{` ${padCells(name, nameW)}${' '.repeat(SP.group)}`}</Text>
              <Text>{branch}</Text>
              {dirty ? <Text color={toneColor(theme, 'warning')}>{` +${one.changes}`}</Text> : null}
              <Box flexGrow={1} />
              {dirty ? (
                <Button
                  key={`diff-${one.name}`}
                  label="预览"
                  plain
                  onPress={() => void actions.openDiff(isOwn ? rootLabelOf(branches) : one.name)}
                >
                  <Text dimColor>{'预览'}</Text>
                </Button>
              ) : null}
              <Text> </Text>
            </Box>
          )
        })}
        {isCut ? (
          <Box flexDirection="row">
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}… 还有 ${branches.length - limit} 个仓库`}</Text>
            <Box flexGrow={1} />
            <Button key="branch-all" label="查看全部" plain onPress={() => void actions.setView({ ...state, isBranchOpen: true })}>
              <Text dimColor>{'查看全部'}</Text>
            </Button>
            <Text> </Text>
          </Box>
        ) : null}
        {state.isBranchOpen === true && branches.length > limit ? (
          <Box flexDirection="row">
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}共 ${branches.length} 个仓库`}</Text>
            <Box flexGrow={1} />
            <Button key="branch-all" label="收起" plain onPress={() => void actions.setView({ ...state, isBranchOpen: false })}>
              <Text dimColor>{'收起'}</Text>
            </Button>
            <Text> </Text>
          </Box>
        ) : null}
      </Box>
    )
  }

  /**
   * The 改动 page: one scrolling page. Collapsed it lists every file this session
   * wrote; a row expands into that file's whole diff, and the other files float
   * in a small window at the viewport's bottom so switching never needs a scroll
   * back. One file at a time; `b` collapses.
   */
  const reviewPage = () => {
    const store = data.review
    const files = store.files
    const selected = store.selected
    const selectedPath = store.selectedPath
    const index = Math.max(0, files.findIndex(one => one.path === selectedPath))
    const isFull = (state.fullSection as unknown as string | null) === 'file'
    const expanded = state.isDetail && files.length > 0
    const keys = columns < 48 ? words.tabKeysShort : words.tabKeys

    const setMode = (full: boolean) => {
      void actions.setView({ ...state, fullSection: full ? ('file' as unknown as PaneState['fullSection']) : null })
    }

    const countText = (one: ReviewFile) =>
      one.isUnread ? '?' : one.isBinary ? words.review.binary : `+${one.added} -${one.removed}`

    const reviewRow = (one: ReviewFile, at: number) => {
      const selectedRow = one.path === selectedPath || (!expanded && at === index)
      const cols = reviewColsOf(columns)
      const widths = widthsOf(cols, inner - SP.inline)
      const at0 = (key: string) => cols.findIndex(column => column.key === key)
      const cell = (key: string, value: string) => {
        const pos = at0(key)

        return pos === -1 ? '' : padCells(endClip(value, widths[pos] ?? 1), widths[pos] ?? 1)
      }
      const countsW = widths[at0('counts')] ?? 10
      const pair = `+${one.added} -${one.removed}`
      const plus = `+${one.added}`
      const minus = `-${one.removed}`
      const countsRoom = Math.max(0, countsW - cellsOf(plus) - 1 - cellsOf(minus))
      const fits = cellsOf(pair) <= countsW
      const gap = ' '.repeat(SP.group)

      return (
        <Box key={`review-${one.path}`} flexDirection="row">
          <Button
            key={`review-row:${one.path}`}
            plain
            label={`${one.rel} ${countText(one)}`}
            onPress={() => void actions.toggleReviewFile(one.path)}
          >
            <Text wrap="truncate-end">
              <Text>{' '.repeat(SP.inline)}</Text>
              <Text color={selectedRow ? inkColor(theme, 'accent') : undefined}>
                {selectedRow ? `${theme.glyphs.activeMarker} ` : '  '}
              </Text>
              {at0('repo') === -1 ? null : (
                <Text color={inkColor(theme, 'muted')}>{`${gap}${cell('repo', one.isOutside ? words.review.outsideTag : one.repo)}`}</Text>
              )}
              {one.isUnread ? (
                <Text color={toneColor(theme, 'warning')}>{`${gap}${cell('counts', '?')}`}</Text>
              ) : one.isBinary ? (
                <Text color={inkColor(theme, 'muted')}>{`${gap}${cell('counts', words.review.binary)}`}</Text>
              ) : fits ? (
                <Text>
                  {`${gap}`}
                  <Text color={toneColor(theme, 'success')}>{plus}</Text>
                  <Text color={toneColor(theme, 'error')}>{` ${minus}`}</Text>
                  <Text>{' '.repeat(countsRoom)}</Text>
                </Text>
              ) : (
                <Text color={inkColor(theme, 'muted')}>{`${gap}${cell('counts', pair)}`}</Text>
              )}
              {at0('source') === -1 ? null : (
                <Text color={theme.colors.accentSecondary}>{`${gap}${cell('source', one.source === 'main' ? '' : words.review.sourceSub)}`}</Text>
              )}
              <Text bold={selectedRow}>{`${gap}${cell('name', one.rel)}`}</Text>
            </Text>
          </Button>
        </Box>
      )
    }

    if (!expanded) {
      const summary = files.length === 0 ? '' : words.review.summary(files.length, timeOf(files[0]?.at ?? 0))
      const foot = state.flash?.text ?? (files.length === 0 ? '' : words.review.listFooter(files.length))

      return (
        <Box flexDirection="column" width={columns} {...framePropsOf(theme)}>
          {tabBar}
          <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
          {summary === '' ? null : (
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${endClip(summary, Math.max(4, inner - SP.inline))}`}</Text>
          )}
          <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
          {files.length === 0
            ? noteAt(store.error ?? words.review.empty)
            : <Box flexDirection="column">{files.map((one, at) => reviewRow(one, at))}</Box>}
          <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
          <Text color={inkColor(theme, 'muted')}>{footerOf(foot, keys, inner)}</Text>
          {branches.length > 0 ? branchRail() : null}
        </Box>
      )
    }

    // Expanded: the file's own page. The whole diff is handed to Code; the
    // engine scrolls the page, and only the stored 60k cap can cut it.
    const modeButtons = columns < 64 ? (
      <Button
        key="review-mode"
        label={isFull ? words.review.full : words.review.diff}
        plain
        onPress={() => setMode(!isFull)}
      >
        <Text color={inkColor(theme, 'accent')}>{isFull ? words.review.full : words.review.diff}</Text>
      </Button>
    ) : (
      <>
        <Button key="review-diff" label={words.review.diff} plain onPress={() => setMode(false)}>
          <Text color={isFull ? inkColor(theme, 'muted') : inkColor(theme, 'accent')} bold={!isFull}>{words.review.diff}</Text>
        </Button>
        <Text> </Text>
        <Button key="review-full" label={words.review.full} plain onPress={() => setMode(true)}>
          <Text color={isFull ? inkColor(theme, 'accent') : inkColor(theme, 'muted')} bold={isFull}>{words.review.full}</Text>
        </Button>
      </>
    )
    const openButton = (
      <Button key="review-open" label={words.review.open} plain onPress={() => void actions.openReviewFile()}>
        <Text color={inkColor(theme, 'accent')}>{words.review.open}</Text>
      </Button>
    )
    const copyLabel = columns < 64 ? words.review.copyShort : words.review.copyPath
    const copyButton = (
      <Button key="review-copy" label={copyLabel} plain onPress={(press: UiPressArgument) => void actions.copyReviewPath(press.surface)}>
        <Text color={inkColor(theme, 'muted')}>{copyLabel}</Text>
      </Button>
    )
    const pair = `+${selected?.added ?? 0} -${selected?.removed ?? 0}`
    const countsNode = cellsOf(pair) <= 12 ? (
      <>
        <Text color={toneColor(theme, 'success')}>{`+${selected?.added ?? 0}`}</Text>
        <Text color={toneColor(theme, 'error')}>{` -${selected?.removed ?? 0}`}</Text>
      </>
    ) : (
      <Text color={inkColor(theme, 'muted')}>{endClip(pair, 12)}</Text>
    )
    const pathLines = wrapKeep(selected?.rel ?? '', Math.max(8, inner - SP.inline * 2), 0)
    const header = (
      <Box flexDirection="column">
        {pathLines.map((line, at) => (
          <Text key={`review-path-${at}`} color={inkColor(theme, 'accent')} bold>
            {`${' '.repeat(SP.inline)}${line}`}
          </Text>
        ))}
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          {modeButtons}
          <Box flexGrow={1} />
          {countsNode}
          <Text> </Text>
          {openButton}
          <Text> </Text>
          {copyButton}
          <Text> </Text>
        </Box>
      </Box>
    )

    // The text handed to Code, kept beside the tree so the pinned hint can say
    // which line of it the person is looking at.
    let shownText = ''
    const body = (() => {
      if (selected === null) {
        return noteAt(store.error ?? words.review.reading)
      }

      if (selected.isOutside) {
        return noteAt(words.review.outside)
      }

      if (selected.isBinary) {
        return noteAt(words.review.binary)
      }

      if (selected.isUnread) {
        return noteAt(words.review.unread)
      }

      const text = isFull || selected.isNew ? selected.full : selected.diff

      if (text.trim() === '') {
        return noteAt(selected.isNew ? words.review.emptyNew : words.review.empty)
      }

      const isDiff = !isFull && !selected.isNew && text.includes('@@')

      shownText = text

      return (
        <Box flexDirection="column">
          {Code({ source: text, format: isDiff ? 'diff' : 'source', path: selected.rel, wrap: 'truncate-end' })}
        </Box>
      )
    })()
    const totalLines = shownText === '' ? 0 : shownText.split('\n').length
    // Rows before the Code block: tab, rule, path lines, action row, rule.
    const lead = pathLines.length + 4
    const position = totalLines === 0
      ? ''
      : hintOf(offset - lead, rows, totalLines, columns)

    // The other files, pinned to the viewport's bottom: five rows (three on a
    // short pane), the one being read marked. Clicking one switches; `j`/`k`
    // walk the same list, so every file is one key away.
    const floatRows = files.length > 1 ? Math.min(rows < 16 ? 3 : 5, files.length) : 0
    const floatLabel = position === '' ? `改动 ${files.length} 个 · j/k 切换` : position
    const float = floatRows === 0 ? null : (() => {
      const win = windowOf(index, files.length, floatRows)
      const top = Math.max(0, offset + rows - floatRows - 1 - theme.frameRows)
      const lineOf = (one: ReviewFile) => {
        const marker = one.path === selectedPath ? theme.glyphs.activeMarker : ' '
        const repo = columns >= 48
          ? `${padCells(endClip(one.isOutside ? words.review.outsideTag : one.repo, 14), 14)}  `
          : ''
        const source = columns >= 64 ? `${one.source === 'main' ? ' ' : words.review.sourceSub}  ` : ''
        const room = Math.max(4, inner - 2 - cellsOf(repo) - 10 - cellsOf(source))

        return padCells(`${marker} ${repo}${padCells(countText(one), 10)}${source}${endClip(one.rel, room)}`, inner)
      }

      return (
        <Box position="absolute" top={top} left={theme.useFrame ? 1 : 0} width={inner} flexDirection="column">
          <Box flexDirection="row">
            <Text color={inkColor(theme, 'muted')}>
              {padCells(endClip(`${' '.repeat(SP.inline)}${floatLabel}`, Math.max(4, inner - 12)), Math.max(4, inner - 12))}
            </Text>
            <Button key="review-prev" label="k" hotkey="k" dimColor onPress={() => void actions.stepReviewFile(-1)} />
            <Text> </Text>
            <Button key="review-next" label="j" hotkey="j" dimColor onPress={() => void actions.stepReviewFile(1)} />
          </Box>
          {files.slice(win.start, win.start + win.shown).map(one => (
            <Button
              key={`review-float:${one.path}`}
              plain
              label={one.rel}
              onPress={() => void actions.toggleReviewFile(one.path)}
            >
              <Text
                color={one.path === selectedPath ? inkColor(theme, 'accent') : inkColor(theme, 'muted')}
                bold={one.path === selectedPath}
              >
                {lineOf(one)}
              </Text>
            </Button>
          ))}
        </Box>
      )
    })()

    return (
      <Box flexDirection="column" width={columns} position="relative" {...framePropsOf(theme)}>
        {tabBar}
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
        {header}
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
        {body}
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, inner)}</Text>
        <Box flexDirection="row">
          <Text color={inkColor(theme, 'muted')}>
            {`${' '.repeat(SP.inline)}${endClip(state.flash?.text ?? words.review.expandedFooter(index + 1, files.length), Math.max(4, inner - SP.inline - 10))}`}
          </Text>
          <Box flexGrow={1} />
          <Button key="review-collapse" label={words.review.collapse} hotkey="b" dimColor onPress={() => void actions.collapseReview()} />
          <Text> </Text>
        </Box>
        {floatRows > 0 ? <Box height={floatRows + 1} /> : <Box height={1} />}
        {floatRows === 0 && position !== '' ? (
          <Box position="absolute" top={Math.max(0, offset + rows - 1 - theme.frameRows)} right={SP.inline + 1}>
            <Text dimColor>{position}</Text>
          </Box>
        ) : null}
        {float}
      </Box>
    )
  }

  /** One category of the context breakdown: name, tokens and share, in that order. */
  const breakdownLine = (row: BreakdownRow, isTotal: boolean) => {
    const tail = `${kmOf(row.tokens)} · ${row.percent}%`
    const inner = Math.max(8, columns - SP.inline * 2)
    const nameRoom = inner - cellsOf(tail) - SP.group

    // Too narrow for a name column: the name gets its own row(s), the figures the
    // next. The name still wraps to the page — a long category never overflows.
    if (nameRoom < 8) {
      return (
        <Box key={isTotal ? 'breakdown-total' : `breakdown-${row.label}`} flexDirection="column">
          {wrapKeep(row.label, Math.max(8, columns - SP.inline), 0).map((line, at) => (
            <Text key={`breakdown-${row.label}-${at}`}>{`${' '.repeat(SP.inline)}${line}`}</Text>
          ))}
          <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${tail}`}</Text>
        </Box>
      )
    }

    // A name longer than its column wraps, every character kept; the figures ride
    // the first row so the reading stays one glance.
    const lines = wrapKeep(row.label, nameRoom, 0)

    return (
      <Box key={isTotal ? 'breakdown-total' : `breakdown-${row.label}`} flexDirection="column">
        {lines.map((line, at) => (
          <Text key={`breakdown-${row.label}-${at}`}>
            {`${' '.repeat(SP.inline)}${padCells(line, nameRoom)}${at === 0 ? tail : ' '.repeat(cellsOf(tail))}`}
          </Text>
        ))}
      </Box>
    )
  }

  /**
   * The context window by category: a quiet page, largest category first, the total
   * under a rule, and a refresh that re-reads only the breakdown.
   */
  const breakdownPage = () => {
    const store = data.breakdown
    const isMissing = store.error !== undefined || !store.isLoaded

    return quietPage('上下文构成', (
      <Box flexDirection="column">
        {store.error !== undefined
          ? noteAt(store.error)
          : !store.isLoaded
            ? noteAt('尚未读取构成，点「刷新」重试。')
            : null}
        {isMissing ? null : (
          <>
            {store.rows.map(row => breakdownLine(row, false))}
            <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, columns)}</Text>
            {breakdownLine({ label: '合计', tokens: store.total.tokens, percent: store.total.percent }, true)}
          </>
        )}
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          <Button key="breakdown-refresh" label="刷新" plain onPress={() => void actions.refreshBreakdown()}>
            <Text color={inkColor(theme, 'accent')}>刷新</Text>
          </Button>
        </Box>
      </Box>
    ), {
      aside: store.model ?? '',
      onBack: () => actions.navigate({ ...state, path: [], index: 0, isDetail: false }),
      isScrollable: store.rows.length + 3 > rows,
    })
  }

  /** The four alert switches, reached from the more page. Each event row carries a
   * `▾` picker that opens a family-grouped list of the 24 cached clips in place. */
  const soundsPage = () => {
    const items = soundItemsOf(stored.sounds)
    const openEvent = state.soundOpen ?? null
    const hasPicker = openEvent !== null && SOUND_EVENTS.includes(openEvent)
    const pickerRows = hasPicker ? 6 + 24 : 0

    return quietPage('提示音', (
      <Box flexDirection="column">
        {items.map((item, at) => {
          const row = soundRow(item, at)
          const isOpen = item.sound === openEvent

          return isOpen ? (
            <Box key={`sound-block-${item.id}`} flexDirection="column">
              {row}
              {soundPicker(openEvent)}
            </Box>
          ) : row
        })}
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, columns)}</Text>
        <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${items.length} 项 · 点行开关 · ▾ 选音效 · 试听`}</Text>
      </Box>
    ), {
      onBack: () => actions.navigate({ ...state, path: [], index: 0, isDetail: false, soundOpen: null }),
      isScrollable: items.length + pickerRows + 3 > rows,
    })
  }

  /** The editor choice, read from the plugin's config row; a choice is written back. */
  const editorPage = () => {
    const { current, options, error } = data.editor
    const rowsOf = options.length === 0 ? [current] : options

    return quietPage('编辑器', (
      <Box flexDirection="column">
        {noteAt('打开分支 diff 里的文件时使用；也可在 /config 修改。')}
        {error === undefined ? null : noteAt(error)}
        {rowsOf.map(option => {
          const isOn = option === current

          return (
            <Box key={`editor-${option}`} flexDirection="row">
              <Button key={`editor-option:${option}`} label={option} plain onPress={() => void actions.chooseEditor(option)}>
                <Text wrap="truncate-end">
                  <Text>{' '.repeat(SP.inline)}</Text>
                  <Text color={isOn ? inkColor(theme, 'accent') : undefined}>{isOn ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
                  <Text bold={isOn}>{option}</Text>
                </Text>
              </Button>
            </Box>
          )
        })}
      </Box>
    ), {
      onBack: () => actions.navigate({ ...state, path: [], index: 0, isDetail: false }),
      isScrollable: rowsOf.length + 2 > rows,
    })
  }

  /** The theme page: three themes, a surface choice, and what a write left behind. */
  const themePage = () => {
    const currentId = data.theme.id
    const choice = data.theme.surfaceChoice
    const surfaces = ['auto', 'dark', 'light'] as const

    return quietPage(words.theme.title, (
      <Box flexDirection="column">
        {THEME_LIST.map(one => {
          const isOn = one.id === currentId
          const name = one.label[data.lang]

          return (
            <Box key={`theme-${one.id}`} flexDirection="row">
              <Button
                key={`theme-choice:${one.id}`}
                label={name}
                plain
                onPress={() => void actions.chooseTheme(one.id)}
              >
                <Text wrap="truncate-end">
                  <Text>{' '.repeat(SP.inline)}</Text>
                  <Text color={isOn ? inkColor(theme, 'accent') : inkColor(theme, 'muted')}>
                    {isOn ? `${theme.glyphs.activeMarker} ` : '  '}
                  </Text>
                  <Text bold={isOn} color={isOn ? inkColor(theme, 'accent') : undefined}>{name}</Text>
                </Text>
              </Button>
            </Box>
          )
        })}
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, columns)}</Text>
        <Text color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${words.theme.surface}`}</Text>
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          {surfaces.map((key, at) => (
            <Box key={`surface-${key}`} flexDirection="row">
              {at === 0 ? null : <Text> </Text>}
              <Button
                key={`surface-choice:${key}`}
                label={words.theme.surfaceNames[key]}
                plain
                onPress={() => void actions.chooseSurface(key)}
              >
                <Text
                  color={choice === key ? inkColor(theme, 'accent') : inkColor(theme, 'muted')}
                  bold={choice === key}
                >
                  {choice === key ? `${theme.glyphs.activeMarker} ` : ''}
                  {words.theme.surfaceNames[key]}
                </Text>
              </Button>
            </Box>
          ))}
        </Box>
        <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${words.theme.hint}`}</Text>
        {data.theme.error === null ? null : (
          <Text color={toneColor(theme, 'error')}>{`${' '.repeat(SP.inline)}${data.theme.error}`}</Text>
        )}
      </Box>
    ), {
      onBack: () => actions.navigate({ ...state, path: [], index: 0, isDetail: false }),
      isScrollable: THEME_LIST.length + 5 > rows,
    })
  }

  /** One MCP call's own page: its arguments and what it answered. */
  const mcpCallPage = (server: string, callId: string) => {
    const call = stored.calls.find(one => one.id === callId && one.server === server)

    if (call === undefined) {
      return quietPage(`${server} · 一次调用`, noteAt('这次调用已经不在了。'), {
        onBack: () => actions.navigate({ ...state, path: state.path.slice(0, -1), index: 0, isDetail: false }),
      })
    }

    const lines = [
      `时间: ${whenOf(call.at)}`,
      `结果: ${call.isOk ? '成功' : '失败'}`,
      `耗时: ${call.ms >= 0 ? `${call.ms}ms` : '—'}`,
      headLineOf('参数'),
      ...(call.detail === '' ? ['（无）'] : call.detail.split('\n')),
      headLineOf('结果'),
      ...(call.result === '' ? ['（无）'] : call.result.split('\n')),
    ]

    return quietPage(`${server} · ${call.name}`, (
      <Box flexDirection="column">
        {lines.flatMap((line, at) => {
          if (line.startsWith(SECTION_HEAD)) {
            return [
              <Text key={`mcp-call-head-${at}`} color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${line.slice(SECTION_HEAD.length)}`}</Text>,
            ]
          }

          return sectionLine(theme, line, Text, columns).map((one, k) => <Box key={`mcp-call-${at}-${k}`}>{one}</Box>)
        })}
      </Box>
    ), {
      tag: call.isOk ? '成功' : '失败',
      tone: call.isOk ? 'success' : 'error',
      aside: whenOf(call.at),
      onBack: () => actions.navigate({ ...state, path: state.path.slice(0, -1), index: 0, isDetail: false }),
      isScrollable: rowsIn(lines.join('\n'), Math.max(8, columns - SP.inline)) > rows,
    })
  }


  // ------------------------------------------------------------------ more

  if (state.tab === 'more' && state.path[0] === 'theme') {
    return themePage()
  }

  if (state.tab === 'more' && state.path[0] === 'prompts') {
    return promptsPage()
  }

  if (state.tab === 'more' && state.path[0] === 'sounds') {
    return soundsPage()
  }

  if (state.tab === 'more' && state.path[0] === 'editor') {
    return editorPage()
  }

  // --------------------------------------------------------- context breakdown

  if (state.tab === 'conversation' && state.path[0] === 'ctx') {
    return breakdownPage()
  }

  // ------------------------------------------------------------- an MCP call

  if (state.tab === 'conversation' && state.path[0] === 'mcp' && state.path.length === 3) {
    return mcpCallPage(state.path[1] ?? '', state.path[2] ?? '')
  }

  // ---------------------------------------------------------------- file page

  if (file !== null) {
    return quietPage(file.path, (
      <Box flexDirection="column" flexShrink={0}>
        {Code({ source: file.text, path: file.name })}
      </Box>
    ), {
      onBack: actions.closeFile,
      isScrollable: rowsIn(file.text, Math.max(8, columns - SP.inline)) > rows,
    })
  }

  // ---------------------------------------------------------------- diff pages

  if (diff !== null) {
    const groups = diff.groups ?? []

    if (state.isDetail) {
      const at = clampOf(state.index, groups.length)
      const group = groups[at]
      const isFull = (state.fullSection as unknown as string | null) === 'file'
      const body = group === undefined
        ? '（没有改动）'
        : isFull || group.isNew
          ? group.full ?? ''
          : group.text

      const head = (
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          <Button
            key="file-tab-diff"
            label="变更"
            plain
            onPress={() => void actions.navigate({ ...state, fullSection: null })}
          >
            <Text color={isFull ? inkColor(theme, 'muted') : inkColor(theme, 'accent')} bold={!isFull}>{'变更'}</Text>
          </Button>
          <Text> </Text>
          <Button
            key="file-tab-file"
            label="整个文件"
            plain
            onPress={() => void actions.navigate({ ...state, fullSection: 'file' as PaneState['fullSection'] })}
          >
            <Text color={isFull ? inkColor(theme, 'accent') : inkColor(theme, 'muted')} bold={isFull}>{'整个文件'}</Text>
          </Button>
          <Box flexGrow={1} />
          {group === undefined ? null : <Text color={toneColor(theme, 'success')}>{`+${group.added}`}</Text>}
          {group === undefined ? null : <Text color={toneColor(theme, 'error')}>{` -${group.removed}`}</Text>}
          <Text> </Text>
        </Box>
      )

      return quietPage(group?.rel ?? '改动详情', (
        <Box flexDirection="column">
          {body.trim() === '' ? (
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${group?.isNew === true ? '（新文件，内容为空）' : '（新文件，没有可显示的行）'}`}</Text>
          ) : (
            Code({
              source: body,
              format: isFull || group?.isNew === true ? 'source' : 'diff',
              path: group?.rel,
            })
          )}
        </Box>
      ), {
        head,
        aside: '',
        onBack: () => actions.navigate({ ...state, isDetail: false, index: 0, path: [], fullSection: null }),
        isScrollable: rowsIn(body, Math.max(8, columns - SP.inline)) > rows,
      })
    }

    const titleRows = pageTitleOf(diff.repo, columns).length
    const available = Math.max(1, rows - titleRows - 2)
    const shownCount = groups.length > available ? Math.max(1, available - 1) : groups.length
    const shownGroups = groups.slice(0, shownCount)
    const hidden = groups.length - shownGroups.length

    return quietPage(diff.repo, (
      <Box flexDirection="column">
        {groups.length === 0 ? noteAt('（工作区干净，没有可预览的 diff）') : null}
        {shownGroups.map((one, at) => (
          <Box key={`file-${one.rel}`} flexDirection="row">
            <Button
              key={`file-row-${one.rel}`}
              plain
              label={`${one.rel} ${countLine(one)}`}
              onPress={() => void actions.navigate({ ...state, index: at, isDetail: true, path: [], fullSection: null })}
            >
              <Text wrap="truncate-end">
                <Text color={at === state.index ? inkColor(theme, 'accent') : undefined}>{at === state.index ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
                <Text>{`${' '.repeat(SP.inline)}${endClip(one.rel, Math.max(10, columns - 24 - extraOf(one)))}`}</Text>
                {countsText(theme, Text, one)}
              </Text>
            </Button>
            {data.editor.current === '终端内' ? null : (
              <Button
                key={`edit-${one.rel}`}
                label="打开"
                plain
                onPress={() => void actions.editFile(diff.repo, one.rel)}
              >
                <Text dimColor>{'打开'}</Text>
              </Button>
            )}
          </Box>
        ))}
        {hidden > 0 ? (
          <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}… 还有 ${hidden} 个文件`}</Text>
        ) : null}
      </Box>
    ), {
      tag: '改动',
      tone: 'claude',
      aside: `${groups.length} 个文件`,
      onBack: actions.closeDiff,
      isScrollable: false,
    })
  }

  // ------------------------------------------------------------------- review

  // The 改动 page owns its whole drawing once its own file/diff sub-pages have
  // had their turn: it must not be mistaken for the "more" list below.
  if (state.tab === 'review') {
    return reviewPage()
  }

  // ------------------------------------------------------------ call / drill pages

  if (state.path.length > 0 && !state.isDetail) {
    const call = callDetailOf(stored.turns, state.path[state.path.length - 1] ?? '')

    if (call !== null) {
      const result = call.lines.find(one => one.startsWith('结果:'))
      const ok = result?.includes('成功') === true
      const aside = call.lines.find(one => one.startsWith('时间:'))?.replace('时间:', '').trim() ?? ''

      return quietPage(call.title, (
        <Box flexDirection="column">
          {call.lines.flatMap((line, at) => {
            if (line.startsWith(SECTION_HEAD)) {
              return [
                <Text key={`call-head-${at}`} color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${line.slice(SECTION_HEAD.length)}`}</Text>,
              ]
            }

            return sectionLine(theme, line, Text, columns).map((one, k) => <Box key={`call-${at}-${k}`}>{one}</Box>)
          })}
        </Box>
      ), {
        tag: ok ? '成功' : '失败',
        tone: ok ? 'success' : 'error',
        aside,
        onBack: () => actions.navigate({ ...state, path: state.path.slice(0, -1), index: 0, isDetail: false }),
        isScrollable: rowsIn(call.lines.join('\n'), Math.max(8, columns - SP.inline)) > rows,
      })
    }

    const drill = drillItemsOf(state.tab as TabId, stored, state.path)
    const at = clampOf(state.index, drill.items.length)
    const titleRows = pageTitleOf(drill.title, columns).length
    const { shown: shownCount } = listWindow(drill.items.length, rows, titleRows + 1)

    return quietPage(drill.title, (
      <Box flexDirection="column">
        {drill.items.length === 0 ? noteAt(drill.empty) : null}
        {drill.items.slice(0, shownCount).map((item, row) => (
          <Box key={`drill-${item.id}`} flexDirection="row">
            <Button
              key={`drill-${item.id}`}
              plain
              label={item.line}
              onPress={() => void actions.navigate({ ...state, index: row, path: [...state.path, item.pathKey ?? item.id] })}
            >
              <Text wrap="truncate-end">
                <Text color={inkColor(theme, 'accent')}>{row === at ? `${theme.glyphs.activeMarker} ` : '  '}</Text>
                <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${item.line}${item.hint === undefined ? '' : ` · ${item.hint}`}`}</Text>
              </Text>
            </Button>
          </Box>
        ))}
      </Box>
    ), {
      onBack: () => actions.navigate({ ...state, path: state.path.slice(0, -1), index: 0, isDetail: false }),
      isScrollable: drill.items.length > shownCount,
    })
  }

  // --------------------------------------------------------------- full body

  if (state.isDetail && state.fullSection !== null && open?.sections !== undefined) {
    const which = state.fullSection
    const body = open.sections.sections.find(one => one.key === which)

    if (body !== undefined) {
      const full = takeRows(body.lines, line => wrapKeep(line, Math.max(8, columns - SP.inline), 0), DETAIL_BUDGET, Math.max(8, columns - SP.inline))
      const fullLines = [
        ...full.lines,
        ...(full.hidden > 0 ? [`… 还有 ${full.hidden} 行未显示（达到显示上限）`] : []),
      ]

      return quietPage(body.title === '输入' ? '输入全文' : '回答全文', (
        <Box flexDirection="column">
          {fullLines.map((one, at) => (
            <Text key={`full-${at}`}>{`${' '.repeat(SP.inline)}${one}`}</Text>
          ))}
        </Box>
      ), {
        aside: `共 ${body.lines.length} 行`,
        onBack: () => actions.showSection(null),
        isScrollable: fullLines.length > rows,
      })
    }
  }

  // ------------------------------------------------------- conversation detail

  if (state.isDetail && open?.sections !== undefined) {
    const sectionRows = open.sections.sections.reduce((sum, section) => {
      const budget = section.key === 'input' ? 6 : Math.max(3, Math.floor(rows / 2))

      return sum + fold(section.lines.filter(one => one.trim() !== ''), budget, Math.max(8, columns - SP.inline * 2)).rows + 2
    }, 0)
    const estimate = rowsIn(open.sections.lead.join('\n'), Math.max(8, columns - SP.inline)) + sectionRows + open.sections.tail.length

    return quietPage(open.summary ?? '（续轮）', (
      <Box flexDirection="column">
        {open.sections.lead.flatMap((line, at) => fieldLine(theme, line, Text, columns).map((one, k) => <Box key={`lead-${at}-${k}`}>{one}</Box>))}
        {open.sections.sections.map(body => (
          <SectionBody key={body.key} body={body} theme={theme} rows={rows} columns={columns} Box={Box} Text={Text} Button={Button} onOpen={actions.showSection} />
        ))}
        {open.sections.tail.map((line, at) => {
          if (line === TOOLS_ROW) {
            return (
              <Box key={`tail-${at}`} flexDirection="row" flexWrap="wrap">
                <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}`}</Text>
                {open.sections?.tools.map(tool => (
                  <Button
                    key={`tool-${tool.id}`}
                    label={tool.label}
                    plain
                    onPress={() => void actions.navigate({ ...state, path: [tool.id], index: 0, isDetail: false })}
                  >
                    <Text color={tool.fails > 0 ? toneColor(theme, 'error') : theme.colors.accentSecondary}>{`${tool.label}  `}</Text>
                  </Button>
                ))}
              </Box>
            )
          }

          if (line.startsWith(SECTION_HEAD)) {
            return (
              <Text key={`tail-${at}`} color={inkColor(theme, 'accent')} bold>
                {`${' '.repeat(SP.inline)}${line.slice(SECTION_HEAD.length)}`}
              </Text>
            )
          }

          return <Box key={`tail-${at}`}>{sectionLine(theme, line, Text, columns)}</Box>
        })}
      </Box>
    ), {
      tag: open.tag,
      tone: open.tone,
      aside: open.time,
      onBack: () => actions.navigate({ ...state, isDetail: false }),
      isScrollable: estimate > rows,
    })
  }

  /**
   * The change detail's next step: prefill a command or open a file. Nothing here
   * submits, writes or archives; the person keeps the last word.
   */
  const nextActions = (change: SpecChange) => {
    const closeout = closeoutOf(change)
    const base = change.isArchived ? `openspec/changes/archive/${change.name}` : `openspec/changes/${change.name}`
    const specFile = change.specFiles?.[0]
    const opens = [
      { key: 'tasks', label: 'tasks.md', rel: change.files.includes('tasks.md') ? `${base}/tasks.md` : undefined },
      { key: 'proposal', label: 'proposal.md', rel: change.files.includes('proposal.md') ? `${base}/proposal.md` : undefined },
      { key: 'specs', label: 'specs', rel: specFile === undefined ? undefined : `${base}/${specFile}` },
    ]
    const fileNode = (one: (typeof opens)[number]) => (
      one.rel === undefined ? (
        <Text key={`open-${one.key}`} color={inkColor(theme, 'muted')}>{`（无 ${one.label}）`}</Text>
      ) : (
        <Button key={`open-${one.key}`} label={one.label} plain onPress={() => void actions.showFile(change.repo, one.rel as string)}>
          <Text color={inkColor(theme, 'accent')}>{one.label}</Text>
        </Button>
      )
    )

    return (
      <Box flexDirection="column">
        <Text color={inkColor(theme, 'frame')}>{themeRuleOf(theme, columns)}</Text>
        <Text color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}下一步`}</Text>
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          <Button key="action-continue" label={`/opsx:apply ${change.name}`} plain onPress={() => void actions.fillPrompt(`/opsx:apply ${change.name}`)}>
            <Text color={inkColor(theme, 'accent')}>继续</Text>
          </Button>
        </Box>
        {closeout.isReady ? (
          <Box flexDirection="row">
            <Text>{' '.repeat(SP.inline)}</Text>
            <Button key="action-archive" label={`/opsx:archive ${change.name}`} plain onPress={() => void actions.fillPrompt(`/opsx:archive ${change.name}`)}>
              <Text color={inkColor(theme, 'accent')}>归档</Text>
            </Button>
          </Box>
        ) : null}
        {columns < 56 ? (
          <Box flexDirection="column">
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}打开`}</Text>
            {opens.map(one => (
              <Box key={`open-row-${one.key}`} flexDirection="row">
                <Text>{' '.repeat(SP.inline * 2)}</Text>
                {fileNode(one)}
              </Box>
            ))}
          </Box>
        ) : (
          <Box flexDirection="row">
            <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}打开  `}</Text>
            {opens.map((one, at) => (
              <Box key={`open-cell-${one.key}`} flexDirection="row">
                {at === 0 ? null : <Text> </Text>}
                {fileNode(one)}
                {at === opens.length - 1 ? null : <Text> </Text>}
              </Box>
            ))}
          </Box>
        )}
        {closeout.missing.length > 0 ? noteAt(`还差 ${closeout.missing.length} 项：${closeout.missing.join('、')}`) : null}
        {change.isArchived ? noteAt('已归档。') : closeout.isReady ? noteAt('可以归档。') : null}
      </Box>
    )
  }

  // --------------------------------------------------------------- agent detail

  if (state.tab === 'agent' && state.isDetail && open !== undefined) {
    const agent = data.agents.find(one => one.id === open.id)

    if (agent !== undefined) {
      const excerpt = data.agentMessages.id === agent.id ? data.agentMessages : undefined
      const ended = agent.endedAt ?? now
      const last = agent.lastText.trim()
      const fields = [
        `${words.agent.type}: ${agent.type}`,
        `${words.agent.parent}: ${agent.parentId ?? '—'}`,
        `${words.agent.start}: ${whenOf(agent.startedAt)}`,
        `${words.agent.end}: ${agent.endedAt === undefined ? '—' : whenOf(agent.endedAt)}`,
        `${words.agent.tools}: ${agent.toolCalls}`,
        `${words.agent.fails}: ${agent.toolFails}`,
      ]

      return quietPage(agent.description === '' ? agent.type : agent.description, (
        <Box flexDirection="column">
          {fields.map((line, at) => (
            <Box key={`agent-field-${at}`}>{fieldLine(theme, line, Text, columns)}</Box>
          ))}
          <Text color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${words.agent.lastText}`}</Text>
          {noteAt(last === '' ? '（还没有输出）' : `${last.slice(0, 2000)}${last.length > 2000 ? '…' : ''}`)}
          <Text color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${words.agent.excerpt}`}</Text>
          {excerpt === undefined
            ? noteAt('（进入详情时读取）')
            : excerpt.error !== undefined
              ? noteAt(excerpt.error)
              : excerpt.lines.length === 0
                ? noteAt('（没有可读的对话）')
                : (
                    <Box flexDirection="column">
                      {excerpt.lines.map((line, at) => (
                        <Text key={`agent-line-${at}`}>{`${' '.repeat(SP.inline)}${line}`}</Text>
                      ))}
                      {excerpt.isTruncated === true ? noteAt(words.agent.excerptTruncated) : null}
                    </Box>
                  )}
        </Box>
      ), {
        tag: words.agent.status[agent.status],
        tone: AGENT_TONE[agent.status],
        badge: agentBadgeFor(theme, agent.status, data.lang, badgeModeOf(columns), words.agent.status[agent.status]),
        aside: spanOf(Math.max(0, ended - agent.startedAt)),
        onBack: () => actions.navigate({ ...state, isDetail: false, index: 0 }),
        isScrollable: 6 + (excerpt?.lines.length ?? 0) > rows,
      })
    }
  }

  // -------------------------------------------------------------- generic detail

  if (state.isDetail && open !== undefined) {
    const heading = open.name ?? open.detailLines[0] ?? '详情'
    const bodyLines = open.detailLines.slice(1)
    const change = state.tab === 'spec' ? stored.changes.find(one => `${one.repo}/${one.name}` === open.id) : undefined

    return quietPage(heading, (
      <Box flexDirection="column" flexGrow={1}>
        {bodyLines.map((line, at) => (
          <Box key={`detail-${at}`}>{fieldLine(theme, line, Text, columns)}</Box>
        ))}
        {change === undefined ? null : nextActions(change)}
      </Box>
    ), {
      tag: open.tag,
      tone: open.tone,
      badge: state.tab === 'spec' && open.group !== undefined
        ? statusBadgeFor(theme, open.group, data.lang, badgeModeOf(columns))
        : undefined,
      aside: open.done ?? (open.count === undefined ? open.last : `${open.count} 次`),
      onBack: () => actions.navigate({ ...state, isDetail: false }),
      isScrollable: rowsIn(open.detailLines.join('\n'), Math.max(8, columns - SP.inline)) + 6 > rows,
    })
  }

  // ------------------------------------------------------------------ list page

  const shown = items.slice(0, room)
  const empty = isSpec && state.filter.status !== 'all' && all.length > 0
    ? `没有「${STATUS_TAG[state.filter.status].full}」状态的变更。`
    : isSpec
      ? specEmptyOf(data.scanState, words)
      : emptyOf(state.tab, words)

  const body = items.length === 0
    ? noteAt(empty)
    : isSpec
      ? <Box flexDirection="column">{shown.map((item, at) => listRow(item, at))}</Box>
      : state.tab === 'conversation'
        ? <Box flexDirection="column">{shown.map((item, at) => convRow(item, at))}</Box>
        : state.tab === 'agent'
          ? <Box flexDirection="column">{shown.map((item, at) => agentRow(item, at))}</Box>
          : <Box flexDirection="column">{shown.map((item, at) => moreRow(item, at))}</Box>

  const foot = isSpec
    ? `${shown.length}/${items.length} 项 · 点行看详情`
    : state.tab === 'agent'
      ? items.length === 0 ? words.agent.empty : `${items.length} 项 · 点行看详情`
      : state.tab === 'more'
        ? `${items.length} 项 · 点行进入`
        : `${items.length} 项 · 点行看详情`
  const keys = columns < 40
    ? words.tabKeysShort
    : isSpec
      ? `${words.tabKeys} · 点状态筛选`
      : words.tabKeys

  const rail = isSpec ? (
    <Box flexDirection="column">
      {statusRail()}
      {closeoutRail()}
      {secondaryFilter()}
    </Box>
  ) : state.tab === 'conversation' ? statsRail() : state.tab === 'agent' ? plainRail(`${words.agent.rail} ${items.length}`) : plainRail(`功能 ${items.length} 个`)

  return listPage(rail, body, foot, keys)
}

/* ------------------------------------------------------------------ helpers */

/** A tool sum over the calls of a server, or the reason a file has none. */
/** How many repo rows the branch rail may show at this height and width. */
function branchLimitOf(rows: number, columns: number): number {
  return rows <= 14 || columns < 40 ? 1 : 3
}

function countLine(of: DiffGroup | undefined): string {
  if (of?.isUnread === true) {
    return '?'
  }

  return of?.isBinary === true ? '二进制' : `+${of?.added ?? 0} -${of?.removed ?? 0}`
}

/** The count line drawn in the colour it speaks with, in a row or in a header. */
function countsText(theme: ResolvedTheme, Text: RenderKit['Text'], of: DiffGroup | undefined): RenderElement {
  if (of?.isUnread === true) {
    return <Text color={toneColor(theme, 'warning')}>{' ?'}</Text>
  }

  return of?.isBinary === true ? (
    <Text color={inkColor(theme, 'muted')}>{' 二进制'}</Text>
  ) : (
    <Text>
      <Text color={toneColor(theme, 'success')}>{` +${of?.added ?? 0}`}</Text>
      <Text color={toneColor(theme, 'error')}>{` -${of?.removed ?? 0}`}</Text>
    </Text>
  )
}

/** How much the count line takes from the path column, spaces included. */
function extraOf(of: DiffGroup): number {
  return cellsOf(countLine(of)) + 1
}

/** The root row's own folder name, for the diff opener. */
function rootLabelOf(list: Branch[]): string {
  const root = list.find(one => one.name === '.')

  return root?.folder ?? '根目录'
}

/** How many rows a block of text takes at `width` cells a row. */
function rowsIn(text: string, width: number): number {
  const room = Math.max(1, width)

  return text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(cellsOf(line) / room)), 0)
}

/**
 * The filter row: which repo and which age the list is narrowed to, each a key of
 * its own, and one door back to everything.
 */
const SINCE_ORDER: PaneState['filter']['since'][] = ['all', 'today', '7d', '30d']

const SINCE_LABEL: Record<PaneState['filter']['since'], string> = {
  all: '全部',
  today: '今天',
  '7d': '近 7 天',
  '30d': '近 30 天',
}

/** A line wrapped to `room` cells by display width: whole words where they fit. */
export function wrapCells(line: string, room: number): string[] {
  const width = Math.max(1, room)
  const out: string[] = []

  if (line === '') {
    return ['']
  }

  const words: string[] = []

  for (const word of line.split(' ')) {
    let rest = word

    while (cellsOf(rest) > width) {
      let kept = ''

      for (const char of rest) {
        if (cellsOf(kept + char) > width) {
          break
        }

        kept += char
      }

      words.push(kept)
      rest = rest.slice(kept.length)
    }

    words.push(rest)
  }

  let row = ''

  for (const word of words) {
    if (row === '') {
      row = word
    } else if (cellsOf(`${row} ${word}`) <= width) {
      row = `${row} ${word}`
    } else {
      out.push(row)
      row = word
    }
  }

  if (row !== '') {
    out.push(row)
  }

  return out.length === 0 ? [''] : out
}

/**
 * A detail field: its label in a quiet column on the left, its value filling the
 * page. The value wraps rather than being cut; a long path or task's own words
 * are what a detail page is for.
 */
function fieldLine(theme: ResolvedTheme, line: string, Text: RenderKit['Text'], room: number): RenderElement[] {
  const colon = line.indexOf(':')
  const labelWidth = room >= 56 ? 8 : 6

  if (colon <= 0) {
    const prefix = line.match(/^(\s*\d+\.\s*)/)?.[1] ?? ''
    const rest = line.slice(prefix.length)
    const lead = SP.inline
    const width = Math.max(8, room - lead - cellsOf(prefix))
    const wrapped = wrapCells(rest, width)

    return wrapped.map((one, at) => (
      <Text key={`plain-${at}`}>
        <Text color={at === 0 ? inkColor(theme, 'muted') : inkColor(theme, 'frame')}>{at === 0 ? `${' '.repeat(SP.inline)}${prefix}` : ' '.repeat(lead + cellsOf(prefix))}</Text>
        <Text color={inkColor(theme, 'muted')}>{one}</Text>
      </Text>
    ))
  }

  const label = line.slice(0, colon)
  const valueRoom = Math.max(8, room - SP.inline - labelWidth)
  const value = wrapCells(line.slice(colon + 1).trim(), valueRoom)
  const mark = value.length > 1 ? `  （共 ${value.length} 行）` : ''

  return value.map((one, at) => (
    <Text key={`field-${at}`}>
      <Text>{' '.repeat(SP.inline)}</Text>
      <Text color={inkColor(theme, 'muted')}>{at === 0 ? padCells(label, labelWidth) : ' '.repeat(labelWidth)}</Text>
      <Text>{one}</Text>
      {mark !== '' && at === value.length - 1 && SP.inline + labelWidth + cellsOf(one) + cellsOf(mark) <= room
        ? <Text dimColor>{mark}</Text>
        : null}
    </Text>
  ))
}

/**
 * A line inside a section: two spaces of indent, the words wrapped to what is
 * left. A `label: value` line keeps its two columns.
 */
function sectionLine(theme: ResolvedTheme, line: string, Text: RenderKit['Text'], columns: number): RenderElement[] {
  if (line === TOOLS_ROW || line.startsWith(SECTION_HEAD)) {
    return []
  }

  const room = Math.max(8, columns - SP.inline * 2)
  const colon = line.indexOf(':')

  if (colon <= 0 || colon > 8) {
    return wrapCells(line, room).map((one, at) => (
      <Text key={`s-${at}`} color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}${one}`}</Text>
    ))
  }

  return fieldLine(theme, line, Text, columns)
}

/** Rows an input body may take before it folds; an answer gets half the screen. */
const INPUT_ROWS = 6

/** Input and answer, each folded to what the screen can give it. */
function SectionBody(props: {
  body: DetailSection
  theme: ResolvedTheme
  rows: number
  columns: number
  Box: RenderKit['Box']
  Text: RenderKit['Text']
  Button: RenderKit['Button']
  onOpen: (section: 'input' | 'answer' | null) => Promise<void>
}): RenderElement {
  const { body, theme, rows, columns, Box, Text, Button, onOpen } = props
  const room = Math.max(8, columns - SP.inline * 2)
  const budget = body.key === 'input' ? INPUT_ROWS : Math.max(3, Math.floor(rows / 2))
  const kept = fold(body.lines.filter(one => one.trim() !== ''), budget, room)
  const isFolded = kept.shown.length < kept.total

  return (
    <Box flexDirection="column">
      <Text color={inkColor(theme, 'accent')} bold>{`${' '.repeat(SP.inline)}${body.title}`}</Text>
      {kept.shown.flatMap((line, at) =>
        wrapCells(line.trim(), room).map((one, k) => (
          <Text key={`body-${body.key}-${at}-${k}`} color={inkColor(theme, 'body')}>{`${' '.repeat(SP.inline)}${one}`}</Text>
        )),
      )}
      {isFolded ? (
        <Text color={inkColor(theme, 'muted')}>{`${' '.repeat(SP.inline)}…（共 ${kept.total} 行，已显示 ${kept.shown.length} 行）`}</Text>
      ) : null}
      {isFolded ? (
        <Box flexDirection="row">
          <Text>{' '.repeat(SP.inline)}</Text>
          <Button key={`full-${body.key}`} label={`查看全部${body.title}`} plain onPress={() => void onOpen(body.key)}>
            <Text color={inkColor(theme, 'accent')}>{`查看全部${body.title}`}</Text>
          </Button>
        </Box>
      ) : null}
    </Box>
  )
}

/** The position hint, compacted until it fits the panel's width. */
export function hintOf(offset: number, bodyRows: number, contentRows: number, columns: number): string {
  const window = lineWindowOf(offset, bodyRows, contentRows)
  // The reading speaks for the viewport's bottom edge: at the end it is the last
  // line, so scrolling to the bottom says M/M rather than M−rows+1.
  const n = window.total > 0 ? window.last : offset + 1
  const m = window.total
  const candidates = m > 0
    ? columns >= 40
      ? [`第 ${n}/${m} 行 · ↑↓ 滚动`, `${n}/${m} · ↑↓ 滚动`, `${n}/${m}`]
      : columns >= 28
        ? [`${n}/${m} · ↑↓ 滚动`, `${n}/${m}`]
        : [`${n}/${m}`]
    : columns >= 40
      ? [`↑↓ 滚动 · 第 ${n} 行`, `↑↓ 第 ${n} 行`, `${n}`]
      : columns >= 28
        ? [`↑↓ 第 ${n} 行`, `${n}`]
        : [`${n}`]

  return candidates.find(one => cellsOf(one) + SP.inline + 1 <= columns) ?? `${n}`
}

/**
 * The one chrome every quiet page floats: the way back at the viewport's top
 * right, and a position hint at its bottom right. Both are absolute children of
 * the page root and must be drawn last, or the body paints over them.
 */
function detailChrome(
  Box: RenderKit['Box'],
  Text: RenderKit['Text'],
  Button: RenderKit['Button'],
  onBack: () => Promise<void> | void,
  offset: number,
  bodyRows: number,
  contentRows: number,
  columns: number,
  isQuiet: boolean,
  isScrollable: boolean,
): RenderElement[] {
  const top = Math.max(offset, isQuiet ? 0 : 2)
  const hint = hintOf(offset, bodyRows, contentRows, columns)
  const slots: RenderElement[] = [
    <Box key="back-slot" position="absolute" top={top} right={SP.inline + 1}>
      <Button key="back" label={columns < 30 ? '←返回' : '← 返回'} hotkey="b" dimColor onPress={onBack} />
    </Box>,
  ]

  if (isScrollable || contentRows > bodyRows || offset > 0) {
    slots.push(
      <Box key="hint-slot" position="absolute" top={offset + bodyRows - 1} right={SP.inline + 1}>
        <Text dimColor>{hint}</Text>
      </Box>,
    )
  }

  return slots
}

/**
 * The first rows a list shows, and how many it hides. A title taller than the
 * page leaves the list to the engine's scroll, but never unbounded: 200 rows is
 * still a tree the engine can draw.
 */
export function listWindow(total: number, rows: number, titleRows: number, max = 200): { shown: number; hidden: number } {
  const available = rows - 4 - titleRows

  if (available < 2) {
    const shown = Math.min(total, max)

    return { shown, hidden: total - shown }
  }

  const shown = Math.min(total, Math.max(1, available - (total > available ? 1 : 0)))

  return { shown, hidden: total - shown }
}

export function clampOf(at: number, length: number): number {
  return Math.min(Math.max(at, 0), Math.max(0, length - 1))
}

/**
 * What the OpenSpec page says when its list is empty. "Nothing here" and "I did
 * not look" are different answers, and only one is the person's cue to check
 * their folder.
 */
export function specEmptyOf(state: ScanState, words = stringsOf('zh')): string {
  if (state.isStale) {
    return words.scan.stale
  }

  if (state.kind === 'skipped') {
    return words.scan.skipped(state.why)
  }

  return state.kind === 'none' ? words.empty.specNoOpenSpec : words.empty.specNoChanges
}

export function emptyOf(tab: TabId, words = stringsOf('zh')): string {
  if (tab === 'spec') {
    return words.empty.specNoChanges
  }

  if (tab === 'conversation') {
    return words.empty.conversation
  }

  if (tab === 'review') {
    return words.review.empty
  }

  if (tab === 'agent') {
    return words.agent.empty
  }

  return words.empty.more
}

/** A clip plays where the store says it may; one that cannot play is one to lose quietly.
 * The clip is the event's chosen catalogue id (`sounds/<id>.wav`), falling back to
 * the event's default when the pick is missing or unknown. */
export async function play(
  $: EngineInterface,
  sounds: SoundSettings,
  which: SoundEvent,
  preview: boolean = false,
): Promise<void> {
  // A preview ignores the event's own switch (it is a test of the audio chain) but
  // never the master switch; a real alert needs both.
  if (sounds.isOn && (preview || sounds[which])) {
    await $.audio.play({ asset: assetOf(pickOf(sounds, which)) }).catch(() => undefined)
  }
}

export function serverOf(e: object): string {
  const mcp = (e as { mcp?: { name?: unknown } }).mcp

  return typeof mcp?.name === 'string' && mcp.name !== '' ? mcp.name : 'mcp'
}

export function nameOf(wire: string): string {
  const parts = wire.split('__')

  return parts.length > 1 ? (parts[parts.length - 1] ?? wire) : wire
}
