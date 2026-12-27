import type { Dispatch, SetStateAction } from 'react';

import type { Selection } from '@/lib/projectHistory';
export type { Selection } from '@/lib/projectHistory';

export type SetSelection = Dispatch<SetStateAction<Selection>>;
export type Mode = 'editor' | 'live';
export type Translate = (key: string, ...args: unknown[]) => string;
export type Notify = (text: string, kind?: 'ok' | 'err') => void;
export type StudioMessages = { tt: Translate; notify: Notify };
