import { useRef } from 'react';
import { createDefaultProject, type CueAudio, type Project } from '@/lib/types';
import type { Locale } from '@/lib/i18n';
import { idbSet } from '@/lib/storage';
import { buildMcue, MCUE_EXTENSION, parseMcue } from '@/lib/mcue';
import type { StudioMessages } from '../types';
import { downloadBytes, slugify, restoreReferences } from '../files';
import type { StudioProject } from './useProject';

export function useProjectFiles(
  state: StudioProject,
  locale: Locale,
  { tt, notify }: StudioMessages,
  resetEditor: () => void,
) {
  const mcueInputRef = useRef<HTMLInputElement>(null);
  const { project, setProject, audioMap, setAudioMap, setRefFiles } = state;
  function load(next: Project, audio: Record<string, CueAudio>) {
    resetEditor();
    setProject(next);
    setAudioMap(audio);
    setRefFiles({});
  }

  function newProject() {
    if (!window.confirm(tt('notify.new-project.confirm'))) {
      return;
    }
    load(createDefaultProject(locale), {});
    notify(tt('notify.new-project.created'));
  }

  function saveMcue() {
    const bytes = buildMcue(project, audioMap);
    downloadBytes(bytes, `${slugify(project.song.title)}${MCUE_EXTENSION}`, 'application/zip');
    notify(tt('notify.project-saved'));
  }

  async function openMcueFile(file: File) {
    try {
      const bundle = parseMcue(new Uint8Array(await file.arrayBuffer()));
      load(bundle.project, bundle.audio);
      await Promise.all(
        Object.entries(bundle.audio).map(([key, item]) =>
          idbSet('tts', key, item).catch(() => undefined),
        ),
      );

      setRefFiles(await restoreReferences(bundle.project.song.references));
      notify(tt('notify.project-opened'));
    } catch (err) {
      notify((err as Error).message || tt('notify.project-open-error'));
    }
  }

  return { mcueInputRef, newProject, saveMcue, openMcueFile };
}

export type ProjectFiles = ReturnType<typeof useProjectFiles>;
