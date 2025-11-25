/**
 * Memory API Handler
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AgentRegistry } from '../../../core/agent-registry.js';
import type { ServiceManager } from '../../../core/service-manager.js';
import { createAgentId } from '../../../types/agent.js';

export interface MemoryBlock {
  id: string;
  label: string;
  value: string;
  limit: number;
  template_name?: string;
}

export interface MemoryResponse {
  blocks: MemoryBlock[];
}

export class MemoryAPIHandler {
  constructor(
    private agentRegistry: AgentRegistry,
    private serviceManager: ServiceManager
  ) {}

  /**
   * Handle GET /api/agents/:agentId/memory - Get agent memory blocks
   */
  async handleGetMemory(
    req: IncomingMessage,
    res: ServerResponse,
    agentId: string
  ): Promise<void> {
    try {
      console.log(`[ChatWeb Memory] Getting memory for agent: ${agentId}`);
      const typedAgentId = createAgentId(agentId);

      // Validate agent exists
      const agent = this.agentRegistry.getAgent(typedAgentId);
      if (!agent) {
        console.log(`[ChatWeb Memory] Agent not found: ${agentId}`);
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found' }));
        return;
      }

      // Check if agent has Letta module
      if (!agent.modules.includes('letta')) {
        console.log(`[ChatWeb Memory] Agent ${agentId} does not have Letta module`);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent does not have Letta module enabled' }));
        return;
      }

      // Get Letta service
      const lettaService = this.serviceManager.getService(typedAgentId, 'letta');
      if (!lettaService) {
        console.log(`[ChatWeb Memory] No Letta service for agent ${agentId}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ blocks: [] }));
        return;
      }

      // Get Letta client
      const lettaClient = (lettaService as any).getClient?.();
      const lettaAgentId = (lettaService as any).getLettaAgentId?.();

      console.log(`[ChatWeb Memory] Letta agent ID: ${lettaAgentId}`);

      if (!lettaClient || !lettaAgentId) {
        console.log(`[ChatWeb Memory] No Letta client or agent ID for ${agentId}`);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ blocks: [] }));
        return;
      }

      // Get memory blocks from Letta using the raw client
      console.log(`[ChatWeb Memory] Fetching memory blocks from Letta...`);
      const rawClient = lettaClient.getRawClient();
      const response = await rawClient.agents.blocks.list(lettaAgentId);
      const lettaBlocks = (response as any).items || response;
      console.log(`[ChatWeb Memory] Letta returned ${lettaBlocks?.length || 0} blocks`);

      const blocks: MemoryBlock[] = [];

      if (lettaBlocks && Array.isArray(lettaBlocks)) {
        for (const block of lettaBlocks) {
          blocks.push({
            id: block.id || block.label || 'unknown',
            label: block.label || block.name || 'Unknown',
            value: block.value || '',
            limit: block.limit || 0,
            template_name: block.template_name
          });
        }
      }

      console.log(`[ChatWeb Memory] Returning ${blocks.length} blocks to frontend`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ blocks }));
    } catch (error) {
      console.error('[ChatWeb] Error getting memory:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to get memory',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }

  /**
   * Handle POST /api/agents/:agentId/memory/:blockId - Update memory block
   */
  async handleUpdateMemory(
    req: IncomingMessage,
    res: ServerResponse,
    agentId: string,
    blockId: string,
    body: unknown
  ): Promise<void> {
    try {
      const typedAgentId = createAgentId(agentId);

      // Validate agent exists
      const agent = this.agentRegistry.getAgent(typedAgentId);
      if (!agent) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent not found' }));
        return;
      }

      // Check if agent has Letta module
      if (!agent.modules.includes('letta')) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Agent does not have Letta module enabled' }));
        return;
      }

      // Parse request body
      const request = body as { value: string };
      if (!request.value || typeof request.value !== 'string') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Value is required' }));
        return;
      }

      // Get Letta service
      const lettaService = this.serviceManager.getService(typedAgentId, 'letta');
      if (!lettaService) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Letta service not initialized' }));
        return;
      }

      // Get Letta client
      const lettaClient = (lettaService as any).getClient?.();
      const lettaAgentId = (lettaService as any).getLettaAgentId?.();

      if (!lettaClient || !lettaAgentId) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Letta client not available' }));
        return;
      }

      // Update memory block
      await lettaClient.updateMemoryBlock(lettaAgentId, blockId, request.value);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    } catch (error) {
      console.error('[ChatWeb] Error updating memory:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        error: 'Failed to update memory',
        message: error instanceof Error ? error.message : String(error)
      }));
    }
  }
}
