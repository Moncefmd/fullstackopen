// Copy to src/check-preview.test.ts in a working copy of notes-reference.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NotesService } from './notes-service.ts'

void test('preview leaves the note available to a later request', () => {
  const service = new NotesService()
  const note = service.create({ content: 'Return the projector' })
  const result = service.delete(note.id, { dryRun: true })

  assert.equal(result?.deleted, false)
  assert.equal(result?.note.id, note.id)
  assert.deepEqual(service.list().map(n => n.id), [note.id])
})
