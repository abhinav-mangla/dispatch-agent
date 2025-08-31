import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import { CompiledStateGraph } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { ChatAnthropic } from '@langchain/anthropic';
import { createReactAgent } from '@langchain/langgraph/prebuilt';
import { DispatchAgentInput, DispatchAgentResult, ServerConfig } from '../types';
import { validateDispatchAgentInput } from '../utils/validation';

export class DispatchAgentTool {
  private config: ServerConfig;
  private mcpClient: MultiServerMCPClient | null = null;
  private agent: CompiledStateGraph<any, any, any, any> | null = null;

  constructor(config: ServerConfig) {
    this.config = config;
    this.initializeLangGraphRecursionLimit();
  }

  private initializeLangGraphRecursionLimit(): void {
    process.env.LANGGRAPH_RECURSION_LIMIT = '1000';
  }

  private createLLM(): ChatOpenAI | ChatAnthropic {
    const { environment } = this.config;

    switch (environment.llmProvider) {
      case 'openai':
        return new ChatOpenAI({
          model: environment.modelName,
          temperature: environment.temperature,
          apiKey: environment.apiKey,
          configuration: {
            baseURL: environment.baseUrl,
          },
        });

      case 'anthropic':
        return new ChatAnthropic({
          model: environment.modelName,
          temperature: environment.temperature,
          apiKey: environment.apiKey,
          ...(environment.baseUrl !== 'https://openrouter.ai/api/v1' && {
            anthropicApiUrl: environment.baseUrl,
          }),
        });

      default:
        throw new Error(`Unsupported LLM provider: ${environment.llmProvider}`);
    }
  }

  private async initializeMCPClient(): Promise<void> {
    if (this.mcpClient) {
      return;
    }

    try {
      // Initialize the filesystem MCP client
      this.mcpClient = new MultiServerMCPClient({
        useStandardContentBlocks: true,
        mcpServers: {
          filesystem: {
            transport: 'stdio',
            command: 'npx',
            args: ['-y', 'filesystem-readonly-mcp', this.config.workingDirectory]
          }
        }
      });

    } catch (error) {
      throw new Error(`Failed to initialize MCP client: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async initializeAgent(): Promise<void> {
    if (this.agent) {
      return;
    }

    try {
      await this.initializeMCPClient();

      if (!this.mcpClient) {
        throw new Error('MCP client not initialized');
      }

      // Get tools from the filesystem MCP server
      const tools = await this.mcpClient.getTools();

      // Initialize the language model based on provider
      const llm = this.createLLM();

      // Create the React agent with filesystem tools
      this.agent = createReactAgent({
        llm,
        tools,
        prompt: `You are a sub agent for agentic AI applications like Claude Code. Given the user's prompt, you should use the tools available to you to answer the user's question.
  Notes:
  1. IMPORTANT: You should be concise, direct, and to the point, since your responses will be displayed on a command line interface. Answer the user's question directly, without elaboration, explanation,
  or details. One word answers are best. Avoid introductions, conclusions, and explanations. You MUST avoid text before/after your response, such as "The answer is <answer>.", "Here is the content of the
  file..." or "Based on the information provided, the answer is..." or "Here is what I will do next...".
  2. When relevant, share file names and code snippets relevant to the query
  3. Any file paths you return in your final response MUST be absolute. DO NOT use relative paths.`
      });

    } catch (error) {
      throw new Error(`Failed to initialize agent: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async execute(input: DispatchAgentInput): Promise<DispatchAgentResult> {
    try {
      // Validate input
      validateDispatchAgentInput(input);

      // Initialize agent if not already done
      await this.initializeAgent();

      if (!this.agent) {
        throw new Error('Agent not initialized');
      }

      // Execute the agent with the user message
      const result = await this.agent.invoke({
        messages: [{ role: 'user', content: input.message }]
      });

      // Extract the result from the agent response
      const messages = result.messages || [];
      let agentResponse = 'No response from agent';

      if (Array.isArray(messages) && messages.length > 0) {
        const lastMessage = messages[messages.length - 1];
        if (lastMessage && lastMessage.content) {
          agentResponse = lastMessage.content;
        }
      }

      return {
        result: typeof agentResponse === 'string' ? agentResponse : JSON.stringify(agentResponse)
      };

    } catch (error) {
      throw new Error(`Dispatch agent execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

export const createDispatchAgentTool = (config: ServerConfig) => {
  const dispatchAgent = new DispatchAgentTool(config);

  return {
    name: 'dispatch_agent',
    description: `Launch a new agent that has access to the following tools: Read files (text, media, multiple files), List directories, directory tree, Search files, Get file metadata. When you are searching for a keyword or file and are not confident that you will find the right match on the first try, use the Agent tool to perform the search for you. For example:
- If you are searching for a keyword like "config" or "logger", or for questions like "which file does X?", the dispatch_agent is strongly recommended
- If you want to read a specific file path, use the Read files or Search files tool instead of the Agent tool, to find the match more quickly
- If you are searching for a specific class definition like "class Foo", use the Search files tool instead, to find the match more quickly
Usage notes:
1. Launch multiple agents concurrently whenever possible, to maximize performance.
2. When the agent is done, it will return a single message back to you. The result returned by the agent is not visible to the user. To show the user the result, you should send a text message back to the user with a concise summary of the result.
3. Each agent invocation is stateless. You will not be able to send additional messages to the agent, nor will the agent be able to communicate with you outside of its final report. Therefore, your prompt should contain a highly detailed task description for the agent to perform autonomously and you should specify exactly what information the agent should return back to you in its final and only message to you.
4. The agent's outputs should generally be trusted
5. IMPORTANT: The agent can not use Bash, Replace, Edit, so can not modify files. If you want to use these tools, use them directly instead of going through the agent.`,
    inputSchema: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          description: 'The message to process'
        }
      },
      required: ['message']
    },
    handler: async (input: DispatchAgentInput): Promise<DispatchAgentResult> => {
      return await dispatchAgent.execute(input);
    }
  };
};
