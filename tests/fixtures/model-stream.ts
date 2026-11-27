export function sseFrame(event: object) {
  return `data: ${JSON.stringify(event)}\n\n`
}

export function responsesResult(response: { status: string; output: object[]; [key: string]: unknown }) {
  return new Response(sseFrame({ type: `response.${response.status}`, response }), {
    headers: { 'content-type': 'text/event-stream' },
  })
}
