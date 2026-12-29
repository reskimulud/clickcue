export const en = {
  'account.title': 'Account',
  'sync.changed': 'The song changed. Reopen the list and check the latest version.',
  'cloud.songs': 'Cloud songs',
  'cloud.history': 'Version history',
  'cloud.historyCopy': 'Restore as copy',
  'cloud.saved': 'Saved %s',
  'cloud.latest': 'Latest version',
  'cloud.previous': 'Earlier version',
  'cloud.alternate': 'Conflicting version',
  'cloud.current': 'Open now',
  'cloud.empty': 'No songs in this account yet.',
  'cloud.wait': 'Stop playback and return to the editor to compare versions.',
  'cloud.unavailable': 'Can’t reach the cloud. Your song is still here. Try again when connected.',
  'cloud.loading': 'Loading…',
  'cloud.open': 'Open song',
  'cloud.update': 'Load update',
  'cloud.mine': 'Keep mine',
  'cloud.theirs': 'Use theirs',
  'cloud.both': 'Keep both',
  'cloud.info.open':
    'Replace the open song and sync this song on this device? Back up the open song first.',
  'cloud.info.update':
    'Load the cloud version in place of your open song? You can back up your song first.',
  'cloud.info.mine':
    'Make your open song the latest cloud version? The other version stays in history.',
  'cloud.info.theirs':
    'Replace your song with the cloud version? Your edits stay in version history.',
  'cloud.info.both':
    'Keep the original in the cloud and continue with your edits as a separate synced song.',
  'cloud.info.history':
    'Open this version as a new local song? Back up the open song first. The cloud version stays unchanged.',
  'account.syncFailed': 'Couldn’t update the sync queue on this device. Check browser storage.',
  'sync.title': 'Song sync',
  'sync.untitled': 'Untitled song',
  'sync.setupFailed': 'Couldn’t set up sync. Check your song and browser storage.',
  'sync.off': 'Sync is off on this device.',
  'sync.enable': 'Set up sync',
  'sync.info.enable':
    'ClickCue will save this arrangement, cue audio and future edits to your account. Reference file names, sizes and fingerprints are included. Recordings stay on this device.',
  'sync.confirm.enable': 'Sync this song',
  'sync.synced': 'Synced',
  'sync.waiting': 'Waiting to sync. You can keep editing offline.',
  'sync.signed-out': 'Sign in again with the same account to sync.',
  'sync.removed': 'Cloud copy deleted. Your song stays here.',
  'sync.outdated': 'Update ClickCue before syncing this song.',
  'sync.rejected': 'This version couldn’t sync. Check your song and save a .mcue backup.',
  'sync.quota': 'Your cloud storage is full. Back up a song and delete an unused cloud copy.',
  'sync.storage':
    'Couldn’t save the sync queue. Download a .mcue backup and check browser storage.',
  'sync.update': 'A newer cloud version is available. Your open song hasn’t changed.',
  'sync.conflict': 'This song has different versions. Sync is paused until you choose a version.',
  'sync.retry': 'Retry sync',
  'sync.stop': 'Stop sync',
  'sync.info.stop':
    'Stop syncing on this device? Unsent changes stay local. The cloud copy stays in your account.',
  'sync.confirm.stop': 'Stop syncing here',
  'sync.delete': 'Delete cloud copy',
  'sync.info.delete':
    'Permanently delete the cloud copy and its history? Local songs stay on your devices.',
  'sync.confirm.delete': 'Delete permanently',
  'account.close': 'Close account settings',
  'account.checking': 'Checking your session…',
  'account.signedOut': 'You’re signed out',
  'account.expired': 'Your session ended. Sign in again to use your account.',
  'account.unavailable': 'We can’t reach your account. You can keep editing and playing offline.',
  'account.retry': 'Try again',
  'account.cancelled': 'Google sign-in was cancelled.',
  'account.error': 'Google sign-in failed. Please try again.',
  'account.changed': 'The active account changed. Check the email before continuing.',
  'account.saveFailed':
    'Studio couldn’t save your latest changes. Download a backup before trying again.',
  'account.backup': 'Download .mcue backup',
  'account.device': 'On this device',
  'account.local':
    'Songs, audio and file connections stay here after sign-out or account deletion. Anyone using this browser profile can open them. Use separate profiles on a shared device.',
  'account.intro':
    'Signing in is optional. Only songs you’ve chosen to sync with this account can upload.',
  'account.privacy': 'Account privacy notice',
  'account.data':
    'Google shares your email address and a unique ID so ClickCue can recognize you. We keep both until you delete your account. We don’t store your Google tokens, name or photo.',
  'account.retention':
    'A secure cookie keeps you signed in for up to 30 days. Signing out ends this session. Deletion removes live cloud data immediately. Backups expire within 7 days.',
  'account.recovery': 'Google is the only way back into this account. Keep a local .mcue backup.',
  'account.consent': 'I agree to ClickCue storing my email and Google ID for my account.',
  'account.google': 'Continue with Google',
  'account.signedIn': 'Signed in as',
  'account.switch': 'Switch account',
  'account.switchInfo': 'Continuing signs you out here before you choose a Google account.',
  'account.signOut': 'Sign out',
  'account.revoke': 'Sign out other devices',
  'account.revoked': 'Other devices have been signed out.',
  'account.delete': 'Delete account',
  'account.confirmTitle': 'Delete this account?',
  'account.confirm': 'Permanently delete account',
  'account.warning':
    'This permanently removes your account and cloud projects and signs out all devices. Your local song and audio stay on this device.',
  'account.deleted': 'Account deleted. Your local song is still here.',
  'account.recent':
    'Sign in again with the same Google account. Then confirm deletion within 10 minutes.',
  'account.again': 'Sign in again',
  'account.cancel': 'Cancel',
  'account.busy': 'Please wait…',
};

export const id: Record<keyof typeof en, string> = {
  'account.title': 'Akun',
  'sync.changed': 'Lagu berubah. Buka lagi daftar lagu dan periksa versi terbaru.',
  'cloud.songs': 'Lagu di cloud',
  'cloud.history': 'Riwayat versi',
  'cloud.historyCopy': 'Pulihkan salinan',
  'cloud.saved': 'Disimpan %s',
  'cloud.latest': 'Versi terbaru',
  'cloud.previous': 'Versi sebelumnya',
  'cloud.alternate': 'Versi yang bentrok',
  'cloud.current': 'Sedang dibuka',
  'cloud.empty': 'Belum ada lagu di akun ini.',
  'cloud.wait': 'Hentikan pemutaran dan kembali ke editor untuk membandingkan versi.',
  'cloud.unavailable': 'Cloud tidak dapat diakses. Lagumu tetap di sini. Coba lagi saat terhubung.',
  'cloud.loading': 'Memuat…',
  'cloud.open': 'Buka lagu',
  'cloud.update': 'Muat pembaruan',
  'cloud.mine': 'Pakai versi saya',
  'cloud.theirs': 'Pakai versi cloud',
  'cloud.both': 'Simpan keduanya',
  'cloud.info.open':
    'Ganti lagu yang terbuka dan sinkronkan lagu ini di perangkat ini? Cadangkan dulu lagu yang terbuka.',
  'cloud.info.update':
    'Ganti lagu yang terbuka dengan versi cloud? Kamu bisa mencadangkan lagumu dulu.',
  'cloud.info.mine':
    'Jadikan lagu yang terbuka sebagai versi terbaru di cloud? Versi lainnya tetap ada di riwayat.',
  'cloud.info.theirs': 'Ganti lagumu dengan versi cloud? Perubahanmu tetap ada di riwayat versi.',
  'cloud.info.both':
    'Pertahankan lagu asli di cloud dan lanjutkan editanmu sebagai lagu terpisah yang juga disinkronkan.',
  'cloud.info.history':
    'Buka versi ini sebagai lagu lokal baru? Cadangkan dulu lagu yang terbuka. Versi cloud tetap sama.',
  'account.syncFailed': 'Antrean sinkronisasi gagal diperbarui. Periksa penyimpanan browser.',
  'sync.title': 'Sinkronisasi lagu',
  'sync.untitled': 'Lagu tanpa judul',
  'sync.setupFailed': 'Gagal mengatur sinkronisasi. Periksa lagu dan penyimpanan browser.',
  'sync.off': 'Sinkronisasi nonaktif di perangkat ini.',
  'sync.enable': 'Atur sinkronisasi',
  'sync.info.enable':
    'ClickCue akan menyimpan aransemen, audio cue, dan perubahan berikutnya ke akunmu. Nama, ukuran, dan sidik jari file referensi ikut tersimpan. Rekaman tetap di perangkat ini.',
  'sync.confirm.enable': 'Sinkronkan lagu ini',
  'sync.synced': 'Tersinkron',
  'sync.waiting': 'Menunggu sinkronisasi. Kamu tetap bisa mengedit secara offline.',
  'sync.signed-out': 'Masuk lagi dengan akun yang sama untuk menyinkronkan lagu.',
  'sync.removed': 'Salinan cloud sudah dihapus. Lagumu tetap di sini.',
  'sync.outdated': 'Perbarui ClickCue sebelum menyinkronkan lagu ini.',
  'sync.rejected': 'Versi ini gagal disinkronkan. Periksa lagumu dan simpan cadangan .mcue.',
  'sync.quota':
    'Penyimpanan cloud penuh. Cadangkan lagu dan hapus salinan cloud yang tidak terpakai.',
  'sync.storage':
    'Antrean sinkronisasi gagal disimpan. Unduh cadangan .mcue dan periksa penyimpanan browser.',
  'sync.update': 'Ada versi baru di cloud. Lagu yang terbuka belum berubah.',
  'sync.conflict': 'Ada dua versi lagu ini. Sinkronisasi dijeda sampai kamu memilih versi.',
  'sync.retry': 'Coba sinkronkan lagi',
  'sync.stop': 'Hentikan sinkronisasi',
  'sync.info.stop':
    'Hentikan sinkronisasi di perangkat ini? Perubahan yang belum terkirim tetap di sini. Salinan cloud tetap di akunmu.',
  'sync.confirm.stop': 'Hentikan di sini',
  'sync.delete': 'Hapus salinan cloud',
  'sync.info.delete':
    'Hapus salinan cloud dan riwayatnya secara permanen? Lagu lokal tetap di perangkatmu.',
  'sync.confirm.delete': 'Hapus permanen',
  'account.close': 'Tutup pengaturan akun',
  'account.checking': 'Memeriksa sesi…',
  'account.signedOut': 'Kamu belum masuk',
  'account.expired': 'Sesimu berakhir. Masuk lagi untuk menggunakan akunmu.',
  'account.unavailable':
    'Akunmu belum bisa diakses. Kamu tetap bisa mengedit dan memutar lagu secara offline.',
  'account.retry': 'Coba lagi',
  'account.cancelled': 'Proses masuk dengan Google dibatalkan.',
  'account.error': 'Gagal masuk dengan Google. Silakan coba lagi.',
  'account.changed': 'Akun aktif berubah. Periksa email sebelum melanjutkan.',
  'account.saveFailed':
    'Studio gagal menyimpan perubahan terakhir. Unduh cadangan sebelum mencoba lagi.',
  'account.backup': 'Unduh cadangan .mcue',
  'account.device': 'Di perangkat ini',
  'account.local':
    'Lagu, audio, dan tautan ke file tetap di sini setelah kamu keluar atau menghapus akun. Siapa pun yang memakai profil browser ini bisa membukanya. Gunakan profil terpisah jika berbagi perangkat.',
  'account.intro':
    'Kamu bisa memakai Studio tanpa akun. Hanya lagu yang kamu pilih untuk disinkronkan dengan akun ini yang bisa diunggah.',
  'account.privacy': 'Pemberitahuan privasi akun',
  'account.data':
    'Google membagikan alamat email dan ID unik agar ClickCue bisa mengenalimu. Keduanya disimpan sampai kamu menghapus akun. Kami tidak menyimpan token Google, nama, atau fotomu.',
  'account.retention':
    'Cookie aman menjaga sesimu hingga 30 hari. Sesi ini berakhir saat kamu keluar. Saat akun dihapus, data di cloud langsung dihapus dan salinan cadangan kedaluwarsa dalam 7 hari.',
  'account.recovery':
    'Akun ini hanya bisa diakses melalui Google. Simpan cadangan .mcue di perangkatmu.',
  'account.consent': 'Saya setuju ClickCue menyimpan email dan ID Google saya untuk akun ini.',
  'account.google': 'Lanjutkan dengan Google',
  'account.signedIn': 'Masuk sebagai',
  'account.switch': 'Ganti akun',
  'account.switchInfo':
    'Jika dilanjutkan, kamu akan keluar dari akun ini sebelum memilih akun Google.',
  'account.signOut': 'Keluar',
  'account.revoke': 'Keluar dari perangkat lain',
  'account.revoked': 'Perangkat lain sudah keluar dari akun ini.',
  'account.delete': 'Hapus akun',
  'account.confirmTitle': 'Hapus akun ini?',
  'account.confirm': 'Hapus akun secara permanen',
  'account.warning':
    'Akun dan proyek di cloud akan dihapus secara permanen. Semua perangkat akan keluar. Lagu dan audio lokal tetap ada di perangkat ini.',
  'account.deleted': 'Akun dihapus. Lagu lokalmu tetap di sini.',
  'account.recent':
    'Masuk lagi dengan akun Google yang sama. Lalu konfirmasi penghapusan dalam 10 menit.',
  'account.again': 'Masuk lagi',
  'account.cancel': 'Batal',
  'account.busy': 'Harap tunggu…',
};
