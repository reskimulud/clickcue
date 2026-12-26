import { createContext, useContext } from 'react';
import type { Locale } from '@/lib/i18n';

type GuideState = { locale: Locale; read: string[]; toggleRead: (slug: string) => void };
export const GuideContext = createContext<GuideState | null>(null);
export function useGuide() {
  const state = useContext(GuideContext);
  if (!state) throw new Error('Missing tutorial layout');
  return state;
}
