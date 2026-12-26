import type { Locale } from '../../lib/i18n';
import type { Shot } from './screenshots';

const pair = (en: string, id: string) => ({ en, id });
type Copy = Record<Locale, string>;
type Step = { text: Copy; image?: Shot };
const step = (en: string, id: string, image?: Shot): Step => ({ text: pair(en, id), image });

export type Lesson = {
  slug: string;
  title: Copy;
  intro: Copy;
  steps: Step[];
  tip: Copy;
  important?: boolean;
  video?: { youtubeId: string; title: Copy; duration: string; poster?: string };
};

const keyboardShortcutsVideo = {
  youtubeId: 'SmbNKt55EmM',
  title: pair(
    'Control Live Mode with keyboard shortcuts',
    'Mengendalikan Mode Live dengan pintasan keyboard',
  ),
  duration: '1:37',
};

// Set this ID when episode 11 is uploaded. Until then, show episode 10 with its own poster.
const troubleshootingYouTubeId = '';

export const chapters: { title: Copy; lessons: Lesson[] }[] = [
  {
    title: pair('Getting started', 'Memulai'),
    lessons: [
      {
        slug: 'introduction',
        title: pair('Your first rehearsal', 'Latihan pertama'),
        video: {
          youtubeId: 'TgmipOsaVGs',
          title: pair('Build your first click track', 'Membuat click track pertama'),
          duration: '2:03',
        },
        intro: pair(
          'Try a 16-second rehearsal with a steady click. All you need is a browser and headphones.',
          'Coba latihan 16 detik dengan click yang stabil. Siapkan browser dan headphone.',
        ),
        steps: [
          step(
            'Open **Studio** and stay in **Editor**. On a first visit you get an eight-bar Verse at 120 BPM in 4/4. If a song opens instead, save it before choosing **New**.',
            'Buka **Studio** dan tetap di **Editor**. Saat pertama dibuka, ada Verse delapan bar dengan tempo 120 BPM dan birama 4/4. Kalau lagu lama muncul, simpan dulu sebelum memilih **Baru**.',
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
            'Use the top bar for the song title and project files. Below it, the transport combines playback, the current time, section and cue buttons, and zoom.',
            'Gunakan bar atas untuk judul lagu dan file proyek. Di bawahnya ada kontrol pemutaran, waktu, tombol bagian dan cue, serta zoom.',
            'studio',
          ),
          step(
            'Select a section on the ruler, a cue block or a waveform. The **Inspector** shows settings for that selection on the left, or below the timeline on a narrow screen.',
            'Pilih bagian pada ruler, blok cue, atau waveform. **Inspector** menampilkan pengaturan pilihan itu di kiri, atau di bawah timeline pada layar sempit.',
            'overview',
          ),
          step(
            'Read the lanes from top to bottom. **Click** marks beats, **Cue** holds spoken prompts and **Ref** shows local recordings. The meter on the right shows the combined level.',
            'Baca lajur dari atas. **Click** menandai ketukan, **Cue** memuat arahan suara, dan **Ref** menampilkan rekaman lokal. Meter di kanan menunjukkan level gabungan.',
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
            'If the current song matters, choose **Save .mcue** first. Check the download before replacing the song.',
            'Jika lagu saat ini masih diperlukan, pilih **Simpan .mcue** dulu. Periksa hasil unduhan sebelum mengganti lagu.',
            'save',
          ),
          step(
            'Press **New** and confirm. The playhead returns to the start and the editor opens a fresh Verse.',
            'Tekan **Baru** dan konfirmasi. Playhead kembali ke awal dan editor menampilkan Verse baru.',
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
  },
  {
    title: pair('Song arrangement', 'Aransemen lagu'),
    lessons: [
      {
        slug: 'manage-sections',
        title: pair('Add and edit sections', 'Menambah dan mengedit bagian'),
        video: {
          youtubeId: 'rqpuAFK70kg',
          title: pair(
            'Arrange a song with sections, tempo and time signatures',
            'Menyusun bagian lagu, tempo, dan birama',
          ),
          duration: '3:11',
        },
        intro: pair(
          'Build a short arrangement with five sections of four bars each.',
          'Susun aransemen pendek berisi lima bagian, masing-masing empat bar.',
        ),
        steps: [
          step(
            'Click Verse in the ruler. Expand the detail card if needed. Set **Section name** to Intro and **Number of bars** to 4.',
            'Klik Verse di ruler. Buka kartu detail jika tertutup. Isi **Nama bagian** dengan Intro lalu ubah **Jumlah bar** menjadi 4.',
            'detail',
          ),
          step(
            'Click **+ Section**. The new section appears at the end. Name it Verse and check its tempo and length.',
            'Klik **+ Bagian**. Bagian baru muncul di akhir lagu. Beri nama Verse lalu cek tempo dan panjangnya.',
            'sections',
          ),
          step(
            'Repeat for Chorus, Bridge and Outro. At 120 BPM in 4/4, the total should read **0:40**. Zoom out to see all five names.',
            'Ulangi untuk Chorus, Bridge, dan Outro. Pada 120 BPM dan birama 4/4, durasi total seharusnya **0:40**. Perkecil zoom untuk melihat kelima nama.',
            'timeline',
          ),
        ],
        tip: pair(
          'Every new section starts with its own settings. Check them if the previous section used a different meter.',
          'Setiap bagian baru punya pengaturan awal sendiri. Periksa lagi jika birama bagian sebelumnya berbeda.',
        ),
      },
      {
        slug: 'tempo-and-time-signature',
        title: pair('Tempo, bars and time signature', 'Tempo, bar, dan birama'),
        intro: pair(
          'Match the click to the recording one section at a time.',
          'Sesuaikan click dengan rekaman untuk setiap bagian lagu.',
        ),
        steps: [
          step(
            'Select the section on the ruler. Enter **BPM** or use the small step buttons. The editor accepts 30–320 BPM.',
            'Pilih bagian pada ruler. Isi **BPM** atau gunakan tombol naik dan turun. Editor menerima 30–320 BPM.',
            'tempo',
          ),
          step(
            'Under **Time signature**, choose the beats per bar on the left and the note value on the right. Try 3/4 for three quarter-note beats in a bar.',
            'Pada **Birama**, pilih jumlah ketukan per bar di kiri dan nilai not di kanan. Coba 3/4 untuk tiga ketukan not seperempat dalam satu bar.',
          ),
          step(
            'Set **Number of bars** and check the duration beside the section name. Four bars of 4/4 at 120 BPM take eight seconds. Change to 3/4 and they take six.',
            'Atur **Jumlah bar** dan cek durasi di samping nama bagian. Empat bar 4/4 pada 120 BPM berdurasi delapan detik. Ubah ke 3/4 dan durasinya menjadi enam detik.',
          ),
        ],
        tip: pair(
          'After a tempo change, play across the next boundary. Section positions move, while a reference file keeps its original playback speed.',
          'Setelah mengubah tempo, putar melewati batas bagian berikutnya. Posisi bagian bergeser, sementara kecepatan rekaman referensi tetap.',
        ),
      },
      {
        slug: 'reorder-sections',
        title: pair('Copy, reorder and delete', 'Menyalin, mengurutkan, dan menghapus'),
        intro: pair(
          'Reuse a chorus with its cues, then move the copy into place.',
          'Gunakan lagi Chorus beserta cue di dalamnya, lalu pindahkan salinannya.',
        ),
        steps: [
          step(
            'Select Chorus and press the **copy icon** in its header. A copy with its own cues appears at the end. Give it a clear name such as Final Chorus.',
            'Pilih Chorus dan tekan **ikon salin** di judul kartu. Salinan beserta cue muncul di akhir lagu. Beri nama yang jelas seperti Final Chorus.',
            'copy',
          ),
          step(
            'Expand **Section order**. Drag the handle beside the copy up to the position before Outro. Check the new order on the ruler.',
            'Buka **Urutan bagian**. Seret pegangan di samping salinan ke posisi sebelum Outro. Periksa urutan baru di ruler.',
            'order',
          ),
          step(
            'To remove a section, select its name, expand its detail card and press the trash icon. Confirm if it contains cues.',
            'Untuk menghapus bagian, pilih namanya, buka kartu detail lalu tekan ikon tempat sampah. Konfirmasi jika ada cue di dalamnya.',
          ),
        ],
        important: true,
        tip: pair(
          'Deleting a section removes its cues. Save a .mcue copy before making major changes.',
          'Menghapus bagian juga menghapus cue di dalamnya. Simpan salinan .mcue sebelum mengubah banyak bagian.',
        ),
      },
    ],
  },
  {
    title: pair('Click track', 'Track click'),
    lessons: [
      {
        slug: 'click-track',
        title: pair('Set up the click', 'Mengatur click'),
        video: {
          youtubeId: 'C0TVZGen5kU',
          title: pair(
            'Set up the click and add subdivisions',
            'Mengatur click dan menambahkan subdivisi',
          ),
          duration: '2:25',
        },
        intro: pair(
          'Use the metronome to find the start of each bar and check the pulse.',
          'Gunakan metronom untuk mengenali awal bar dan memeriksa tempo.',
        ),
        steps: [
          step(
            'Set the tempo and time signature on the section card. Find **Click** immediately below the ruler. Taller marks indicate the first beat of each bar.',
            'Atur tempo dan birama di kartu bagian. Cari **Click** tepat di bawah ruler. Garis lebih tinggi menunjukkan ketukan pertama setiap bar.',
            'click',
          ),
          step(
            'Press **Play**. Use the speaker icon on the Click row to mute and unmute it. Adjust the slider until the accent is clear at a comfortable level.',
            'Tekan **Putar**. Gunakan ikon speaker di baris Click untuk membisukan dan mengaktifkannya lagi. Geser volume sampai aksen terdengar jelas dan nyaman.',
            'mixer',
          ),
          step(
            'Listen through the next section. If the pulse changes unexpectedly, stop and compare the BPM and time signature on both sides of the boundary.',
            'Dengarkan sampai bagian berikutnya. Jika ketukan berubah tanpa diduga, hentikan dan bandingkan BPM serta birama kedua bagian.',
          ),
        ],
        tip: pair(
          'The Click volume applies across the song. Tempo and subdivision belong to individual sections.',
          'Volume Click berlaku untuk seluruh lagu. Tempo dan subdivisi diatur per bagian.',
        ),
      },
      {
        slug: 'subdivision',
        title: pair('Add subdivisions', 'Menambah subdivisi'),
        intro: pair(
          'Hear an extra pulse halfway between beats without changing the length of a section.',
          'Tambahkan satu bunyi di tengah dua ketukan tanpa mengubah durasi bagian.',
        ),
        steps: [
          step(
            'Select a section and find **Click subdivision** below the time signature. Start with **Each beat** and count four clicks in one 4/4 bar.',
            'Pilih bagian lalu cari **Subdivisi click** di bawah birama. Mulai dengan **Tiap ketukan** dan hitung empat click dalam satu bar 4/4.',
          ),
          step(
            'Choose **2x (subdivision)**. The click lane now has smaller marks between beats. Listen for eight pulses per 4/4 bar.',
            'Pilih **2x (subdivisi)**. Lajur click kini punya garis kecil di antara ketukan. Dengarkan delapan bunyi dalam satu bar 4/4.',
            'subdivision',
          ),
          step(
            'Play from just before the next section. Keep the extra pulse only where it helps the band stay together.',
            'Putar sesaat sebelum bagian berikutnya. Gunakan subdivisi hanya pada bagian yang membutuhkan ketukan tambahan.',
            'beats',
          ),
        ],
        tip: pair(
          'The cue grid still uses bars and beats. Doubling the click leaves cue positions unchanged.',
          'Posisi cue tetap mengikuti bar dan ketukan. Menggandakan click tidak menggeser cue.',
        ),
      },
    ],
  },
  {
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
            'Click **+ Cue at playhead**. A block appears in the Cue lane and its settings open in the Inspector.',
            'Klik **+ Cue di playhead**. Blok baru muncul di lajur Cue dan pengaturannya terbuka di Inspector.',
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
            'Click a cue block. In the Inspector, choose **Section** first. Changing sections resets the bar and beat to 1.',
            'Klik blok cue. Di Inspector, pilih **Bagian** dulu. Mengganti bagian mengembalikan bar dan ketuk ke 1.',
            'timing',
          ),
          step(
            'Enter the bar and beat, both counted from 1. To move a cue two beats earlier than bar 4, beat 1 in 4/4, choose bar 3, beat 3.',
            'Masukkan bar dan ketuk, keduanya dihitung mulai dari 1. Untuk memajukan cue dua ketukan dari bar 4 ketuk 1 pada 4/4, pilih bar 3 ketuk 3.',
          ),
          step(
            'Or drag the cue left or right. It snaps to beats and can cross section boundaries. Click the ruler a bar earlier and play through the change.',
            'Atau seret cue ke kiri atau kanan. Blok mengikuti ketukan dan bisa melewati batas bagian. Klik ruler satu bar sebelumnya dan putar melewati transisi.',
            'ruler',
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
            'Use **Render all cues** for the remaining cues with text and no audio. Check for errors and save the .mcue file again.',
            'Gunakan **Render semua cue** untuk cue berisi teks yang belum punya audio. Periksa jika ada kesalahan, lalu simpan ulang file .mcue.',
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
  },
  {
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
            'In Editor, find **+ Add reference** below the Ref rows and select one audio file. Start with an MP3 or WAV your browser can decode.',
            'Di Editor, cari **+ Tambah referensi** di bawah baris Ref lalu pilih satu file audio. Mulai dengan MP3 atau WAV yang bisa dibaca browser.',
            'empty',
          ),
          step(
            'Wait for the waveform. Select it and verify the filename and **Connected** status in the Inspector.',
            'Tunggu sampai waveform muncul. Pilih waveform lalu cek nama file dan status **Terhubung** di Inspector.',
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
            'Use **+ Add reference** once per file. Choose recordings exported from the same starting point. Adding identical file content again selects the existing track.',
            'Gunakan **+ Tambah referensi** untuk tiap file. Pilih rekaman yang diekspor dari titik awal yang sama. Memilih file dengan isi identik akan memilih track yang sudah ada.',
          ),
          step(
            'Scroll vertically over either the track heads or the waveforms. Both move together, showing up to three rows at a time. The add button stays below them.',
            'Gulir vertikal di kepala track atau waveform. Keduanya bergerak bersama dan menampilkan hingga tiga baris. Tombol tambah tetap di bawahnya.',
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
            'Select the waveform. Leave **Snap to beat grid** on and drag right to delay the file or left to start it earlier. Turn snapping off for smaller adjustments.',
            'Pilih waveform. Aktifkan **Snap ke grid ketuk** lalu seret ke kanan agar file mulai lebih lambat atau ke kiri agar lebih awal. Matikan snap untuk penyesuaian kecil.',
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
  },
  {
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
            'Move **Zoom** left to see more bars, or right to spread beats apart. The timing of your song stays the same.',
            'Geser **Zoom** ke kiri untuk melihat lebih banyak bar atau ke kanan untuk merenggangkan ketukan. Waktu lagu tetap sama.',
            'zoom',
          ),
          step(
            'When the song extends past the right edge, swipe horizontally on a trackpad or try Shift + wheel over Click, Cue or a waveform. You can also use the timeline scrollbar.',
            'Saat lagu melampaui tepi kanan, usap horizontal di trackpad atau coba Shift + roda mouse di atas Click, Cue, atau waveform. Kamu juga bisa memakai scrollbar timeline.',
            'timeline',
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
            'Click the ruler one bar before the change. The playhead snaps to a beat and the section opens in the Inspector.',
            'Klik ruler satu bar sebelum perpindahan. Playhead mengikuti ketukan dan bagian terbuka di Inspector.',
            'ruler',
          ),
          step(
            'Press **Play** in Editor. Playback starts at the playhead without a count-in. Watch elapsed time beside the total duration.',
            'Tekan **Putar** di Editor. Pemutaran mulai dari playhead tanpa hitung masuk. Lihat waktu berjalan di samping durasi total.',
            'play',
          ),
          step(
            'Press **Stop** or click another spot on the ruler to stop and reposition. After reaching the song end, pressing Play starts from the beginning.',
            'Tekan **Stop** atau klik posisi lain pada ruler untuk berhenti dan berpindah. Setelah lagu selesai, tombol Putar memulai lagu dari awal.',
          ),
        ],
        tip: pair(
          'Start before the first word of a cue so you can hear the full instruction.',
          'Mulai sebelum kata pertama cue agar seluruh aba-aba terdengar.',
        ),
      },
    ],
  },
  {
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
            'Start with the headphone volume low. Use the speaker icons to isolate Click, then add Cue and each reference one by one.',
            'Mulai dengan volume headphone rendah. Gunakan ikon speaker agar hanya Click terdengar, lalu aktifkan Cue dan setiap referensi satu per satu.',
            'mixer',
          ),
          step(
            'Adjust each row’s slider during playback. The Cue slider changes all voices. For a single quiet prompt, select the cue and adjust its own volume under **Sound, speed, and level**.',
            'Geser volume tiap baris saat lagu berjalan. Slider Cue mengubah semua suara cue. Untuk satu cue yang pelan, pilih cue itu lalu atur volumenya di **Suara, kecepatan, dan level**.',
          ),
          step(
            'Watch the small track meters and the master dB meter on the right. If the combined signal crowds the top or sounds distorted, lower the loudest tracks.',
            'Amati meter kecil tiap track dan meter master dB di kanan. Jika level gabungan sering mendekati batas atas atau suara pecah, turunkan track yang paling keras.',
            'levels',
          ),
        ],
        tip: pair(
          'The project saves volume settings. Mute switches are temporary, so check them again after opening the file.',
          'Proyek menyimpan pengaturan volume. Status mute bersifat sementara, jadi periksa lagi setelah membuka file.',
        ),
      },
    ],
  },
  {
    title: pair('Live Mode', 'Mode Live'),
    lessons: [
      {
        slug: 'live-mode',
        title: pair('Get ready to perform', 'Persiapan sebelum tampil'),
        video: {
          youtubeId: 'DHEOhMIwjis',
          title: pair(
            'Start Live Mode with a one-bar count-in',
            'Memulai Mode Live dengan hitung masuk satu bar',
          ),
          duration: '2:46',
        },
        intro: pair(
          'Run a soundcheck on the device and output you will use on stage.',
          'Lakukan cek suara dengan perangkat dan keluaran audio yang akan dipakai di panggung.',
        ),
        steps: [
          step(
            'Save the project. Connect a wired audio interface to your monitor mixer and verify the left and right outputs at low volume. Keep the screen awake.',
            'Simpan proyek. Sambungkan audio interface berkabel ke mixer monitor dan periksa keluaran kiri dan kanan dengan volume rendah. Jaga agar layar tetap menyala.',
            'offline',
          ),
          step(
            'Select **Live Mode**. The top panel shows the current section and time. Check the connected reference count and read the next cue below the controls.',
            'Pilih **Mode Live**. Panel atas menampilkan bagian dan waktu saat ini. Cek jumlah referensi terhubung dan baca cue berikutnya di bawah kontrol.',
            'live',
          ),
          step(
            'Resolve any warnings via **Go to Editor**. Connect missing files and render silent cues. Return to Live Mode, choose the opening section and press **Start**.',
            'Atasi peringatan lewat **Ke Editor**. Hubungkan file yang hilang dan render cue yang belum berbunyi. Kembali ke Mode Live, pilih bagian pembuka, lalu tekan **Mulai**.',
            'warning',
          ),
        ],
        important: true,
        tip: pair(
          'The demo shows an unresolved warning. A cue without rendered audio will stay silent even when its text is visible.',
          'Gambar demo memperlihatkan peringatan yang belum diatasi. Cue tanpa audio hasil render tetap diam meskipun teksnya terlihat.',
        ),
      },
      {
        slug: 'count-in',
        title: pair('Jump sections and count in', 'Pindah bagian dan hitung masuk'),
        intro: pair(
          'Start a rehearsal at the chorus with a one-bar lead-in.',
          'Mulai latihan langsung dari Chorus dengan hitung masuk satu bar.',
        ),
        steps: [
          step(
            'While stopped in Live Mode, select **Chorus** in the row of section names. Check the large section title before starting.',
            'Saat Mode Live berhenti, pilih **Chorus** pada deretan nama bagian. Cek judul bagian yang tampil besar sebelum mulai.',
          ),
          step(
            'Enable **Count-in 1 bar before start** and press **Start**. In 4/4 at 120 BPM you hear four beats over two seconds before the section starts.',
            'Aktifkan **Hitung masuk 1 bar sebelum mulai** lalu tekan **Mulai**. Pada 4/4 dan 120 BPM kamu mendengar empat ketukan selama dua detik sebelum bagian dimulai.',
            'count',
          ),
          step(
            'Use **Previous** or **Next** to change the selected section. During playback a jump restarts at the chosen section using the current count-in setting.',
            'Gunakan **Sebelumnya** atau **Berikutnya** untuk mengganti bagian pilihan. Saat lagu berjalan, perpindahan memulai ulang dari bagian tujuan sesuai pengaturan hitung masuk.',
          ),
        ],
        tip: pair(
          'For an immediate jump, turn off count-in before switching. Check the Click mute switch if the lead-in is silent.',
          'Untuk langsung berpindah, matikan hitung masuk sebelum pindah. Jika hitungan tidak terdengar, periksa mute pada Click.',
        ),
      },
      {
        slug: 'keyboard-shortcuts',
        title: pair('Keyboard shortcuts', 'Pintasan keyboard'),
        video: keyboardShortcutsVideo,
        intro: pair(
          'Control Live Mode from a keyboard while keeping your hands near your instrument.',
          'Kendalikan Mode Live lewat keyboard agar tangan tetap dekat dengan instrumen.',
        ),
        steps: [
          step(
            'Open **Live Mode** and click an empty area of the panel. Press **Space** to start and again to stop.',
            'Buka **Mode Live** dan klik area kosong pada panel. Tekan **Spasi** untuk mulai dan tekan lagi untuk berhenti.',
            'keys',
          ),
          step(
            'Use **←** or **P** for the previous section and **→** or **N** for the next. Test while stopped first, then try during playback.',
            'Gunakan **←** atau **P** untuk bagian sebelumnya dan **→** atau **N** untuk berikutnya. Coba saat berhenti dulu, lalu saat lagu berjalan.',
          ),
          step(
            'Press **Esc** to stop. Select the next starting section before pressing Space again.',
            'Tekan **Esc** untuk berhenti. Pilih bagian awal berikutnya sebelum menekan Spasi lagi.',
          ),
        ],
        tip: pair(
          'Shortcuts apply in Live Mode. Move focus away from form controls first. Space on a focused button activates that button.',
          'Pintasan berlaku di Mode Live. Pindahkan fokus dari kolom isian dulu. Spasi saat fokus di tombol akan mengaktifkan tombol itu.',
        ),
      },
    ],
  },
  {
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
            'Finish rendering your cues, then press **Save .mcue**. Find the downloaded file in your browser’s downloads. Each export is a snapshot.',
            'Selesaikan render cue lalu tekan **Simpan .mcue**. Cari file di daftar unduhan browser. Setiap ekspor menyimpan kondisi proyek saat itu.',
            'save',
          ),
          step(
            'Transfer the .mcue file and any needed reference files separately. Keep the originals unchanged.',
            'Pindahkan file .mcue dan file referensi yang diperlukan secara terpisah. Pertahankan isi file aslinya.',
          ),
          step(
            'On the destination device, save any current work first. In Editor, click **Open**, select the .mcue file and verify the title, sections and cues. Reconnect local files when prompted.',
            'Di perangkat tujuan, simpan dulu pekerjaan yang sedang dibuka. Di Editor, klik **Buka**, pilih file .mcue, lalu periksa judul, bagian, dan cue. Hubungkan kembali file lokal jika diminta.',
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
            'Click the disconnected lane. Check the filename beside **Not connected** in the Inspector.',
            'Klik lajur yang terputus. Periksa nama file di dekat status **Belum terhubung** di Inspector.',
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
  },
  {
    title: pair('Offline & PWA', 'Offline dan PWA'),
    lessons: [
      {
        slug: 'offline',
        title: pair('Install and rehearse offline', 'Instalasi dan latihan offline'),
        intro: pair(
          'Prepare the deployed Studio while you still have internet access.',
          'Siapkan Studio di situs ClickCue saat koneksi internet masih tersedia.',
        ),
        steps: [
          step(
            'Open **Studio** online and let it finish loading. If your browser offers **Install app** or **Add to Home Screen**, choose it. On iPhone or iPad, look in Safari’s Share menu.',
            'Buka **Studio** saat online dan tunggu hingga selesai dimuat. Jika browser menyediakan **Instal aplikasi** atau **Tambahkan ke Layar Utama**, pilih opsi itu. Di iPhone atau iPad, cek menu Bagikan di Safari.',
          ),
          step(
            'Open the project in the browser or installed app you will actually use. Connect references, **Render all cues** and save a fresh .mcue copy.',
            'Buka proyek di browser atau aplikasi terpasang yang akan dipakai. Hubungkan referensi, pilih **Render semua cue**, lalu simpan salinan .mcue terbaru.',
            'render',
          ),
          step(
            'Disconnect from the network and reopen Studio. Play a section with a cue and a reference. Reconnect local files if required and check the monitor output.',
            'Putuskan jaringan lalu buka kembali Studio. Putar bagian yang memiliki cue dan referensi. Hubungkan file lokal lagi jika perlu dan periksa keluaran monitor.',
            'offline',
          ),
        ],
        important: true,
        tip: pair(
          'New voice synthesis needs a connection. Browser support and storage policies vary, so test offline on the performance device before leaving home.',
          'Pembuatan suara baru membutuhkan koneksi. Dukungan dan kebijakan penyimpanan browser berbeda, jadi lakukan uji offline di perangkat panggung sebelum berangkat.',
        ),
      },
    ],
  },
  {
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
  },
];

export const lessons = chapters.flatMap((chapter) => chapter.lessons);

export function searchLessons(query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return chapters.flatMap((chapter) =>
    chapter.lessons.filter((lesson) => {
      const text = [
        chapter.title,
        lesson.title,
        ...(lesson.video ? [lesson.video.title] : []),
        lesson.intro,
        ...lesson.steps.map((step) => step.text),
        lesson.tip,
      ]
        .flatMap((copy) => Object.values(copy))
        .join(' ')
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    }),
  );
}
