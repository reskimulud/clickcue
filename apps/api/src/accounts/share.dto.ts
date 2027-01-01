import { Injectable, UnprocessableEntityException, type PipeTransform } from '@nestjs/common';
import { revisionPattern } from '../contracts/song.js';

export interface CreateShareDto {
  revision: string;
  days: 7 | 30 | 90;
}

@Injectable()
export class CreateSharePipe implements PipeTransform<unknown, CreateShareDto> {
  transform(value: unknown): CreateShareDto {
    const { revision, days = 30 } = (value ?? {}) as Record<string, unknown>;
    if (
      typeof revision !== 'string' ||
      !revisionPattern.test(revision) ||
      (days !== 7 && days !== 30 && days !== 90)
    )
      throw new UnprocessableEntityException({ code: 'INVALID_SHARE' });
    return { revision, days };
  }
}
