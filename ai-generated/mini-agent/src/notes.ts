import { parseArgs } from 'node:util'
import { z } from 'zod'
import { chatModel, type Call, type Message, type Next, type Reply } from './model.ts'

const notes = new Map([
  [1, 'Pick up the library books'],
  [2, 'Return the projector on Friday'],
])

const input = z.strictObject({ id: z.number().int().positive() })
export const getNote = {
  type: 'function',
  function: {
    name: 'get_note',
    description: 'Read one note by its numeric id.',
    parameters: z.toJSONSchema(input),
  },
}

export function execute(call: Call): string {
  if (call.function.name !== 'get_note') return 'Unknown tool'
  let args: unknown
  try {
    args = JSON.parse(call.function.arguments)
  } catch {
    return 'Invalid JSON'
  }
  const parsed = input.safeParse(args)
  if (!parsed.success) return 'Expected a positive integer id'
  const { id } = parsed.data
  return notes.get(id) ?? `No note with id ${id}`
}

export async function ask(next: Next, maxTurns: number) {
  const messages: Message[] = [
    { role: 'user', content: 'Read note 9. If it is missing, read note 2 instead. What does it say?' },
  ]
  for (let turn = 1; turn <= maxTurns; turn++) {
    const reply = await next(messages)
    messages.push(reply)
    if (!reply.tool_calls?.length) return { outcome: 'answered', messages }

    for (const call of reply.tool_calls) {
      messages.push({ role: 'tool', tool_call_id: call.id, content: execute(call) })
    }
  }
  return { outcome: 'limit', messages }
}

// Hand-written replies let us study the loop without contacting a model.
function read(id: number, callId: string): Reply {
  return {
    role: 'assistant',
    content: null,
    tool_calls: [{
      id: callId,
      type: 'function',
      function: { name: 'get_note', arguments: JSON.stringify({ id }) },
    }],
  }
}

export function replay(): Next {
  const replies: Reply[] = [
    read(9, 'a'),
    read(2, 'b'),
    { role: 'assistant', content: 'Return the projector on Friday' },
  ]
  let index = 0
  return async () => replies[index++]
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { live: { type: 'boolean' } } })
  const next = values.live ? chatModel([getNote]) : replay()
  const result = await ask(next, 4)
  console.log(JSON.stringify(result, null, 2))
}
