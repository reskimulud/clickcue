import type { TrackName } from '@/lib/audio';

export function TrackIcon({ track }: { track: TrackName | 'reference' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {track === 'click' ? (
        <path d="M3 12h3l2-6 4 12 2-6h7" />
      ) : track === 'cue' ? (
        <path d="M4 5h16v11H10l-6 4z" />
      ) : (
        <>
          <path d="M9 18V6l10-2v12" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="17" cy="16" r="2" />
        </>
      )}
    </svg>
  );
}

export function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      {muted ? (
        <path d="M17 9l4 6M21 9l-4 6" />
      ) : (
        <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" />
      )}
    </svg>
  );
}

export function PlaybackIcon({ playing, size = 18 }: { playing: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="currentColor">
      {playing ? (
        <rect x="7" y="7" width="10" height="10" rx="2" />
      ) : (
        <path d="M8 5.5v13l11-6.5z" />
      )}
    </svg>
  );
}

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        fill="#4285f4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.32 2.98-7.35Z"
      />
      <path
        fill="#34a853"
        d="M12 22c2.7 0 4.97-.9 6.62-2.42l-3.24-2.5c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#fbbc05"
        d="M6.41 13.92a6 6 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z"
      />
      <path
        fill="#ea4335"
        d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.64 9.64 0 0 0 12 2 10 10 0 0 0 3.07 7.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z"
      />
    </svg>
  );
}

export type UiIconName =
  | 'cut'
  | 'paste'
  | 'duplicate'
  | 'inspector'
  | 'check'
  | 'trash'
  | 'pencil'
  | 'stopwatch'
  | 'info'
  | 'waveform'
  | 'swap'
  | 'link'
  | 'more'
  | 'copy'
  | 'grip'
  | 'chevron'
  | 'plus'
  | 'sliders'
  | 'tools'
  | 'logout'
  | 'warning'
  | 'shield'
  | 'external'
  | 'disconnect';

export function UiIcon({ name, size = 14 }: { name: UiIconName; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'cut' ? (
        <>
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <path d="m8 8 12 12M8 16 20 4" />
        </>
      ) : name === 'paste' ? (
        <>
          <rect x="8" y="2" width="8" height="5" rx="2" />
          <path d="M8 4H5v17h14V4h-3M9 12h6M9 16h4" />
        </>
      ) : name === 'duplicate' ? (
        <>
          <rect x="8" y="8" width="13" height="13" rx="2" />
          <path d="M4 14V4h10m-3 10h7m-3.5-3.5v7" />
        </>
      ) : name === 'inspector' ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M10 5v14" />
        </>
      ) : name === 'check' ? (
        <path d="M4 12l5 5L20 6" />
      ) : name === 'trash' ? (
        <>
          <path d="M4 7h16" />
          <path d="M9 7V4h6v3" />
          <path d="M6.5 7l.8 13h9.4l.8-13" />
          <path d="M10 11v5.5M14 11v5.5" />
        </>
      ) : name === 'pencil' ? (
        <>
          <path d="M4 20h4l10.6-10.6a2.1 2.1 0 00-3-3L5 17v3z" />
          <path d="M13.5 6.5l3 3" />
        </>
      ) : name === 'stopwatch' ? (
        <>
          <circle cx="12" cy="13.5" r="7.5" />
          <path d="M12 9.5v4l2.5 1.8" />
          <path d="M9.5 2.5h5" />
          <path d="M12 2.5v3.5" />
        </>
      ) : name === 'info' ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
          <path d="M12 7.4h.01" />
        </>
      ) : name === 'waveform' ? (
        <path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" />
      ) : name === 'swap' ? (
        <>
          <path d="M5 8h13l-3-3" />
          <path d="M19 16H6l3 3" />
        </>
      ) : name === 'more' ? (
        <g fill="currentColor" stroke="none">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </g>
      ) : name === 'copy' ? (
        <>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V6a2 2 0 012-2h9" />
        </>
      ) : name === 'grip' ? (
        <path d="M5 7h14M5 12h14M5 17h14" />
      ) : name === 'chevron' ? (
        <path d="M6 9l6 6 6-6" />
      ) : name === 'plus' ? (
        <path d="M12 5v14M5 12h14" />
      ) : name === 'sliders' ? (
        <>
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </>
      ) : name === 'tools' ? (
        <>
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="8" cy="6" r="2" />
          <circle cx="15" cy="12" r="2" />
          <circle cx="10" cy="18" r="2" />
        </>
      ) : name === 'logout' ? (
        <>
          <path d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h4" />
          <path d="M15 8l4 4-4 4M19 12H9" />
        </>
      ) : name === 'warning' ? (
        <>
          <path d="M12 3 2.7 20h18.6z" />
          <path d="M12 9v5" />
          <path d="M12 17h.01" />
        </>
      ) : name === 'shield' ? (
        <path d="M12 3 4 6v5.5c0 4.6 3.3 8 8 9.5 4.7-1.5 8-4.9 8-9.5V6z" />
      ) : name === 'external' ? (
        <>
          <path d="M14 4h6v6M20 4l-9 9" />
          <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
        </>
      ) : name === 'disconnect' ? (
        <>
          <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0z" />
          <path d="M12 16v5" />
          <path d="M3.5 3.5l17 17" />
        </>
      ) : (
        <>
          <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.4 1.4" />
          <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.4-1.4" />
        </>
      )}
    </svg>
  );
}
