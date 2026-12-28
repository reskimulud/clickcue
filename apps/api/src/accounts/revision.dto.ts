import { createHash } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  PayloadTooLargeException,
  UnprocessableEntityException,
  type PipeTransform,
} from '@nestjs/common';
import { parseClip } from '../contracts/mp3.js';
import {
  MAX_SONG_BYTES,
  record,
  revisionPattern,
  SONG_SCHEMA,
  toCloudSong,
  type CloudSong,
} from '../contracts/song.js';

export type SaveRevisionDto = {
  id: string;
  parent: string;
  schema: number;
  resolved: boolean;
  content: CloudSong;
};

@Injectable()
export class RevisionPipe implements PipeTransform<unknown, SaveRevisionDto> {
  transform(value: unknown) {
    const input = value as Record<string, unknown> | null;
    if (input?.schema !== SONG_SCHEMA) throw new ConflictException({ code: 'OUTDATED' });
    const { id, parent, resolved = false } = input;
    if (
      typeof id !== 'string' ||
      !revisionPattern.test(id) ||
      typeof parent !== 'string' ||
      parent.length > 128 ||
      parent.includes('\0') ||
      typeof resolved !== 'boolean' ||
      id === parent
    )
      throw new UnprocessableEntityException({ code: 'INVALID_SONG' });

    let content: CloudSong;
    try {
      content = toCloudSong(input.song, input.clips);
      if (Object.keys(record(input.clips)).length !== Object.keys(content.clips).length)
        throw new Error('Unknown clip');
    } catch {
      throw new UnprocessableEntityException({ code: 'INVALID_SONG' });
    }
    if (Buffer.byteLength(JSON.stringify(content)) > MAX_SONG_BYTES)
      throw new PayloadTooLargeException({ code: 'SONG_TOO_LARGE' });
    return { id, parent, resolved, schema: SONG_SCHEMA, content };
  }
}

export type UploadClipDto = {
  hash: string;
  size: number;
  milliseconds: number;
  audio: Uint8Array<ArrayBuffer>;
};

@Injectable()
export class ClipPipe implements PipeTransform<unknown, UploadClipDto> {
  transform(value: unknown) {
    const clip = parseClip((value as Record<string, unknown> | null)?.base64);
    if (!clip) throw new UnprocessableEntityException({ code: 'INVALID_CLIP' });
    return { ...clip, hash: createHash('sha256').update(clip.audio).digest('hex') };
  }
}
