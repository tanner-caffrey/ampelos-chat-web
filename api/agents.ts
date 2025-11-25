/**
 * Agents API Handler
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AgentRegistry } from '../../../core/agent-registry.js';
import type { ServiceManager } from '../../../core/service-manager.js';
import { createAgentId } from '../../../types/agent.js';

export interface AgentInfo {
  agent_id: string;
  agent_name: string;
  enabled: boolean;
  modules: string[];
  has_letta: boolean;
  letta_agent_id?: string;
  letta_model?: string;
}

export class AgentsAPIHandler {
  constructor(
    private agentRegistry: AgentRegistry,
    private serviceManager: ServiceManager
  ) {}

  /**
   * Handle GET /api/agents - List all agents
   */
  async handleListAgents(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const enabledAgents = this.agentRegistry.getEnabledAgents();

      const agents: AgentInfo[] = [];

      for (const agent of enabledAgents) {
        const hasLetta = agent.modules.includes('letta');
        let lettaAgentId: string | undefined;
        let lettaModel: string | undefined;

        if (hasLetta) {
          try {
            const lettaService = this.serviceManager.getService(agent.agent_id, 'letta');
            if (lettaService) {
              if (typeof (lettaService as any).getLettaAgentId === 'function') {
                lettaAgentId = (lettaService as any).getLettaAgentId();
              }
              // Get the LLM model from Letta agent info
              if (typeof (lettaService as any).getAgentInfo === 'function') {
                const agentInfo = (lettaService as any).getAgentInfo();
                if (agentInfo && agentInfo.model) {
                  lettaModel = agentInfo.model;
                }
              }
            }
          } catch (error) {
            // Service not initialized yet
          }
        }

        agents.push({
          agent_id: agent.agent_id,
          agent_name: agent.agent_name,
          enabled: true,
          modules: agent.modules,
          has_letta: hasLetta,
          letta_agent_id: lettaAgentId,
          letta_model: lettaModel
        });
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ agents }));
    } catch (error) {
      console.error('[ChatWeb] Error listing agents:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to list agents',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle GET /api/agents/:agentId - Get agent details
   */
  async handleGetAgent(req: IncomingMessage, res: ServerResponse, agentId: string): Promise<void> {
    try {
      const agent = this.agentRegistry.getAgent(createAgentId(agentId));

      if (!agent) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found' }));
        return;
      }

      const hasLetta = agent.modules.includes('letta');
      let lettaAgentId: string | undefined;
      let lettaModel: string | undefined;

      if (hasLetta) {
        try {
          const lettaService = this.serviceManager.getService(agent.agent_id, 'letta');
          if (lettaService) {
            if (typeof (lettaService as any).getLettaAgentId === 'function') {
              lettaAgentId = (lettaService as any).getLettaAgentId();
            }
            // Get the LLM model from Letta agent info
            if (typeof (lettaService as any).getAgentInfo === 'function') {
              const agentInfo = (lettaService as any).getAgentInfo();
              if (agentInfo && agentInfo.model) {
                lettaModel = agentInfo.model;
              }
            }
          }
        } catch (error) {
          // Service not initialized yet
        }
      }

      const agentInfo: AgentInfo = {
        agent_id: agent.agent_id,
        agent_name: agent.agent_name,
        enabled: this.agentRegistry.isEnabled(createAgentId(agentId)),
        modules: agent.modules,
        has_letta: hasLetta,
        letta_agent_id: lettaAgentId,
        letta_model: lettaModel
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(agentInfo));
    } catch (error) {
      console.error('[ChatWeb] Error getting agent:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to get agent',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle GET /api/agents/:agentId/models - List available models
   */
  async handleListModels(req: IncomingMessage, res: ServerResponse, agentId: string): Promise<void> {
    try {
      const agent = this.agentRegistry.getAgent(createAgentId(agentId));

      if (!agent) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found' }));
        return;
      }

      const hasLetta = agent.modules.includes('letta');
      if (!hasLetta) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent does not use Letta' }));
        return;
      }

      try {
        const lettaService = this.serviceManager.getService(agent.agent_id, 'letta');
        if (!lettaService || typeof (lettaService as any).listModels !== 'function') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Letta service not available' }));
          return;
        }

        const models = await (lettaService as any).listModels();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ models }));
      } catch (error) {
        console.error('[ChatWeb] Error listing models:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Failed to list models',
          message: error instanceof Error ? error.message : String(error)
        }));
      }
    } catch (error) {
      console.error('[ChatWeb] Error listing models:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to list models',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle POST /api/agents/:agentId/model - Update agent model
   */
  async handleUpdateModel(req: IncomingMessage, res: ServerResponse, agentId: string, body: unknown): Promise<void> {
    try {
      const agent = this.agentRegistry.getAgent(createAgentId(agentId));

      if (!agent) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found' }));
        return;
      }

      const hasLetta = agent.modules.includes('letta');
      if (!hasLetta) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent does not use Letta' }));
        return;
      }

      const request = body as { model?: string };
      if (!request.model) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Model is required' }));
        return;
      }

      try {
        const lettaService = this.serviceManager.getService(agent.agent_id, 'letta');
        if (!lettaService || typeof (lettaService as any).updateAgentModel !== 'function') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Letta service not available' }));
          return;
        }

        await (lettaService as any).updateAgentModel(request.model);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, model: request.model }));
      } catch (error) {
        console.error('[ChatWeb] Error updating model:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Failed to update model',
          message: error instanceof Error ? error.message : String(error)
        }));
      }
    } catch (error) {
      console.error('[ChatWeb] Error updating model:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to update model',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle POST /api/agents/:agentId/messages/clear - Clear agent messages
   */
  async handleClearMessages(req: IncomingMessage, res: ServerResponse, agentId: string): Promise<void> {
    try {
      const agent = this.agentRegistry.getAgent(createAgentId(agentId));

      if (!agent) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found' }));
        return;
      }

      const hasLetta = agent.modules.includes('letta');
      if (!hasLetta) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent does not use Letta' }));
        return;
      }

      try {
        const lettaService = this.serviceManager.getService(agent.agent_id, 'letta');
        if (!lettaService || typeof (lettaService as any).clearMessages !== 'function') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Letta service not available' }));
          return;
        }

        await (lettaService as any).clearMessages();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      } catch (error) {
        console.error('[ChatWeb] Error clearing messages:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Failed to clear messages',
          message: error instanceof Error ? error.message : String(error)
        }));
      }
    } catch (error) {
      console.error('[ChatWeb] Error clearing messages:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to clear messages',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }
}
