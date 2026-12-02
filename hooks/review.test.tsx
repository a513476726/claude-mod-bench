import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import type { FileEdit } from '../types'
import { absolutePathOf, editPathOf, isWriteTool, latestSince, mergeEdit, reviewRowsOf, sourceTagOf, windowOf } from './review'
import { openPath, readCountsOf, readOneDiffOf } from './files'

/** The reads and runs the review page makes, as the engine would answer them. */
function fakeEngine(opts: {
  run: (argv: string[]) => { exitCode: number; stdout: string; stderr: string }
  read: (path: string) => string | null
  status?: (text: string) => void
}): EngineInterface {
  return {
    process: {
      run: async (argv: string[]) => opts.run(argv),
    },
    fs: {
      read: async (path: string) => {
        const text = opts.read(path)

        if (text === null) {
          throw new Error('ENOENT')
        }

        return text
      },
    },
    ui: {
      status: (text: string) => opts.status?.(text),
    },
  } as unknown as EngineInterface
}

const editOf = (path: string, at: number, source: 'main' | 'sub' = 'main'): FileEdit => ({
  path,
  at,
  count: 1,
  hasMain: source === 'main',
  hasSub: source === 'sub',
})

test('only the four file-writing tools are kept', () => {
  for (const tool of ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']) {
    expect(isWriteTool(tool)).toBe(true)
  }

  for (const tool of ['Read', 'Bash', 'Grep', 'mcp__server__write']) {
    expect(isWriteTool(tool)).toBe(false)
  }
})

test('a write tool names a file through file_path or notebook_path', () => {
  expect(editPathOf({ tool: 'Edit', file_path: '/repo/a.ts' })).toBe('/repo/a.ts')
  expect(editPathOf({ tool: 'NotebookEdit', notebook_path: '/repo/n.ipynb' })).toBe('/repo/n.ipynb')
  expect(editPathOf({ tool: 'Write', file_path: '' })).toBeUndefined()
  expect(editPathOf({ tool: 'Bash', command: 'touch a' })).toBeUndefined()
})

test('a tool path is resolved against the session folder before it is matched', () => {
  expect(absolutePathOf('a/b.ts', '/repo')).toBe('/repo/a/b.ts')
  expect(absolutePathOf('../x.ts', '/repo/sub')).toBe('/repo/x.ts')
  expect(absolutePathOf('/abs/x.ts', '/repo')).toBe('/abs/x.ts')
  expect(absolutePathOf('./a.ts', '/repo')).toBe('/repo/a.ts')
})

test('writes to one path merge into one row, latest time and both sources', () => {  let list = mergeEdit([], { path: '/repo/a.ts', at: 100, source: 'main' })

  list = mergeEdit(list, { path: '/repo/a.ts', at: 200, source: 'sub' })
  list = mergeEdit(list, { path: '/repo/b.ts', at: 150, source: 'main' })

  expect(list).toHaveLength(2)

  const a = list.find(one => one.path === '/repo/a.ts')
  const b = list.find(one => one.path === '/repo/b.ts')

  expect(a).toMatchObject({ at: 200, count: 2, hasMain: true, hasSub: true })
  expect(sourceTagOf(a as FileEdit)).toBe('both')
  expect(b).toMatchObject({ at: 150, count: 1, hasMain: true, hasSub: false })
  expect(sourceTagOf(b as FileEdit)).toBe('main')
})

test('the edit list stops at 200 paths, dropping the oldest', () => {
  let list: FileEdit[] = []

  for (let at = 0; at < 205; at += 1) {
    list = mergeEdit(list, { path: `/repo/f-${at}.ts`, at, source: 'main' })
  }

  expect(list).toHaveLength(200)
  expect(list.some(one => one.path === '/repo/f-0.ts')).toBe(false)
  expect(list.some(one => one.path === '/repo/f-204.ts')).toBe(true)
})

test('the latest write at or after a turn start is the one to select', () => {
  const list = [editOf('/repo/a.ts', 100), editOf('/repo/b.ts', 300), editOf('/repo/c.ts', 200)]

  expect(latestSince(list, 150)?.path).toBe('/repo/b.ts')
  expect(latestSince(list, 250)?.path).toBe('/repo/b.ts')
  expect(latestSince(list, 350)).toBeUndefined()
})

test('review rows drop files with no diff, and keep new, binary, unread and outside ones', () => {
  const rows = reviewRowsOf([
    { path: '/repo/a.ts', repo: 'bench', rel: 'a.ts', added: 0, removed: 0, isNew: false, isBinary: false, isUnread: false, isOutside: false, at: 1, hasMain: true, hasSub: false },
    { path: '/repo/b.ts', repo: 'bench', rel: 'b.ts', added: 2, removed: 1, isNew: false, isBinary: false, isUnread: false, isOutside: false, at: 2, hasMain: false, hasSub: true },
    { path: '/repo/c.bin', repo: 'bench', rel: 'c.bin', added: 0, removed: 0, isNew: false, isBinary: true, isUnread: false, isOutside: false, at: 0, hasMain: true, hasSub: false },
    { path: '/repo/d.ts', repo: 'bench', rel: 'd.ts', added: 3, removed: 0, isNew: true, isBinary: false, isUnread: false, isOutside: false, at: 4, hasMain: true, hasSub: false },
    { path: '/repo/e.ts', repo: 'bench', rel: 'e.ts', added: 0, removed: 0, isNew: false, isBinary: false, isUnread: true, isOutside: false, at: 5, hasMain: true, hasSub: false },
    { path: '/home/notes.md', repo: '', rel: '/home/notes.md', added: 0, removed: 0, isNew: false, isBinary: false, isUnread: false, isOutside: true, at: 3, hasMain: false, hasSub: true },
  ])

  expect(rows.map(one => one.rel)).toEqual(['e.ts', 'd.ts', '/home/notes.md', 'b.ts', 'c.bin'])
  expect(rows.find(one => one.rel === 'b.ts')?.source).toBe('sub')
  expect(rows.find(one => one.rel === '/home/notes.md')?.isOutside).toBe(true)
  expect(rows.find(one => one.rel === '/home/notes.md')?.source).toBe('sub')
})

test('a five-row window follows the selection and never loses a file', () => {
  expect(windowOf(0, 10, 5)).toEqual({ start: 0, shown: 5, above: 0, below: 5 })
  expect(windowOf(5, 10, 5)).toEqual({ start: 3, shown: 5, above: 3, below: 2 })
  expect(windowOf(9, 10, 5)).toEqual({ start: 5, shown: 5, above: 5, below: 0 })
  expect(windowOf(1, 3, 5)).toEqual({ start: 0, shown: 3, above: 0, below: 0 })
})

test('counts come from numstat, with untracked files counted by reading them', async () => {
  const $ = fakeEngine({
    run: argv => {
      if (argv.includes('--numstat')) {
        return argv.includes('HEAD')
          ? { exitCode: 0, stdout: '12\t3\ta.ts\n-\t-\tb.bin\n', stderr: '' }
          : { exitCode: 0, stdout: '', stderr: '' }
      }

      if (argv.includes('ls-files')) {
        return { exitCode: 0, stdout: 'new.ts\u0000', stderr: '' }
      }

      return { exitCode: 1, stdout: '', stderr: '' }
    },
    read: path => (path === '/repo/new.ts' ? 'one\ntwo\n' : null),
  })

  const counts = await readCountsOf($, '/repo', ['a.ts', 'b.bin', 'new.ts'])

  expect(counts.get('a.ts')).toMatchObject({ added: 12, removed: 3, isNew: false, isBinary: false })
  expect(counts.get('b.bin')).toMatchObject({ added: 0, removed: 0, isBinary: true })
  expect(counts.get('new.ts')).toMatchObject({ added: 2, removed: 0, isNew: true, isBinary: false })
})

test('one file reads its diff and its whole text together', async () => {
  const $ = fakeEngine({
    run: argv => {
      if (argv.includes('--numstat')) {
        return { exitCode: 0, stdout: '2\t1\ta.ts\n', stderr: '' }
      }

      if (argv.includes('--error-unmatch')) {
        return { exitCode: 0, stdout: '', stderr: '' }
      }

      if (argv.includes('diff')) {
        return { exitCode: 0, stdout: 'diff --git a/a.ts b/a.ts\n@@ -1 +1,2 @@\n-old\n+new\n+more\n', stderr: '' }
      }

      return { exitCode: 0, stdout: '', stderr: '' }
    },
    read: () => 'new\nmore\n',
  })

  const read = await readOneDiffOf($, '/repo', 'a.ts')

  expect(read.diff).toContain('+new')
  expect(read.full).toBe('new\nmore\n')
  expect(read).toMatchObject({ added: 2, removed: 1, isNew: false, isBinary: false, isUnread: false })
})

test('opening a path in the terminal reads it; an editor gets the command', async () => {
  const argvSeen: string[] = []
  const $ = fakeEngine({
    run: argv => {
      argvSeen.push(argv.join(' '))

      return { exitCode: 0, stdout: '', stderr: '' }
    },
    read: () => 'hello\n',
  })

  let shown = null as { path: string; text: string } | null

  await openPath($, '/repo/a.ts', '终端内', async value => {
    shown = value
  })

  expect(shown?.path).toBe('/repo/a.ts')
  expect(shown?.text).toBe('hello\n')
  expect(argvSeen).toEqual([])

  await openPath($, '/repo/a.ts', 'vscode', async () => undefined)

  expect(argvSeen[0]).toBe('code /repo/a.ts')
})
