import { pair, step, type Chapter } from '../model';

export const songArrangement: Chapter = {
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
          'Select Chorus and choose **⋯ → Duplicate section** beside the duration. A copy with its own cues appears at the end. Give it a clear name such as Final Chorus.',
          'Pilih Chorus lalu pilih **⋯ → Salin bagian** di samping durasi. Salinan beserta cue muncul di akhir lagu. Beri nama yang jelas seperti Final Chorus.',
          'copy',
        ),
        step(
          'Expand **Section order**. Drag the handle beside the copy up to the position before Outro. Check the new order on the ruler.',
          'Buka **Urutan bagian**. Seret pegangan di samping salinan ke posisi sebelum Outro. Periksa urutan baru di ruler.',
          'order',
        ),
        step(
          'To remove a section, select its name, then choose **⋯ → Delete section** beside the duration. Confirm if it contains cues.',
          'Untuk menghapus bagian, pilih namanya, lalu pilih **⋯ → Hapus bagian** di samping durasi. Konfirmasi jika ada cue di dalamnya.',
        ),
      ],
      important: true,
      tip: pair(
        'Deleting a section removes its cues. Save a .mcue copy before making major changes.',
        'Menghapus bagian juga menghapus cue di dalamnya. Simpan salinan .mcue sebelum mengubah banyak bagian.',
      ),
    },
  ],
};
