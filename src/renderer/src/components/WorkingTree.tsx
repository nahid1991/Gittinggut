import { useId, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GitBranch,
  List,
  ListTree,
  RefreshCw,
  TriangleAlert,
  X
} from 'lucide-react'
import type { FilePreviewTarget, GitFileChange, RepoSnapshot } from '../../../shared/git'
import { STATUS_LABELS, changeDescription, statusIcon } from '../lib/fileChangeView'
import { refColor } from '../lib/graphTheme'
import { buildFileTree, type FileTreeDirectory, type FileTreeNode } from '../lib/fileTree'
import { FileChangeRow } from './FileChangeRow'

type ViewMode = 'path' | 'tree'

/** Stable empty list used while a stale snapshot has no working-tree data. */
const NO_CHANGES: GitFileChange[] = []

interface WorkingTreeProps {
  repo: RepoSnapshot
  /** True while a refresh is in flight, and while a repository dialog is open. */
  busy: boolean
  refreshing: boolean
  onRefresh: () => void
  onClose: () => void
  onPreviewFile: (target: FilePreviewTarget) => void
  /** True while the right panel is showing commit details instead. */
  hidden: boolean
}

/** The right-hand pane: what is staged for the next commit, and what is not. */
export function WorkingTree({
  repo,
  busy,
  refreshing,
  onRefresh,
  onClose,
  onPreviewFile,
  hidden
}: WorkingTreeProps): React.JSX.Element {
  // Guard for a stale dev main process from a build that predates this pane.
  const workingTree = repo.workingTree as RepoSnapshot['workingTree'] | undefined
  const staged = workingTree?.staged ?? NO_CHANGES
  const unstaged = workingTree?.unstaged ?? NO_CHANGES
  const [view, setView] = useState<ViewMode>('path')

  const changedFileCount = useMemo(() => {
    const paths = new Set<string>()
    for (const change of staged) paths.add(change.path)
    for (const change of unstaged) paths.add(change.path)
    return paths.size
  }, [staged, unstaged])

  const branchName = repo.head.branch
  const branchLabel = branchName ?? 'detached HEAD'
  const branchTitle = branchName
    ? `Current branch: ${branchName}`
    : repo.head.commit
      ? `Detached HEAD at ${repo.head.commit}`
      : 'HEAD'
  const branchStyle = {
    '--branch-color': branchName ? refColor(branchName) : 'var(--accent)'
  } as CSSProperties

  const summary =
    changedFileCount === 0
      ? 'No file changes on'
      : `${changedFileCount} file change${changedFileCount === 1 ? '' : 's'} on`

  if (!workingTree) {
    return (
      <aside
        className={`working-tree${hidden ? ' working-tree--hidden' : ''}`}
        aria-label="Working directory"
      >
        <div className="working-tree__summary">
          <span className="working-tree__summary-text">Working tree unavailable</span>
          <button
            type="button"
            className="icon-button working-tree__close"
            onClick={onClose}
            aria-label="Close working changes"
            title="Close working changes"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="working-tree__unavailable" role="alert">
          <TriangleAlert size={20} aria-hidden="true" />
          <p className="working-tree__unavailable-title">Working tree data is missing</p>
          <p>
            The app shell is newer than its background process. Restart the app, then open the
            repository again.
          </p>
        </div>
      </aside>
    )
  }

  return (
    <aside
      className={`working-tree${hidden ? ' working-tree--hidden' : ''}`}
      aria-label="Working directory"
    >
      <div className="working-tree__summary">
        <span className="working-tree__summary-text">{summary}</span>
        <span className="working-tree__branch" style={branchStyle} title={branchTitle}>
          <GitBranch size={11} aria-hidden="true" />
          <span className="working-tree__branch-name">{branchLabel}</span>
        </span>
        <button
          type="button"
          className="icon-button working-tree__close"
          onClick={onClose}
          aria-label="Close working changes"
          title="Close working changes"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="working-tree__toolbar">
        <div className="view-switch" role="group" aria-label="File list view">
          <button
            type="button"
            className={`view-switch__button${view === 'path' ? ' is-active' : ''}`}
            aria-pressed={view === 'path'}
            title="Show each changed file with its full path"
            onClick={() => setView('path')}
          >
            <List size={12} aria-hidden="true" />
            Path
          </button>
          <button
            type="button"
            className={`view-switch__button${view === 'tree' ? ' is-active' : ''}`}
            aria-pressed={view === 'tree'}
            title="Group changed files by folder"
            onClick={() => setView('tree')}
          >
            <ListTree size={12} aria-hidden="true" />
            Tree
          </button>
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={onRefresh}
          disabled={refreshing || busy}
          aria-label="Refresh working tree"
          title="Refresh working tree"
        >
          <RefreshCw size={13} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
        </button>
      </div>

      <div className="working-tree__scroll">
        <FileSection
          title="Unstaged Files"
          changes={unstaged}
          view={view}
          emptyText="No unstaged changes"
          onSelect={(change) =>
            onPreviewFile({
              source: { kind: 'working', side: 'unstaged' },
              path: change.path,
              oldPath: change.oldPath,
              status: change.status
            })
          }
        />
        <FileSection
          title="Staged Files"
          changes={staged}
          view={view}
          emptyText="No staged changes"
          onSelect={(change) =>
            onPreviewFile({
              source: { kind: 'working', side: 'staged' },
              path: change.path,
              oldPath: change.oldPath,
              status: change.status
            })
          }
        />
      </div>
    </aside>
  )
}

interface FileSectionProps {
  title: string
  changes: GitFileChange[]
  view: ViewMode
  emptyText: string
  onSelect: (change: GitFileChange) => void
}

function FileSection({
  title,
  changes,
  view,
  emptyText,
  onSelect
}: FileSectionProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(true)
  const headingId = useId()
  const bodyId = useId()

  return (
    <section className="file-section" aria-labelledby={headingId}>
      <h3 className="file-section__heading" id={headingId}>
        <button
          type="button"
          className="file-section__toggle"
          aria-expanded={expanded}
          aria-controls={expanded ? bodyId : undefined}
          onClick={() => setExpanded((value) => !value)}
        >
          <ChevronDown
            size={13}
            className={`file-section__chevron${expanded ? '' : ' is-collapsed'}`}
            aria-hidden="true"
          />
          <span className="file-section__title">{title}</span>
          <span className="file-section__count">({changes.length})</span>
        </button>
      </h3>

      {expanded && (
        <div id={bodyId}>
          {changes.length === 0 ? (
            <p className="file-section__empty">{emptyText}</p>
          ) : view === 'tree' ? (
            <FileTree changes={changes} label={title} onSelect={onSelect} />
          ) : (
            <ul className="file-list" aria-label={title}>
              {changes.map((change) => (
                <FileChangeRow key={change.path} change={change} onSelect={onSelect} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

function FileTree({
  changes,
  label,
  onSelect
}: {
  changes: GitFileChange[]
  label: string
  onSelect: (change: GitFileChange) => void
}): React.JSX.Element {
  const tree = useMemo(() => buildFileTree(changes), [changes])
  const [collapsedDirectories, setCollapsedDirectories] = useState<ReadonlySet<string>>(
    () => new Set()
  )

  const toggleDirectory = (path: string): void => {
    setCollapsedDirectories((current) => {
      const next = new Set(current)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  return (
    <ul className="file-tree" aria-label={label}>
      <FileTreeNodes
        nodes={tree}
        depth={0}
        collapsedDirectories={collapsedDirectories}
        onToggleDirectory={toggleDirectory}
        onSelect={onSelect}
      />
    </ul>
  )
}

interface FileTreeNodesProps {
  nodes: FileTreeNode[]
  depth: number
  collapsedDirectories: ReadonlySet<string>
  onToggleDirectory: (path: string) => void
  onSelect: (change: GitFileChange) => void
}

function FileTreeNodes({
  nodes,
  depth,
  collapsedDirectories,
  onToggleDirectory,
  onSelect
}: FileTreeNodesProps): React.JSX.Element {
  return (
    <>
      {nodes.map((node) => {
        if (node.kind === 'directory') {
          return (
            <DirectoryNode
              key={`directory:${node.path}`}
              directory={node}
              depth={depth}
              collapsedDirectories={collapsedDirectories}
              onToggleDirectory={onToggleDirectory}
              onSelect={onSelect}
            />
          )
        }

        return (
          <li
            key={`file:${node.path}`}
            className="file-change file-change--tree file-change--selectable"
            role="button"
            tabIndex={0}
            data-status={node.change.status}
            title={changeDescription(node.change)}
            style={{ paddingLeft: `${12 + depth * 14}px` }}
            onClick={() => onSelect(node.change)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              onSelect(node.change)
            }}
          >
            <span className="file-change__status">{statusIcon(node.change.status)}</span>
            <span className="file-change__path">
              <span className="sr-only">{STATUS_LABELS[node.change.status]}: </span>
              <span className="file-change__name">{node.name}</span>
            </span>
          </li>
        )
      })}
    </>
  )
}

interface DirectoryNodeProps {
  directory: FileTreeDirectory
  depth: number
  collapsedDirectories: ReadonlySet<string>
  onToggleDirectory: (path: string) => void
  onSelect: (change: GitFileChange) => void
}

function DirectoryNode({
  directory,
  depth,
  collapsedDirectories,
  onToggleDirectory,
  onSelect
}: DirectoryNodeProps): React.JSX.Element {
  const expanded = !collapsedDirectories.has(directory.path)

  return (
    <li>
      <button
        type="button"
        className="file-tree__directory"
        aria-expanded={expanded}
        onClick={() => onToggleDirectory(directory.path)}
        style={{ paddingLeft: `${12 + depth * 14}px` }}
      >
        <ChevronRight
          size={12}
          className={`file-tree__chevron${expanded ? ' is-expanded' : ''}`}
          aria-hidden="true"
        />
        {expanded ? (
          <FolderOpen size={13} className="file-tree__folder" aria-hidden="true" />
        ) : (
          <Folder size={13} className="file-tree__folder" aria-hidden="true" />
        )}
        <span className="file-tree__name">{directory.name}</span>
        <span
          className="file-tree__count"
          aria-label={`${directory.fileCount} file${directory.fileCount === 1 ? '' : 's'}`}
        >
          {directory.fileCount}
        </span>
      </button>

      {expanded && (
        <ul className="file-tree file-tree--nested">
          <FileTreeNodes
            nodes={directory.children}
            depth={depth + 1}
            collapsedDirectories={collapsedDirectories}
            onToggleDirectory={onToggleDirectory}
            onSelect={onSelect}
          />
        </ul>
      )}
    </li>
  )
}
