import { pair, step, type Chapter } from '../model';

export const clickTrack: Chapter = {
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
};
