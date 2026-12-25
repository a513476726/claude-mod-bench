/**
 * The values this mod keeps, declared for `claude plugin validate` and for the
 * type-check. Each key is a `$.state` entry read by `hooks/register.tsx`.
 *
 * Change the tag when a value's fields change: it declines what an earlier
 * version stored, which outlives a reload.
 */

/** One change folder under `<repo>/openspec/changes/`. */
export type SpecChange = {
  /** Folder name, unique within a repo. */
  name: string
  /** The repo the folder lives under (`sales-platform`). */
  repo: string
  /** `- [x]` lines and `- [ ]` lines in `tasks.md`, 0 when it has none. */
  done: number
  total: number
  /** Where the progress last came from, for a change whose tasks.md is absent. */
  hasTasks: boolean
  /** Files and folders present beside it, to say what there is to read. */
  files: string[]
  /** Spec files under `specs/`, relative to the change folder; empty when none. */
  specFiles?: string[]
  /** Last modification among its files, in epoch ms. */
  mtime: number
  /** Read from `changes/archive/` rather than `changes/` itself. */
  isArchived: boolean
  /** The 需求号 a proposal.md names, empty where it names none. */
  needNo: string
  /** The day an archived folder's name leads with, empty where it leads with none. */
  archivedOn: string
  /** Who wrote it: git's own record where the folder is committed, the person here where not. */
  authors: string[]
  /** The tasks not yet ticked, each as tasks.md words it. */
  open: string[]
}

/** One tool a turn called, counted by name rather than stored one by one. */
export type TurnTool = {
  /** The tool's name as the model called it (`Read`, `Bash`, `mcp__server__tool`). */
  name: string
  /** How many times this turn called it. */
  count: number
  /** Of those, how many were refused or reported an error. */
  fails: number
  /** The last calls themselves, oldest first; the most recent 50 are kept. */
  notes: ToolNote[]
}

/** What a turn cost, as the engine counted it. */
export type TurnCost = {
  /** The model that answered, by the id the API reports. */
  model: string
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/**
 * One round of conversation: what the person said (or asked), and what came of
 * it, filled in as the turn runs and closed when it ends.
 */
export type Turn = {
  id: string
  /** `input` (the person typed), `ask` (the model asked), `continuation` (a turn with no typed prompt). */
  kind: 'input' | 'ask' | 'continuation'
  /** Epoch ms the turn opened. */
  at: number
  /** The person's words in full, or the first question asked. */
  text: string
  /** The slash command the submission ran, where it ran one. */
  command?: string
  /** How many images or files the submission carried. */
  attachments: number
  /** True until the turn ends; a turn whose end was never heard stays open. */
  isOpen: boolean
  /** Why the turn ended, once it has. */
  endReason?: 'answer' | 'aborted' | 'refusal' | 'error'
  durationMs?: number
  /** The model's final visible text this turn. */
  answer: string
  usage?: TurnCost
  /** The tools the turn called, one entry per name, in the order first called. */
  tools: TurnTool[]
}

/** One call of a tool, as the turn keeps it: enough to say what ran, and to
 * drill back into it later. */
export type ToolNote = {
  /** Epoch ms the call started. */
  at: number
  /** Milliseconds it took, `-1` while it runs. */
  ms: number
  /** Answered without error. */
  isOk: boolean
  /** Refused by a permission check or a deny, rather than reported as an error. */
  isDenied?: boolean
  /** One line: a Bash command, a Skill's name, otherwise the tool and its first argument. */
  summary: string
  /** The whole of what was asked, cut at 2 000 characters. */
  detail: string
  /** The text the model read, cut at 400 characters. */
  result: string
}


/** One call a tool made, grouped by the MCP server (or `local`) that served it. */
export type Call = {
  id: string
  /** `mcp__<server>__<tool>` for an MCP tool, the tool's name otherwise. */
  tool: string
  /** The server's config key; `local` for a built-in tool. */
  server: string
  /** The tool's own name, without the server prefix. */
  name: string
  /** Epoch ms. */
  at: number
  /** Milliseconds the call took, `-1` while it runs. */
  ms: number
  /** What was asked of it, one line: the SQL, the command, the arguments. */
  summary: string
  /** The whole of what was asked, for the detail view. */
  detail: string
  /** Answered without error. */
  isOk: boolean
  /** The text the model read, trimmed, for the detail view. */
  result: string
}

/**
 * What the last OpenSpec walk found. `none` is a folder walked and empty; `skipped`
 * is a folder not walked at all, which used to read as `none` on screen.
 */
export type ScanState =
  | { kind: 'ok' | 'none'; repos: string[]; isStale: boolean }
  | { kind: 'skipped'; repos: string[]; why: string; isStale: boolean }

/** A folder under the workspace and the branch it is on. */
export type Branch = {
  /** The row's name: the folder's name, or `.` for the workspace root itself. */
  name: string
  /** The folder's own name, even when the row is drawn as the root's `.`. */
  folder?: string
  /** The branch its `.git/HEAD` names, empty where it names none. */
  branch: string
  /** Files the working copy has changed, staged or not; 0 is a clean tree. */
  changes: number
}

/** What the session has spent, and how much of each quota window it has used. */
export type Meter = {
  /** US dollars the session has cost, as the engine's ledger totals it; absent where the host keeps none. */
  usd?: number
  /** The rate-limit windows the last response reported; empty before any reading. */
  rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[]
}

/** Where one agent's own loop stands. */
export type AgentStatus = 'pending' | 'running' | 'waiting' | 'idle' | 'completed' | 'failed' | 'killed'

/** One subagent or teammate, as the roster keeps it for this session. */
export type AgentRow = {
  id: string
  teammateId?: string
  /** The agent type it was spawned as (`Explore`, `general-purpose`, ...). */
  type: string
  /** The Agent call's short description of the task. */
  description: string
  /** The agent whose loop spawned it; absent on a spawn from the main loop. */
  parentId?: string
  status: AgentStatus
  startedAt: number
  endedAt?: number
  toolCalls: number
  toolFails: number
  /** The agent's final visible text, once it settled. */
  lastText: string
}

/** One category of the context window, as the breakdown page lists it. */
export type BreakdownRow = { label: string; tokens: number; percent: number }

/** The context window split by category, with its total and the model measured. */
export type Breakdown = {
  rows: BreakdownRow[]
  total: { tokens: number; percent: number }
  model?: string
}

/** What the pane reads for the breakdown page: the reading, or why there is none. */
export type BreakdownStore = Breakdown & { isLoaded: boolean; error?: string }

/** The three events that carry a sound of their own. */
export type SoundEvent = 'decision' | 'done' | 'error'

/** A switch on the sounds page: the master switch, or one event's switch. */
export type SoundSwitchKey = 'isOn' | SoundEvent

/** Which alerts sound, and which clip each event plays (an id from the sound catalogue). */
export type SoundSettings = {
  isOn: boolean
  decision: boolean
  done: boolean
  error: boolean
  picks: Record<SoundEvent, string>
}

/** One saved prompt: its whole text, how often it was copied and launched, and when it was added. */
export type Prompt = {
  id: string
  text: string
  copies: number
  /** How many times it was put into the prompt box. */
  launches: number
  /** Which file holds it: the person's global shelf, or this project's. */
  scope: 'global' | 'project'
  createdAt: number
}

/**
 * One file this session's write tools touched: its absolute path, the latest
 * successful call, how many calls wrote it, and which loop wrote it.
 */
export type FileEdit = {
  /** Absolute path, as the tool named it. */
  path: string
  /** Epoch ms of the latest successful write. */
  at: number
  /** How many successful writes named this path. */
  count: number
  /** Written by the person's own loop at least once. */
  hasMain: boolean
  /** Written by a subagent or teammate at least once. */
  hasSub: boolean
}

/** One row of the 改动 page: a file that still differs from HEAD, or one outside every repo. */
export type ReviewFile = {
  /** Absolute path, the stable key across re-sorts. */
  path: string
  /** Repo label, `根目录` for the workspace root, empty for a file outside every repo. */
  repo: string
  /** Path inside the repo, or the absolute path when outside. */
  rel: string
  added: number
  removed: number
  isNew: boolean
  isBinary: boolean
  isUnread: boolean
  /** No repo contains it: it can be opened, not diffed. */
  isOutside: boolean
  /** Which loop wrote it; `both` when the person's loop and a subagent both did. */
  source: 'main' | 'sub' | 'both'
  /** Epoch ms of the latest write, for the newest-first order. */
  at: number
}

/** What the content area draws for the selected file: its diff and its whole text. */
export type ReviewRead = {
  path: string
  repo: string
  rel: string
  isOutside: boolean
  /** The unified diff against HEAD; empty for a new/untracked file. */
  diff: string
  /** The file as it stands now, for the 整个文件 reading. */
  full: string
  added: number
  removed: number
  isNew: boolean
  isBinary: boolean
  isUnread: boolean
  isTruncated: boolean
}

/** What the 改动 page reads: the rows, the selected file's reading, and why it failed. */
export type ReviewStore = {
  files: ReviewFile[]
  /** The path the person selected; empty when nothing is selected. */
  selectedPath: string
  selected: ReviewRead | null
  /** Epoch ms of the last completed read. */
  at: number
  error?: string
}

/** Which built-in theme the panel draws with. */
export type ThemeId = 'lazygit-focus' | 'gruvbox-warm' | 'charm-crush'
/** The terminal background polarity a theme's palette is read at. */
export type SurfaceMode = 'dark' | 'light'

/** What the person chose: `auto` reads as dark where the engine has no signal. */
export type SurfaceChoice = 'auto' | SurfaceMode

/** The semantic state a status badge speaks with. */
export type StatusTone = 'running' | 'ready' | 'anomaly' | 'done' | 'muted'

/** One theme's colours, all `Color` values the engine accepts (hex or named). */
export type ThemePalette = {
  bgCanvas: string
  bgSurface: string
  bgSelected: string
  bgRibbon: string
  bgCode: string
  fgPrimary: string
  fgSecondary: string
  fgMuted: string
  fgInverse: string
  borderPrimary: string
  borderSubtle: string
  accentPrimary: string
  accentSecondary: string
  status: Record<StatusTone, { fg: string; bg: string }>
  diff: { addFg: string; addBg: string; delFg: string; delBg: string; hunkFg: string }
}

/** The structural choices a theme makes, beyond colour. */
export type ThemeLayout = {
  useOuterFrame: boolean
  /** The engine border style a framed theme asks for. */
  frameStyle: 'single' | 'round'
  /** Below this many columns a framed theme drops its vertical frame. */
  frameCollapseBelowCols: number
  indentCells: number
  columnGapCells: number
  tabStyle: 'lazygit' | 'brackets' | 'underline'
  statusStyle: 'framed' | 'block' | 'text'
  buttonStyle: 'brackets' | 'solid' | 'underline' | 'ghost'
  doubleHeaderRule: boolean
}

/** The characters a theme draws structure with. */
export type ThemeGlyphs = {
  hRule: string
  hSubtle: string
  vRule: string
  cornerTL: string
  cornerTR: string
  cornerBL: string
  cornerBR: string
  teeL: string
  teeR: string
  activeMarker: string
}

/** One registered theme: pure data, no drawing. */
export type ThemeDefinition = {
  id: ThemeId
  label: { zh: string; en: string }
  palette: Record<SurfaceMode, ThemePalette>
  layout: ThemeLayout
  glyphs: ThemeGlyphs
}

/** What one draw reads: the chosen theme, its surface, and the resolved widths. */
export type ResolvedTheme = {
  id: ThemeId
  def: ThemeDefinition
  label: ThemeDefinition['label']
  surface: SurfaceMode
  colors: ThemePalette
  layout: ThemeLayout
  glyphs: ThemeGlyphs
  /** The frame is drawn only for a framed theme at or above its collapse width. */
  useFrame: boolean
  /** Columns left for page content: `bodyColumns − 4` with a frame, else `bodyColumns`. */
  innerCols: number
  /** Rows the outer frame costs: 2 with a frame, else 0. */
  frameRows: number
}

/** The theme atom: the chosen id, the resolved surface, and why a write failed. */
export type ThemeAtomState = {
  id: ThemeId
  /** The palette actually read. */
  surface: SurfaceMode
  /** The configured choice; `auto` resolves to `surface`. */
  surfaceChoice: SurfaceChoice
  error: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'bench': {
      changes: Shaped<SpecChange[]>
      /** What the last OpenSpec walk found, and why it found nothing when it did not. */
      scanState: Shaped<ScanState>
      decisions: Shaped<Turn[]>
      calls: Shaped<Call[]>
      branches: Shaped<Branch[]>
      /** The live context window's fill, as the engine last measured it: the model's
       * window, and the input side of the last response once one has come back. */
      ctx: Shaped<{ tokens?: number; window: number }>
      /** The session's cost and the quota windows the last response reported. */
      meter: Shaped<Meter>
      /** The context window by category, read on demand for the breakdown page. */
      breakdown: Shaped<BreakdownStore>
      /** The editor files open in, and the choices the plugin's config row offers. */
      editor: Shaped<{ current: string; options: string[]; error?: string }>
      /** The subagents and teammates this session has seen, in roster order. */
      agents: Shaped<{ list: AgentRow[] }>
      /** The language the panel speaks, from `LANG`. */
      lang: Shaped<'zh' | 'en'>
      /** The transcript excerpt read for one agent's detail page. */
      agentMessages: Shaped<{ id: string; lines: string[]; isTruncated?: boolean; error?: string }>
      /** The saved prompts in display order, and why the file could not be read. */
      prompts: Shaped<{ list: Prompt[]; error?: string }>
      /** The theme the panel draws with, its surface, and why a write failed. */
      theme: Shaped<ThemeAtomState>
      sounds: Shaped<SoundSettings>
      /** Every file this session's write tools touched, merged by path. */
      edits: Shaped<FileEdit[]>
      /** The 改动 page's rows and the selected file's diff/text. */
      review: Shaped<ReviewStore>
      view: Shaped<{
        tab: string
        index: number
        isDetail: boolean
        fullSection: 'input' | 'answer' | null
        /** How deep the person has drilled from the tab's own list; empty at the list. */
        path: string[]
        /** What the OpenSpec list is narrowed to. */
        filter: { repo: string; since: 'all' | 'today' | '7d' | '30d'; status: string }
        /** Whether the branch rail shows every repo, or only its first few. */
        isBranchOpen?: boolean
        /** The prompt whose delete waits for a second press; null when none. */
        pendingDelete?: string | null
        /** The event whose sound picker `▾ 选择` is open on the sounds page; null when none. */
        soundOpen?: SoundEvent | null
        /** What the footer says instead of its own line, and which write put it there. */
        flash?: { text: string; token: number } | null
      }>
      /** Where the pane's window stood, and which page the engine reported it for. */
      scrollInfo: Shaped<{
        contentRows: number
        page: string
      }>
      diff: Shaped<{
        repo: string
        text: string
        files: number
        fresh: string[]
        /** The diff cut file by file: each its own slice, with its own counts. */
        groups: {
          rel: string
          text: string
          /** The file as it stands now, for the whole-file reading; empty until read. */
          full: string
          added: number
          removed: number
          isNew: boolean
          isTruncated: boolean
          /** Holds a NUL byte: there is no text to draw, only a name and a count word. */
          isBinary: boolean
          /** The file could not be read; its count is unknown, not zero. */
          isUnread: boolean
        }[]
      } | null>
      file: Shaped<{ path: string; name: string; text: string; isTrimmed: boolean; isBinary: boolean; isUnread: boolean } | null>
    }
  }
}
