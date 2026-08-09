import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js'
import * as http from 'http'
import { z } from 'zod'
import type { SessionManager } from './session-manager'

// ANSI/VT 이스케이프 시퀀스 제거
function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
            .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
            .replace(/\x1b[@-_][0-?]*[ -/]*[@-~]/g, '')
            .replace(/\r/g, '')
}

export class McpServerHost {
  private httpServer: http.Server | null = null
  private mcpServer: McpServer
  private transports = new Map<string, SSEServerTransport>()

  constructor(private sessionManager: SessionManager) {
    this.mcpServer = new McpServer({
      name: 'justterm-mcp',
      version: '0.1.0'
    })
    this.registerTools()
  }

  start(port: number): Promise<void> {
    return new Promise((resolve) => {
      this.httpServer = http.createServer((req, res) => {
        this.handleRequest(req, res)
      })
      this.httpServer.listen(port, '127.0.0.1', () => resolve())
    })
  }

  stop(): void {
    this.httpServer?.close()
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', '*')

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    if (req.url === '/sse' && req.method === 'GET') {
      const transport = new SSEServerTransport('/message', res)
      const sessionId = transport.sessionId
      this.transports.set(sessionId, transport)
      res.on('close', () => this.transports.delete(sessionId))
      this.mcpServer.connect(transport)
      return
    }

    if (req.url?.startsWith('/message') && req.method === 'POST') {
      const url = new URL(req.url, 'http://localhost')
      const sessionId = url.searchParams.get('sessionId') ?? ''
      const transport = this.transports.get(sessionId)
      if (!transport) {
        res.writeHead(404)
        res.end()
        return
      }
      let body = ''
      req.on('data', (chunk) => (body += chunk))
      req.on('end', () => {
        transport.handlePostMessage(req, res, JSON.parse(body))
      })
      return
    }

    res.writeHead(404)
    res.end()
  }

  private registerTools(): void {
    this.mcpServer.tool('list_sessions', 'List all active terminal sessions', {}, async () => {
      const sessions = this.sessionManager.listSessions().map((s) => ({
        id: s.id,
        type: s.config.type,
        host: s.config.host,
        port: s.config.port,
        status: s.status,
        createdAt: s.createdAt
      }))
      return { content: [{ type: 'text', text: JSON.stringify(sessions, null, 2) }] }
    })

    this.mcpServer.tool(
      'create_session',
      'Create a new SSH or Telnet session',
      {
        type: z.enum(['ssh', 'telnet']),
        host: z.string(),
        port: z.number().int(),
        username: z.string().optional(),
        password: z.string().optional(),
        privateKey: z.string().optional()
      },
      async (args) => {
        try {
          const id = await this.sessionManager.createSession(args as any)
          return { content: [{ type: 'text', text: JSON.stringify({ sessionId: id }) }] }
        } catch (err: any) {
          return {
            content: [{ type: 'text', text: `Error: ${err.message}` }],
            isError: true
          }
        }
      }
    )

    this.mcpServer.tool(
      'close_session',
      'Close a terminal session',
      { sessionId: z.string() },
      async ({ sessionId }) => {
        this.sessionManager.closeSession(sessionId)
        return { content: [{ type: 'text', text: 'Session closed' }] }
      }
    )

    this.mcpServer.tool(
      'send_input',
      'Send raw input to a terminal session',
      { sessionId: z.string(), data: z.string() },
      async ({ sessionId, data }) => {
        this.sessionManager.sendInput(sessionId, data)
        return { content: [{ type: 'text', text: 'Input sent' }] }
      }
    )

    this.mcpServer.tool(
      'exec',
      'Send a command and return only the output produced after the command was sent (delta capture). Appends newline automatically.',
      {
        sessionId: z.string(),
        command: z.string(),
        timeout: z.number().int().default(3000)
      },
      async ({ sessionId, command, timeout }) => {
        const beforeLen = this.sessionManager.getOutputBufferLength(sessionId)
        this.sessionManager.sendInput(sessionId, command + '\r')
        await new Promise((r) => setTimeout(r, timeout))
        const newLines = this.sessionManager.readOutputFrom(sessionId, beforeLen)
        return { content: [{ type: 'text', text: stripAnsi(newLines.join('\n')) }] }
      }
    )

    this.mcpServer.tool(
      'read_output',
      'Read buffered output lines from a session',
      {
        sessionId: z.string(),
        lines: z.number().int().default(100)
      },
      async ({ sessionId, lines }) => {
        const output = this.sessionManager.readOutput(sessionId, lines)
        return { content: [{ type: 'text', text: stripAnsi(output.join('\n')) }] }
      }
    )

    this.mcpServer.tool(
      'get_session_info',
      'Get detailed info for a session',
      { sessionId: z.string() },
      async ({ sessionId }) => {
        const session = this.sessionManager.getSession(sessionId)
        if (!session) {
          return {
            content: [{ type: 'text', text: 'Session not found' }],
            isError: true
          }
        }
        return { content: [{ type: 'text', text: JSON.stringify(session, null, 2) }] }
      }
    )
  }
}
