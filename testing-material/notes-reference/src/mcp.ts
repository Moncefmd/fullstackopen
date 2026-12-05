import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { NoteSchema, NotesService } from './notes-service.ts';

export function createNotesMcpServer(
  service: NotesService,
  options?: { readOnly?: boolean },
): McpServer {
  const server = new McpServer({
    name: 'notes-reference-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'list_notes',
    {
      description: 'List notes with optional importance, exact tag, and limit filters.',
      inputSchema: z.object({
        important: z.boolean().optional(),
        tag: z.string().optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }),
      outputSchema: z.object({
        notes: z.array(NoteSchema),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ important, tag, limit }) => {
      const notes = service.list({ important, tag, limit });
      return {
        content: [{ type: 'text', text: JSON.stringify({ notes }) }],
        structuredContent: { notes },
      };
    },
  );

  if (!options?.readOnly) {
    server.registerTool(
      'create_note',
      {
        description: 'Create a new note with optional importance flag and tags.',
        inputSchema: z.object({
          content: z.string().min(1),
          important: z.boolean().optional(),
          tags: z.array(z.string()).optional(),
        }),
        outputSchema: z.object({
          note: NoteSchema,
        }),
      },
      ({ content, important, tags }) => {
        const note = service.create({ content, important, tags });
        return {
          content: [{ type: 'text', text: JSON.stringify({ note }) }],
          structuredContent: { note },
        };
      },
    );

    server.registerTool(
      'toggle_important',
      {
        description: 'Toggle the important flag on an existing note by ID.',
        inputSchema: z.object({
          id: z.string().min(1),
        }),
        outputSchema: z.object({
          note: NoteSchema,
        }),
      },
      ({ id }) => {
        const note = service.toggleImportant(id);
        if (!note) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Note not found: ${id}` }],
          };
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ note }) }],
          structuredContent: { note },
        };
      },
    );

    server.registerTool(
      'delete_note',
      {
        description: 'Delete a note by ID, or preview deletion with dryRun: true.',
        inputSchema: z.object({
          id: z.string().min(1),
          dryRun: z.boolean().optional(),
        }),
        outputSchema: z.object({
          deleted: z.boolean(),
          dryRun: z.boolean(),
          note: NoteSchema,
        }),
        annotations: { destructiveHint: true },
      },
      ({ id, dryRun }) => {
        const result = service.delete(id, { dryRun });
        if (!result) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Note not found: ${id}` }],
          };
        }
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
        };
      },
    );
  }

  server.registerResource(
    'notes-summary',
    'notes://summary',
    {
      description: 'Summary counts of total and important notes.',
      mimeType: 'application/json',
    },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(service.summary()),
        },
      ],
    }),
  );

  return server;
}

if (import.meta.main) {
  const dataDir = process.env.NOTES_DATA_DIR;
  const fileName = process.env.NOTES_FILE ?? 'notes.json';
  const readOnly = process.argv.includes('--read-only');
  const service = dataDir ? new NotesService({ dataDir, fileName }) : new NotesService();
  const server = createNotesMcpServer(service, { readOnly });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`Notes MCP stdio server connected (${readOnly ? 'read-only' : 'read-write'} mode)`);
}
