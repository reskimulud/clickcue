import type { Dispatch, SetStateAction } from 'react';

export type Selection =
  | { kind: 'cue'; id: string }
  | { kind: 'section'; id: string }
  | { kind: 'reference'; id: string | null }
  | null;

export type SetSelection = Dispatch<SetStateAction<Selection>>;
export type Mode = 'editor' | 'live';
export type Translate = (key: string, ...args: unknown[]) => string;
export type Notify = (text: string, kind?: 'ok' | 'err') => void;
export type StudioMessages = { tt: Translate; notify: Notify };
export type SectionCard = 'order' | 'detail' | null;
export type SetSectionCard = Dispatch<SetStateAction<SectionCard>>;
