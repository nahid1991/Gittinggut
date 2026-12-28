import { useCallback, useEffect, useState } from 'react'
import { CircleAlert, FolderGit2, FolderOpen, LoaderCircle } from 'lucide-react'
import type { RepoSnapshot } from '../../shared/git'
import { RepoPane } from './components/RepoPane'

export default function App(): React.JSX.Element {
  const [repo, setRepo] = useState<RepoSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const openRepository = useCallback(async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)

    try {
      const result = await window.api.openRepository()

      if (result.status === 'ok') {
        setRepo(result.repo)
      } else if (result.status === 'error') {
        setError(result.message)
      }
      // 'canceled' leaves the current screen untouched.
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setBusy(false)
    }
  }, [busy])

  useEffect(() => {
    document.title = repo ? `${repo.name} — GitKraken Clone` : 'GitKraken Clone'
  }, [repo])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void openRepository()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openRepository])

  if (repo) {
    return (
      <RepoPane
        repo={repo}
        busy={busy}
        error={error}
        onOpenAnother={() => void openRepository()}
        onDismissError={() => setError(null)}
      />
    )
  }

  return (
    <main className="empty-screen">
      <section className="empty-card">
        <div className="empty-card__icon">
          <FolderGit2 size={38} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <h1>Open a Git repository</h1>
        <p className="empty-card__lede">
          Choose a folder inside a Git working tree to see its branches, tags and commit graph.
        </p>

        <button
          type="button"
          className="primary-button"
          onClick={() => void openRepository()}
          disabled={busy}
        >
          {busy ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <FolderOpen size={16} aria-hidden="true" />
          )}
          {busy ? 'Opening…' : 'Open repository'}
        </button>

        <p className="empty-card__hint">One repository at a time</p>

        {error && (
          <div className="error-banner error-banner--empty" role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </section>
    </main>
  )
}
