import { existsSync, statSync } from 'fs';
import { EnvironmentConfig, ValidationError, LLMProvider } from '../types';

export function validateWorkingDirectory(workingDir: string): void {
  if (!workingDir) {
    throw new Error('Working directory is required');
  }

  if (!existsSync(workingDir)) {
    throw new Error(`Working directory does not exist: ${workingDir}`);
  }

  const stats = statSync(workingDir);
  if (!stats.isDirectory()) {
    throw new Error(`Path is not a directory: ${workingDir}`);
  }
}

export function validateEnvironment(): EnvironmentConfig {
  const errors: ValidationError[] = [];
  
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    errors.push({ field: 'API_KEY', message: 'API_KEY environment variable is required' });
  }

  // Validate LLM provider with default to 'openai'
  const llmProviderStr = process.env.LLM_PROVIDER || 'openai';
  const validProviders: LLMProvider[] = ['openai', 'anthropic'];
  if (!validProviders.includes(llmProviderStr as LLMProvider)) {
    errors.push({ field: 'LLM_PROVIDER', message: 'LLM_PROVIDER must be either "openai" or "anthropic"' });
  }
  const llmProvider = llmProviderStr as LLMProvider;

  const baseUrl = process.env.BASE_URL || 'https://openrouter.ai/api/v1';
  const modelName = process.env.MODEL_NAME || 'openai/gpt-4o-mini';
  
  const temperatureStr = process.env.TEMPERATURE || '0';
  const temperature = parseFloat(temperatureStr);
  if (isNaN(temperature) || temperature < 0 || temperature > 2) {
    errors.push({ field: 'TEMPERATURE', message: 'TEMPERATURE must be a number between 0 and 2' });
  }

  if (errors.length > 0) {
    const errorMessages = errors.map(err => `${err.field}: ${err.message}`).join('\n');
    throw new Error(`Environment validation failed:\n${errorMessages}`);
  }

  return {
    apiKey: apiKey!,
    baseUrl,
    modelName,
    temperature,
    llmProvider
  };
}

export function validateDispatchAgentInput(input: any): void {
  if (!input || typeof input !== 'object') {
    throw new Error('Input must be an object');
  }

  if (!input.message || typeof input.message !== 'string') {
    throw new Error('Input must contain a message field of type string');
  }

  if (input.message.trim().length === 0) {
    throw new Error('Message cannot be empty');
  }
}
