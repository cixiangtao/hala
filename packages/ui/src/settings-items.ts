import { useEffect, useRef, useState } from 'react'

/** Keeps settings list requests scoped to the mounted panel. */
export function useSettingsItems<T>(load: (signal: AbortSignal) => Promise<T[]>) {
  const [items, setItems] = useState<T[]>()
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const lifecycle = useRef<AbortController>(null)
  const pending = useRef(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    pending.current = true
    void load(controller.signal)
      .then(
        (next) => {
          if (!controller.signal.aborted) setItems(next)
        },
        (failure: unknown) => {
          if (!controller.signal.aborted) setError(failure)
        },
      )
      .finally(() => {
        if (!controller.signal.aborted) {
          pending.current = false
          setBusy(false)
        }
      })
    return () => controller.abort()
  }, [load, revision])

  return {
    items,
    error,
    busy,
    reload() {
      setError(undefined)
      setBusy(true)
      setRevision(revision + 1)
    },
    async run<U>(operation: (signal: AbortSignal) => Promise<U>, apply: (result: U) => void) {
      const signal = lifecycle.current?.signal
      if (!signal || signal.aborted || pending.current) return
      pending.current = true
      setBusy(true)
      setError(undefined)
      try {
        const result = await operation(signal)
        if (!signal.aborted) apply(result)
      } catch (failure) {
        if (!signal.aborted) setError(failure)
      } finally {
        if (!signal.aborted) {
          pending.current = false
          setBusy(false)
        }
      }
    },
    replace: setItems,
  }
}
