'use client'

import { useCallback, useEffect, useState } from 'react'
import { fetchPipelineSession, loginPipeline } from './pipelineAuth'

export type PipelineGatePhase = 'checking' | 'missing' | 'locked' | 'unlocked'

/** State behind the password gates: asks the server whether this browser is signed in. */
export function usePipelineSession() {
  const [phase, setPhase] = useState<PipelineGatePhase>('checking')
  const [configError, setConfigError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchPipelineSession().then((status) => {
      if (cancelled) return
      if (!status.ok) {
        setError(status.error)
        setPhase('locked')
        return
      }
      if (!status.configured) {
        setConfigError(status.error)
        setPhase('missing')
        return
      }
      setPhase(status.unlocked ? 'unlocked' : 'locked')
    })
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (password: string): Promise<boolean> => {
    setPending(true)
    const result = await loginPipeline(password)
    setPending(false)
    if (!result.ok) {
      if (result.status === 503) {
        setConfigError(result.error)
        setPhase('missing')
      } else {
        setError(result.error)
      }
      return false
    }
    setError(null)
    setPhase('unlocked')
    return true
  }, [])

  return { phase, configError, error, setError, pending, login }
}
