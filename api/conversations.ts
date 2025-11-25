/**
 * Conversations API Handler
 *
 * Handles HTTP requests for multi-agent conversations
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AgentRegistry } from '../../../core/agent-registry.js';
import type { ServiceManager } from '../../../core/service-manager.js';
import { createAgentId } from '../../../types/agent.js';
import type {
  CreateConversationRequest,
  SendConversationMessageRequest,
  AddParticipantRequest
} from '../../multi-agent-chat/types.js';
import type MultiAgentChatService from '../../multi-agent-chat/service.js';

export interface CreateConversationAPIRequest {
  name: string;
  participants: string[]; // Agent IDs
  settings?: {
    max_turns?: number;
    max_duration_ms?: number;
    require_user_approval?: boolean;
  };
}

export interface SendConversationMessageAPIRequest {
  text: string;
  target_agent_id?: string;
}

export interface AddParticipantAPIRequest {
  agent_id: string;
}

export class ConversationsAPIHandler {
  constructor(
    private agentRegistry: AgentRegistry,
    private serviceManager: ServiceManager
  ) {}

  /**
   * Get multi-agent-chat service for any agent (service is shared)
   */
  private async getMultiAgentChatService(): Promise<MultiAgentChatService> {
    // Get the first enabled agent that has the multi-agent-chat module
    const enabledAgents = this.agentRegistry.getEnabledAgents();
    if (enabledAgents.length === 0) {
      throw new Error('No enabled agents found');
    }

    // Find an agent with multi-agent-chat module
    let agentWithService = enabledAgents.find(agent => 
      agent.modules.includes('multi-agent-chat')
    );

    if (!agentWithService) {
      throw new Error('No agent has multi-agent-chat module enabled');
    }

    const agentId = agentWithService.agent_id;
    let service = this.serviceManager.getService(agentId, 'multi-agent-chat') as MultiAgentChatService;
    
    // Try to initialize if not found
    if (!service) {
      try {
        await this.serviceManager.initializeService(agentId, 'multi-agent-chat');
        service = this.serviceManager.getService(agentId, 'multi-agent-chat') as MultiAgentChatService;
      } catch (error) {
        throw new Error(`Failed to initialize multi-agent-chat service: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (!service) {
      throw new Error('Multi-agent-chat service not initialized');
    }

    // Ensure ServiceManager is set
    if (typeof (service as any).setServiceManager === 'function') {
      (service as any).setServiceManager(this.serviceManager, this.agentRegistry);
    }

    return service;
  }

  /**
   * Handle POST /api/conversations - Create conversation
   */
  async handleCreateConversation(
    req: IncomingMessage,
    res: ServerResponse,
    body: unknown
  ): Promise<void> {
    try {
      const request = body as CreateConversationAPIRequest;

      if (!request.name || typeof request.name !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Conversation name is required' }));
        return;
      }

      // Input validation: enforce maximum conversation name length
      const MAX_NAME_LENGTH = 200;
      if (request.name.length > MAX_NAME_LENGTH) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Conversation name exceeds maximum length of ${MAX_NAME_LENGTH} characters` }));
        return;
      }

      if (!request.participants || !Array.isArray(request.participants) || request.participants.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'At least one participant is required' }));
        return;
      }

      // Validate all participants exist and are enabled
      const participantIds = request.participants.map(id => createAgentId(id));
      for (const agentId of participantIds) {
        const agent = this.agentRegistry.getAgent(agentId);
        if (!agent) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Agent ${agentId} not found` }));
          return;
        }
        if (!this.agentRegistry.isEnabled(agentId)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Agent ${agentId} is not enabled` }));
          return;
        }
        if (!agent.modules.includes('letta')) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Agent ${agentId} does not have Letta module` }));
          return;
        }
      }

      const service = await this.getMultiAgentChatService();
      const conversation = await service.createConversation(
        {
          name: request.name,
          participants: participantIds,
          settings: request.settings
        },
        'user' // TODO: Get actual user ID from session/auth
      );

      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ conversation }));
    } catch (error) {
      console.error('[ConversationsAPI] Error creating conversation:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to create conversation',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle GET /api/conversations - List conversations
   */
  async handleListConversations(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    try {
      const service = await this.getMultiAgentChatService();
      const conversations = await service.listConversations();

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ conversations }));
    } catch (error) {
      console.error('[ConversationsAPI] Error listing conversations:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to list conversations',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle GET /api/conversations/:conversationId - Get conversation
   */
  async handleGetConversation(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string
  ): Promise<void> {
    try {
      const service = await this.getMultiAgentChatService();
      const conversation = await service.getConversation(conversationId);

      if (!conversation) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Conversation not found' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ conversation }));
    } catch (error) {
      console.error('[ConversationsAPI] Error getting conversation:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to get conversation',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle POST /api/conversations/:conversationId/messages - Send message
   */
  async handleSendMessage(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string,
    body: unknown
  ): Promise<void> {
    try {
      const request = body as SendConversationMessageAPIRequest;

      if (!request.text || typeof request.text !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Message text is required' }));
        return;
      }

      // Input validation: enforce maximum message length
      const MAX_MESSAGE_LENGTH = 1024 * 1024; // 1MB
      if (request.text.length > MAX_MESSAGE_LENGTH) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Message text exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters` }));
        return;
      }

      const service = await this.getMultiAgentChatService();
      const messages = await service.sendMessage(
        conversationId,
        {
          text: request.text,
          target_agent_id: request.target_agent_id ? createAgentId(request.target_agent_id) : undefined
        },
        'user'
      );

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messages }));
    } catch (error) {
      console.error('[ConversationsAPI] Error sending message:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to send message',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle GET /api/conversations/:conversationId/messages - Get messages
   */
  async handleGetMessages(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string
  ): Promise<void> {
    try {
      const service = await this.getMultiAgentChatService();
      const conversation = await service.getConversation(conversationId);

      if (!conversation) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Conversation not found' }));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messages: conversation.messages }));
    } catch (error) {
      console.error('[ConversationsAPI] Error getting messages:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to get messages',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle POST /api/conversations/:conversationId/participants - Add participant
   */
  async handleAddParticipant(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string,
    body: unknown
  ): Promise<void> {
    try {
      const request = body as AddParticipantAPIRequest;

      if (!request.agent_id || typeof request.agent_id !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent ID is required' }));
        return;
      }

      const agentId = createAgentId(request.agent_id);
      const agent = this.agentRegistry.getAgent(agentId);
      if (!agent || !this.agentRegistry.isEnabled(agentId)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found or not enabled' }));
        return;
      }

      const service = await this.getMultiAgentChatService();
      const conversation = await service.addParticipant(conversationId, { agent_id: agentId });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ conversation }));
    } catch (error) {
      console.error('[ConversationsAPI] Error adding participant:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to add participant',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle DELETE /api/conversations/:conversationId/participants/:agentId - Remove participant
   */
  async handleRemoveParticipant(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string,
    agentId: string
  ): Promise<void> {
    try {
      const typedAgentId = createAgentId(agentId);
      const service = await this.getMultiAgentChatService();
      const conversation = await service.removeParticipant(conversationId, typedAgentId);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ conversation }));
    } catch (error) {
      console.error('[ConversationsAPI] Error removing participant:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to remove participant',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle POST /api/conversations/:conversationId/approve - Approve next turn
   */
  async handleApproveNextTurn(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string
  ): Promise<void> {
    try {
      const service = await this.getMultiAgentChatService();
      const messages = await service.approveNextTurn(conversationId);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ messages }));
    } catch (error) {
      console.error('[ConversationsAPI] Error approving turn:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to approve turn',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle DELETE /api/conversations/:conversationId - Delete conversation
   */
  async handleDeleteConversation(
    req: IncomingMessage,
    res: ServerResponse,
    conversationId: string
  ): Promise<void> {
    try {
      const service = await this.getMultiAgentChatService();
      await service.deleteConversation(conversationId);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    } catch (error) {
      console.error('[ConversationsAPI] Error deleting conversation:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to delete conversation',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }
}

