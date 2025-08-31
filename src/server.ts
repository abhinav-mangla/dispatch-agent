import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ServerConfig } from './types';
import { createDispatchAgentTool } from './tools/dispatch-agent';

export class MCPServer {
  private server: Server;
  private config: ServerConfig;
  private dispatchAgentTool: ReturnType<typeof createDispatchAgentTool>;

  constructor(config: ServerConfig) {
    this.config = config;
    this.server = new Server(
      {
        name: 'dispatch-agent',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.dispatchAgentTool = createDispatchAgentTool(config);
    this.setupHandlers();
  }

  private setupHandlers(): void {
    // Handle tool listing
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: this.dispatchAgentTool.name,
            description: this.dispatchAgentTool.description,
            inputSchema: this.dispatchAgentTool.inputSchema,
          },
        ],
      };
    });

    // Handle tool execution
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      if (name === 'dispatch_agent') {
        try {
          const validatedArgs = args as Record<string, unknown>;
          if (!validatedArgs || typeof validatedArgs.message !== 'string') {
            throw new Error('Invalid arguments: message field is required and must be a string');
          }
          const result = await this.dispatchAgentTool.handler({ message: validatedArgs.message });
          return {
            content: [
              {
                type: 'text',
                text: result.result,
              },
            ],
          };
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
          return {
            content: [
              {
                type: 'text',
                text: `Error: ${errorMessage}`,
              },
            ],
            isError: true,
          };
        }
      }

      throw new Error(`Unknown tool: ${name}`);
    });
  }

  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}

export async function createAndStartServer(config: ServerConfig): Promise<MCPServer> {
  const server = new MCPServer(config);
  await server.start();
  return server;
}
