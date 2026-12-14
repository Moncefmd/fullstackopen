// Copy to src/ask-notes.ts in a working copy of notes-reference.
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const client = new Client({ name: 'reading-list', version: '1.0.0' })
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [join(import.meta.dirname, 'mcp.ts'), '--read-only'],
})

await client.connect(transport)
try {
  const { tools } = await client.listTools()
  console.log(tools.map(tool => tool.name))

  const result = await client.callTool({
    name: 'list_notes',
    arguments: { tag: 'budget', limit: 1 },
  })
  console.log(result.structuredContent)
} finally {
  await client.close()
}
