import type { StudioProject } from './hooks/useProject';

export default function SongTitleInput({
  state,
  label,
  placeholder,
}: {
  state: StudioProject;
  label: string;
  placeholder: string;
}) {
  const {
    project: { song },
    updateSong,
  } = state;
  return (
    <input
      aria-label={label}
      value={song.title}
      onChange={(event) => {
        const title = event.target.value;
        updateSong((song) => ({ ...song, title }), 'title');
      }}
      placeholder={placeholder}
      maxLength={120}
    />
  );
}
