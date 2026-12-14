import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chatModel } from './model.ts'
import { ask, getNote } from './notes.ts'

test('the first request goes to local Ministral without a key or tools', async t => {
  t.mock.property(process, 'env', {})
  const message = { role: 'assistant', content: 'Please provide the file.' }
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    const request = new Request(url, options)
    assert.equal(request.url, 'http://127.0.0.1:11434/v1/chat/completions')
    assert.equal(request.headers.has('Authorization'), false)
    assert.deepEqual(await request.json(), {
      model: 'ministral-3:8b',
      messages: [{ role: 'user', content: 'Read blogs.ts' }],
      stream: false,
    })
    return Response.json({ choices: [{ message }] })
  })

  const next = chatModel()
  assert.deepEqual(await next([{ role: 'user', content: 'Read blogs.ts' }]), message)
})

test('the API key stays in the header and the tool call survives the round trip', async t => {
  t.mock.property(process, 'env', {
    PART15_BASE_URL: 'https://api.example/v1beta/openai/',
    PART15_MODEL: 'gemini-3.5-flash-lite',
    PART15_API_KEY: 'test-key',
  })
  const call = {
    id: 'a', type: 'function',
    function: { name: 'get_note', arguments: '{"id":2}' },
    extra_content: { signature: 'from the provider' },
  }
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    const request = new Request(url, options)
    assert.equal(request.url, 'https://api.example/v1beta/openai/chat/completions')
    assert.equal(request.headers.get('Authorization'), 'Bearer test-key')
    const body = await request.json()
    assert.equal(body.model, 'gemini-3.5-flash-lite')
    assert.deepEqual(body.tools, [getNote])
    assert.equal(JSON.stringify(body).includes('test-key'), false)
    if (body.messages.length === 1) {
      return Response.json({ choices: [{ message: { role: 'assistant', tool_calls: [call] } }] })
    }
    assert.deepEqual(body.messages[1].tool_calls, [call])
    assert.equal(body.messages[2].tool_call_id, call.id)
    const message = { role: 'assistant', content: body.messages[2].content }
    return Response.json({ choices: [{ message }] })
  })

  const result = await ask(chatModel([getNote]), 2)
  assert.equal(result.outcome, 'answered')
  assert.equal(result.messages.at(-1)?.content, 'Return the projector on Friday')
})

test('a remote API key requires HTTPS', t => {
  t.mock.property(process, 'env', {
    PART15_BASE_URL: 'http://api.example/v1',
    PART15_API_KEY: 'test-key',
  })
  assert.throws(() => chatModel(), /HTTPS/)
})
