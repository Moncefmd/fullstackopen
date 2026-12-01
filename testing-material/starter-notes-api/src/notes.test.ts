import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createNotesApp, NotesStore } from './notes.ts';

async function withServer(fn: (baseUrl: string) => Promise<void>) {
  const server = createNotesApp(new NotesStore());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('GET /notes returns an empty array initially', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/notes`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);
  });
});

test('POST /notes creates a note and returns 201', async () => {
  await withServer(async (baseUrl) => {
    const createRes = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Read Chapter 3',
        content: 'Practice deterministic verification',
        tags: ['course', 'agents'],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { id: string; title: string; tags: string[] };
    assert.ok(created.id);
    assert.equal(created.title, 'Read Chapter 3');
    assert.deepEqual(created.tags, ['course', 'agents']);

    const listRes = await fetch(`${baseUrl}/notes`);
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as unknown[];
    assert.equal(list.length, 1);
  });
});

test('POST /notes rejects an empty title with 400', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(res.status, 400);
  });
});
