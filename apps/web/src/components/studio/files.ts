import { runLimited } from '@/lib/decodeQueue';
import type { ReferenceInfo, ReferenceTrack } from '@/lib/types';
import { idbGet } from '@/lib/storage';
import { sha256Hex } from '@/lib/mcue';

type HandlePermission = 'granted' | 'prompt' | 'denied';
export function pickAudioFile(): Promise<{
  file: File;
  handle: FileSystemFileHandle | null;
} | null> {
  const picker = (
    window as unknown as {
      showOpenFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle[]>;
    }
  ).showOpenFilePicker;

  if (picker) {
    return picker({
      multiple: false,
      types: [
        {
          description: 'Audio',
          accept: { 'audio/*': ['.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac'] },
        },
      ],
    })
      .then(async ([handle]) => {
        if (!handle) return null;
        return { file: await handle.getFile(), handle };
      })
      .catch((err: unknown) => {
        if ((err as DOMException | undefined)?.name === 'AbortError') return null;
        return pickWithInput();
      });
  }
  return pickWithInput();
}

function pickWithInput(): Promise<{ file: File; handle: FileSystemFileHandle | null } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener(
      'change',
      () => {
        const file = input.files?.[0] ?? null;
        input.remove();
        resolve(file ? { file, handle: null } : null);
      },
      { once: true },
    );
    input.addEventListener(
      'cancel',
      () => {
        input.remove();
        resolve(null);
      },
      { once: true },
    );
    input.click();
  });
}

export async function fileMatchesReference(file: File, reference: ReferenceInfo): Promise<boolean> {
  if (file.size !== reference.size) return false;
  return (await sha256Hex(await file.arrayBuffer())) === reference.sha256;
}

type PermissionHandle = FileSystemFileHandle & {
  queryPermission?: (options: { mode: 'read' }) => Promise<HandlePermission>;
  requestPermission?: (options: { mode: 'read' }) => Promise<HandlePermission>;
};

export async function resolveStoredHandle(
  reference: ReferenceInfo,
  requestPermission: boolean,
): Promise<File | null> {
  try {
    const handle = await idbGet<PermissionHandle>('handles', reference.sha256);
    if (!handle?.queryPermission || !handle.requestPermission) return null;
    let permission = await handle.queryPermission({ mode: 'read' });
    if (permission !== 'granted' && requestPermission) {
      permission = await handle.requestPermission({ mode: 'read' });
    }
    if (permission !== 'granted') return null;
    const file = await handle.getFile();
    return (await fileMatchesReference(file, reference)) ? file : null;
  } catch {
    return null;
  }
}

export function downloadBytes(bytes: Uint8Array, filename: string, type: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'lagu'
  );
}

export async function restoreReferences(tracks: ReferenceTrack[], signal: AbortSignal) {
  const resolved: Record<string, File> = {};
  // Fingerprinting reads the complete file. Bound the simultaneous copies.
  await runLimited(tracks, 4, signal, async (track) => {
    const file = await resolveStoredHandle(track, false);
    if (file && !signal.aborted) resolved[track.sha256] = file;
  });
  return resolved;
}
