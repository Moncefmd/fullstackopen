import crypto from 'node:crypto';
import { z } from 'zod';
import { loadJsonOrEmpty, resolveSafeDataPath, saveJson } from './paths.ts';

export const NoteSchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1),
  important: z.boolean(),
  tags: z.array(z.string()),
  createdAt: z.string(),
});

export type Note = z.infer<typeof NoteSchema>;

export const NoteListSchema = z.array(NoteSchema);

export interface ListNotesFilter {
  important?: boolean;
  tag?: string;
  tags?: string[];
  limit?: number;
}

export interface CreateNoteInput {
  content: string;
  important?: boolean;
  tags?: string[];
}

export interface DeleteNoteResult {
  deleted: boolean;
  dryRun: boolean;
  note: Note;
}

export interface NotesSummary {
  total: number;
  important: number;
}

function normalizeTags(tags: string[] | undefined): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  for (const raw of tags) {
    for (const part of raw.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned.length > 0) seen.add(cleaned);
    }
  }
  return [...seen];
}

export class NotesService {
  private notes: Note[];
  private readonly filePath: string | undefined;

  constructor(options?: { dataDir?: string; fileName?: string; initialNotes?: Note[] }) {
    if (options?.dataDir && options?.fileName) {
      this.filePath = resolveSafeDataPath(options.dataDir, options.fileName);
      this.notes = loadJsonOrEmpty(this.filePath, NoteListSchema, options.initialNotes ?? []);
    } else {
      this.notes = options?.initialNotes ? NoteListSchema.parse(options.initialNotes) : [];
    }
  }

  private persist(): void {
    if (this.filePath) {
      saveJson(this.filePath, NoteListSchema, this.notes);
    }
  }

  list(filter: ListNotesFilter = {}): Note[] {
    let result = [...this.notes];
    if (filter.important !== undefined) {
      result = result.filter((n) => n.important === filter.important);
    }
    const requestedTags = normalizeTags([
      ...(filter.tag !== undefined ? [filter.tag] : []),
      ...(filter.tags ?? []),
    ]);
    if (requestedTags.length > 0) {
      result = result.filter((n) => requestedTags.every((t) => n.tags.includes(t)));
    }
    if (filter.limit !== undefined) {
      const bounded = Math.max(1, Math.min(100, filter.limit));
      result = result.slice(0, bounded);
    }
    return result;
  }

  create(input: CreateNoteInput): Note {
    const content = input.content.trim();
    if (content.length === 0) {
      throw new Error('Note content must not be empty');
    }
    const note: Note = {
      id: crypto.randomUUID().slice(0, 8),
      content,
      important: input.important ?? false,
      tags: normalizeTags(input.tags),
      createdAt: new Date().toISOString(),
    };
    this.notes.push(note);
    this.persist();
    return note;
  }

  toggleImportant(id: string): Note | undefined {
    const note = this.notes.find((n) => n.id === id);
    if (!note) return undefined;
    note.important = !note.important;
    this.persist();
    return { ...note };
  }

  delete(id: string, options?: { dryRun?: boolean }): DeleteNoteResult | undefined {
    const index = this.notes.findIndex((n) => n.id === id);
    if (index === -1) return undefined;
    const note = this.notes[index];
    if (options?.dryRun) {
      return { deleted: false, dryRun: true, note: { ...note } };
    }
    this.notes.splice(index, 1);
    this.persist();
    return { deleted: true, dryRun: false, note: { ...note } };
  }

  summary(): NotesSummary {
    return {
      total: this.notes.length,
      important: this.notes.filter((n) => n.important).length,
    };
  }
}
