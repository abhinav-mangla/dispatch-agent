#!/usr/bin/env node

import { createAndStartServer } from './server';
import { validateWorkingDirectory, validateEnvironment } from './utils/validation';
import { ServerConfig } from './types';

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  // Check for working directory argument
  if (args.length === 0) {
    console.error('Error: Missing working directory argument');
    process.exit(1);
  }

  if (args.length > 1) {
    console.error('Error: Too many arguments provided');
    process.exit(1);
  }

  const workingDirectory = args[0];

  try {
    // Validate working directory
    validateWorkingDirectory(workingDirectory);

    // Validate environment variables
    const environment = validateEnvironment();

    // Create server configuration
    const config: ServerConfig = {
      workingDirectory,
      environment,
    };

    // Start the MCP server
    await createAndStartServer(config);

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    console.error(`Error: ${errorMessage}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}
