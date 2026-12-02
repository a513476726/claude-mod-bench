import { expect, mock, test } from 'claude-code/testing'

import { capMark, capText, cellsOf, lineWindowOf, wrapKeep, wrapName } from './format'
import { hintOf, listWindow } from './panes'
import { SP, STATUS_TAG, agentStatusWordOf, badgeModeOf, footerOf, framePropsOf, inkColor, lineOf, pageTitleOf, rowOf, ruleOf, statusBadgeFor, statusToneOf, statusWordOf, tabLabelOf, tagOf, tagWidth, themeRowOf, themeRuleOf, toneColor, widthsOf } from './ui'
import { resolveTheme } from './theme'

test('a rule and a flat row are exactly the page width', () => {
  for (const columns of [24, 40, 64, 80, 100, 137]) {
    expect(cellsOf(ruleOf(columns))).toBe(columns)
    expect(cellsOf(rowOf('', columns))).toBe(columns)
    expect(cellsOf(rowOf('  ▸ 进行  38/40  00d  bench  一个很长的名称', columns))).toBe(columns)
    expect(cellsOf(rowOf('一列数据数据 data', columns))).toBe(columns)
  }
})

test('the status table has one word and one colour per state', () => {
  expect(STATUS_TAG.doing).toMatchObject({ full: '进行中', short: '进行', mini: '进', tone: 'claude' })
  expect(STATUS_TAG.ready).toMatchObject({ full: '待归档', short: '待办', mini: '待', tone: 'warning' })
  expect(STATUS_TAG.broken).toMatchObject({ full: '归档异常', short: '异常', mini: '异', tone: 'error' })
  expect(STATUS_TAG.archived).toMatchObject({ full: '已归档', short: '完成', mini: '完', tone: 'success' })
  expect(STATUS_TAG.bare).toMatchObject({ full: '无任务清单', short: '无单', mini: '无', tone: 'subtle' })
})

test('the status column is six cells at normal widths and two at narrow ones', () => {
  expect(tagWidth(80)).toBe(6)
  expect(tagWidth(40)).toBe(6)
  expect(tagWidth(39)).toBe(2)
  expect(tagWidth(24)).toBe(2)
  expect(tagOf('doing', 80)).toBe('进行')
  expect(tagOf('doing', 40)).toBe('进行')
  expect(tagOf('doing', 39)).toBe('进')
  expect(tagOf('archived', 80)).toBe('完成')
  expect(tagOf('archived', 24)).toBe('完')
})

test('the footer keeps the right hint on the right edge', () => {
  for (const columns of [24, 40, 80]) {
    const line = footerOf('14/14 项 · 点行看详情', '1–5 页签 · 点状态筛选', columns)

    expect(cellsOf(line)).toBe(columns)
    if (columns >= 48) {
      expect(line).toContain('点状态筛选')
    }
  }

  expect(footerOf('4/4 项', '', 80)).toBe('4/4 项')
  // A left side too long for the page loses the right hint and is cut to the width.
  const long = footerOf('一'.repeat(80), '1–5', 80)
  expect(cellsOf(long)).toBe(80)
  expect(long).toContain('…')
})

test('a page title keeps every character and leaves the back room on its first row', () => {
  for (const title of [
    'detail-page-scroll-and-full-text',
    '一个很长很长的标题需要按宽度换行展示，不能截断',
    'fix-signmanager-full-down-payment-20260920-and-then-some-more',
  ]) {
    for (const columns of [24, 40, 80]) {
      const lines = pageTitleOf(title, columns)
      const room = columns - SP.inline - 10

      expect(lines.join('')).toBe(title)
      expect(cellsOf(lines[0] ?? '')).toBeLessThanOrEqual(room)
      for (const line of lines) {
        expect(cellsOf(line)).toBeLessThanOrEqual(room)
      }
    }
  }
})

test('wrapName breaks at hyphens before it breaks a word', () => {
  const name = 'detail-page-scroll-and-full-text'
  const lines = wrapName(name, 20)

  expect(lines.join('')).toBe(name)
  for (const line of lines) {
    expect(cellsOf(line)).toBeLessThanOrEqual(20)
  }
  expect(lines[0]).toEndWith('-')
  // A name with no hyphen still wraps, by display width.
  const plain = wrapName('一个没有连字符的很长标题', 10)

  expect(plain.length).toBeGreaterThan(1)
  expect(plain.join('')).toBe('一个没有连字符的很长标题')
})

test('a list shares one set of columns and one fill column at the end', () => {
  const cols = [
    { key: 'cur', width: 2 },
    { key: 'tag', width: 5 },
    { key: 'done', width: 6 },
    { key: 'age', width: 5 },
    { key: 'repo', width: 14 },
    { key: 'name' },
  ]
  const inner = 80 - SP.inline
  const widths = widthsOf(cols, inner)

  expect(widths[5]).toBe(inner - 2 - 5 - 6 - 5 - 14 - SP.group * 5)
  expect(widths.reduce((sum, one) => sum + one, 0) + SP.group * (cols.length - 1)).toBe(inner)

  const head = lineOf(cols, ['', '状态', '任务', '时间', '仓库', '名称'], inner)
  const row = lineOf(cols, ['▸', '进行', '38/40', '00d', 'sales-platform', 'detail-page-scroll-and-full-text'], inner)
  const at = (text: string, word: string) => cellsOf(text.slice(0, text.indexOf(word)))

  expect(at(head, '任务')).toBe(at(row, '38/40'))
  expect(at(head, '时间')).toBe(at(row, '00d'))
  expect(at(head, '仓库')).toBe(at(row, 'sales-platform'))
  expect(at(head, '名称')).toBe(at(row, 'detail-page'))
  expect(cellsOf(head)).toBe(inner)
  expect(cellsOf(row)).toBe(inner)
})

test('a column that does not fit is cut, not pushed into the next', () => {
  const cols = [
    { key: 'cur', width: 2 },
    { key: 'tag', width: 5 },
    { key: 'done', width: 6 },
    { key: 'repo', width: 14 },
    { key: 'name' },
  ]
  const inner = 64 - SP.inline
  const row = lineOf(cols, ['▸', '异常', '2/7', 'a-very-long-repository-name-that-will-not-fit', 'fix-openspec-scan'], inner)

  expect(cellsOf(row)).toBe(inner)
  expect(row).toContain('fix-openspec-scan')
  expect(row).toContain('a-very-long-r…')
})

test('a framed page draws its frame and rules to the inner width', async ($, on) => {
  mock.clock(on, { now: 1_700_000_000_000 })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'panel' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/nowhere' }))
  on('fs.stat', () => ({ value: { kind: 'other', size: 0, isLink: false, mtimeMs: 0 } }))
  on('fs.list', () => ({ value: [] }))
  on('fs.read', () => ({ value: '' }))

  await $.session.start({ cwd: '/nowhere', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({
    plugin: 'bench',
    component: 'Pane',
    requestId: 'bench',
    props: { title: '开发者工作台', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 24 }, view: {} },
    surface: 'terminal',
  } as never)

  for (const tab of ['tab-conversation', 'tab-spec', 'tab-agent', 'tab-more']) {
    await ui.press({ key: tab })

    const rows = (await ui.findAll({ type: 'Text' })).map(one => String((one as { text?: string }).text ?? '')).filter(one => one !== ' ')
    const boxes = (await ui.findAll({ type: 'Box' })) as { props?: { borderStyle?: string; paddingX?: number } }[]
    // V05 is framed at 80 columns: the root Box asks the engine for the frame.
    expect(boxes.some(one => one.props?.borderStyle === 'single' && one.props?.paddingX === 1)).toBe(true)

    const rules = rows.filter(one => one.startsWith('─'))
    expect(rules.length).toBeGreaterThan(0)

    for (const rule of rules) {
      expect(cellsOf(rule)).toBe(76)
    }
  }

  await ui.unmount()
})

test('width counts emoji and CJK as two cells, and selectors as none', () => {
  for (const one of ['📋', '🔀', '🕒', '🏷️', '⏱️', '中']) {
    expect(cellsOf(one)).toBe(2)
  }

  for (const one of ['a', '…', '├']) {
    expect(cellsOf(one)).toBe(1)
  }
})

test('a stored value stops at its cap and says why', () => {
  const mark = capMark(50)
  const cut = capText('x'.repeat(100), 50, mark)

  expect(cut).toHaveLength(50)
  expect(cut).toContain(mark)
  expect(capText('short', 50, mark)).toBe('short')
  expect(capMark(20_000)).toBe('…（已达存储上限 20,000 字）')
  expect(capMark(2_000)).toBe('…（已达存储上限 2,000 字）')
})

test('a list window leaves a row for the notice, and never slices negative', () => {
  expect(listWindow(20, 8, 1)).toEqual({ shown: 2, hidden: 18 })
  expect(listWindow(2, 8, 1)).toEqual({ shown: 2, hidden: 0 })
  expect(listWindow(20, 8, 5)).toEqual({ shown: 20, hidden: 0 })
  expect(listWindow(1_000, 8, 5)).toEqual({ shown: 200, hidden: 800 })
})

test('the position hint compacts to the width and reaches M/M at the bottom', () => {
  // `last` is the viewport's bottom line: at the top it is how far the screen
  // reaches, and at the end it is the total, so scrolling to the bottom says M/M.
  expect(hintOf(9, 10, 100, 80)).toBe('第 19/100 行 · ↑↓ 滚动')
  expect(hintOf(9, 10, 100, 30)).toBe('19/100 · ↑↓ 滚动')
  expect(hintOf(9, 10, 100, 24)).toBe('19/100')
  expect(hintOf(9, 10, 0, 80)).toBe('↑↓ 滚动 · 第 10 行')
  expect(hintOf(90, 10, 100, 80)).toBe('第 100/100 行 · ↑↓ 滚动')
  expect(hintOf(99, 10, 100, 80)).toBe('第 100/100 行 · ↑↓ 滚动')
})

test('a line window clamps at both ends and counts a header above the block', () => {
  expect(lineWindowOf(0, 10, 100)).toEqual({ first: 1, last: 10, total: 100, isEnd: false })
  expect(lineWindowOf(90, 10, 100)).toEqual({ first: 91, last: 100, total: 100, isEnd: true })
  expect(lineWindowOf(-5, 20, 42)).toEqual({ first: 1, last: 15, total: 42, isEnd: false })
  expect(lineWindowOf(100, 10, 42)).toEqual({ first: 42, last: 42, total: 42, isEnd: true })
})

test('wrapKeep keeps every character and the leading whitespace', () => {
  const long = 'x'.repeat(200)
  const lines = wrapKeep(long, 80, 0)

  expect(lines.length).toBeGreaterThan(1)
  expect(lines.join('')).toBe(long)

  for (const line of lines) {
    expect(cellsOf(line)).toBeLessThanOrEqual(80)
  }

  const code = '    const value = 1'
  const kept = wrapKeep(code, 12, 0)

  expect(kept[0]).toStartWith('    ')
  expect(kept.join('')).toBe(code)

  const indented = `    ${'x'.repeat(100)}`
  const indentedRows = wrapKeep(indented, 20, 0)

  expect(indentedRows[0]).toStartWith('    x')
  expect(indentedRows.join('')).toBe(indented)

  const title = '一个很长很长的标题需要按宽度换行展示'
  const titleLines = wrapKeep(title, 10, 2)

  expect(titleLines.length).toBeGreaterThan(1)

  for (const line of titleLines.slice(1)) {
    expect(line).toStartWith('  ')
  }
})

test('the status word is four cells in both languages', () => {
  const groups = ['doing', 'ready', 'broken', 'archived', 'bare'] as const

  for (const group of groups) {
    expect(cellsOf(statusWordOf(group, 'zh'))).toBe(4)
    expect(cellsOf(statusWordOf(group, 'en'))).toBe(4)
  }

  expect(statusWordOf('doing', 'zh')).toBe('进行')
  expect(statusWordOf('doing', 'en')).toBe('RUN ')
  expect(statusToneOf('doing')).toBe('running')
  expect(statusToneOf('ready')).toBe('ready')
  expect(statusToneOf('broken')).toBe('anomaly')
  expect(statusToneOf('archived')).toBe('done')
  expect(statusToneOf('bare')).toBe('muted')

  const statuses = ['pending', 'running', 'waiting', 'idle', 'completed', 'failed', 'killed'] as const

  for (const status of statuses) {
    expect(cellsOf(agentStatusWordOf(status, 'zh', '运行'))).toBe(4)
    expect(cellsOf(agentStatusWordOf(status, 'en', '运行'))).toBe(4)
  }

  expect(agentStatusWordOf('failed', 'en', '失败')).toBe('FAIL')
})

test('the theme primitives map tones, rules, tabs and frames', () => {
  const v05 = resolveTheme('lazygit-focus', 'dark', 80)
  const v09 = resolveTheme('gruvbox-warm', 'dark', 80)
  const v08 = resolveTheme('charm-crush', 'dark', 80)

  expect(toneColor(v05, 'claude')).toBe(v05.colors.accentPrimary)
  expect(toneColor(v05, 'warning')).toBe(v05.colors.status.running.fg)
  expect(toneColor(v05, 'error')).toBe(v05.colors.status.anomaly.fg)
  expect(toneColor(v05, 'success')).toBe(v05.colors.status.ready.fg)
  expect(toneColor(v05, 'subtle')).toBe(v05.colors.fgMuted)
  expect(toneColor(v05, undefined)).toBe(v05.colors.fgPrimary)
  expect(inkColor(v05, 'frame')).toBe(v05.colors.borderSubtle)
  expect(inkColor(v05, 'accent')).toBe(v05.colors.accentPrimary)

  for (const theme of [v05, v09, v08]) {
    expect(cellsOf(themeRuleOf(theme, 40))).toBe(40)
    expect(cellsOf(themeRowOf(theme, '一'.repeat(50), 24))).toBe(24)
  }

  expect(tabLabelOf(v05, '会话', '1')).toBe('[1]会话')
  expect(tabLabelOf(v09, '会话', '1')).toBe('[会话]')
  expect(tabLabelOf(v08, '会话', '1')).toBe('会话')

  expect(framePropsOf(v05)).toMatchObject({ borderStyle: 'single', paddingX: 1 })
  expect(framePropsOf(v08)).toMatchObject({ borderStyle: 'round', paddingX: 1 })
  expect(framePropsOf(v09)).toEqual({})
  expect(framePropsOf(resolveTheme('lazygit-focus', 'dark', 40))).toEqual({})

  const wide = statusBadgeFor(v05, 'doing', 'zh')
  const block = statusBadgeFor(v08, 'doing', 'zh')
  const narrow = statusBadgeFor(v05, 'doing', 'en', 'narrow')

  expect(cellsOf(wide.text)).toBe(6)
  expect(wide.bg).toBeUndefined()
  expect(cellsOf(block.text)).toBe(6)
  expect(block.bg).toBe(v08.colors.status.running.bg)
  expect(cellsOf(narrow.text)).toBe(2)
  expect(narrow.fg).toBe(v05.colors.status.running.fg)

  const ready = statusBadgeFor(v05, 'ready', 'zh')
  expect(ready.fg).toBe(v05.colors.status.ready.fg)
  expect(ready.fg).not.toBe(v05.colors.status.running.fg)

  const mini = statusBadgeFor(v05, 'doing', 'zh', badgeModeOf(40))

  expect(cellsOf(mini.text)).toBe(6)
  expect(mini.text).toContain('进')
  expect(mini.text).not.toContain('进行')
})

test('a framed theme collapses its frame below 56 columns', async ($, on) => {
  mock.clock(on, { now: 1_700_000_000_000 })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'panel' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/nowhere' }))
  on('fs.stat', () => ({ value: { kind: 'other', size: 0, isLink: false, mtimeMs: 0 } }))
  on('fs.list', () => ({ value: [] }))
  on('fs.read', () => ({ value: '' }))

  await $.session.start({ cwd: '/nowhere', surface: 'terminal', isInteractive: true })

  for (const [columns, framed, ruleWidth] of [[56, true, 52], [55, false, 55], [40, false, 40], [24, false, 24]] as const) {
    const ui = await $.ui.mount({
      plugin: 'bench',
      component: 'Pane',
      requestId: 'bench',
      props: { title: '开发者工作台', isFocused: false, bodyColumns: columns, placement: 'dock', scroll: { offset: 0, bodyRows: 24 }, view: {} },
      surface: 'terminal',
    } as never)

    const boxes = (await ui.findAll({ type: 'Box' })) as { props?: { borderStyle?: string } }[]
    expect(boxes.some(one => one.props?.borderStyle === 'single')).toBe(framed)

    const rows = (await ui.findAll({ type: 'Text' })).map(one => String((one as { text?: string }).text ?? ''))
    const rules = rows.filter(one => one.startsWith('─'))

    expect(rules.length).toBeGreaterThan(0)

    for (const rule of rules) {
      expect(cellsOf(rule)).toBe(ruleWidth)
    }

    await ui.unmount()
  }
})
