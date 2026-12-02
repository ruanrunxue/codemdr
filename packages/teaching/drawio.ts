import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { Diagram } from './diagrams.ts'
import { drawioCellId } from './drawio-id.ts'
import { drawioDirectory } from './drawio-paths.ts'

function label(text: string) {
  // Mermaid numeric entities keep quotes, pipes and code fragments inside the label.
  return text.replace(/[^\p{L}\p{N} ]/gu, (c) => '#' + c.codePointAt(0) + ';')
}

export async function drawioXml(graph: Diagram): Promise<string> {
  const lines = ['flowchart LR']
  for (const node of graph.nodes)
    lines.push(drawioCellId(node.id) + '["' + label(node.title) + '"]')
  for (const edge of graph.edges) {
    const caption = label(edge.label + (edge.uncertain ? '（待确认）' : ''))
    const arrow = edge.uncertain ? ' -.->' : ' -->'
    lines.push(
      drawioCellId(edge.from) +
        arrow +
        (caption ? '|' + caption + '|' : '') +
        ' ' +
        drawioCellId(edge.to),
    )
  }
  // shadcn/ui Neutral colors for exported diagrams as well as the course viewer.
  lines.push(
    'classDef default fill:#f5f5f5,stroke:#737373,color:#171717',
    'linkStyle default stroke:#737373,color:#171717',
  )
  const client = new Client({ name: 'codemdr', version: '0.1.0' })
  const cwd = join(drawioDirectory, 'mcp-app-server')
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['src/index.js', '--stdio'],
        cwd,
        stderr: 'ignore',
      }),
    )
    const result = await client.callTool({
      name: 'create_diagram',
      arguments: { mermaid: lines.join('\n') },
    })
    const first = Array.isArray(result.content) ? result.content[0] : undefined
    if (first?.type !== 'text' || typeof first.text !== 'string')
      throw Error('本地 draw.io MCP 未返回图形')
    if (result.isError) throw Error(first.text)
    const { xml } = JSON.parse(first.text)
    if (typeof xml !== 'string' || !xml.startsWith('<mxGraphModel'))
      throw Error('本地 draw.io MCP 未返回可编辑的图形')
    return xml
  } finally {
    await client.close()
  }
}
