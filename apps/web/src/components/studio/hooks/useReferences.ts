import { useWaveforms } from './useWaveforms';
import { useState } from 'react';
import type { ReferenceTrack } from '@/lib/types';
import { idbSet } from '@/lib/storage';
import { sha256Hex } from '@/lib/mcue';
import type { SetSelection, StudioMessages } from '../types';
import { pickAudioFile, fileMatchesReference, resolveStoredHandle } from '../files';
import { MAX_REFERENCE_OFFSET } from '../controls';
import type { StudioProject } from './useProject';
import type { Mixer } from './useMixer';
import type { Playback } from './usePlayback';

export function useReferences(
  { project, refFiles, setRefFiles, updateSong, fileSession }: StudioProject,
  { tt, notify }: StudioMessages,
  setSelection: SetSelection,
  { playing, stopPlayback, status }: Playback,
  { clearReferenceMute }: Mixer,
) {
  const peaks = useWaveforms(refFiles, status === 'starting');
  const [refBusy, setRefBusy] = useState(false);
  const [snapReference, setSnapReference] = useState(true);
  /** Adds a new reference; when `replaceSha` is set, swaps that track's file instead. */
  async function chooseReferenceFile(replaceSha?: string) {
    if (refBusy) return;
    const session = fileSession();
    const { controller, revision } = session;
    const stale = () => controller.signal.aborted || session.revision !== revision;
    setRefBusy(true);
    try {
      const picked = await pickAudioFile();
      if (!picked) return;
      const sha256 = await sha256Hex(await picked.file.arrayBuffer());
      if (stale()) return;
      const existing = project.song.references;
      const target = replaceSha ? existing.find((track) => track.sha256 === replaceSha) : null;
      if (replaceSha && !target) return;
      stopPlayback();

      const duplicate = existing.find(
        (track) => track.sha256 === sha256 && track.sha256 !== replaceSha,
      );
      if (duplicate || (target && target.sha256 === sha256)) {
        setRefFiles((prev) => ({ ...prev, [sha256]: picked.file }));
        if (picked.handle) {
          await idbSet('handles', sha256, picked.handle).catch(() => undefined);
        }
        if (stale()) return;
        setSelection({ kind: 'reference', id: sha256 });
        notify(tt(duplicate ? 'notify.reference-already-added' : 'notify.reference-connected'));
        return;
      }

      if (target) session.pending.delete(target.sha256);
      const track: ReferenceTrack = {
        name: picked.file.name,
        size: picked.file.size,
        sha256,
        gain: target?.gain ?? 0.7,
        offset: 0,
      };
      updateSong((song) => ({
        ...song,
        references: target
          ? song.references.map((item) => (item.sha256 === target.sha256 ? track : item))
          : [...song.references, track],
      }));
      setRefFiles((prev) => {
        const next = { ...prev };
        if (target) delete next[target.sha256];
        next[sha256] = picked.file;
        return next;
      });
      if (target) clearReferenceMute(target.sha256);
      setSelection({ kind: 'reference', id: sha256 });
      if (picked.handle) await idbSet('handles', sha256, picked.handle).catch(() => undefined);
      if (stale()) return;
      notify(tt('notify.reference-connected'));
    } catch (err) {
      if (stale()) return;
      notify((err as Error).message || tt('notify.reference-choose-error'), 'err');
    } finally {
      setRefBusy(false);
    }
  }

  async function linkReference(sha256: string) {
    const reference = project.song.references.find((track) => track.sha256 === sha256);
    if (!reference || refBusy) return;
    const session = fileSession();
    const { controller, revision } = session;
    const stale = () => controller.signal.aborted || session.revision !== revision;
    setRefBusy(true);
    try {
      const fromHandle = await resolveStoredHandle(reference, true);
      if (stale()) return;
      if (fromHandle) {
        setRefFiles((prev) => ({ ...prev, [sha256]: fromHandle }));
        setSelection({ kind: 'reference', id: sha256 });
        notify(tt('notify.reference-connected'));
        return;
      }
      const picked = await pickAudioFile();
      if (!picked) return;
      const matches = await fileMatchesReference(picked.file, reference);
      if (stale()) return;
      if (!matches) {
        notify(tt('notify.reference-file-mismatch'), 'err');
        return;
      }
      setRefFiles((prev) => ({ ...prev, [sha256]: picked.file }));
      setSelection({ kind: 'reference', id: sha256 });
      if (picked.handle) {
        await idbSet('handles', reference.sha256, picked.handle).catch(() => undefined);
      }
      if (stale()) return;
      notify(tt('notify.reference-connected'));
    } catch (err) {
      if (stale()) return;
      notify((err as Error).message || tt('notify.reference-link-error'), 'err');
    } finally {
      setRefBusy(false);
    }
  }

  function removeReference(sha256: string) {
    if (!window.confirm(tt('notify.remove-reference.confirm'))) return;
    const session = fileSession();
    session.pending.delete(sha256);
    session.revision++;
    stopPlayback();
    updateSong((song) => ({
      ...song,
      references: song.references.filter((track) => track.sha256 !== sha256),
    }));
    setRefFiles((prev) => {
      const next = { ...prev };
      delete next[sha256];
      return next;
    });
    clearReferenceMute(sha256);
    setSelection({ kind: 'reference', id: null });
  }

  function setReferenceOffset(sha256: string, value: number) {
    if (!Number.isFinite(value)) return;
    const clamped =
      Math.round(Math.min(MAX_REFERENCE_OFFSET, Math.max(-MAX_REFERENCE_OFFSET, value)) * 1000) /
      1000;
    if (playing) stopPlayback();
    updateSong((song) => ({
      ...song,
      references: song.references.map((track) =>
        track.sha256 === sha256 ? { ...track, offset: clamped || 0 } : track,
      ),
    }));
  }

  return {
    peaks,
    refFiles,
    refBusy,
    chooseReferenceFile,
    linkReference,
    removeReference,
    setReferenceOffset,
    snapReference,
    setSnapReference,
  };
}

export type References = ReturnType<typeof useReferences>;
