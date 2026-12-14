import { z } from 'zod'

// Keep provider metadata when sending a tool call back with its result.
const call = z.looseObject({
  id: z.string(),
  type: z.literal('function'),
  function: z.object({ name: z.string(), arguments: z.string() }),
})

const assistant = z.looseObject({
  role: z.literal('assistant'),
  content: z.string().nullish(),
  tool_calls: z.array(call).nullish(),
})

const response = z.object({
  choices: z.array(z.object({ message: assistant })).min(1),
})

export type Call = z.infer<typeof call>
export type Reply = z.infer<typeof assistant>
export type Message =
  | { role: 'user', content: string }
  | Reply
  | { role: 'tool', tool_call_id: string, content: string }

export type Next = (messages: readonly Message[]) => Promise<Reply>

export function chatModel(tools: object[] = []): Next {
  const baseUrl = process.env.PART15_BASE_URL ?? 'http://127.0.0.1:11434/v1'
  const model = process.env.PART15_MODEL ?? 'ministral-3:8b'
  const key = process.env.PART15_API_KEY
  const endpoint = new URL(`${baseUrl.replace(/\/$/, '')}/chat/completions`)
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (key) {
    if (endpoint.protocol !== 'https:' && endpoint.hostname !== '127.0.0.1') {
      throw new Error('Use HTTPS when sending an API key to a remote server')
    }
    headers.set('Authorization', `Bearer ${key}`)
  }

  return async messages => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model, messages, tools: tools.length ? tools : undefined, stream: false }),
    })
    if (!res.ok) throw new Error(`Chat request failed (HTTP ${res.status})`)

    const { choices } = response.parse(await res.json())
    return choices[0].message
  }
}
