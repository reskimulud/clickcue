import {
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
  type PipeTransform,
} from '@nestjs/common';

export interface GoogleSignInDto {
  provider: 'google';
  callbackURL: '/studio';
}

@Injectable()
export class GoogleSignInPipe implements PipeTransform<unknown, GoogleSignInDto> {
  transform(value: unknown): GoogleSignInDto {
    const input = value as Record<string, unknown> | null;
    if (input?.provider !== 'google' || input.callbackURL !== '/studio')
      throw new ForbiddenException({ code: 'INVALID_SIGN_IN' });
    // Exclude client-supplied scopes, tokens and alternate redirect URLs.
    return { provider: input.provider, callbackURL: input.callbackURL };
  }
}

export interface CreateProjectDto {
  localId: string;
}

@Injectable()
export class CreateProjectPipe implements PipeTransform<unknown, CreateProjectDto> {
  transform(value: unknown): CreateProjectDto {
    const localId = (value as Record<string, unknown> | null)?.localId;
    if (
      typeof localId !== 'string' ||
      !localId.trim() ||
      localId.length > 128 ||
      localId.includes('\0')
    )
      throw new UnprocessableEntityException({ code: 'INVALID_SONG' });
    return { localId };
  }
}
