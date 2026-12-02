/**
 * The 改动 page's own arithmetic: which writes belong to this session, how two
 * writes to one file become one row, which rows still differ from HEAD, and how
 * a five-row window follows the selection. Nothing here reads `$`, git or the
 * clock: the register hands these functions facts and draws the answer.
 */

import type { FileEdit, ReviewFile } from '../types'

/** How many paths one session keeps; beyond this the oldest write falls off. */
export const MAX_EDITS = 200

/** The tools whose successful call writes a file. */
const WRITE_TOOLS: readonly string[] = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']

export function isWriteTool(tool: string): boolean {
  return WRITE_TOOLS.includes(tool)
}

/** The absolute path a write tool's arguments name, through `file_path` or a notebook's own key. */
export function editPathOf(e: Record<string, unknown>): string | undefined {
  const direct = e.file_path

  if (typeof direct === 'string' && direct !== '') {
    return direct
  }

  const notebook = e.notebook_path

  return typeof notebook === 'string' && notebook !== '' ? notebook : undefined
}

/** The absolute path a write tool named: tools may pass a path relative to the session. */
export function absolutePathOf(path: string, cwd: string): string {
  const full = path.startsWith('/') ? path : `${cwd}/${path}`
  const parts: string[] = []

  for (const part of full.split('/')) {
    if (part === '' || part === '.') {
      continue
    }

    if (part === '..') {
      parts.pop()
      continue
    }

    parts.push(part)
  }

  return `/${parts.join('/')}`
}

/** One write merged into the session's list: the same path keeps one row, latest time and both sources. */
export function mergeEdit(list: FileEdit[], edit: { path: string; at: number; source: 'main' | 'sub' }): FileEdit[] {
  const next = list.some(one => one.path === edit.path)
    ? list.map(one =>
        one.path === edit.path
          ? {
              ...one,
              at: Math.max(one.at, edit.at),
              count: one.count + 1,
              hasMain: one.hasMain || edit.source === 'main',
              hasSub: one.hasSub || edit.source === 'sub',
            }
          : one,
      )
    : [
        ...list,
        {
          path: edit.path,
          at: edit.at,
          count: 1,
          hasMain: edit.source === 'main',
          hasSub: edit.source === 'sub',
        },
      ]

  if (next.length <= MAX_EDITS) {
    return next
  }

  // One over the cap: the least recently written path is the one to forget.
  const oldest = next.reduce((min, one) => (one.at < min.at ? one : min), next[0] as FileEdit)

  return next.filter(one => one !== oldest)
}

/** The most recently written path at or after a turn's start; none when the turn wrote nothing. */
export function latestSince(edits: FileEdit[], since: number): FileEdit | undefined {
  let latest: FileEdit | undefined

  for (const one of edits) {
    if (one.at >= since && (latest === undefined || one.at > latest.at)) {
      latest = one
    }
  }

  return latest
}

/** Which loop wrote a file; the row marks only the subagent source, as the spec says. */
export function sourceTagOf(edit: FileEdit): 'main' | 'sub' | 'both' {
  if (edit.hasSub && edit.hasMain) {
    return 'both'
  }

  return edit.hasSub ? 'sub' : 'main'
}

/** One file as the reads found it, before the list decides what still counts. */
export type ReviewInput = {
  path: string
  repo: string
  rel: string
  added: number
  removed: number
  isNew: boolean
  isBinary: boolean
  isUnread: boolean
  isOutside: boolean
  at: number
  hasMain: boolean
  hasSub: boolean
}

/**
 * The rows the 改动 page lists: files that still differ from HEAD, plus new,
 * binary, unread and workspace-outside ones. A file written and then put back is
 * not a change, and saying it is would be worse than leaving it out.
 */
export function reviewRowsOf(entries: ReviewInput[]): ReviewFile[] {
  return entries
    .filter(one => one.isOutside || one.isUnread || one.isBinary || one.isNew || one.added + one.removed > 0)
    .map(one => {
      const source = one.hasSub && one.hasMain ? 'both' : one.hasSub ? 'sub' : 'main'

      return {
        path: one.path,
        repo: one.repo,
        rel: one.rel,
        added: one.added,
        removed: one.removed,
        isNew: one.isNew,
        isBinary: one.isBinary,
        isUnread: one.isUnread,
        isOutside: one.isOutside,
        source,
        at: one.at,
      } satisfies ReviewFile
    })
    .sort((a, b) => b.at - a.at || a.rel.localeCompare(b.rel))
}

/**
 * A window over a list that follows the selection: five rows (or three on a
 * short page), the selected row kept inside it, and how many rows sit above and
 * below. Every row is reachable; the window only decides what is drawn now.
 */
export function windowOf(
  index: number,
  total: number,
  visible: number,
): { start: number; shown: number; above: number; below: number } {
  if (total <= 0) {
    return { start: 0, shown: 0, above: 0, below: 0 }
  }

  const shown = Math.max(1, Math.min(visible, total))
  const at = Math.min(Math.max(index, 0), total - 1)
  const start = Math.min(Math.max(0, at - Math.floor(shown / 2)), Math.max(0, total - shown))

  return { start, shown, above: start, below: total - start - shown }
}

