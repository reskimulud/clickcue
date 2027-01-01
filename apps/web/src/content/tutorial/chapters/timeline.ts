import { pair, step, type Chapter } from '../model';

export const timeline: Chapter = {
  title: pair('Timeline', 'Timeline'),
  lessons: [
    {
      slug: 'timeline-navigation',
      title: pair('Zoom and scroll', 'Zoom dan navigasi'),
      intro: pair(
        'Switch between a whole-song view and a close look at a single transition.',
        'Beralih dari tampilan seluruh lagu ke detail satu transisi.',
      ),
      steps: [
        step(
          'Move **Zoom** left to see more bars, or right to spread beats apart. On phones and tablets, Zoom is in **Tools → View**. The timing of your song stays the same.',
          'Geser **Zoom** ke kiri untuk melihat lebih banyak bar atau ke kanan untuk merenggangkan ketukan. Di HP dan tablet, Zoom ada di **Alat → Tampilan**. Waktu lagu tetap sama.',
          'zoom',
        ),
        step(
          'When the song extends past the right edge, swipe horizontally on a trackpad or try Shift + wheel over Click, Cue or a waveform. You can also use the timeline scrollbar.',
          'Saat lagu melampaui tepi kanan, usap horizontal di trackpad atau coba Shift + roda mouse di atas Click, Cue, atau waveform. Kamu juga bisa memakai scrollbar timeline.',
          'timeline',
        ),
        step(
          'Choose **⋯** for timeline actions. Select a cue or section for its own menu; on compact screens the selected cue menu is in the Inspector header and selection actions sit in the bottom bar. With a keyboard, focus the item and press **Shift+F10**. Press **?** outside a text field to see the shortcuts.',
          'Pilih **⋯** untuk aksi timeline. Pilih cue atau bagian untuk membuka menunya; di layar ringkas menu cue ada di header Inspector dan aksi pilihan ada di bilah bawah. Dengan keyboard, fokuskan item lalu tekan **Shift+F10**. Tekan **?** di luar kolom teks untuk melihat pintasan.',
        ),
        step(
          'To see lower references, scroll vertically over their labels or waveforms. The ruler and click lane stay above the list.',
          'Untuk melihat referensi di bawah, gulir vertikal di label atau waveform. Ruler dan lajur click tetap di atas daftar.',
        ),
      ],
      tip: pair(
        'Use scrolling to look around. Dragging a waveform changes its offset.',
        'Gunakan gulir untuk melihat area lain. Menyeret waveform akan mengubah offset.',
      ),
    },
    {
      slug: 'playback',
      title: pair('Play from any bar', 'Memutar dari bar pilihan'),
      intro: pair(
        'Rehearse the join between two sections without starting over.',
        'Latih perpindahan dua bagian tanpa mengulang lagu dari awal.',
      ),
      steps: [
        step(
          'Choose **Beat**, **½ beat** or **Off** under **Snap**. On phones, open **Tools → Rehearsal** for Snap and Loop; tablets show them above the timeline. Click the ruler a bar before the change. The same setting applies when you add, drag or paste cues.',
          'Pilih **Ketuk**, **½ ketuk**, atau **Mati** pada **Snap**. Di HP, buka **Alat → Latihan** untuk Snap dan Loop; tablet menampilkannya di atas timeline. Klik ruler satu bar sebelum perpindahan. Pengaturan ini juga berlaku saat menambah, menggeser, atau menempel cue.',
          'ruler',
        ),
        step(
          'Press **Play** in Editor. With looping off, playback starts at the playhead without a count-in. Watch elapsed time beside the total duration.',
          'Tekan **Putar** di Editor. Saat loop mati, pemutaran mulai dari playhead tanpa hitung masuk. Lihat waktu berjalan di samping durasi total.',
          'play',
        ),
        step(
          'Press **Stop** or click another spot on the ruler to stop and reposition. After reaching the song end, pressing Play starts from the beginning.',
          'Tekan **Stop** atau klik posisi lain pada ruler untuk berhenti dan berpindah. Setelah lagu selesai, tombol Putar memulai lagu dari awal.',
        ),
        step(
          'Choose **Loop this section** in the section menu, or open **Loop** and set A and B in seconds at least one beat apart. **Use playhead** copies the current position. Apply the range and press **Play**.',
          'Pilih **Ulangi bagian ini** di menu bagian, atau buka **Loop** dan atur A serta B dalam detik dengan jarak minimal satu ketuk. **Pakai playhead** menyalin posisi saat ini. Terapkan rentang lalu tekan **Putar**.',
        ),
        step(
          'Each pass starts at A without a count-in. A cue exactly at B stays silent. **Stop** keeps the range. Disable the loop for normal playback or clear it to remove the markers. Live Mode disables the loop.',
          'Tiap putaran mulai dari A tanpa hitung masuk. Cue tepat di B tidak berbunyi. **Stop** mempertahankan rentang. Nonaktifkan loop untuk pemutaran biasa atau hapus loop untuk menghilangkan penanda. Mode Live menonaktifkan loop.',
        ),
      ],
      tip: pair(
        'Start before the first word of a cue so you can hear the full instruction.',
        'Mulai sebelum kata pertama cue agar seluruh aba-aba terdengar.',
      ),
    },
  ],
};
