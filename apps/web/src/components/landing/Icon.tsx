const shapes = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  external: 'M6 18 18 6M7 6h11v11',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c-5 5-5 15 0 20 5-5 5-15 0-20Z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'm5 5 14 14M5 19 19 5',
  wave: 'M2 10v4m4-8v12m4-16v20m4-15v10m4-12v14m4-10v6',
  metronome: 'M11 3h2l5 18H6L11 3ZM8 16h8m-4 0 8-11',
  speaker: 'M11 4 6 9H2v6h4l5 5ZM15 8q4 4 0 8M18 5q7 7 0 14',
  muted: 'M11 4 6 9H2v6h4l5 5Zm5 5 6 6m-6 0 6-6',
  replay: 'M3 4v6h6M3.3 10a9 9 0 1 1 .7 7',
  check: 'm5 12 4 4 10-10',
  free: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 12l3 3 5-6',
  account: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-2a4 4 0 0 1 4-4h7a4 4 0 0 1 4 4v2M17 11h5',
  offline:
    'M2 2l20 20M9 5a17 17 0 0 1 13 3M2 8q1-1 3-2m8 4q3 0 6 2M5 12q2-2 4-2m-1 6q4-3 8 0m-4 4h.01',
  shield: 'M12 2q4 3 9 4c0 9-3 13-9 16C6 19 3 15 3 6q5-1 9-4Zm-4 10 3 3 5-6',
  editor: 'M3 5h12v4H3zM9 15h12v4H9zM19 5h2M3 17h2',
  mixer: 'M5 3v4m0 4v10m7-18v10m0 4v4m7-18v5m0 4v9M3 7h4v4H3zM10 13h4v4h-4zM17 8h4v4h-4z',
  live: 'M8 7q-5 5 0 10M16 7q5 5 0 10M5 4q-8 8 0 16M19 4q8 8 0 16M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  expand: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 15h.1m3-2v4m3-3v2',
  headphones: 'M3 17v-5a9 9 0 1 1 18 0v5M3 14h4v7H5a2 2 0 0 1-2-2zM21 14h-4v7h2a2 2 0 0 0 2-2z',
  play: 'M7 4 20 12 7 20Z',
  stop: 'M5 5h14v14H5Z',
};
export type IconName = keyof typeof shapes;
export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      fill={name === 'play' || name === 'stop' ? 'currentColor' : 'none'}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
