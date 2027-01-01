export const READ_SCOPE = 'songs:read';
export const DRAFT_SCOPE = 'drafts:write';
export const ACCESS_SECONDS = 8 * 60 * 60;

export function assistantScopes() {
  return process.env.MCP_DRAFTS_ENABLED === 'true' ? [READ_SCOPE, DRAFT_SCOPE] : [READ_SCOPE];
}

export function assistantPermissions(drafts: boolean, speech: boolean) {
  const write = drafts && assistantScopes().includes(DRAFT_SCOPE);
  return { drafts: write, speech: write && speech && process.env.MCP_SPEECH_ENABLED === 'true' };
}

export interface Connection {
  id: string;
  client: string;
  name: string;
  songs: string[];
  drafts: boolean;
  speech: boolean;
  characters: number;
  expiresAt: Date;
}

export interface Access {
  id: string;
  userId: string;
  clientId: string;
  name: string;
  projects: string[];
  drafts: boolean;
  speech: boolean;
}
