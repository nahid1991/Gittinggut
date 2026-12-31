import { useId } from 'react'
import type { ReactNode } from 'react'

interface PromptStripProps {
  title: ReactNode
  children: ReactNode
}

/**
 * Top-bar prompt strip. It is absolutely positioned inside the repo bar, so it
 * overlays and covers the repo controls instead of adding a row to the layout.
 */
export function PromptStrip({ title, children }: PromptStripProps): React.JSX.Element {
  const titleId = useId()

  return (
    <section className="prompt-strip" role="alertdialog" aria-labelledby={titleId}>
      <strong className="prompt-strip__title" id={titleId}>
        {title}
      </strong>
      <div className="prompt-strip__actions">{children}</div>
    </section>
  )
}
