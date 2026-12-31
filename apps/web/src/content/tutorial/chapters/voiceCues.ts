import { pair, step, type Chapter } from '../model';

export const voiceCues: Chapter = {
  title: pair('Voice cues', 'Cue suara'),
  lessons: [
    {
      slug: 'voice-cues',
      title: pair('Add a voice cue', 'Menambahkan cue suara'),
      video: {
        youtubeId: 'f7vmdm9bOXs',
        title: pair(
          'Add voice cues and time them to the beat',
          'Menambahkan cue suara sesuai ketukan',
        ),
        duration: '3:58',
      },
      intro: pair(
        'Give the band one bar of warning before Verse starts.',
        'Beri aba-aba satu bar sebelum Verse dimulai.',
      ),
      steps: [
        step(
          'In a four-bar Intro, click the start of bar 4 on the ruler. The pink line is the playhead.',
          'Pada Intro empat bar, klik awal bar 4 di ruler. Garis merah muda menandai playhead.',
        ),
        step(
          'Click **+ Cue**. A block appears in the Cue lane and its settings open in the Inspector. On compact screens choose **Add → + Cue at playhead**, then open **Inspector** to edit it.',
          'Klik **+ Cue**. Blok baru muncul di lajur Cue dan pengaturannya terbuka di Inspector. Di layar ringkas pilih **Tambah → + Cue di playhead**, lalu buka **Inspector** untuk mengeditnya.',
          'add-cue',
        ),
        step(
          'Type **Verse** into the cue text field. Check that the position reads Intro, bar 4, beat 1. The text can be up to 300 characters.',
          'Ketik **Verse** di kolom teks cue. Pastikan posisinya Intro, bar 4, ketuk 1. Panjang teks maksimal 300 karakter.',
          'cue',
        ),
      ],
      tip: pair(
        'A cue marked “Not rendered” is silent. Generate its voice before relying on it in rehearsal.',
        'Cue berstatus “Belum di-render” belum berbunyi. Buat audionya sebelum mengandalkannya saat latihan.',
      ),
    },
    {
      slug: 'cue-timing',
      title: pair('Position cues on the beat', 'Mengatur posisi cue'),
      intro: pair(
        'Move a prompt earlier if the band hears the instruction too late.',
        'Majukan cue jika aba-aba terdengar terlambat.',
      ),
      steps: [
        step(
          'Click a cue block. In the Inspector, choose **Section** first. Changing sections resets bar and beat to 1 and tick to 0.',
          'Klik blok cue. Di Inspector, pilih **Bagian** dulu. Mengganti bagian mengembalikan bar dan ketuk ke 1 serta tick ke 0.',
          'timing',
        ),
        step(
          'Enter the bar and beat, both counted from 1. To move a cue two beats earlier than bar 4, beat 1 in 4/4, choose bar 3, beat 3.',
          'Masukkan bar dan ketuk, keduanya dihitung mulai dari 1. Untuk memajukan cue dua ketukan dari bar 4 ketuk 1 pada 4/4, pilih bar 3 ketuk 3.',
        ),
        step(
          'Drag across sections using **Snap**. For finer timing, enter a **Tick** from 0 to 959. There are 960 ticks per beat, so 480 lands halfway through the beat.',
          'Seret cue antarbagian dengan **Snap**. Untuk mengatur waktu lebih presisi, masukkan **Tick** dari 0 sampai 959. Satu ketuk berisi 960 tick, jadi 480 tepat di tengah ketukan.',
          'ruler',
        ),
        step(
          'To repeat a group, choose **Select cues** (in **Tools → Cue** on compact screens), tap the cues, then choose **Done** or **Copy** in the selection bar. Tap the next chorus on the ruler and choose **Paste at the playhead** in **Tools → Cue** or the popup menu. The gaps stay the same number of beats.',
          'Untuk mengulang satu grup, pilih **Pilih cue** (di **Alat → Cue** pada layar ringkas), ketuk cue yang diinginkan, lalu pilih **Selesai** atau **Salin** di bilah pilihan. Ketuk awal reff berikutnya di ruler lalu pilih **Tempel di posisi playhead** di **Alat → Cue** atau menu popup. Jarak antarcue tetap sama dalam hitungan ketuk.',
        ),
        step(
          'Use **Duplicate** to start the copy one beat after the last selected cue. If the group does not fit, add bars or paste it earlier.',
          'Gunakan **Duplikat** agar salinan dimulai satu ketuk setelah cue terakhir yang dipilih. Jika ruangnya kurang, tambah bar atau tempel lebih awal.',
        ),
      ],
      tip: pair(
        'Moving a rendered cue keeps its audio. Leave enough room for the whole phrase before the next instruction.',
        'Memindahkan cue yang sudah di-render mempertahankan audionya. Beri jeda agar frasa selesai sebelum aba-aba berikutnya.',
      ),
    },
    {
      slug: 'generate-voice',
      title: pair('Generate and preview voices', 'Membuat dan mendengarkan suara'),
      intro: pair(
        'Set the pronunciation for one cue, then prepare the rest for offline playback.',
        'Atur pelafalan satu cue, lalu siapkan sisanya untuk pemutaran offline.',
      ),
      steps: [
        step(
          'Select a cue with text. Expand **Sound, speed, and level**. Choose Indonesian, US English or UK English to match the text. Leave Voice blank for the default voice and start at 1× speed.',
          'Pilih cue yang sudah berisi teks. Buka **Suara, kecepatan, dan level**. Pilih bahasa Indonesia, Inggris AS, atau Inggris UK sesuai teks. Kosongkan Voice untuk suara bawaan dan mulai dengan kecepatan 1×.',
          'voice',
        ),
        step(
          'While online, press **Generate**. Once the status says **Audio ready**, press **Play cue** to check pronunciation. Tune the volume and pan, then listen in context.',
          'Saat online, tekan **Generate**. Setelah status menjadi **Audio siap**, tekan **Putar cue** untuk memeriksa pelafalan. Atur volume dan pan lalu dengarkan bersama lagu.',
          'generate',
        ),
        step(
          'Use **⋯ → Render all cues** for the remaining cues with text and no audio (on compact screens, **Tools → Cue → Render all cues**). Check for errors and save the .mcue file again.',
          'Gunakan **⋯ → Render semua cue** untuk cue berisi teks yang belum punya audio (di layar ringkas, **Alat → Cue → Render semua cue**). Periksa jika ada kesalahan, lalu simpan ulang file .mcue.',
          'render',
        ),
      ],
      important: true,
      tip: pair(
        'New voices use Google TTS and send cue text and voice settings to the service. Editing text, language, voice or speed requires rendering again. A matching cached voice can be reused.',
        'Suara baru memakai Google TTS. Teks cue dan pengaturan suara dikirim ke layanan tersebut. Setelah mengubah teks, bahasa, voice, atau kecepatan, render ulang. Audio yang cocok di cache bisa dipakai kembali.',
      ),
    },
  ],
};
