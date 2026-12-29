import type { Share } from '@prisma/client';
import type { CloudSong } from '../contracts/song.js';

export type ShareSummary = Pick<Share, 'id' | 'createdAt' | 'expiresAt'>;
export type CreatedShare = ShareSummary & { code: string };
export type SharedSong = { schema: number; expiresAt: Date; content: CloudSong };
