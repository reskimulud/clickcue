import type { Project, Session, User } from '@prisma/client';

// Expose only these fields from the Prisma models. Session IDs stay inside the API.
export type AccountUser = Pick<User, 'id' | 'email'>;
export type AccountSession = Pick<Session, 'id'> & { user: AccountUser };
export type OwnedProject = Pick<
  Project,
  'id' | 'localId' | 'head' | 'schema' | 'title' | 'updatedAt'
>;
