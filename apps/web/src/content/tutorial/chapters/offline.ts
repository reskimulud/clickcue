import { pair, step, type Chapter } from '../model';

export const offline: Chapter = {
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
          'Open the project in the browser or installed app you will actually use. Connect references, **⋯ → Render all cues** (or **Tools → Cue** on compact screens) and save a fresh .mcue copy.',
          'Buka proyek di browser atau aplikasi terpasang yang akan dipakai. Hubungkan referensi, pilih **⋯ → Render semua cue** (atau **Alat → Cue** di layar ringkas), lalu simpan salinan .mcue terbaru.',
          'render',
        ),
        step(
          'In Live Mode, choose **Prepare offline** and check **Reopen offline**. If incomplete, save a backup and reload online. Then disconnect and reopen Studio. Play a section with a cue and a reference. Reconnect local files if required and check the monitor output.',
          'Di Mode Live, pilih **Siapkan offline** dan periksa **Buka lagi offline**. Jika belum lengkap, simpan cadangan lalu muat ulang saat online. Setelah itu, putuskan jaringan dan buka kembali Studio. Putar bagian yang memiliki cue dan referensi. Hubungkan file lokal lagi jika perlu dan periksa keluaran monitor.',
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
};
