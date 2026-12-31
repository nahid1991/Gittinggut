import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { LoaderCircle, UserRound, X } from 'lucide-react'
import type { FilePreviewTarget, GitCommit, GitFileChange } from '../../../shared/git'
import { parseCoAuthors } from '../lib/coAuthors'
import { refColor } from '../lib/graphTheme'
import { formatAbsoluteTime, formatRelativeTime } from '../lib/relativeTime'
import { useGravatarAvatar } from '../lib/useGravatarAvatar'
import { FileChangeRow } from './FileChangeRow'

interface CommitDetailsProps {
  commit: GitCommit
  repoRoot: string
  onClose: () => void
  onPreviewFile: (target: FilePreviewTarget) => void
  /** Path currently open in the diff preview, if it came from this commit. */
  selectedPath: string | null
}

type CommitFilesState =
  | { hash: string; status: 'ready'; files: GitFileChange[] }
  | { hash: string; status: 'error'; message: string }

interface CommitPersonProps {
  role: string
  name: string
  email: string
  time?: number
}

function CommitPerson({ role, name, email, time }: CommitPersonProps): React.JSX.Element {
  const avatarStyle = { '--avatar-color': refColor(name) } as CSSProperties
  const { url, failed, onError } = useGravatarAvatar(email)
  const absolute = time === undefined ? null : formatAbsoluteTime(time)

  return (
    <div className="commit-person">
      <span className="commit-person__avatar" style={avatarStyle} aria-hidden="true">
        {failed || !url ? (
          <UserRound size={15} strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <img src={url} alt="" draggable={false} onError={onError} />
        )}
      </span>
      <div className="commit-person__who">
        <span className="commit-person__role">{role}</span>
        <span className="commit-person__name">{name}</span>
        {email && <span className="commit-person__email">{email}</span>}
      </div>
      {time !== undefined && (
        <time
          className="commit-person__time"
          dateTime={new Date(time * 1000).toISOString()}
          title={absolute ?? undefined}
        >
          {formatRelativeTime(time)}
        </time>
      )}
    </div>
  )
}

/** Read-only details for a commit chosen from the graph. */
export function CommitDetails({
  commit,
  repoRoot,
  onClose,
  onPreviewFile,
  selectedPath
}: CommitDetailsProps): React.JSX.Element {
  const [filesState, setFilesState] = useState<CommitFilesState | null>(null)
  const coAuthors = parseCoAuthors(commit.body)

  useEffect(() => {
    let cancelled = false

    window.api
      .commitFiles(repoRoot, commit.hash)
      .then((result) => {
        if (cancelled) return
        setFilesState(
          result.status === 'ok'
            ? { hash: commit.hash, status: 'ready', files: result.files }
            : { hash: commit.hash, status: 'error', message: result.message }
        )
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setFilesState({
          hash: commit.hash,
          status: 'error',
          message: cause instanceof Error ? cause.message : String(cause)
        })
      })

    return () => {
      cancelled = true
    }
  }, [repoRoot, commit.hash])

  const filesForCommit = filesState && filesState.hash === commit.hash ? filesState : null

  return (
    <aside className="commit-details" aria-label="Commit details">
      <div className="commit-details__bar">
        <span className="commit-details__label">Commit</span>
        <code className="commit-details__hash" title={commit.hash}>
          {commit.hash.slice(0, 7)}
        </code>
        <button
          type="button"
          className="icon-button commit-details__close"
          onClick={onClose}
          aria-label="Close commit details"
          title="Close commit details"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="commit-details__scroll">
        <section className="commit-details__message" tabIndex={0} aria-label="Commit message">
          <h2 className="commit-details__subject">{commit.subject || '(no commit message)'}</h2>
          {commit.body && <pre className="commit-details__body">{commit.body}</pre>}
        </section>

        <div className="commit-details__people">
          <CommitPerson
            role="Author"
            name={commit.authorName}
            email={commit.authorEmail}
            time={commit.authorTime}
          />
          {coAuthors.map((coAuthor) => (
            <CommitPerson
              key={`${coAuthor.name}:${coAuthor.email}`}
              role="Co-author"
              name={coAuthor.name}
              email={coAuthor.email}
            />
          ))}
          <CommitPerson
            role="Committer"
            name={commit.committerName}
            email={commit.committerEmail}
            time={commit.committerTime}
          />
        </div>

        <section className="commit-details__files" aria-label="Files changed">
          <h3 className="commit-details__files-title">
            Files changed
            {filesForCommit?.status === 'ready' && (
              <span className="commit-details__files-count">({filesForCommit.files.length})</span>
            )}
          </h3>

          {!filesForCommit && (
            <p className="commit-details__files-note">
              <LoaderCircle size={12} className="spin" aria-hidden="true" />
              Loading files…
            </p>
          )}

          {filesForCommit?.status === 'error' && (
            <p className="commit-details__files-note commit-details__files-note--error">
              Could not load files: {filesForCommit.message}
            </p>
          )}

          {filesForCommit?.status === 'ready' && filesForCommit.files.length === 0 && (
            <p className="commit-details__files-note">No file changes in this commit.</p>
          )}

          {filesForCommit?.status === 'ready' && filesForCommit.files.length > 0 && (
            <ul className="file-list commit-details__file-list" aria-label="Files changed">
              {filesForCommit.files.map((change) => (
                <FileChangeRow
                  key={`${change.status}:${change.path}`}
                  change={change}
                  selected={change.path === selectedPath}
                  onSelect={(selected) =>
                    onPreviewFile({
                      source: { kind: 'commit', hash: commit.hash },
                      path: selected.path,
                      oldPath: selected.oldPath,
                      status: selected.status
                    })
                  }
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  )
}
