import { createMcpExpressApp } from '@modelcontextprotocol/express';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import type { NextFunction, Request, Response } from 'express';
import { createNotesMcpServer } from './mcp.ts';
import { NotesService } from './notes-service.ts';

function requireBearerToken(expectedToken: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Bearer token' });
      return;
    }
    const token = auth.slice(7).trim();
    if (token !== expectedToken) {
      res.status(401).json({ error: 'Invalid Bearer token' });
      return;
    }
    next();
  };
}

export function createNotesMcpHttpApp(
  service: NotesService,
  options?: { authToken?: string; allowedHosts?: string[] },
) {
  const authToken = options?.authToken ?? process.env.MCP_AUTH_TOKEN;
  if (!authToken) {
    throw new Error('MCP_AUTH_TOKEN is required to start the Streamable HTTP MCP server');
  }

  // Note: allowedHosts expects portless hostnames (validateHostHeader strips the port)
  const app = createMcpExpressApp({
    allowedHosts: options?.allowedHosts ?? ['localhost', '127.0.0.1'],
  });

  app.post('/mcp', requireBearerToken(authToken), async (req, res) => {
    const server = createNotesMcpServer(service);
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('MCP HTTP error:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal MCP server error' });
      }
    }
  });

  return app;
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? '3005');
  const dataDir = process.env.NOTES_DATA_DIR;
  const fileName = process.env.NOTES_FILE ?? 'notes.json';
  const service = dataDir ? new NotesService({ dataDir, fileName }) : new NotesService();
  const app = createNotesMcpHttpApp(service);
  app.listen(port, '127.0.0.1', () => {
    console.error(`Notes Streamable HTTP MCP listening on http://127.0.0.1:${port}/mcp`);
  });
}
