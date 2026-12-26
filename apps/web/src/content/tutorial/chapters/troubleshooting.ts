import { pair, step, type Chapter } from '../model';
import { keyboardShortcutsVideo } from '../videos';

// Set this ID when episode 11 is uploaded. Until then, show episode 10 with its own poster.
const troubleshootingYouTubeId = '';

export const troubleshooting: Chapter = {
  title: pair('Troubleshooting', 'Pemecahan masalah'),
  lessons: [
    {
      slug: 'troubleshooting',
      title: pair('Fix common problems', 'Mengatasi masalah umum'),
      video: troubleshootingYouTubeId
        ? {
            youtubeId: troubleshootingYouTubeId,
            title: pair(
              'Fix silent cues, missing audio and timing problems',
              'Mengatasi cue senyap, audio yang hilang, dan masalah sinkronisasi',
            ),
            duration: '2:37',
          }
        : { ...keyboardShortcutsVideo, poster: 'keyboard-shortcuts' },
      intro: pair(
        'Start with the symptom you hear or the warning on the Live Mode screen.',
        'Mulai dari gejala yang terdengar atau peringatan di layar Mode Live.',
      ),
      steps: [
        step(
          '**No sound.** Check your device output, then press Play manually. Unmute Click and raise its volume gradually. If you see meter activity, check the interface and mixer routing.',
          '**Tidak ada suara.** Cek keluaran perangkat lalu tekan Putar secara manual. Aktifkan Click dan naikkan volume perlahan. Jika meter bergerak, periksa jalur audio interface dan mixer.',
          'click',
        ),
        step(
          '**Silent cue.** Check for missing audio in Live Mode. In Editor, fill in the text and generate again online. If the voice service reports a quota limit, wait before retrying. For configuration errors, contact the site operator.',
          '**Cue tidak berbunyi.** Cek peringatan audio di Mode Live. Di Editor, isi teks dan buat suara lagi saat online. Jika ada batas kuota, tunggu sebelum mencoba lagi. Untuk kendala konfigurasi, hubungi pengelola situs.',
          'warning',
        ),
        step(
          '**Missing waveform.** Reconnect the original file. If a new import cannot be decoded, try a supported WAV or MP3 and choose Change file to replace it.',
          '**Waveform hilang.** Hubungkan file asli. Jika file baru gagal dibaca, coba WAV atau MP3 yang didukung dan pilih Ganti file untuk menggantinya.',
          'reconnect',
        ),
        step(
          '**Click out of sync.** For a constant gap, check offset and avoid Bluetooth. For a growing gap, compare BPM, bar count and time signature section by section.',
          '**Click tidak sinkron.** Untuk selisih tetap, cek offset dan hindari Bluetooth. Untuk selisih yang membesar, periksa BPM, jumlah bar, dan birama tiap bagian.',
        ),
      ],
      important: true,
      tip: pair(
        'Save a backup before troubleshooting storage problems. Clearing browser data can remove the current project and cached cues.',
        'Simpan cadangan sebelum mengatasi masalah penyimpanan. Menghapus data browser dapat menghapus proyek saat ini dan cache cue.',
      ),
    },
  ],
};
