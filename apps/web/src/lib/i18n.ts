// Translation dictionary (source of truth: English keys with ID translations)
// Plain module safe to import from server and client components.

export type Locale = 'en' | 'id';

export const LOCALES: Locale[] = ['en', 'id'];

const LOCALE_STORAGE_KEY = 'locale';

const LANGUAGE_NAMES: Record<Locale, string> = {
  en: 'English',
  id: 'Bahasa Indonesia',
};

const translations: Record<Locale, Record<string, string>> = {
  en: {
    // ---------- landing page ----------
    'nav.features': 'Features',
    'nav.how-it-works': 'How it works',
    'nav.tutorial': 'Tutorial',
    'nav.open-studio': 'Open Studio',
    'benefit.free': 'Free to use',
    'benefit.account': 'No account needed',
    'benefit.offline': 'Offline playback',
    'benefit.shield': 'Audio stays local',
    'showcase.editor.name': 'Editor',
    'showcase.editor.detail': 'Arrange sections, set tempos and place cues on the timeline.',
    'showcase.mixer.name': 'Mixer',
    'showcase.mixer.detail': 'Balance the click, voice cues and individual backing tracks.',
    'showcase.live.name': 'Live Mode',
    'showcase.live.detail': 'See the current section and the next cue at a glance.',
    'feature.click.title': 'A click that follows the song',
    'feature.click.body':
      'Set tempo, meter and subdivisions for each section. Switch from a slow intro to a faster verse right on the beat.',
    'feature.cue.title': 'Voice cues from text',
    'feature.cue.body':
      'Type “Chorus” and place it a bar early so everyone hears the change coming.',
    'feature.live.title': 'Control Live Mode',
    'feature.live.body':
      'Jump to a section with the arrow keys. Start or stop with the space bar.',
    'feature.mixer.title': 'Practise your part',
    'feature.mixer.body':
      'Load separate recordings, line them up with the click and mute the part you want to play yourself. Your files stay on your device.',
    'feature.file.title': 'One file for the band',
    'feature.file.body':
      'Share the arrangement and rendered cues in a .mcue file. Send the backing tracks separately.',
    'feature.offline.title': 'Ready offline',
    'feature.offline.body': 'Open Studio and generate your cues online. Play them back offline.',
    'step.song.title': 'Arrange your song',
    'step.song.body': 'Add sections and set the tempo and bar count.',
    'step.cue.title': 'Add voice cues',
    'step.cue.body': 'Choose a beat, type your cue and generate the voice.',
    'step.play.title': 'Press play',
    'step.play.body': 'Play along with the click or add your own recordings.',
    'faq.free.title': 'Is ClickCue free?',
    'faq.free.body':
      'Yes. ClickCue is free and open source. The hosted voice generator has a daily usage limit.',
    'faq.account.title': 'Do I need an account?',
    'faq.account.body':
      'No. Open Studio and start playing. Your browser saves your current project locally. Save a .mcue backup before clearing browser data.',
    'faq.offline.title': 'Can I use it offline?',
    'faq.offline.body':
      'Open Studio once while online and generate your cues in advance. Keep your reference files on the device. Test playback offline before your show.',
    'faq.privacy.title': 'Are my backing tracks uploaded?',
    'faq.privacy.body':
      'No. Studio reads recordings on your device. The project stores the file name, size and fingerprint so you can reconnect it later.',
    'faq.mobile.title': 'Can I use a phone or tablet?',
    'faq.mobile.body':
      'Yes. Try a recent browser on your device. A tablet or computer gives you more room for editing. For iPad, use Safari.',
    'faq.interface.title': 'Do I need an audio interface?',
    'faq.interface.body':
      'Wired headphones are enough to try it. For live shows, use an audio interface connected to your mixer or in-ear system. Bluetooth can introduce a delay.',
    'faq.share.title': 'How do I share a project?',
    'faq.share.body':
      'Save a .mcue file and send it to your band. It includes generated voice cues. Send the original recordings separately and reconnect them in Studio.',
    'faq.voice.title': 'Do voice cues need an internet connection?',
    'faq.voice.body':
      'New voice cues use Google Text-to-Speech online. Save your project after generating them so the audio is available offline.',
    'features.heading': 'From rehearsal to the stage',
    'steps.heading': 'Your first rehearsal',
    'steps.tutorial': 'Explore all tutorials',
    'faq.heading': 'Frequently asked questions',
    'cta.heading': 'Your next rehearsal starts here.',
    'cta.body': 'No sign-up. No installation required.',
    'footer.source': 'Open source',
    'showcase.heading': 'Inside',
    'showcase.views': 'Studio views',
    'showcase.enlarge': 'Enlarge screenshot',
    'showcase.close': 'Close',
    'hero.kicker': 'Click tracks & voice cues',
    'hero.beat': 'Stay on beat.',
    'hero.cue': 'Never miss a cue.',
    'hero.lead':
      'Build click tracks, add voice cues, and rehearse with your own backing tracks. Right in your browser.',
    'demo.label': 'Interactive audio demo',
    'demo.play': 'Play demo',
    'demo.stop': 'Stop demo',
    'demo.replay': 'Replay from start',
    'demo.mute': 'Mute',
    'demo.unmute': 'Unmute',
    'demo.error': 'Audio unavailable. Please try again.',
    'demo.loading': 'Loading demo…',
    'demo.hint': 'Tap a speaker to mute a track',

    // ---------- tooltips ----------
    'tooltip.info': 'Info',
    'tooltip.output':
      'Use an audio interface, not Bluetooth. Recommended: desktop Chrome/Edge or iPad Safari.',
    'tooltip.timeline':
      'Click the ruler to move the playhead and select a section. Play starts from the playhead. Click the reference waveform for settings, drag blocks/waveforms directly on the timeline.',
    'tooltip.inspector':
      'Click the ruler to select a section and move the playhead. Click a cue block to edit its text, sound, and level. Click the waveform or reference lane to set file, offset, and volume.',

    // ---------- accessibility labels ----------
    'aria.home': 'ClickCue — back to home',
    'aria.main-nav': 'Main navigation',
    'aria.highlights': 'Short highlights',
    'aria.studio-mode': 'Studio mode',
    'aria.close-notification': 'Close notification',
    'aria.arrangement': 'Song arrangement',
    'aria.zoom': 'Timeline zoom',
    'aria.click-pattern': 'Click pattern',
    'aria.reference-audio': 'Reference audio',
    'aria.master-level': 'Master level (RMS)',
    'aria.project-inspector': 'Project inspector',
    'aria.live-mode': 'Live mode',
    'aria.choose-section': 'Choose section',
    'aria.stage-notes': 'Stage notes',
    'aria.reference-block-title': 'Click for reference settings; drag to change offset',
    'aria.reference-block': 'Reference audio %s; click for settings, drag for offset',
    'aria.reference-unconnected':
      'Reference not connected. Open the inspector to connect.',
    'aria.reference-none': 'No reference audio yet. Choose a local file via inspector.',

    // ---------- studio header ----------
    'studio.editor': 'Editor',
    'studio.live-mode': 'Live Mode',
    'studio.new-project': 'New',
    'studio.open': 'Open',
    'studio.save': 'Save .mcue',
    'studio.language': 'Language',

    // ---------- loading ----------
    'studio.loading': 'Loading studio…',

    // ---------- notifications ----------
    'notify.new-project.confirm':
      'Start a new project? The current project will be replaced.',
    'notify.new-project.created': 'New project created.',
    'notify.remove-section.confirm':
      'Delete section "%s" along with %d cue(s) inside it?',
    'notify.remove-reference.confirm':
      'Remove reference audio from this project?',
    'notify.project-opened': 'Project opened.',
    'notify.project-saved': 'Project saved.',
    'notify.reference-connected': 'Reference audio connected.',
    'notify.reference-already-added': 'This reference audio is already added.',
    'notify.reference-choose-error': 'Failed to choose file.',
    'notify.reference-link-error': 'Failed to link file.',
    'notify.reference-file-mismatch': 'File does not match the reference audio.',
    'notify.cue-created': 'Cue ready.',
    'notify.cue-cached': 'Cue ready (from cache).',
    'notify.cue-error': 'Failed to create cue. Try again.',
    'notify.cue-render-error': 'Failed to create cue. Try again.',
    'notify.cue-empty-error': 'Cue text is required.',
    'notify.cue-too-long': 'Cue text is too long.',
    'notify.project-open-error': 'Failed to open the project file.',
    'notify.cues-all-have-audio': 'All cues already have audio.',
    'notify.cues-rendered': '%d cue(s) created.',
    'notify.cues-partial': '%d succeeded, %d failed. %s',
    'notify.playback-error': 'Playback failed. Try again.',
    'notify.preview-error': 'Cue audio failed to play.',
    'notify.preview-blocked': 'Press Play once more.',
    'notify.section-added': 'Add at least one song section first.',
    'notify.section-empty-name': 'Untitled',

    // ---------- project bar ----------
    'project.title-label': 'Song title',
    'project.title-placeholder': 'Song name',
    'project.sections-count': '%d sections · %s · %d cue',

    // ---------- transport ----------
    'transport.play': 'Play',
    'transport.stop': 'Stop',
    'transport.time': '%s / %s',
    'transport.cue-count': '%d cue',
    'transport.add-section': '+ Section',
    'transport.add-cue': '+ Cue at playhead',
    'transport.render-all': 'Render all cues',
    'transport.rendering': 'Rendering %d/%d…',
    'transport.zoom': 'Zoom',

    // ---------- arrange ----------
    'arrange.ruler-title': 'Bar',
    'arrange.ruler-click': 'Click to move the playhead.',
    'arrange.track.click': 'Click',
    'arrange.track.cue': 'Cue',
    'arrange.track.reference': 'Ref',
    'arrange.track.reference-index': 'Ref %d',
    'arrange.add-reference': '+ Add reference',
    'arrange.reference-empty': 'No reference audio yet. Add a local file to start.',
    'arrange.track.click-title': 'Click (metronome)',
    'arrange.track.cue-title': 'Cue TTS',
    'arrange.track.reference-title': 'Reference audio',
    'arrange.mute': 'Mute',
    'arrange.unmute': 'Unmute',
    'arrange.volume': 'Volume %s (%d%%)',
    'arrange.master-db': 'dB',
    'arrange.cue-empty': 'No cues yet.',
    'arrange.cue-empty-placeholder': '(cue empty)',
    'arrange.position-label': '%s · bar %d beat %d',
    'arrange.cue-aria': 'Cue %s at %s',
    'arrange.reading-waveform': 'Reading waveform…',
    'arrange.waveform-unavailable': 'Waveform unavailable',

    // ---------- live mode ----------
    'live.status-playing': 'Now playing',
    'live.status-ready': 'Ready to start',
    'live.no-section': 'No sections yet',
    'live.bar-beat': 'Bar %d · Beat %d',
    'live.start-from-section': 'Start from section %d',
    'live.count-in': 'Count-in… starting in %s seconds',
    'live.output-hint': 'Left-right output to mixer/IEM',
    'live.count-in-option': 'Count-in 1 bar before start',
    'live.reference-connected': 'Reference audio connected (%d)',
    'live.reference-disconnected': 'Reference audio connected %d/%d',
    'live.no-reference': 'No reference audio',
    'live.reference-warning':
      '%d reference audio file(s) not connected. Connect them in the Editor tab.',
    'live.missing-cues': '%d cue(s) have no audio.',
    'live.start': 'Start',
    'live.previous': 'Previous',
    'live.next': 'Next',
    'live.cue-empty': '(empty text)',
    'live.cue-position': '%s bar %d beat %d',

    // ---------- inspector ----------
    'inspector.title': 'Inspector',
    'inspector.section-order': 'Section order',
    'inspector.drag-section': 'Drag to reorder',
    'inspector.copy-section': 'Duplicate section',
    'inspector.copy-prefix': 'Copy of ',
    'inspector.choose-item': 'Select an item on the timeline',
    'inspector.choose-item-body': 'Click the ruler, a cue, or the reference lane.',
    'inspector.cue': 'Cue',
    'inspector.cue-position': '%s · bar %d beat %d',
    'inspector.audio-ready': 'Audio ready',
    'inspector.not-rendered': 'Not rendered',
    'inspector.cue-text': 'Cue text (TTS) · %d/%d',
    'inspector.cue-placeholder': 'Example: "Reff, 1 2 3 4"',
    'inspector.beat': 'Beat',
    'inspector.section': 'Section',
    'inspector.section-number': 'Section %d',
    'inspector.section-name': 'Section name',
    'inspector.delete-section': 'Delete section',
    'inspector.duration': 'Duration %s',
    'inspector.section-deleted-note': 'Deleting a section also removes its cues.',
    'inspector.bpm': 'BPM',
    'inspector.bpm-decrease': 'Decrease BPM',
    'inspector.bpm-increase': 'Increase BPM',
    'inspector.bars': 'Number of bars',
    'inspector.bars-decrease': 'Decrease number of bars',
    'inspector.bars-increase': 'Increase number of bars',
    'inspector.bar': 'bar',
    'inspector.time-signature': 'Time signature',
    'inspector.time-signature-numerator': 'Numerator',
    'inspector.time-signature-denominator': 'Denominator',
    'inspector.subdivision': 'Click subdivision',
    'inspector.subdivision-1': 'Each beat',
    'inspector.subdivision-2': '2x (subdivision)',
    'inspector.generate': 'Generate',
    'inspector.play-cue': 'Play cue',
    'inspector.playing': 'Playing…',
    'inspector.delete-cue': 'Delete cue',
    'inspector.advanced': 'Sound, speed, and level',
    'inspector.language': 'Language',
    'inspector.voice': 'Voice (optional)',
    'inspector.voice-placeholder': 'Default Google',
    'inspector.speed': 'Speed (%sx)',
    'inspector.volume': 'Volume cue (%d%%)',
    'inspector.pan': 'Pan',
    'inspector.pan-center': 'center',
    'inspector.pan-left': 'left %d%%',
    'inspector.pan-right': 'right %d%%',
    'inspector.audio': 'Audio',
    'inspector.local-reference': 'Local reference',
    'inspector.reference-connected': 'Connected',
    'inspector.reference-disconnected': 'Not connected',
    'inspector.reference-name': 'Fingerprint: %s… · file not saved in .mcue',
    'inspector.connect-file': 'Connect file',
    'inspector.checking': 'Checking…',
    'inspector.change-file': 'Change file',
    'inspector.delete': 'Delete',
    'inspector.no-backing-track': 'No backing track yet.',
    'inspector.choose-reference': 'Choose reference audio',
    'inspector.reading-file': 'Reading file…',
    'inspector.offset-label': 'Reference offset (seconds)',
    'inspector.offset-minus': '-10 ms',
    'inspector.offset-plus': '+10 ms',
    'inspector.offset-earlier': 'Shift reference 10 milliseconds earlier',
    'inspector.offset-later': 'Shift reference 10 milliseconds later',
    'inspector.offset-reset': 'Reset',
    'inspector.offset-unit': 's',
    'inspector.snap': 'Snap to beat grid',
    'inspector.snap-hint': 'Dragging the waveform follows the beat grid.',
    'inspector.volume-label': 'Reference volume (%d%%)',
    'inspector.volume-aria': 'Reference audio volume',
    'inspector.offset-note':
      'Positive = reference starts later. Drag waveform in Reference lane, or use the buttons/input above.',
    'inspector.go-editor': 'Go to Editor',
    'inspector.next-cue': 'Next cue',
    'inspector.next-cue-empty': 'No cues after this position.',
    'inspector.next-cue-not-rendered': ' · not rendered',
    'inspector.shortcuts-space': 'start / stop',
    'inspector.shortcuts-arrows': 'jump section',
    'inspector.shortcuts-esc': 'stop',
    'inspector.stage-notes-title': 'Before performing',
    'inspector.stage-notes-1': 'Use an audio interface, not Bluetooth.',
    'inspector.stage-notes-2': 'Keep the screen on and the device unlocked.',
    'inspector.stage-notes-3': 'Check cues and reference audio before going live.',
  },
  id: {
    // ---------- landing page ----------
    'nav.features': 'Fitur',
    'nav.how-it-works': 'Cara kerja',
    'nav.tutorial': 'Panduan',
    'nav.open-studio': 'Buka Studio',
    'benefit.free': 'Gratis',
    'benefit.account': 'Tanpa akun',
    'benefit.offline': 'Bisa diputar offline',
    'benefit.shield': 'Audio tetap lokal',
    'showcase.editor.name': 'Editor',
    'showcase.editor.detail': 'Susun bagian lagu, atur tempo, dan tempatkan cue di timeline.',
    'showcase.mixer.name': 'Mixer',
    'showcase.mixer.detail': 'Atur volume click, cue suara, dan tiap backing track.',
    'showcase.live.name': 'Mode Live',
    'showcase.live.detail': 'Lihat bagian yang sedang dimainkan dan cue berikutnya.',
    'feature.click.title': 'Click yang mengikuti lagu',
    'feature.click.body':
      'Atur tempo, birama, dan subdivisi tiap bagian. Beralih dari intro yang lambat ke verse yang lebih cepat tepat di ketukan pertama.',
    'feature.cue.title': 'Cue suara dari teks',
    'feature.cue.body': 'Ketik “Chorus” dan letakkan satu bar lebih awal agar semua siap masuk.',
    'feature.live.title': 'Kontrol saat tampil',
    'feature.live.body':
      'Pilih bagian dengan tombol panah. Tekan spasi untuk mulai atau berhenti.',
    'feature.mixer.title': 'Latih bagianmu',
    'feature.mixer.body':
      'Muat beberapa rekaman, selaraskan dengan click, lalu bisukan bagian yang ingin kamu mainkan sendiri. File tetap di perangkatmu.',
    'feature.file.title': 'Satu file untuk satu band',
    'feature.file.body':
      'Bagikan aransemen dan cue yang sudah dirender dalam file .mcue. Kirim backing track secara terpisah.',
    'feature.offline.title': 'Siap tanpa internet',
    'feature.offline.body':
      'Buka Studio dan buat cue saat online. Putar kembali tanpa internet.',
    'step.song.title': 'Susun lagumu',
    'step.song.body': 'Buat bagian lagu, lalu atur tempo dan jumlah bar.',
    'step.cue.title': 'Tambahkan cue suara',
    'step.cue.body': 'Pilih ketukan, ketik cue, lalu buat suaranya.',
    'step.play.title': 'Mulai latihan',
    'step.play.body': 'Ikuti click atau tambahkan rekamanmu sendiri.',
    'faq.free.title': 'Apakah ClickCue gratis?',
    'faq.free.body':
      'Ya. ClickCue gratis dan open source. Layanan pembuatan suara di situs ini memiliki batas penggunaan harian.',
    'faq.account.title': 'Apakah saya perlu membuat akun?',
    'faq.account.body':
      'Tidak. Langsung buka Studio dan mulai latihan. Browser menyimpan proyekmu secara lokal. Simpan cadangan .mcue sebelum menghapus data browser.',
    'faq.offline.title': 'Apakah ClickCue bisa dipakai offline?',
    'faq.offline.body':
      'Buka Studio sekali saat online dan buat suara cue terlebih dahulu. Simpan file referensi di perangkat. Uji pemutaran secara offline sebelum tampil.',
    'faq.privacy.title': 'Apakah backing track saya diunggah?',
    'faq.privacy.body':
      'Tidak. Studio membaca rekaman di perangkatmu. Proyek menyimpan nama, ukuran, dan sidik jari file agar bisa dihubungkan kembali.',
    'faq.mobile.title': 'Bisa dipakai di HP atau tablet?',
    'faq.mobile.body':
      'Bisa. Gunakan browser terbaru. Layar tablet atau komputer memberi lebih banyak ruang saat mengedit. Gunakan Safari di iPad.',
    'faq.interface.title': 'Apakah saya perlu audio interface?',
    'faq.interface.body':
      'Untuk mencoba, cukup gunakan headphone berkabel. Saat tampil, hubungkan audio interface ke mixer atau sistem in-ear. Bluetooth bisa menyebabkan jeda.',
    'faq.share.title': 'Bagaimana cara membagikan proyek?',
    'faq.share.body':
      'Simpan file .mcue dan kirim ke anggota band. Suara cue yang sudah dibuat ikut tersimpan. Kirim rekaman asli secara terpisah lalu hubungkan kembali di Studio.',
    'faq.voice.title': 'Apakah cue suara memerlukan internet?',
    'faq.voice.body':
      'Pembuatan suara baru menggunakan Google Text-to-Speech secara online. Simpan proyek setelah membuat suara agar bisa diputar offline.',
    'features.heading': 'Dari latihan hingga panggung',
    'steps.heading': 'Latihan pertamamu',
    'steps.tutorial': 'Lihat panduan lengkap',
    'faq.heading': 'Pertanyaan umum',
    'cta.heading': 'Mulai latihanmu di sini.',
    'cta.body': 'Tanpa daftar. Tanpa instalasi.',
    'footer.source': 'Perangkat lunak sumber terbuka',
    'showcase.heading': 'Kenali',
    'showcase.views': 'Tampilan Studio',
    'showcase.enlarge': 'Perbesar gambar',
    'showcase.close': 'Tutup',
    'hero.kicker': 'Click track & cue suara',
    'hero.beat': 'Jaga tempo.',
    'hero.cue': 'Ikuti tiap cue.',
    'hero.lead':
      'Buat click track, tambahkan cue suara, dan berlatih dengan backing track sendiri. Langsung di browser.',
    'demo.label': 'Demo audio interaktif',
    'demo.play': 'Putar demo',
    'demo.stop': 'Hentikan demo',
    'demo.replay': 'Putar dari awal',
    'demo.mute': 'Bisukan',
    'demo.unmute': 'Aktifkan suara',
    'demo.error': 'Audio gagal dimuat. Coba putar lagi.',
    'demo.loading': 'Memuat demo…',
    'demo.hint': 'Ketuk ikon speaker untuk membisukan track',

    // ---------- tooltips ----------
    'tooltip.info': 'Info',
    'tooltip.output':
      'Gunakan audio interface, bukan Bluetooth. Disarankan: Chrome/Edge desktop atau Safari iPad.',
    'tooltip.timeline':
      'Klik ruler untuk memindahkan playhead dan memilih bagian. Tombol Putar mulai dari playhead. Klik waveform referensi untuk pengaturan, geser blok/waveform langsung di timeline.',
    'tooltip.inspector':
      'Klik ruler untuk memilih bagian dan memindah playhead. Klik blok cue untuk mengedit teks, suara, dan levelnya. Klik waveform atau lane referensi untuk mengatur file, offset, dan volumenya.',

    // ---------- accessibility labels ----------
    'aria.home': 'ClickCue — kembali ke beranda',
    'aria.main-nav': 'Navigasi utama',
    'aria.highlights': 'Keunggulan singkat',
    'aria.studio-mode': 'Mode studio',
    'aria.close-notification': 'Tutup notifikasi',
    'aria.arrangement': 'Arrangement lagu',
    'aria.zoom': 'Zoom timeline',
    'aria.click-pattern': 'Pola click',
    'aria.reference-audio': 'Audio referensi',
    'aria.master-level': 'Level master (RMS)',
    'aria.project-inspector': 'Inspector project',
    'aria.live-mode': 'Mode live',
    'aria.choose-section': 'Pilih bagian',
    'aria.stage-notes': 'Catatan panggung',
    'aria.reference-block-title':
      'Klik untuk pengaturan referensi; geser untuk mengubah offset',
    'aria.reference-block':
      'Audio referensi %s; klik untuk pengaturan, geser untuk offset',
    'aria.reference-unconnected':
      'Referensi belum terhubung. Buka inspector untuk menghubungkan.',
    'aria.reference-none':
      'Belum ada audio referensi. Pilih file lokal lewat inspector.',

    // ---------- studio header ----------
    'studio.editor': 'Editor',
    'studio.live-mode': 'Mode Live',
    'studio.new-project': 'Baru',
    'studio.open': 'Buka',
    'studio.save': 'Simpan .mcue',
    'studio.language': 'Bahasa',

    // ---------- loading ----------
    'studio.loading': 'Memuat studio…',

    // ---------- notifications ----------
    'notify.new-project.confirm':
      'Mulai project baru? Project saat ini akan diganti.',
    'notify.new-project.created': 'Project baru dibuat.',
    'notify.remove-section.confirm':
      'Hapus bagian "%s" beserta %d cue di dalamnya?',
    'notify.remove-reference.confirm':
      'Hapus audio referensi dari project ini?',
    'notify.project-opened': 'Project dibuka.',
    'notify.project-saved': 'Project tersimpan.',
    'notify.reference-connected': 'Audio referensi terhubung.',
    'notify.reference-already-added': 'Audio referensi ini sudah ditambahkan.',
    'notify.reference-choose-error': 'Gagal memilih file.',
    'notify.reference-link-error': 'Gagal menghubungkan file.',
    'notify.reference-file-mismatch': 'File tidak cocok dengan audio referensi.',
    'notify.cue-created': 'Cue siap.',
    'notify.cue-cached': 'Cue siap (diambil dari cache).',
    'notify.cue-error': 'Gagal membuat cue. Coba lagi.',
    'notify.cue-render-error': 'Gagal membuat cue. Coba lagi.',
    'notify.cue-empty-error': 'Teks cue wajib diisi.',
    'notify.cue-too-long': 'Teks cue terlalu panjang.',
    'notify.project-open-error': 'Gagal membuka file project.',
    'notify.cues-all-have-audio': 'Semua cue sudah punya audio.',
    'notify.cues-rendered': '%d cue dibuat.',
    'notify.cues-partial': '%d berhasil, %d gagal. %s',
    'notify.playback-error': 'Gagal memutar. Coba lagi.',
    'notify.preview-error': 'Audio cue gagal diputar.',
    'notify.preview-blocked': 'Tekan Putar sekali lagi.',
    'notify.section-added': 'Tambahkan minimal satu bagian lagu dulu.',
    'notify.section-empty-name': 'Tanpa nama',

    // ---------- project bar ----------
    'project.title-label': 'Judul lagu',
    'project.title-placeholder': 'Nama lagu',
    'project.sections-count': '%d bagian · %s · %d cue',

    // ---------- transport ----------
    'transport.play': 'Putar',
    'transport.stop': 'Stop',
    'transport.time': '%s / %s',
    'transport.cue-count': '%d cue',
    'transport.add-section': '+ Bagian',
    'transport.add-cue': '+ Cue di playhead',
    'transport.render-all': 'Render semua cue',
    'transport.rendering': 'Merender %d/%d…',
    'transport.zoom': 'Zoom',

    // ---------- arrange ----------
    'arrange.ruler-title': 'Bar',
    'arrange.ruler-click': 'Klik untuk memindahkan playhead.',
    'arrange.track.click': 'Click',
    'arrange.track.cue': 'Cue',
    'arrange.track.reference': 'Ref',
    'arrange.track.reference-index': 'Ref %d',
    'arrange.add-reference': '+ Tambah referensi',
    'arrange.reference-empty':
      'Belum ada audio referensi. Tambahkan file lokal untuk mulai.',
    'arrange.track.click-title': 'Click (metronom)',
    'arrange.track.cue-title': 'Cue TTS',
    'arrange.track.reference-title': 'Audio referensi',
    'arrange.mute': 'Mute',
    'arrange.unmute': 'Unmute',
    'arrange.volume': 'Volume %s (%d%%)',
    'arrange.master-db': 'dB',
    'arrange.cue-empty': 'Belum ada cue.',
    'arrange.cue-empty-placeholder': '(cue kosong)',
    'arrange.position-label': '%s · bar %d ketuk %d',
    'arrange.cue-aria': 'Cue %s di %s',
    'arrange.reading-waveform': 'Membaca waveform…',
    'arrange.waveform-unavailable': 'Waveform tidak tersedia',

    // ---------- live mode ----------
    'live.status-playing': 'Sedang berjalan',
    'live.status-ready': 'Siap dimulai',
    'live.no-section': 'Belum ada bagian',
    'live.bar-beat': 'Bar %d · Ketuk %d',
    'live.start-from-section': 'Mulai dari bagian %d',
    'live.count-in': 'Hitung masuk… mulai dalam %s detik',
    'live.output-hint': 'Kiri-kanan keluaran ke mixer/IEM',
    'live.count-in-option': 'Hitung masuk 1 bar sebelum mulai',
    'live.reference-connected': 'Audio referensi terhubung (%d)',
    'live.reference-disconnected': 'Audio referensi terhubung %d/%d',
    'live.no-reference': 'Tanpa audio referensi',
    'live.reference-warning':
      '%d file audio referensi belum terhubung. Hubungkan di tab Editor.',
    'live.missing-cues': '%d cue belum punya audio.',
    'live.start': 'Mulai',
    'live.previous': 'Sebelumnya',
    'live.next': 'Berikutnya',
    'live.cue-empty': '(teks kosong)',
    'live.cue-position': '%s bar %d ketuk %d',

    // ---------- inspector ----------
    'inspector.title': 'Inspector',
    'inspector.section-order': 'Urutan bagian',
    'inspector.drag-section': 'Geser untuk mengubah urutan',
    'inspector.copy-section': 'Salin bagian',
    'inspector.copy-prefix': 'Copy of ',
    'inspector.choose-item': 'Pilih item di timeline',
    'inspector.choose-item-body': 'Klik ruler, cue, atau lane referensi.',
    'inspector.cue': 'Cue',
    'inspector.cue-position': '%s · bar %d ketuk %d',
    'inspector.audio-ready': 'Audio siap',
    'inspector.not-rendered': 'Belum di-render',
    'inspector.cue-text': 'Teks cue (TTS) · %d/%d',
    'inspector.cue-placeholder': 'Contoh: "Reff, 1 2 3 4"',
    'inspector.beat': 'Ketuk',
    'inspector.section': 'Bagian',
    'inspector.section-number': 'Bagian %d',
    'inspector.section-name': 'Nama bagian',
    'inspector.delete-section': 'Hapus bagian',
    'inspector.duration': 'Durasi %s',
    'inspector.section-deleted-note': 'Menghapus bagian juga akan menghapus cue di dalamnya.',
    'inspector.bpm': 'BPM',
    'inspector.bpm-decrease': 'Kurangi BPM',
    'inspector.bpm-increase': 'Tambah BPM',
    'inspector.bars': 'Jumlah bar',
    'inspector.bars-decrease': 'Kurangi jumlah bar',
    'inspector.bars-increase': 'Tambah jumlah bar',
    'inspector.bar': 'bar',
    'inspector.time-signature': 'Birama',
    'inspector.time-signature-numerator': 'Pembilang',
    'inspector.time-signature-denominator': 'Penyebut',
    'inspector.subdivision': 'Subdivisi click',
    'inspector.subdivision-1': 'Tiap ketukan',
    'inspector.subdivision-2': '2x (subdivisi)',
    'inspector.generate': 'Generate',
    'inspector.play-cue': 'Putar cue',
    'inspector.playing': 'Memutar…',
    'inspector.delete-cue': 'Hapus cue',
    'inspector.advanced': 'Suara, kecepatan, dan level',
    'inspector.language': 'Bahasa',
    'inspector.voice': 'Voice (opsional)',
    'inspector.voice-placeholder': 'Default Google',
    'inspector.speed': 'Kecepatan (%sx)',
    'inspector.volume': 'Volume cue (%d%%)',
    'inspector.pan': 'Pan',
    'inspector.pan-center': 'tengah',
    'inspector.pan-left': 'kiri %d%%',
    'inspector.pan-right': 'kanan %d%%',
    'inspector.audio': 'Audio',
    'inspector.local-reference': 'Referensi lokal',
    'inspector.reference-connected': 'Terhubung',
    'inspector.reference-disconnected': 'Belum terhubung',
    'inspector.reference-name': 'Sidik: %s… · file tidak ikut tersimpan di .mcue',
    'inspector.connect-file': 'Hubungkan file',
    'inspector.checking': 'Memeriksa…',
    'inspector.change-file': 'Ganti file',
    'inspector.delete': 'Hapus',
    'inspector.no-backing-track': 'Belum ada backing track.',
    'inspector.choose-reference': 'Pilih audio referensi',
    'inspector.reading-file': 'Membaca file…',
    'inspector.offset-label': 'Offset referensi (detik)',
    'inspector.offset-minus': '-10 ms',
    'inspector.offset-plus': '+10 ms',
    'inspector.offset-earlier': 'Geser referensi 10 milidetik lebih awal',
    'inspector.offset-later': 'Geser referensi 10 milidetik lebih lambat',
    'inspector.offset-reset': 'Reset',
    'inspector.offset-unit': 's',
    'inspector.snap': 'Snap ke grid ketuk',
    'inspector.snap-hint': 'Waveform digeser mengikuti grid ketuk.',
    'inspector.volume-label': 'Volume referensi (%d%%)',
    'inspector.volume-aria': 'Volume audio referensi',
    'inspector.offset-note':
      'Positif = referensi mulai lebih lambat. Geser waveform di lane Referensi, atau gunakan tombol/input ini.',
    'inspector.go-editor': 'Ke Editor',
    'inspector.next-cue': 'Cue berikutnya',
    'inspector.next-cue-empty': 'Tidak ada cue setelah posisi ini.',
    'inspector.next-cue-not-rendered': ' · belum di-render',
    'inspector.shortcuts-space': 'mulai / stop',
    'inspector.shortcuts-arrows': 'pindah bagian',
    'inspector.shortcuts-esc': 'stop',
    'inspector.stage-notes-title': 'Sebelum tampil',
    'inspector.stage-notes-1': 'Gunakan audio interface, bukan Bluetooth.',
    'inspector.stage-notes-2': 'Biarkan layar menyala dan perangkat tidak terkunci.',
    'inspector.stage-notes-3': 'Cek cue dan audio referensi sebelum tampil.',
  },
};

/** Detect locale from localStorage or browser language. Falls back to 'en'. */
export function getLocale(): Locale {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored && LOCALES.includes(stored as Locale)) {
        return stored as Locale;
      }
    } catch {
      // localStorage unavailable
    }
    const lang = navigator.language?.toLowerCase();
    if (lang?.startsWith('id')) return 'id';
  }
  return 'en';
}

/** Save locale preference to localStorage. */
export function setLocale(locale: Locale): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // localStorage unavailable
    }
  }
}

export function getLanguageName(locale: Locale): string {
  return LANGUAGE_NAMES[locale];
}

/** Translate a dot-notation key with printf-style %s / %d replacements. */
export function t(key: string, locale: Locale, ...args: unknown[]): string {
  const dict = translations[locale] ?? translations.en;
  let text = dict[key] ?? translations.en[key] ?? key;

  for (const arg of args) {
    text = text.replace(/%s|%d/, String(arg));
  }

  return text.replace(/%%/g, '%');
}
