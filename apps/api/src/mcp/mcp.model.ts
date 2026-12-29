export const READ_SCOPE = 'songs:read';
export const DRAFT_SCOPE = 'drafts:write';
export const ACCESS_SECONDS = 8 * 60 * 60;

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
  projects: string[];
  drafts: boolean;
  speech: boolean;
}
