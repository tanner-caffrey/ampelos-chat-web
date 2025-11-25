/**
 * Chat Web API Router
 *
 * Routes HTTP requests to the appropriate handlers
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AgentRegistry } from '../../../core/agent-registry.js';
import type { ServiceManager } from '../../../core/service-manager.js';
import { AgentsAPIHandler } from './agents.js';
import { MessagesAPIHandler } from './messages.js';
import { MemoryAPIHandler } from './memory.js';
import { ConversationsAPIHandler } from './conversations.js';

export class ChatWebAPIRouter {
  private agentsHandler: AgentsAPIHandler;
  private messagesHandler: MessagesAPIHandler;
  private memoryHandler: MemoryAPIHandler;
  private conversationsHandler: ConversationsAPIHandler;

  constructor(
    agentRegistry: AgentRegistry,
    serviceManager: ServiceManager
  ) {
    this.agentsHandler = new AgentsAPIHandler(agentRegistry, serviceManager);
    this.messagesHandler = new MessagesAPIHandler(agentRegistry, serviceManager);
    this.memoryHandler = new MemoryAPIHandler(agentRegistry, serviceManager);
    this.conversationsHandler = new ConversationsAPIHandler(agentRegistry, serviceManager);
  }

  /**
   * Route an API request
   */
  async route(req: IncomingMessage, res: ServerResponse, body?: unknown): Promise<boolean> {
    const url = req.url || '';
    const method = req.method || 'GET';

    console.log(`[ChatWeb API] ${method} ${url}`);

    // Parse URL path
    const path = url.split('?')[0];
    const pathParts = path.split('/').filter(Boolean);

    // Check if this is an API request
    if (pathParts[0] !== 'api') {
      return false; // Not an API request
    }

    // Route to appropriate handler
    if (pathParts[1] === 'agents') {
      if (pathParts.length === 2) {
        // GET /api/agents
        if (method === 'GET') {
          await this.agentsHandler.handleListAgents(req, res);
          return true;
        }
      } else if (pathParts.length === 3) {
        // GET /api/agents/:agentId
        const agentId = decodeURIComponent(pathParts[2]);
        if (method === 'GET') {
          await this.agentsHandler.handleGetAgent(req, res, agentId);
          return true;
        }
      } else if (pathParts.length === 4) {
        const agentId = decodeURIComponent(pathParts[2]);
        const resource = pathParts[3];

        if (resource === 'models') {
          // GET /api/agents/:agentId/models
          if (method === 'GET') {
            await this.agentsHandler.handleListModels(req, res, agentId);
            return true;
          }
        } else if (resource === 'model') {
          // POST /api/agents/:agentId/model
          if (method === 'POST') {
            await this.agentsHandler.handleUpdateModel(req, res, agentId, body);
            return true;
          }
        } else if (resource === 'messages') {
          // GET /api/agents/:agentId/messages
          if (method === 'GET') {
            await this.messagesHandler.handleGetMessages(req, res, agentId);
            return true;
          }
          // POST /api/agents/:agentId/messages
          else if (method === 'POST') {
            await this.messagesHandler.handleSendMessage(req, res, agentId, body);
            return true;
          }
        } else if (resource === 'memory') {
          // GET /api/agents/:agentId/memory
          if (method === 'GET') {
            await this.memoryHandler.handleGetMemory(req, res, agentId);
            return true;
          }
        }
      } else if (pathParts.length === 5) {
        const agentId = decodeURIComponent(pathParts[2]);
        const resource = pathParts[3];
        const subResource = pathParts[4];

        if (resource === 'messages' && subResource === 'stream') {
          // POST /api/agents/:agentId/messages/stream - Streaming message endpoint
          if (method === 'POST') {
            await this.messagesHandler.handleSendMessageStream(req, res, agentId, body);
            return true;
          }
        } else if (resource === 'messages' && subResource === 'clear') {
          // POST /api/agents/:agentId/messages/clear - Clear agent messages
          if (method === 'POST') {
            await this.agentsHandler.handleClearMessages(req, res, agentId);
            return true;
          }
        } else if (resource === 'memory') {
          // POST /api/agents/:agentId/memory/:blockId
          const blockId = decodeURIComponent(subResource);
          if (method === 'POST') {
            await this.memoryHandler.handleUpdateMemory(req, res, agentId, blockId, body);
            return true;
          }
        }
      }
    } else if (pathParts[1] === 'conversations') {
      if (pathParts.length === 2) {
        // GET /api/conversations
        if (method === 'GET') {
          await this.conversationsHandler.handleListConversations(req, res);
          return true;
        }
        // POST /api/conversations
        else if (method === 'POST') {
          await this.conversationsHandler.handleCreateConversation(req, res, body);
          return true;
        }
      } else if (pathParts.length === 3) {
        const conversationId = decodeURIComponent(pathParts[2]);
        // GET /api/conversations/:conversationId
        if (method === 'GET') {
          await this.conversationsHandler.handleGetConversation(req, res, conversationId);
          return true;
        }
        // DELETE /api/conversations/:conversationId
        else if (method === 'DELETE') {
          await this.conversationsHandler.handleDeleteConversation(req, res, conversationId);
          return true;
        }
      } else if (pathParts.length === 4) {
        const conversationId = decodeURIComponent(pathParts[2]);
        const resource = pathParts[3];

        if (resource === 'messages') {
          // GET /api/conversations/:conversationId/messages
          if (method === 'GET') {
            await this.conversationsHandler.handleGetMessages(req, res, conversationId);
            return true;
          }
          // POST /api/conversations/:conversationId/messages
          else if (method === 'POST') {
            await this.conversationsHandler.handleSendMessage(req, res, conversationId, body);
            return true;
          }
        } else if (resource === 'participants') {
          // POST /api/conversations/:conversationId/participants
          if (method === 'POST') {
            await this.conversationsHandler.handleAddParticipant(req, res, conversationId, body);
            return true;
          }
        } else if (resource === 'approve') {
          // POST /api/conversations/:conversationId/approve
          if (method === 'POST') {
            await this.conversationsHandler.handleApproveNextTurn(req, res, conversationId);
            return true;
          }
        }
      } else if (pathParts.length === 5) {
        const conversationId = decodeURIComponent(pathParts[2]);
        const resource = pathParts[3];
        const agentId = decodeURIComponent(pathParts[4]);

        if (resource === 'participants') {
          // DELETE /api/conversations/:conversationId/participants/:agentId
          if (method === 'DELETE') {
            await this.conversationsHandler.handleRemoveParticipant(req, res, conversationId, agentId);
            return true;
          }
        }
      }
    }

    // Route not found
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'API endpoint not found' }));
    return true;
  }
}
