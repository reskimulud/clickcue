import { pair, step, type Chapter } from '../model';

export const projectFiles: Chapter = {
  title: pair('Project files', 'File proyek'),
  lessons: [
    {
      slug: 'save-and-open',
      title: pair('Save and open .mcue files', 'Menyimpan dan membuka .mcue'),
      video: {
        youtubeId: 'CnVI4EbVQX0',
        title: pair(
          'Save, transfer and reopen a project with audio',
          'Menyimpan, memindahkan, dan membuka kembali proyek beserta audionya',
        ),
        duration: '2:40',
      },
      intro: pair(
        'Take an arrangement and its rendered voice cues to another device.',
        'Pindahkan aransemen dan cue yang sudah di-render ke perangkat lain.',
      ),
      steps: [
        step(
          'Finish rendering your cues, then press **File → Save .mcue** (on compact screens open the song title and choose **Save .mcue** in Project). Find the downloaded file in your browser’s downloads. Each export is a snapshot.',
          'Selesaikan render cue lalu tekan **Berkas → Simpan .mcue** (di layar ringkas buka judul lagu lalu pilih **Simpan .mcue** di Proyek). Cari file di daftar unduhan browser. Setiap ekspor menyimpan kondisi proyek saat itu.',
          'save',
        ),
        step(
          'Transfer the .mcue file and any needed reference files separately. Keep the originals unchanged.',
          'Pindahkan file .mcue dan file referensi yang diperlukan secara terpisah. Pertahankan isi file aslinya.',
        ),
        step(
          'On the destination device, save any current work first. In Editor, click **File → Open .mcue** (or **Project → Open .mcue** from the title on compact screens), select the .mcue file and verify the title, sections and cues. Reconnect local files when prompted.',
          'Di perangkat tujuan, simpan dulu pekerjaan yang sedang dibuka. Di Editor, klik **Berkas → Buka .mcue** (atau **Proyek → Buka .mcue** dari judul di layar ringkas), pilih file .mcue, lalu periksa judul, bagian, dan cue. Hubungkan kembali file lokal jika diminta.',
          'open',
        ),
      ],
      important: true,
      tip: pair(
        'The archive includes rendered cue audio and reference metadata such as filenames and fingerprints. It leaves out the backing recordings themselves.',
        'Arsip memuat audio cue hasil render serta metadata referensi seperti nama file dan sidik digital. Rekaman backing track tetap terpisah.',
      ),
    },
    {
      slug: 'reconnect-audio',
      title: pair('Reconnect local files', 'Menghubungkan kembali file lokal'),
      intro: pair(
        'Restore a reference lane that has a filename but no waveform.',
        'Pulihkan lajur referensi yang masih punya nama file tetapi kehilangan waveform.',
      ),
      steps: [
        step(
          'Click the disconnected lane. Check the filename beside **Not connected** in the Inspector (open Inspector on compact screens).',
          'Klik lajur yang terputus. Periksa nama file di dekat status **Belum terhubung** di Inspector (buka Inspector di layar ringkas).',
          'reconnect',
        ),
        step(
          'Choose **Connect file** and select the original recording. Grant access if the browser asks. ClickCue checks its SHA-256 fingerprint.',
          'Pilih **Hubungkan file** lalu pilih rekaman asli. Beri izin jika browser meminta. ClickCue akan memeriksa sidik digital SHA-256.',
        ),
        step(
          'Wait for **Connected** and the waveform. Repeat for every missing track, then verify the starting offset with Play.',
          'Tunggu status **Terhubung** dan waveform muncul. Ulangi untuk setiap track yang hilang, lalu periksa offset awal dengan Putar.',
          'connected',
        ),
      ],
      tip: pair(
        'A new mix or a re-encoded MP3 has different bytes even if the name matches. Use **Change file** for a deliberate replacement and check its timing.',
        'Mix baru atau MP3 yang dikodekan ulang punya isi berbeda meski namanya sama. Gunakan **Ganti file** untuk mengganti rekaman dan periksa waktunya.',
      ),
    },
    {
      slug: 'autosave',
      title: pair('Autosave and local storage', 'Penyimpanan otomatis dan lokal'),
      intro: pair(
        'Understand what will reopen on this device and when to make a backup.',
        'Kenali data yang akan terbuka lagi di perangkat ini dan kapan perlu membuat cadangan.',
      ),
      steps: [
        step(
          'Edit the title or a section and pause briefly. ClickCue stores the current project in this browser’s IndexedDB and caches rendered cues separately.',
          'Ubah judul atau bagian lalu tunggu sebentar. ClickCue menyimpan proyek aktif di IndexedDB browser ini dan menyimpan cache audio cue secara terpisah.',
          'autosave',
        ),
        step(
          'Save a .mcue backup. Reopen Studio in the same browser profile and check the title. File access may need to be granted again.',
          'Simpan cadangan .mcue. Buka kembali Studio di profil browser yang sama dan periksa judul. Izin akses file mungkin perlu diberikan lagi.',
        ),
        step(
          'Export again after changes. Keep these downloads with the original reference files in a project folder.',
          'Ekspor lagi setiap selesai mengubah proyek. Simpan hasil unduhan bersama file referensi asli dalam satu folder proyek.',
          'save',
        ),
      ],
      important: true,
      tip: pair(
        'Clearing site data, switching profiles or closing a private session can leave you without the local copy. There is no account sync.',
        'Menghapus data situs, berganti profil, atau menutup sesi privat bisa membuat salinan lokal tidak tersedia. Tidak ada sinkronisasi akun.',
      ),
    },
  ],
};
