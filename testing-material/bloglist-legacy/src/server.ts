import path from 'node:path';
import { createApp } from './app.ts';
import { createDatabase, seedDatabase } from './db.ts';

const dbPath = path.resolve(import.meta.dirname, '..', 'bloglist.db');
const db = createDatabase(dbPath);
seedDatabase(db);

const port = Number(process.env.PORT ?? 3003);
const app = createApp(db);

app.listen(port, () => {
  console.log(`Bloglist server running on http://localhost:${port}`);
});
