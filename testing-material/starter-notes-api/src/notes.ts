import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
}

export interface CreateNoteInput {
  title: string;
  content?: string;
  tags?: string[];
}

export class NotesStore {
  private notes: Note[] = [];

  list(): Note[] {
    return [...this.notes];
  }

  create(input: CreateNoteInput): Note {
    const title = input.title.trim();
    if (!title) {
      throw new Error('Title must not be empty');
    }

    const note: Note = {
      id: randomUUID(),
      title,
      content: input.content ?? '',
      tags: Array.isArray(input.tags) ? input.tags.map((t) => t.trim()).filter(Boolean) : [],
      createdAt: new Date().toISOString(),
    };

    this.notes.push(note);
    return note;
  }
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

export function createNotesApp(store = new NotesStore()) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/notes') {
      sendJson(res, 200, store.list());
      return;
    }

    if (req.method === 'POST' && url.pathname === '/notes') {
      try {
        const body = (await readJsonBody(req)) as Partial<CreateNoteInput>;
        if (typeof body.title !== 'string') {
          sendJson(res, 400, { error: 'Field "title" is required and must be a string' });
          return;
        }
        const created = store.create({
          title: body.title,
          content: typeof body.content === 'string' ? body.content : '',
          tags: Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === 'string') : [],
        });
        sendJson(res, 201, created);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid request body';
        sendJson(res, 400, { error: message });
      }
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  });
}
