import { pair, step, type Chapter } from '../model';
import { introductionVideo } from '../introductionVideo';

export const gettingStarted: Chapter = {
  title: pair('Getting started', 'Memulai'),
  lessons: [
    {
      slug: 'introduction',
      title: pair('Your first rehearsal', 'Latihan pertama'),
      video: introductionVideo,
      intro: pair(
        'Try a 16-second rehearsal with a steady click. All you need is a browser and headphones.',
        'Coba latihan 16 detik dengan click yang stabil. Siapkan browser dan headphone.',
      ),
      steps: [
        step(
          'Open **Studio** and stay in **Editor**. On a first visit you get an eight-bar Verse at 120 BPM in 4/4. If a song opens instead, save it before choosing **File → New** (on a phone or tablet, open the song title and choose **New** in Project).',
          'Buka **Studio** dan tetap di **Editor**. Saat pertama dibuka, ada Verse delapan bar dengan tempo 120 BPM dan birama 4/4. Kalau lagu lama muncul, simpan dulu sebelum memilih **Berkas → Baru** (di HP atau tablet, buka judul lagu lalu pilih **Baru** di Proyek).',
          'new',
        ),
        step(
          'Turn your headphone level down. Click the beginning of the bar ruler, press **Play** and count four beats per bar. Listen for the accent on beat one.',
          'Kecilkan volume headphone. Klik awal penggaris bar (ruler), tekan **Putar**, lalu hitung empat ketukan per bar. Dengarkan aksen pada ketukan pertama.',
          'play',
        ),
        step(
          'Press **Stop** or let the eight bars finish. Add a spoken cue or a reference recording when you want to practise a transition.',
          'Tekan **Stop** atau tunggu sampai delapan bar selesai. Tambahkan cue suara atau rekaman referensi untuk melatih perpindahan bagian.',
        ),
      ],
      tip: pair(
        'You can use the click without signing in or generating voices. Use wired headphones to avoid Bluetooth delay.',
        'Click bisa langsung dipakai tanpa akun atau membuat suara cue. Gunakan headphone berkabel agar suara tidak terlambat akibat Bluetooth.',
      ),
    },
    {
      slug: 'studio-overview',
      title: pair('Find your way around Studio', 'Mengenal Studio'),
      intro: pair(
        'Follow the demo from Intro to Outro. Your own project may have fewer tracks.',
        'Ikuti proyek demo dari Intro sampai Outro. Jumlah track di proyekmu bisa berbeda.',
      ),
      steps: [
        step(
          'Edit the song title at the top. Open the arrow beside it for song details. Use **File** in the toolbar below to create, open or save a project. On a phone or tablet, tap the title to open **Project** for New, Open, Save and sync details.',
          'Edit judul lagu di atas. Pilih panah di sampingnya untuk melihat detail lagu. Gunakan **Berkas** di bilah bawah judul untuk membuat, membuka, atau menyimpan proyek. Di HP atau tablet, ketuk judul untuk membuka **Proyek** dan memilih Baru, Buka, Simpan, serta detail sinkronisasi.',
          'studio',
        ),
        step(
          'Use **Undo** and **Redo** beside **File** or in **⋯** to reverse or repeat an edit; on phones and tablets they sit in the transport, and **More** holds language, tutorial and keyboard shortcuts. After leaving a text field, press Ctrl+Z or Ctrl+Shift+Z (Cmd on Mac). One drag counts as one edit. Opening a project or reloading clears the history.',
          'Gunakan **Urungkan** dan **Ulangi** di samping **Berkas** atau di **⋯** untuk membatalkan atau mengulangi perubahan; di HP dan tablet keduanya ada di transport, sedangkan **Lainnya** memuat bahasa, panduan, dan pintasan keyboard. Setelah keluar dari kolom teks, tekan Ctrl+Z atau Ctrl+Shift+Z (Cmd di Mac). Satu kali geser dihitung sebagai satu perubahan. Riwayat dihapus saat membuka proyek atau memuat ulang halaman.',
        ),
        step(
          'Select a section on the ruler, a cue block or a waveform. On desktop the **Inspector** stays open on the left; on phones, tablets and compact laptops it opens when you tap **Inspector** in the bottom or side bar, as a panel or drawer. Selecting alone does not open it.',
          'Pilih bagian pada ruler, blok cue, atau waveform. Di desktop, **Inspector** tetap terbuka di kiri; di HP, tablet, dan laptop ringkas, Inspector terbuka saat kamu mengetuk **Inspector** di bilah bawah atau samping, sebagai panel atau laci. Memilih saja tidak membukanya.',
          'overview',
        ),
        step(
          'Read the lanes from top to bottom. **Click** marks beats, **Cue** holds spoken prompts and **Ref** shows local recordings. The master meter on the right (or inside **Mixer** on compact screens) shows the combined level.',
          'Baca lajur dari atas. **Click** menandai ketukan, **Cue** memuat arahan suara, dan **Ref** menampilkan rekaman lokal. Meter master di kanan (atau di dalam **Mixer** pada layar ringkas) menunjukkan level gabungan.',
        ),
      ],
      tip: pair(
        'The gold outlines in these screenshots point to controls. In Studio, use the question mark to open this guide in a separate tab.',
        'Garis emas pada gambar menandai kontrol yang dibahas. Di Studio, gunakan tanda tanya untuk membuka panduan ini di tab baru.',
      ),
    },
    {
      slug: 'create-project',
      title: pair('Create a project', 'Membuat proyek'),
      intro: pair(
        'Start a clean arrangement and keep a copy of the song you were working on.',
        'Mulai aransemen baru sambil menyimpan salinan lagu sebelumnya.',
      ),
      steps: [
        step(
          'If the current song matters, choose **File → Save .mcue** first (on compact screens open the song title and choose **Save .mcue** in Project). Check the download before replacing the song.',
          'Jika lagu saat ini masih diperlukan, pilih **Berkas → Simpan .mcue** dulu (di layar ringkas buka judul lagu lalu pilih **Simpan .mcue** di Proyek). Periksa hasil unduhan sebelum mengganti lagu.',
          'save',
        ),
        step(
          'Press **File → New** and confirm (or **Project → New** from the title on compact screens). The playhead returns to the start and the editor opens a fresh Verse.',
          'Tekan **Berkas → Baru** dan konfirmasi (atau **Proyek → Baru** dari judul di layar ringkas). Playhead kembali ke awal dan editor menampilkan Verse baru.',
          'new',
        ),
        step(
          'Enter a distinctive **Song title**, for example ClickCue Demo Song. Select Verse on the ruler and rename the section Intro. Save another copy under the new title.',
          'Isi **Judul lagu** yang mudah dikenali, misalnya ClickCue Demo Song. Pilih Verse pada ruler lalu ganti nama bagian menjadi Intro. Simpan salinan dengan judul baru.',
          'title',
        ),
      ],
      important: true,
      tip: pair(
        'Autosave remembers the current project in this browser. Export each song you want to keep.',
        'Penyimpanan otomatis mengingat proyek aktif di browser ini. Ekspor setiap lagu yang ingin kamu simpan.',
      ),
    },
  ],
};
