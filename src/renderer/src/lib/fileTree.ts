import type { GitFileChange } from '../../../shared/git'

export interface FileTreeDirectory {
  kind: 'directory'
  /** Last path segment, e.g. `components`. */
  name: string
  /** Path relative to the repository root, e.g. `src/renderer/components`. */
  path: string
  /** Number of files below this directory, including nested ones. */
  fileCount: number
  children: FileTreeNode[]
}

export interface FileTreeFile {
  kind: 'file'
  /** Basename of the file. */
  name: string
  /** Path relative to the repository root. */
  path: string
  change: GitFileChange
}

export type FileTreeNode = FileTreeDirectory | FileTreeFile

const NAME_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

interface DraftDirectory {
  name: string
  path: string
  directories: Map<string, DraftDirectory>
  files: FileTreeFile[]
}

/**
 * Turn a flat list of repository-relative paths into a directory tree.
 * Directories come before files at every level, each sorted by name.
 * The input order is otherwise preserved, so callers can pass `git status`
 * order unchanged.
 */
export function buildFileTree(changes: GitFileChange[]): FileTreeNode[] {
  const root: DraftDirectory = { name: '', path: '', directories: new Map(), files: [] }

  for (const change of changes) {
    const segments = change.path.split('/').filter((segment) => segment.length > 0)
    if (segments.length === 0) continue

    let directory = root
    for (let index = 0; index < segments.length - 1; index += 1) {
      const name = segments[index]
      const path = directory.path ? `${directory.path}/${name}` : name
      let child = directory.directories.get(name)
      if (!child) {
        child = { name, path, directories: new Map(), files: [] }
        directory.directories.set(name, child)
      }
      directory = child
    }

    directory.files.push({
      kind: 'file',
      name: segments[segments.length - 1],
      path: change.path,
      change
    })
  }

  return toNodes(root)
}

function countFiles(nodes: FileTreeNode[]): number {
  let count = 0
  for (const node of nodes) {
    count += node.kind === 'file' ? 1 : node.fileCount
  }
  return count
}

function toNodes(directory: DraftDirectory): FileTreeNode[] {
  const directories: FileTreeDirectory[] = [...directory.directories.values()]
    .map((child) => {
      const children = toNodes(child)
      return {
        kind: 'directory' as const,
        name: child.name,
        path: child.path,
        fileCount: countFiles(children),
        children
      }
    })
    .sort((a, b) => NAME_ORDER.compare(a.name, b.name))

  const files = directory.files.sort((a, b) => NAME_ORDER.compare(a.name, b.name))
  return [...directories, ...files]
}
