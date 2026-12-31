import { useCallback, useEffect, useRef, useState } from 'react'

export type ToastTone = 'success' | 'error'

export interface ToastMessage {
  id: number
  tone: ToastTone
  message: string
}

const TOAST_DURATIONS: Record<ToastTone, number> = { success: 4000, error: 6000 }
const MAX_TOASTS = 3

export interface ToastController {
  toasts: ToastMessage[]
  notify: (tone: ToastTone, message: string) => void
  dismiss: (id: number) => void
}

/** Small transient notification queue; success messages dismiss sooner than errors. */
export function useToasts(): ToastController {
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const nextIdRef = useRef(1)
  const timersRef = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number): void => {
    const timer = timersRef.current.get(id)
    if (timer !== undefined) {
      clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    (tone: ToastTone, message: string): void => {
      const id = nextIdRef.current
      nextIdRef.current += 1
      setToasts((current) => [...current, { id, tone, message }].slice(-MAX_TOASTS))
      const timer = setTimeout(() => dismiss(id), TOAST_DURATIONS[tone])
      timersRef.current.set(id, timer)
    },
    [dismiss]
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
    }
  }, [])

  return { toasts, notify, dismiss }
}
