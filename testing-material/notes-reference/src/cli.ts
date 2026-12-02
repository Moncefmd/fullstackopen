import { parseArgs } from 'node:util';
import { NotesService } from './notes-service.ts';

const HELP_TEXT = `Usage: node src/cli.ts <command> [options]

Commands:
  list    [--important true|false] [--tag <tag>] [--limit <n>] [--json]
  add     --content "<text>" [--important] [--tag <tag>] [--json]
  delete  --id <id> [--dry-run] [--json]

Environment:
  NOTES_DATA_DIR   Allowed directory for JSON persistence (optional)
  NOTES_FILE       File name inside NOTES_DATA_DIR (default: notes.json)

Examples:
  node src/cli.ts add --content "Review PR #1" --important --tag review --json
  node src/cli.ts list --tag review --limit 10 --json
  node src/cli.ts delete --id a1b2c3d4 --dry-run --json`;

function parseBooleanOption(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new Error(`Expected "true" or "false", got: ${raw}`);
}

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h', default: false },
      json: { type: 'boolean', default: false },
      content: { type: 'string' },
      important: { type: 'string' },
      tag: { type: 'string', multiple: true },
      limit: { type: 'string' },
      id: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
  });

  const command = positionals[0];
  if (values.help || !command) {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  const dataDir = process.env.NOTES_DATA_DIR;
  const fileName = process.env.NOTES_FILE ?? 'notes.json';
  const service = dataDir ? new NotesService({ dataDir, fileName }) : new NotesService();

  if (command === 'list') {
    const important = parseBooleanOption(values.important);
    const limit = values.limit !== undefined ? Number(values.limit) : undefined;
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
      throw new Error(`Invalid --limit value: ${values.limit}`);
    }
    const notes = service.list({ important, tag: values.tag?.[0], limit });
    if (values.json) {
      console.log(JSON.stringify({ notes }));
    } else {
      for (const note of notes) {
        const star = note.important ? '*' : ' ';
        const tags = note.tags.length > 0 ? ` [${note.tags.join(', ')}]` : '';
        console.log(`${note.id} [${star}] ${note.content}${tags}`);
      }
    }
    return;
  }

  if (command === 'add') {
    if (!values.content) {
      throw new Error('Missing required option: --content');
    }
    const important = parseBooleanOption(values.important) ?? false;
    const note = service.create({
      content: values.content,
      important,
      tags: values.tag,
    });
    if (values.json) {
      console.log(JSON.stringify({ note }));
    } else {
      console.log(`Created note ${note.id}: ${note.content}`);
    }
    return;
  }

  if (command === 'delete') {
    if (!values.id) {
      throw new Error('Missing required option: --id');
    }
    const result = service.delete(values.id, { dryRun: values['dry-run'] });
    if (!result) {
      throw new Error(`Note not found: ${values.id}`);
    }
    if (values.json) {
      console.log(JSON.stringify(result));
    } else if (result.dryRun) {
      console.log(`[dry-run] Would delete note ${result.note.id}: ${result.note.content}`);
    } else {
      console.log(`Deleted note ${result.note.id}`);
    }
    return;
  }

  throw new Error(`Unknown command: ${command}. Run with --help for usage.`);
}

try {
  main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Error: ${message}`);
  process.exit(1);
}
