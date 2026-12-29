import type { Loaded } from '@/lib/songSync';
import { validateCueKeys } from '@/lib/cueRenders';
import { useEffect, useRef } from 'react';
import { createDefaultProject } from '@/lib/types';
import type { Locale } from '@/lib/i18n';
import { idbSet } from '@/lib/storage';
import { buildMcue, MCUE_EXTENSION, parseMcue } from '@/lib/mcue';
import type { StudioMessages } from '../types';
import { downloadBytes, slugify } from '../files';
import type { StudioProject } from './useProject';

export function useProjectFiles(
  state: StudioProject,
  locale: Locale,
  { tt, notify }: StudioMessages,
  resetEditor: () => void,
) {
  const mcueInputRef = useRef<HTMLInputElement>(null);
  const { project, audioMap, loadProject } = state;
  const openRequest = useRef(0);
  useEffect(() => {
    const cancel = () => {
      openRequest.current++;
    };
    return cancel;
  }, []);

  function newProject() {
    if (!window.confirm(tt('notify.new-project.confirm'))) {
      return;
    }
    openRequest.current++;
    resetEditor();
    void loadProject(createDefaultProject(locale), {});
    notify(tt('notify.new-project.created'));
  }

  function saveMcue() {
    const bytes = buildMcue(project, audioMap);
    downloadBytes(bytes, `${slugify(project.song.title)}${MCUE_EXTENSION}`, 'application/zip');
    notify(tt('notify.project-saved'));
  }

  async function openMcueFile(file: File) {
    const request = ++openRequest.current;
    try {
      const bytes = await file.arrayBuffer();
      if (request !== openRequest.current) return;
      const bundle = parseMcue(new Uint8Array(bytes));
      const project = await validateCueKeys(bundle.project);
      if (request !== openRequest.current) return;
      resetEditor();
      const restore = loadProject(project, bundle.audio);
      await Promise.all(
        Object.entries(bundle.audio).map(([key, item]) =>
          idbSet('tts', key, item).catch(() => undefined),
        ),
      );

      await restore;
      if (request !== openRequest.current) return;
      notify(tt('notify.project-opened'));
    } catch (err) {
      if (request !== openRequest.current) return;
      notify((err as Error).message || tt('notify.project-open-error'), 'err');
    }
  }

  function openCloud(next: Loaded) {
    openRequest.current++;
    resetEditor();
    void loadProject(next.project, next.audio, state.refFiles);
    void state.persistCloud(next).catch(() => notify(tt('account.saveFailed'), 'err'));
  }

  return { mcueInputRef, newProject, saveMcue, openMcueFile, openCloud };
}

export type ProjectFiles = ReturnType<typeof useProjectFiles>;
