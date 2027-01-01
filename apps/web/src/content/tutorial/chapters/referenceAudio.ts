import { pair, step, type Chapter } from '../model';

export const referenceAudio: Chapter = {
  title: pair('Reference audio', 'Audio referensi'),
  lessons: [
    {
      slug: 'reference-audio',
      title: pair('Import a recording', 'Mengimpor rekaman'),
      video: {
        youtubeId: '7w2y7Ad_zFM',
        title: pair(
          'Rehearse with multiple reference tracks',
          'Berlatih dengan beberapa track referensi',
        ),
        duration: '2:31',
      },
      intro: pair(
        'Use a local backing track to check the arrangement against a recording.',
        'Gunakan backing track lokal untuk membandingkan aransemen dengan rekaman.',
      ),
      steps: [
        step(
          'In Editor, press **+ Add reference** below the reference tracks and select one audio file. On phones and tablets, choose **Add → + Add reference**. Start with an MP3 or WAV your browser can decode.',
          'Di Editor, tekan **+ Tambah referensi** di bawah daftar track referensi lalu pilih satu file audio. Di HP dan tablet, pilih **Tambah → + Tambah referensi**. Mulai dengan MP3 atau WAV yang bisa dibaca browser.',
          'empty',
        ),
        step(
          'Wait for the waveform. Select it and verify the filename and **Connected** status in the Inspector (open the Inspector action on compact screens).',
          'Tunggu sampai waveform muncul. Pilih waveform lalu cek nama file dan status **Terhubung** di Inspector (buka aksi Inspector di layar ringkas).',
          'connected',
        ),
        step(
          'Play from the first bar. Compare the first downbeat with the click. If the recording runs longer than the arrangement, add enough bars to cover it.',
          'Putar dari bar pertama. Bandingkan ketukan awal dengan click. Kalau rekaman lebih panjang dari aransemen, tambahkan bar sampai cukup.',
        ),
      ],
      important: true,
      tip: pair(
        'Reference audio stays on your device. Keep the original file available even after you export a project.',
        'Audio referensi tetap di perangkatmu. Simpan file asli meskipun proyek sudah diekspor.',
      ),
    },
    {
      slug: 'multiple-reference-tracks',
      title: pair('Manage multiple tracks', 'Mengelola beberapa track'),
      intro: pair(
        'Practise with separate recordings for drums, bass and guitar, each with its own controls.',
        'Berlatih dengan rekaman drum, bas, dan gitar terpisah yang bisa diatur satu per satu.',
      ),
      steps: [
        step(
          'Use **+ Add reference** once per file (or **Add → + Add reference** on compact screens). Choose recordings exported from the same starting point. Adding identical file content again selects the existing track.',
          'Gunakan **+ Tambah referensi** untuk tiap file (atau **Tambah → + Tambah referensi** di layar ringkas). Pilih rekaman yang diekspor dari titik awal yang sama. Memilih file dengan isi identik akan memilih track yang sudah ada.',
        ),
        step(
          'Scroll vertically over either the track heads or the waveforms. Both move together, showing up to three rows at a time. The add button stays below them on desktop. On compact screens use the **Add** action. Adjust volume and mute on each row in **Mixer**.',
          'Gulir vertikal di kepala track atau waveform. Keduanya bergerak bersama dan menampilkan hingga tiga baris. Tombol tambah tetap di bawah daftar di desktop. Di layar ringkas gunakan aksi **Tambah**. Atur volume dan mute tiap baris di **Mixer**.',
          'tracks',
        ),
        step(
          'Mute the instrument you are practising. To replace one file, select its waveform and choose **Change file**. Recheck the offset after replacing it. **Delete** removes the track from the project.',
          'Bisukan instrumen yang sedang kamu mainkan. Untuk mengganti file, pilih waveform lalu **Ganti file**. Periksa kembali offset setelah mengganti file. **Hapus** mengeluarkan track dari proyek.',
          'reference',
        ),
      ],
      tip: pair(
        'When a full mix and separate stems are both loaded, mute the full mix before balancing the stems to avoid doubling instruments.',
        'Jika ada mix lengkap dan track instrumen terpisah, bisukan mix lengkap sebelum mengatur level agar suara instrumen tidak berlipat.',
      ),
    },
    {
      slug: 'sync-and-offset',
      title: pair('Align a waveform', 'Menyelaraskan waveform'),
      video: {
        youtubeId: 'QxnoHMWl3DM',
        title: pair(
          'Sync the recording with the click using offset',
          'Menyinkronkan rekaman dan click dengan offset',
        ),
        duration: '2:26',
      },
      intro: pair(
        'Use offset to correct a recording that starts ahead of or behind the click.',
        'Gunakan offset untuk menyelaraskan rekaman yang mulai lebih awal atau terlambat dari click.',
      ),
      steps: [
        step(
          'Select the waveform. Leave **Snap to beat grid** on and drag right to delay the file or left to start it earlier. Turn it off for smaller adjustments. The Snap control beside Play only affects the ruler and cues.',
          'Pilih waveform. Aktifkan **Snap ke grid ketuk** lalu seret ke kanan agar file mulai lebih lambat atau ke kiri agar lebih awal. Matikan untuk penyesuaian kecil. Snap di samping Putar hanya memengaruhi ruler dan cue.',
          'reference',
        ),
        step(
          'Use **−10 ms** or **+10 ms** to fine-tune. If the attack is 0.20 seconds late with zero offset, enter **-0.20** and press Enter. **Reset** returns to zero.',
          'Gunakan **−10 ms** atau **+10 ms** untuk koreksi kecil. Jika bunyi terlambat 0,20 detik saat offset nol, masukkan **-0.20** lalu tekan Enter. **Reset** mengembalikan ke nol.',
          'offset',
        ),
        step(
          'Play from the beginning, then check a later section. If the gap grows over time, compare the BPM and bar count with the recording.',
          'Putar dari awal, kemudian periksa bagian selanjutnya. Jika selisih makin besar, cocokkan BPM dan jumlah bar dengan rekaman.',
        ),
      ],
      tip: pair(
        'A negative offset skips the beginning of the file at song time zero. Each reference has its own offset.',
        'Offset negatif melewati awal file saat lagu mulai dari detik nol. Setiap referensi punya offset sendiri.',
      ),
    },
  ],
};
