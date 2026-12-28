import { useState } from 'react'
import { gravatarUrl } from './gravatar'

export interface GravatarAvatarState {
  /** Empty when the email is empty and no image should be requested. */
  url: string
  /** True after the image request for this URL failed. */
  failed: boolean
  onError: () => void
}

/**
 * Shared Gravatar state for a person: one URL derived from the normalized
 * email, plus a failure flag that resets automatically when the email changes.
 */
export function useGravatarAvatar(email: string): GravatarAvatarState {
  const url = email.trim() ? gravatarUrl(email) : ''
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  return {
    url,
    failed: url !== '' && failedUrl === url,
    onError: () => setFailedUrl(url)
  }
}
