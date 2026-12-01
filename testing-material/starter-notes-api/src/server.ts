import { createNotesApp } from './notes.ts';

const port = Number(process.env.PORT ?? 3001);
const server = createNotesApp();

server.listen(port, () => {
  console.log(`Notes API listening on http://localhost:${port}`);
});
