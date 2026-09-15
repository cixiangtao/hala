import type { Change, Run, Session } from '@hala/protocol'

export async function api<T>(route: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(
    '/api/' + route,
    body === undefined
      ? { signal }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal,
        },
  )
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(data?.error ?? '服务暂时不可用')
  }
  return response.json() as Promise<T>
}
export function applyChange(session: Session, change: Change): Session {
  if (change.sequence <= session.cursor) return session
  const { event, runId } = change
  if (event.kind === 'started')
    return {
      ...session,
      cursor: change.sequence,
      runs: [
        ...session.runs,
        { id: runId, profile: event.profile, prompt: event.prompt, status: 'running', events: [] },
      ],
    }
  const runs = session.runs.map((run): Run => {
    if (run.id !== runId) return run
    const status =
      event.kind === 'answer' || event.kind === 'error' || event.kind === 'cancelled'
        ? event.kind
        : run.status
    return { ...run, status, events: [...run.events, event] }
  })
  return { ...session, cursor: change.sequence, runs }
}
