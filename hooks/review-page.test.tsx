import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { migrateView, type PaneState } from './panes'

const PANE = {
  plugin: 'bench',
  component: 'Pane',
  requestId: 'bench',
  props: {
    title: '开发者工作台',
    isFocused: true,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const DIFF_A = 'diff --git a/a.ts b/a.ts\n@@ -1 +1,2 @@\n-old\n+new\n+more\n'
const DIFF_B = 'diff --git a/b.ts b/b.ts\n@@ -1 +1 @@\n-b\n+B\n'

/** One repo with the write tools' answers, the review page's reads and a pane. */
function world(
  on: On,
  opts: {
    files?: Record<string, string>
    numstat?: string
    numstatOf?: () => string
    diffs?: Record<string, string>
    untracked?: string
    shown?: boolean
    toolCall?: () => unknown
    lang?: string
  } = {},
) {
  mock.clock(on, { now: 1_700_000_000_000 })
  on('command.register', () => ({ value: { command: 'panel' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({
    value: [{ id: 'bench', title: '开发者工作台', isShown: opts.shown ?? true, isFocused: true, isPlaced: true }],
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/ws/app' }))
  on('session.root', () => ({ value: '/ws/app' }))
  on('env.get', () => ({ value: opts.lang ?? '' }))
  on('fs.stat', (_, e) => {
    if (e.path === '/ws' || e.path === '/ws/app' || e.path === '/ws/app/.git') {
      return { value: { kind: 'dir', size: 0, isLink: false, mtimeMs: 1 } }
    }

    return { deny: 'ENOENT' }
  })
  on('fs.list', (_, e) => {
    if (e.path === '/ws') {
      return { value: [{ name: 'app', kind: 'dir', size: 0, isLink: false, mtimeMs: 1 }] }
    }

    return { value: [] }
  })
  on('fs.read', (_, e) => {
    if (e.path.endsWith('/.git/HEAD')) {
      return { value: 'ref: refs/heads/main\n' }
    }

    const text = opts.files?.[e.path]

    return text === undefined ? { deny: 'ENOENT' } : { value: text }
  })
  on('process.run', (_, e) => {
    const argv = e.argv as string[]

    if (argv.includes('status')) {
      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    }

    if (argv.includes('--error-unmatch')) {
      return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
    }

    if (argv.includes('ls-files')) {
      return { value: { exitCode: 0, stdout: opts.untracked ?? '', stderr: '' } } as never
    }

    if (argv.includes('--numstat')) {
      return { value: { exitCode: 0, stdout: (opts.numstatOf ?? (() => opts.numstat ?? ''))(), stderr: '' } } as never
    }

    if (argv.includes('diff')) {
      const path = argv.filter(one => !one.startsWith('-') && one !== 'git' && one !== 'diff' && one !== 'HEAD').pop() ?? ''

      return { value: { exitCode: 0, stdout: opts.diffs?.[path] ?? '', stderr: '' } } as never
    }

    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  on('tool.call', (opts.toolCall ?? (() => ({ result: {}, text: 'ok' }))) as never)
}

async function mountOf($: Engine, columns = 80, bodyRows = 30) {
  return $.ui.mount({
    ...PANE,
    props: { ...PANE.props, bodyColumns: columns, scroll: { offset: 0, bodyRows } },
    surface: 'terminal',
  })
}

const textsOf = async (ui: { findAll: (query: { type: string }) => Promise<{ text?: string }[]> }) =>
  (await ui.findAll({ type: 'Text' })).map(one => String(one.text ?? '')).join('\n')

const codeOf = async (ui: { find: (query: { type: string }) => Promise<{ props?: { source?: string } } | undefined> }) =>
  String((await ui.find({ type: 'Code' }))?.props?.source ?? '')

test('a successful write joins 改动 and its diff is drawn', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'w1', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })

  const texts = await textsOf(ui)

  expect(texts).toContain('本次会话 1 个文件')
  expect(texts).toContain('a.ts')
  expect(texts).toContain('1 个文件 · 点行展开 · ↑↓ 滚动')

  // A row expands into the file's whole diff.
  await ui.press({ key: 'review-row:/ws/app/a.ts' })

  expect(await codeOf(ui)).toContain('+new')
  expect(await textsOf(ui)).toContain('文件 1/1 · j/k 切换')

  await ui.unmount()
})

test('a subagent write counts and is marked 子', async ($, on) => {
  world(on, {
    numstat: '1\t0\tb.ts\n',
    diffs: { 'b.ts': DIFF_B },
    files: { '/ws/app/b.ts': 'B\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Write', tool_use_id: 'w2', file_path: '/ws/app/b.ts', agentId: 'a1' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })

  expect(await textsOf(ui)).toContain('子')

  await ui.unmount()
})

test('a refused write leaves the page empty', async ($, on) => {
  world(on, { toolCall: () => ({ deny: 'not allowed' }) })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'w3', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })

  expect(await textsOf(ui)).toContain('本会话还没有改动文件。')

  await ui.unmount()
})

test('a turn ends on 改动, selects this round’s file, and keeps it next round', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })
  on('turn.start', () => ({ turnId: 't1' }))
  on('turn.complete', () => ({ text: '' }))

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.turn.start({ turnId: 't1', text: '改一下' } as never)
  await $.tool.call({ tool: 'Edit', tool_use_id: 'w4', file_path: '/ws/app/a.ts' } as never)
  await $.turn.complete({ turnId: 't1', reason: 'answer', durationMs: 1, answer: 'ok', isAborted: false } as never)

  const ui = await mountOf($)

  // No tab press: the turn itself landed on the list, not on a diff.
  expect(await textsOf(ui)).toContain('a.ts')
  expect(await codeOf(ui)).toBe('')

  await ui.press({ key: 'review-row:/ws/app/a.ts' })
  expect(await codeOf(ui)).toContain('+new')

  await $.turn.start({ turnId: 't2', text: '再看看' } as never)
  await $.turn.complete({ turnId: 't2', reason: 'answer', durationMs: 1, answer: 'ok', isAborted: false } as never)

  // The next round lands back on the list, keeping its selection.
  expect(await textsOf(ui)).toContain('a.ts')
  expect(await codeOf(ui)).toBe('')

  await ui.unmount()
})

test('a hidden pane only stores 改动; the next open lands there', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
    shown: false,
  })
  on('turn.complete', () => ({ text: '' }))

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'w5', file_path: '/ws/app/a.ts' } as never)
  await $.turn.complete({ turnId: 't1', reason: 'answer', durationMs: 1, answer: 'ok', isAborted: false } as never)

  const ui = await mountOf($)

  expect(await textsOf(ui)).toContain('a.ts')

  await ui.unmount()
})

test('j and k switch files, and a click selects one', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n1\t0\tb.ts\n',
    diffs: { 'a.ts': DIFF_A, 'b.ts': DIFF_B },
    files: { '/ws/app/a.ts': 'new\nmore\n', '/ws/app/b.ts': 'B\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wa', file_path: '/ws/app/a.ts' } as never)
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wb', file_path: '/ws/app/b.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/ws/app/a.ts' })

  // Both writes share the mock clock's one instant; ties fall back to the path,
  // so a.ts is first and b.ts is one `j` away.
  expect(await codeOf(ui)).toContain('+new')
  expect((await ui.find({ type: 'Button', key: 'review-next' }))?.props?.hotkey).toBe('j')
  expect((await ui.find({ type: 'Button', key: 'review-prev' }))?.props?.hotkey).toBe('k')

  await ui.press({ key: 'review-next' })
  expect(await codeOf(ui)).toContain('+B')

  await ui.press({ key: 'review-prev' })
  expect(await codeOf(ui)).toContain('+new')

  // The floating window switches without a trip back to the list.
  await ui.press({ key: 'review-float:/ws/app/b.ts' })
  expect(await codeOf(ui)).toContain('+B')

  await ui.unmount()
})

test('变更 / 整个文件 switch the reading without leaving the page', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'w6', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/ws/app/a.ts' })
  expect(await codeOf(ui)).toContain('+new')

  await ui.press({ key: 'review-full' })
  expect(await codeOf(ui)).toBe('new\nmore\n')

  await ui.press({ key: 'review-diff' })
  expect(await codeOf(ui)).toContain('+new')

  await ui.unmount()
})

test('outside, binary and unread files say what they are and keep 打开', async ($, on) => {
  world(on, {
    numstat: '-\t-\tb.bin\n1\t0\tc.ts\n',
    files: { '/ws/app/b.bin': 'a\u0000b' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wo', file_path: '/home/notes.md' } as never)
  await $.tool.call({ tool: 'Write', tool_use_id: 'wb', file_path: '/ws/app/b.bin' } as never)
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wc', file_path: '/ws/app/c.ts' } as never)

  const ui = await mountOf($, 80)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/home/notes.md' })

  expect(await textsOf(ui)).toContain('不在仓库内，无法比较')
  expect(await ui.find({ type: 'Button', key: 'review-open' })).toBeDefined()

  // The floating window switches without a trip back to the list.
  await ui.press({ key: 'review-float:/ws/app/b.bin' })
  expect(await textsOf(ui)).toContain('二进制文件')

  await ui.press({ key: 'review-float:/ws/app/c.ts' })
  expect(await textsOf(ui)).toContain('读不到这个文件')

  await ui.unmount()
})

test('a file put back to HEAD leaves the list on the next refresh', async ($, on) => {
  let numstat = '2\t1\ta.ts\n'

  world(on, {
    numstatOf: () => numstat,
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wr', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })
  expect(await textsOf(ui)).toContain('a.ts')

  // The file now matches HEAD: the next read has no numstat for it.
  numstat = ''
  await ui.press({ key: 'tab-conversation' })
  await ui.press({ key: 'tab-review' })

  expect(await textsOf(ui)).not.toContain('a.ts')

  await ui.unmount()
})

test('collapsing returns to the whole list', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n1\t0\tb.ts\n',
    diffs: { 'a.ts': DIFF_A, 'b.ts': DIFF_B },
    files: { '/ws/app/a.ts': 'new\nmore\n', '/ws/app/b.ts': 'B\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wa', file_path: '/ws/app/a.ts' } as never)
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wb', file_path: '/ws/app/b.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/ws/app/a.ts' })
  expect(await codeOf(ui)).toContain('+new')

  await ui.press({ key: 'review-collapse' })

  expect(await codeOf(ui)).toBe('')
  expect(await ui.find({ type: 'Button', key: 'review-row:/ws/app/b.ts' })).toBeDefined()

  await ui.unmount()
})

test('a long diff is drawn whole, not clipped', async ($, on) => {
  const long = Array.from({ length: 40 }, (_, at) => `+line-${at}`).join('\n')
  const diff = `diff --git a/a.ts b/a.ts\n@@ -1 +1,40 @@\n${long}`

  world(on, { numstat: '40\t0\ta.ts\n', diffs: { 'a.ts': diff }, files: { '/ws/app/a.ts': long } })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wl', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($, 80, 20)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/ws/app/a.ts' })

  const texts = await textsOf(ui)
  const source = await codeOf(ui)

  expect(source.split('\n')).toHaveLength(42)
  expect(source).toContain('+line-39')
  // The hint reads the viewport's bottom line; a 5-row header means 15 lines
  // are visible at the top. The bottom case (M/M) is covered by `hintOf`'s
  // pure test, which exercises the same `lineWindowOf` clamp.
  expect(texts).toContain('第 15/42 行 · ↑↓ 滚动')
  expect(texts).not.toMatch(/还有 \d+ 行/)

  await ui.unmount()
})

test('a short page keeps the content and names the file in the footer', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n1\t0\tb.ts\n',
    diffs: { 'a.ts': DIFF_A, 'b.ts': DIFF_B },
    files: { '/ws/app/a.ts': 'new\nmore\n', '/ws/app/b.ts': 'B\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'ws1', file_path: '/ws/app/a.ts' } as never)
  await $.tool.call({ tool: 'Edit', tool_use_id: 'ws2', file_path: '/ws/app/b.ts' } as never)

  const ui = await mountOf($, 24, 12)

  await ui.press({ key: 'tab-review' })

  const texts = await textsOf(ui)

  expect(texts).toContain('2 个文件')

  await ui.press({ key: 'review-row:/ws/app/a.ts' })
  expect(await textsOf(ui)).toContain('文件 1/2')

  await ui.unmount()
})

test('打开 opens the selected file in the pane when the editor is 终端内', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wopen', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($, 80)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/ws/app/a.ts' })
  await ui.press({ key: 'review-open' })

  // The pane's own file page holds the whole file, not the diff.
  expect(await codeOf(ui)).toBe('new\nmore\n')
  expect(await textsOf(ui)).toContain('/ws/app/a.ts')

  await ui.unmount()
})

test('copy path puts the absolute path on the clipboard', async ($, on) => {  const copied: string[] = []

  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })
  on('ui.copy', (_, e) => {
    copied.push(String(e.text))

    return { value: { isCopied: true } }
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wcp', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($, 80)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/ws/app/a.ts' })
  await ui.press({ key: 'review-copy' })

  expect(copied[0]).toBe('/ws/app/a.ts')
  expect(await textsOf(ui)).toContain('已复制')

  await ui.unmount()
})

test('a subagent turn does not pull the pane to 改动', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })
  on('turn.complete', () => ({ text: '' }))

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wag', file_path: '/ws/app/a.ts' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-conversation' })
  await $.turn.complete({ turnId: 't-1', agentId: 'a1', reason: 'answer', durationMs: 1, answer: 'ok', isAborted: false } as never)

  expect(await textsOf(ui)).not.toContain('本次会话 1 个文件')

  await ui.unmount()
})

test('打开 opens a workspace-outside file in the pane', async ($, on) => {
  world(on, { files: { '/home/notes.md': '# notes\n' } })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wout', file_path: '/home/notes.md' } as never)

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })
  await ui.press({ key: 'review-row:/home/notes.md' })
  await ui.press({ key: 'review-open' })

  expect(await codeOf(ui)).toBe('# notes\n')

  await ui.unmount()
})

test('an English session says the review words in English', async ($, on) => {
  world(on, { lang: 'en_US.UTF-8' })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })

  const ui = await mountOf($)

  await ui.press({ key: 'tab-review' })

  const texts = await textsOf(ui)

  expect(texts).toContain('No files changed in this session yet.')
  expect(texts).not.toContain('本会话还没有改动文件。')
  expect(texts).toContain('1–5 tabs')

  await ui.unmount()
})

test('24 through 80 columns keep the path and its two actions', async ($, on) => {
  world(on, {
    numstat: '2\t1\ta.ts\n',
    diffs: { 'a.ts': DIFF_A },
    files: { '/ws/app/a.ts': 'new\nmore\n' },
  })

  await $.session.start({ cwd: '/ws/app', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Edit', tool_use_id: 'wn', file_path: '/ws/app/a.ts' } as never)

  for (const columns of [24, 40, 64, 80]) {
    const ui = await mountOf($, columns)

    await ui.press({ key: 'tab-review' })
    await ui.press({ key: 'review-row:/ws/app/a.ts' })

    const texts = await textsOf(ui)

    expect(texts).toContain('a.ts')
    expect(texts).toContain('打开')
    expect(texts).toContain('复制')

    await ui.unmount()
  }
})

test('a stored review tab survives the view migration', () => {
  const stored = { tab: 'review', index: 0, isDetail: false, fullSection: null, path: [], filter: { repo: 'all', since: 'all', status: 'all' } } as unknown as PaneState

  expect(migrateView(stored).tab).toBe('review')
})
