import { pair, step, type Chapter } from '../model';

export const mixer: Chapter = {
  title: pair('Mixer', 'Mixer'),
  lessons: [
    {
      slug: 'mixer',
      title: pair('Balance levels and mute tracks', 'Mengatur volume dan mute'),
      video: {
        youtubeId: 'k2tuJtyF2VM',
        title: pair(
          'Balance click, voice cues and drums in the mixer',
          'Menyeimbangkan volume click, cue suara, dan drum di mixer',
        ),
        duration: '2:20',
      },
      intro: pair(
        'Build a monitor mix in which the pulse and the voice are both clear.',
        'Buat campuran monitor yang membuat ketukan dan suara cue sama-sama jelas.',
      ),
      steps: [
        step(
          'Start with the headphone volume low. Use the speaker icons to isolate Click, then add Cue and each reference one by one. On phones, tablets and compact laptops, open **Mixer** from the action bar; **Routing** and the master meter are inside it.',
          'Mulai dengan volume headphone rendah. Gunakan ikon speaker agar hanya Click terdengar, lalu aktifkan Cue dan setiap referensi satu per satu. Di HP, tablet, dan laptop ringkas, buka **Mixer** dari bilah aksi; **Routing** dan meter master ada di dalamnya.',
          'mixer',
        ),
        step(
          'Adjust each row’s slider during playback. The Cue slider changes all voices. For a single quiet prompt, select the cue and adjust its own volume under **Sound, speed, and level**.',
          'Geser volume tiap baris saat lagu berjalan. Slider Cue mengubah semua suara cue. Untuk satu cue yang pelan, pilih cue itu lalu atur volumenya di **Suara, kecepatan, dan level**.',
        ),
        step(
          'Watch the small track meters and the master dB meter on the right (or at the top of Mixer on compact screens). If the combined signal crowds the top or sounds distorted, lower the loudest tracks.',
          'Amati meter kecil tiap track dan meter master dB di kanan (atau di bagian atas Mixer pada layar ringkas). Jika level gabungan sering mendekati batas atas atau suara pecah, turunkan track yang paling keras.',
          'levels',
        ),
      ],
      tip: pair(
        'The project saves volume settings. Mute switches are temporary, so check them again after opening the file.',
        'Proyek menyimpan pengaturan volume. Status mute bersifat sementara, jadi periksa lagi setelah membuka file.',
      ),
    },
  ],
};
