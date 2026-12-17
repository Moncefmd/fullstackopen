import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask, execute, replay } from './notes.ts'

test('each request includes the preceding call and its result', async () => {
  const next = replay()
  const seen: unknown[] = []
  const result = await ask(async messages => {
    const request = messages.at(-2)
    if (request?.role === 'assistant') {
      seen.push([request.tool_calls?.[0].id, messages.at(-1)])
    }
    return next(messages)
  }, 3)

  assert.equal(result.outcome, 'answered')
  assert.deepEqual(seen, [
    ['a', { role: 'tool', tool_call_id: 'a', content: 'No note with id 9' }],
    ['b', { role: 'tool', tool_call_id: 'b', content: 'Return the projector on Friday' }],
  ])
})

test('a result on the final turn does not buy another model call', async () => {
  const result = await ask(replay(), 2)
  assert.equal(result.outcome, 'limit')
  assert.equal(result.messages.at(-1)?.role, 'tool')
})

test('the handler accepts only the tool and inputs it implements', () => {
  function run(name: string, args: string) {
    return execute({ id: 'a', type: 'function', function: { name, arguments: args } })
  }
  assert.equal(run('get_note', '{'), 'Invalid JSON')
  assert.equal(run('get_note', '{"id":"2"}'), 'Expected a positive integer id')
  assert.equal(run('delete_note', '{"id":2}'), 'Unknown tool')
})
