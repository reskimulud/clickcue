import { pair, step, type Chapter } from '../model';

export const liveMode: Chapter = {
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
      video: {
        youtubeId: 'SmbNKt55EmM',
        title: pair(
          'Control Live Mode with keyboard shortcuts',
          'Mengendalikan Mode Live dengan pintasan keyboard',
        ),
        duration: '1:37',
      },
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
};
