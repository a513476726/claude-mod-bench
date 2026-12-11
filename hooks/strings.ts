/**
 * The words the panel says in a person's own language. `LANG` says which; every
 * new surface this build adds has both, and English never falls back to Chinese.
 */

export type Lang = 'zh' | 'en'

/** `en*` is English; anything else, including an unset or odd value, is Chinese. */
export function langOf(value: string | undefined): Lang {
  return value !== undefined && /^en/i.test(value.trim()) ? 'en' : 'zh'
}

export type AgentWords = {
  /** The status word each roster row leads with. */
  status: Record<'pending' | 'running' | 'waiting' | 'idle' | 'completed' | 'failed' | 'killed', string>
  /** The roster's empty page. */
  empty: string
  /** The roster's rail. */
  rail: string
  /** Detail field labels. */
  type: string
  parent: string
  start: string
  end: string
  tools: string
  fails: string
  lastText: string
  excerpt: string
  excerptDenied: string
  excerptTruncated: string
}

export type ReviewWords = {
  /** The page's empty state. */
  empty: string
  /** The summary line above the collapsed file list. */
  summary: (count: number, time: string) => string
  /** The collapsed list's footer. */
  listFooter: (count: number) => string
  /** The expanded page's footer: which file of how many, and the switch keys. */
  expandedFooter: (index: number, total: number) => string
  /** The two readings of one file. */
  diff: string
  full: string
  open: string
  copyPath: string
  binary: string
  unread: string
  outside: string
  emptyNew: string
  collapse: string
  copied: string
  copyFailed: (why: string) => string
  copyShort: string
  outsideTag: string
  reading: string
  readFailed: (why: string) => string
  /** The row's source marker: only a subagent's write is marked. */
  sourceSub: string
}

export type Strings = {
  /** `short` is the 40–47 column form; `tiny` is the one character a <40 column
   * row keeps so English short names never overflow. */
  tabs: Record<'conversation' | 'review' | 'spec' | 'agent' | 'more', { label: string; short: string; tiny: string }>
  /** `1–5 页签` / `1–5 tabs`. */
  tabKeys: string
  /** The same, cut to the keys alone: `1–5`. */
  tabKeysShort: string
  /** The empty words for each page. */
  empty: Record<'conversation' | 'review' | 'specNoOpenSpec' | 'specNoChanges' | 'agent' | 'more', string>
  /** The scan states that are not an empty workspace. */
  scan: { stale: string; skipped: (why: string) => string }
  agent: AgentWords
  review: ReviewWords
  exportReport: { done: (path: string) => string; failed: (why: string) => string; sensitive: string }
  theme: {
    title: string
    current: string
    surface: string
    surfaceNames: Record<'auto' | 'dark' | 'light', string>
    locked: (why: string) => string
    switched: (name: string) => string
    hint: string
  }
}

const ZH: Strings = {
  tabs: {
    conversation: { label: '会话', short: '会话', tiny: '会' },
    review: { label: '改动', short: '改动', tiny: '改' },
    spec: { label: '变更', short: '变更', tiny: '变' },
    agent: { label: '代理', short: '代理', tiny: '代' },
    more: { label: '更多', short: '更多', tiny: '多' },
  },
  tabKeys: '1–5 页签',
  tabKeysShort: '1–5',
  empty: {
    conversation: '本会话还没有对话。你提交输入、或 AI 发起提问后，这里会出现一轮记录。',
    review: '本会话还没有改动文件。',
    specNoOpenSpec: '这个项目没有 openspec/changes。',
    specNoChanges: '还没有读到任何 openspec/changes。',
    agent: '本会话还没有子代理。',
    more: '更多里没有可用的入口。',
  },
  scan: {
    stale: '（刷新失败，显示上次结果）',
    skipped: why => `未扫描任何仓库：${why}`,
  },
  agent: {
    status: {
      pending: '等待',
      running: '运行',
      waiting: '等待',
      idle: '空闲',
      completed: '完成',
      failed: '失败',
      killed: '终止',
    },
    empty: '本会话还没有子代理。',
    rail: '代理',
    type: '类型',
    parent: '父代理',
    start: '开始',
    end: '结束',
    tools: '工具',
    fails: '失败',
    lastText: '最后输出',
    excerpt: '对话摘录',
    excerptDenied: '无法读取该代理的对话',
    excerptTruncated: '（已截断）',
  },
  review: {
    empty: '本会话还没有改动文件。',
    summary: (count, time) => `本次会话 ${count} 个文件 · 最近 ${time}`,
    listFooter: count => `${count} 个文件 · 点行展开 · ↑↓ 滚动`,
    expandedFooter: (index, total) => `文件 ${index}/${total} · j/k 切换`,
    diff: '变更',
    full: '整个文件',
    open: '打开',
    copyPath: '复制路径',
    binary: '二进制文件',
    unread: '读不到这个文件',
    outside: '不在仓库内，无法比较',
    emptyNew: '（新文件，内容为空）',
    collapse: '收起',
    copied: '已复制',
    copyFailed: why => `复制失败：${why}`,
    copyShort: '复制',
    outsideTag: '工作区外',
    reading: '正在读取改动…',
    readFailed: why => `读取改动失败：${why}`,
    sourceSub: '子',
  },
  exportReport: {
    done: path => `报告已写入：${path}`,
    failed: why => `导出失败：${why}`,
    sensitive: '报告含完整 prompt 与工具结果，请自行检查敏感信息',
  },
  theme: {
    title: '主题外观',
    current: '当前',
    surface: '深浅极性',
    surfaceNames: { auto: '自动', dark: '深色', light: '浅色' },
    locked: why => `主题配置受策略锁定：${why}`,
    switched: name => `主题：${name}`,
    hint: '点选即时生效',
  },
}

const EN: Strings = {
  tabs: {
    conversation: { label: 'Chat', short: 'Chat', tiny: 'C' },
    review: { label: 'Review', short: 'Review', tiny: 'R' },
    spec: { label: 'Changes', short: 'Changes', tiny: 'C' },
    agent: { label: 'Agents', short: 'Agents', tiny: 'A' },
    more: { label: 'More', short: 'More', tiny: 'M' },
  },
  tabKeys: '1–5 tabs',
  tabKeysShort: '1–5',
  empty: {
    conversation: 'No conversation yet. Submit a prompt or let the model ask a question, and its round appears here.',
    review: 'No files changed in this session yet.',
    specNoOpenSpec: 'This project has no openspec/changes.',
    specNoChanges: 'No openspec/changes read yet.',
    agent: 'No subagents in this session yet.',
    more: 'Nothing to open under More.',
  },
  scan: {
    stale: '(refresh failed; showing the previous result)',
    skipped: why => `No repository scanned: ${why}`,
  },
  agent: {
    status: {
      pending: 'Pending',
      running: 'Running',
      waiting: 'Waiting',
      idle: 'Idle',
      completed: 'Done',
      failed: 'Failed',
      killed: 'Killed',
    },
    empty: 'No subagents in this session yet.',
    rail: 'Agents',
    type: 'Type',
    parent: 'Parent',
    start: 'Started',
    end: 'Ended',
    tools: 'Tools',
    fails: 'Fails',
    lastText: 'Last output',
    excerpt: 'Transcript',
    excerptDenied: 'This agent’s transcript cannot be read',
    excerptTruncated: '(truncated)',
  },
  review: {
    empty: 'No files changed in this session yet.',
    summary: (count, time) => `${count} files changed this session · latest ${time}`,
    listFooter: count => `${count} files · click a row to expand · ↑↓ scroll`,
    expandedFooter: (index, total) => `File ${index}/${total} · j/k to switch`,
    diff: 'Diff',
    full: 'Whole file',
    open: 'Open',
    copyPath: 'Copy path',
    binary: 'Binary file',
    unread: 'This file cannot be read',
    outside: 'Outside the repo; no comparison',
    emptyNew: '(New file, empty)',
    collapse: 'Collapse',
    copied: 'Copied',
    copyFailed: why => `Copy failed: ${why}`,
    copyShort: 'Copy',
    outsideTag: 'Outside',
    reading: 'Reading changes…',
    readFailed: why => `Reading changes failed: ${why}`,
    sourceSub: 'S',
  },
  exportReport: {
    done: path => `Report written to ${path}`,
    failed: why => `Export failed: ${why}`,
    sensitive: 'The report holds full prompts and tool results; check it for secrets',
  },
  theme: {
    title: 'Theme',
    current: 'Current',
    surface: 'Surface',
    surfaceNames: { auto: 'Auto', dark: 'Dark', light: 'Light' },
    locked: why => `Theme is locked by policy: ${why}`,
    switched: name => `Theme: ${name}`,
    hint: 'A choice applies at once',
  },
}

/** The words for one language; both tables carry the same keys. */
export function stringsOf(lang: Lang): Strings {
  return lang === 'en' ? EN : ZH
}
