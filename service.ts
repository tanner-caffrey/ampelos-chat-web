/**
 * Chat Web Service
 *
 * Provides HTTP API routes for the web-based chat interface
 */

import type { AgentId } from '../../types/agent.js';
import type { BaseService, ServiceContext } from '../../types/service.js';

interface ChatWebConfig {
  enabled?: boolean;
  web_port?: number;
  use_mcp_server?: boolean;
}

interface ChatWebState extends Record<string, unknown> {
  initialized: boolean;
}

export default class ChatWebService implements BaseService {
  private agentId?: AgentId;
  private config?: ChatWebConfig;
  private context?: ServiceContext;
  private state: ChatWebState = {
    initialized: false
  };

  /**
   * Initialize the chat web service
   */
  async init(
    agentId: AgentId,
    config: Record<string, unknown>,
    context: ServiceContext
  ): Promise<void> {
    this.agentId = agentId;
    this.config = config as ChatWebConfig;
    this.context = context;

    // Restore state if available
    const savedState = await context.getDB().read<ChatWebState>();
    if (savedState) {
      this.state = savedState;
    }

    this.state.initialized = true;
    await context.getDB().write(this.state);

    console.log('[ChatWeb] Service initialized for agent:', agentId);
  }

  /**
   * Get service state
   */
  async getState(): Promise<Record<string, unknown>> {
    return this.state as Record<string, unknown>;
  }

  /**
   * Set service state
   */
  async setState(state: Record<string, unknown>): Promise<void> {
    this.state = state as ChatWebState;
    if (this.context) {
      await this.context.getDB().write(this.state);
    }
  }

  /**
   * Get configuration
   */
  getConfig(): ChatWebConfig | undefined {
    return this.config;
  }
}
