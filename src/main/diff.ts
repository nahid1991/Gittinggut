import { createHash } from 'node:crypto'
import type { FileDiffHunk, FileDiffLine, FileDiffPreview, FilePreviewLine } from '../shared/git'

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/

export interface DiffLineSelection {
  hunkId: string
  /** Omit this to select every changed line in the hunk. */
  lineIds?: readonly string[]
}

export class DiffPatchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DiffPatchError'
  }
}

export function diffFingerprint(diff: string): string {
  return createHash('sha256').update(diff).digest('hex')
}

function changedLines(hunk: FileDiffHunk): FileDiffLine[] {
  return hunk.lines.filter((line) => line.kind === 'added' || line.kind === 'removed')
}

function linesForDiff(diff: string): string[] {
  if (!diff) return []
  const lines = diff.split('\n')
  if (lines[lines.length - 1] === '') lines.pop()
  return lines
}

/**
 * Parse one file's unified diff into both the legacy flat line list and
 * hunk-grouped lines with stable IDs the renderer can reference.
 */
export function parseUnifiedDiff(diff: string): FileDiffPreview {
  const fingerprint = diffFingerprint(diff)
  if (!diff) {
    return { lines: [], hunks: [], headerLines: [], additions: 0, deletions: 0, fingerprint }
  }

  const lines: FilePreviewLine[] = []
  const hunks: FileDiffHunk[] = []
  const headerLines: string[] = []
  let additions = 0
  let deletions = 0

  interface PendingHunk {
    hunk: FileDiffHunk
    oldCursor: number
    newCursor: number
    remainingOld: number
    remainingNew: number
  }

  let pending: PendingHunk | null = null

  for (const raw of linesForDiff(diff)) {
    const header = raw.match(HUNK_HEADER)
    if (header) {
      const oldStart = Number(header[1])
      const oldLines = header[2] === undefined ? 1 : Number(header[2])
      const newStart = Number(header[3])
      const newLines = header[4] === undefined ? 1 : Number(header[4])
      const hunk: FileDiffHunk = {
        id: `hunk-${hunks.length}`,
        header: raw,
        oldStart,
        oldLines,
        newStart,
        newLines,
        lines: []
      }
      hunks.push(hunk)
      lines.push({ kind: 'hunk', text: raw, oldLine: null, newLine: null })
      pending = {
        hunk,
        oldCursor: oldStart,
        newCursor: newStart,
        remainingOld: oldLines,
        remainingNew: newLines
      }
      continue
    }

    if (pending) {
      const state = pending
      const addLine = (
        kind: FileDiffLine['kind'],
        text: string,
        oldLine: number | null,
        newLine: number | null
      ): void => {
        state.hunk.lines.push({
          id: `${state.hunk.id}-line-${state.hunk.lines.length}`,
          kind,
          text,
          oldLine,
          newLine
        })
      }
      const symbol = raw[0]

      if (raw.startsWith('\\')) {
        addLine('no-newline', raw, null, null)
        lines.push({ kind: 'meta', text: raw, oldLine: null, newLine: null })
        continue
      }

      let consumed = true
      if (symbol === ' ' && state.remainingOld > 0 && state.remainingNew > 0) {
        addLine('context', raw.slice(1), state.oldCursor, state.newCursor)
        lines.push({
          kind: 'context',
          text: raw.slice(1),
          oldLine: state.oldCursor,
          newLine: state.newCursor
        })
        state.oldCursor += 1
        state.newCursor += 1
        state.remainingOld -= 1
        state.remainingNew -= 1
      } else if (symbol === '-' && state.remainingOld > 0) {
        addLine('removed', raw.slice(1), state.oldCursor, null)
        lines.push({
          kind: 'removed',
          text: raw.slice(1),
          oldLine: state.oldCursor,
          newLine: null
        })
        state.oldCursor += 1
        state.remainingOld -= 1
        deletions += 1
      } else if (symbol === '+' && state.remainingNew > 0) {
        addLine('added', raw.slice(1), null, state.newCursor)
        lines.push({
          kind: 'added',
          text: raw.slice(1),
          oldLine: null,
          newLine: state.newCursor
        })
        state.newCursor += 1
        state.remainingNew -= 1
        additions += 1
      } else {
        // The declared old/new counts are exhausted. Treat this as metadata
        // for the next file or another header line.
        pending = null
        consumed = false
      }

      if (consumed) {
        continue
      }
    }

    if (hunks.length === 0) headerLines.push(raw)
    lines.push({ kind: 'meta', text: raw, oldLine: null, newLine: null })
  }

  return { lines, hunks, headerLines, additions, deletions, fingerprint }
}

/** Build the preview for a file Git does not yet track. */
export function buildNewFilePreview(text: string): FileDiffPreview {
  const parts = text.split(/\r?\n/)
  if (parts.length > 0 && parts[parts.length - 1] === '') parts.pop()
  if (parts.length === 0) return parseUnifiedDiff('')

  const diffLines = [`@@ -0,0 +1,${parts.length} @@`, ...parts.map((part) => `+${part}`)]
  if (!text.endsWith('\n')) diffLines.push('\\ No newline at end of file')
  return parseUnifiedDiff(diffLines.join('\n'))
}

function newStartForHunk(
  oldStart: number,
  oldLines: number,
  newLines: number,
  deltaBefore: number
): number {
  if (oldLines === 0) return oldStart + deltaBefore + 1
  if (newLines === 0) return oldStart + deltaBefore - 1
  return oldStart + deltaBefore
}

function selectedLineIds(hunk: FileDiffHunk, selection: DiffLineSelection): Set<string> {
  const changed = changedLines(hunk)
  if (selection.lineIds === undefined) return new Set(changed.map((line) => line.id))

  const available = new Set(changed.map((line) => line.id))
  for (const lineId of selection.lineIds) {
    if (!available.has(lineId)) {
      throw new DiffPatchError('A selected line is not a changed line in this hunk.')
    }
  }
  return new Set(selection.lineIds)
}

/**
 * Rebuild a unified diff containing only the selected changed lines.
 *
 * An unselected removal is kept as context because that old line stays in the
 * index. An unselected addition is omitted because it must remain unstaged.
 */
export function buildPartialPatch(diff: string, selections: readonly DiffLineSelection[]): string {
  if (!diff) throw new DiffPatchError('There is no diff to patch.')

  const parsed = parseUnifiedDiff(diff)
  const selectedByHunk = new Map<string, Set<string>>()

  for (const selection of selections) {
    const hunk = parsed.hunks.find((candidate) => candidate.id === selection.hunkId)
    if (!hunk) throw new DiffPatchError('The selected hunk no longer exists in this diff.')
    const selected = selectedLineIds(hunk, selection)
    const existing = selectedByHunk.get(hunk.id)
    if (existing) for (const id of selected) existing.add(id)
    else selectedByHunk.set(hunk.id, selected)
  }

  const patchLines: string[] = []
  let delta = 0
  let selectedHunkCount = 0

  for (const hunk of parsed.hunks) {
    const selected = selectedByHunk.get(hunk.id)
    if (!selected || selected.size === 0) continue

    const body: string[] = []
    let oldLines = 0
    let newLines = 0
    let lastKept = false

    for (const line of hunk.lines) {
      if (line.kind === 'no-newline') {
        if (lastKept) body.push(line.text)
        continue
      }

      if (line.kind === 'context') {
        body.push(` ${line.text}`)
        oldLines += 1
        newLines += 1
        lastKept = true
      } else if (line.kind === 'removed') {
        if (selected.has(line.id)) {
          body.push(`-${line.text}`)
          oldLines += 1
          lastKept = true
        } else {
          body.push(` ${line.text}`)
          oldLines += 1
          newLines += 1
          lastKept = true
        }
      } else if (line.kind === 'added') {
        if (selected.has(line.id)) {
          body.push(`+${line.text}`)
          newLines += 1
          lastKept = true
        } else {
          lastKept = false
        }
      }
    }

    if (oldLines === 0 && newLines === 0) continue
    const newStart = newStartForHunk(hunk.oldStart, oldLines, newLines, delta)
    const suffix = hunk.header.replace(/^@@[^@]*@@/, '')
    patchLines.push(`@@ -${hunk.oldStart},${oldLines} +${newStart},${newLines} @@${suffix}`)
    patchLines.push(...body)
    delta += newLines - oldLines
    selectedHunkCount += 1
  }

  if (selectedHunkCount === 0) {
    throw new DiffPatchError('No changed lines were selected.')
  }

  const header = parsed.headerLines.join('\n')
  return `${header ? `${header}\n` : ''}${patchLines.join('\n')}\n`
}

/**
 * Translate a selection made in a HEAD -> index preview into the equivalent
 * changed lines in an index -> HEAD (reverse) diff.
 */
export function reverseDiffSelections(
  forward: FileDiffPreview,
  reverse: FileDiffPreview,
  selection: DiffLineSelection
): DiffLineSelection[] {
  const hunk = forward.hunks.find((candidate) => candidate.id === selection.hunkId)
  if (!hunk) throw new DiffPatchError('The selected hunk no longer exists in this diff.')

  const forwardSelected = selectedLineIds(hunk, selection)
  const reverseSelectedByHunk = new Map<string, Set<string>>()

  for (const lineId of forwardSelected) {
    const line = hunk.lines.find((candidate) => candidate.id === lineId)
    if (!line || (line.kind !== 'added' && line.kind !== 'removed')) {
      throw new DiffPatchError('A selected line is not a changed line in this hunk.')
    }

    const matches: FileDiffLine[] = []
    for (const reverseHunk of reverse.hunks) {
      for (const reverseLine of reverseHunk.lines) {
        if (
          line.kind === 'added' &&
          reverseLine.kind === 'removed' &&
          reverseLine.oldLine === line.newLine
        ) {
          matches.push(reverseLine)
        }
        if (
          line.kind === 'removed' &&
          reverseLine.kind === 'added' &&
          reverseLine.newLine === line.oldLine
        ) {
          matches.push(reverseLine)
        }
      }
    }

    const reverseLine = matches[0]
    if (!reverseLine) {
      throw new DiffPatchError(
        'The diff changed while this selection was open. Reload the preview.'
      )
    }
    const reverseHunk = reverse.hunks.find((candidate) => candidate.lines.includes(reverseLine))
    if (!reverseHunk || matches.length !== 1) {
      throw new DiffPatchError(
        'The diff changed while this selection was open. Reload the preview.'
      )
    }

    const bucket = reverseSelectedByHunk.get(reverseHunk.id)
    if (bucket) bucket.add(reverseLine.id)
    else reverseSelectedByHunk.set(reverseHunk.id, new Set([reverseLine.id]))
  }

  return [...reverseSelectedByHunk].map(([hunkId, lineIds]) => ({
    hunkId,
    lineIds: [...lineIds]
  }))
}
