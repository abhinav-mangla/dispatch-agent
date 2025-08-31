export type LLMProvider = 'openai' | 'anthropic';

export interface EnvironmentConfig {
  apiKey: string;
  baseUrl: string;
  modelName: string;
  temperature: number;
  llmProvider: LLMProvider;
}

export interface ServerConfig {
  workingDirectory: string;
  environment: EnvironmentConfig;
}

export interface DispatchAgentInput {
  message: string;
}

export interface DispatchAgentResult {
  result: string;
}

export interface ValidationError {
  field: string;
  message: string;
}
