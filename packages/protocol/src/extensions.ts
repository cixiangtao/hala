import type { Mode } from './index.ts'
import type { MessageReference } from './messages.ts'

/** Operator-managed MCP connection fields. Credentials are write-only. */
export type McpConnectionInput = {
  name: string
  description: string
  enabled: boolean
  modes: Mode[]
} & (
  | { type: 'stdio'; command: string; args: string[]; cwd?: string; env?: Record<string, string> }
  | { type: 'streamable-http'; url: string; headers?: Record<string, string> }
)

export type McpConnection =
  | (Omit<Extract<McpConnectionInput, { type: 'stdio' }>, 'env'> & McpConnectionState)
  | (Omit<Extract<McpConnectionInput, { type: 'streamable-http' }>, 'headers'> & McpConnectionState)

interface McpConnectionState {
  hasCredentials: boolean
  connected: boolean
  source?: string
}

export interface McpCatalogTool {
  name: string
  description?: string
}

/** Effective skill in a workspace, after applying scope and source precedence. */
export interface SkillSummary {
  name: string
  description: string
  source: 'workspace' | 'global' | 'plugin'
  plugin?: string
  enabled: boolean
}

/** Installed Agent Plugins package and the components recognized by Hala. */
export interface AgentPluginSummary {
  id: string
  name: string
  version?: string
  description?: string
  directory: string
  enabled: boolean
  hasSkills: boolean
  mcpServers: string[]
  issues: MessageReference[]
}
