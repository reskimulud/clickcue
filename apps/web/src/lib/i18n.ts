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
    // ---------- layout / brand ----------
    'brand.name': 'ClickCue',
    'brand.tagline': 'Click track & cue audio for in-ear monitoring musicians',
    'brand.meta.description':
      'Create click tracks and cue TTS for in-ear monitoring musicians. No login, works offline, shareable .mcue files across devices.',

    // ---------- landing page ----------
    'nav.home': 'ClickCue',
    'nav.features': 'Features',
    'nav.how-it-works': 'How it works',
    'nav.open-studio': 'Open Studio',
    'badge': 'No login · Offline-first · .mcue files',
    'hero.title': 'Click and cue in your ears,<br/>tempo stays locked.',
    'hero.lead':
      'ClickCue arranges click tracks and cue audio for in-ear monitoring musicians. Set tempo per section, write cues, render their sound, then perform with backing tracks that stay on your device.',
    'hero.cta.open-studio': 'Open Studio',
    'hero.cta.how-it-works': 'See how it works',
    'hero.note':
      'Needs Chrome/Edge on laptop or Safari on iPad. Stereo output to audio interface, not Bluetooth.',
    'mock.title': 'new-song.mcue',
    'mock.pill': 'Ready offline',
    'mock.label.verse': 'Verse',
    'mock.meta': '120 BPM · 4/4 · 8 bar',
    'mock.cue.tag': 'Bar 5 · beat 1',
    'mock.cue.text': '“Reff, 1 2 3 4”',
    'mock.play': 'Start',
    'mock.meta2': 'Bar 5 · beat 1',
    'strip.account': 'Start without an account',
    'strip.account.body':
      'Open, arrange songs, use for practice right away.',
    'strip.backing': 'Backing track not uploaded',
    'strip.backing.body':
      'Files stay local and reconnect when you open the project.',
    'strip.share': 'Sequence can be shared',
    'strip.share.body': '.mcue file carries cue sequence along with its audio.',
    'features.title': 'Features',
    'features.heading': 'Everything you need to stay on track',
    'features.body':
      'Built for stage use: fast, reliable, and not dependent on the internet.',
    'feature.click.title': 'Precision click, not JavaScript timer',
    'feature.click.body':
      'All clicks are scheduled on the Web Audio clock. First-beat accent, subdivision, BPM, and time signature can differ per song section.',
    'feature.voice.title': 'Cue audio from text',
    'feature.voice.body':
      'Write "Reff, 1 2 3 4" or "Guitar solo, 4 bar". Google TTS renders the sound, then audio is saved to the project and device cache.',
    'feature.file.title': 'Shareable .mcue project',
    'feature.file.body':
      'One file contains sequence, click and cue positions, plus TTS audio. Send to your band via chat or cloud drive.',
    'feature.local.title': 'Backing track stays on your device',
    'feature.local.body':
      'Reference audio is never uploaded. The project file only stores its fingerprint; the app asks for the matching file.',
    'feature.live.title': 'Live mode with keyboard',
    'feature.live.body':
      'Count-in, start, stop, jump sections with Space and arrow keys. The stage screen shows section, bar, beat, and next cue.',
    'feature.offline.title': 'Works offline during performance',
    'feature.offline.body':
      'Once opened once, the app shell, cues, and project are available without internet. Good for stages with spotty wifi.',
    'steps.title': 'How it works',
    'steps.heading': 'From song idea to stage in three steps',
    'step1.title': 'Arrange sections and tempo',
    'step1.body':
      'Add Verse, Chorus, Bridge. Fill in BPM, time signature, bar count, and click subdivision per section.',
    'step2.title': 'Write and render cues',
    'step2.body':
      'Place cues at specific bar and beat, then generate their sound. Audio is saved with the project.',
    'step3.title': 'Pick backing, enter live mode',
    'step3.body':
      'Connect reference audio, start with count-in, and control sections from the keyboard.',
    'cta.title': 'Free to use',
    'cta.heading': 'Ready to make your first click track?',
    'cta.body':
      'No signup required. Projects are saved on your device and can be carried in a single .mcue file.',
    'cta.button': 'Open Studio',
    'footer.tagline': 'Click track & cue audio for in-ear monitoring musicians.',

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
      'Reference audio not connected this session — connect via inspector.',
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
      'Start a new project? The currently open project will be replaced (save .mcue first if needed).',
    'notify.new-project.created': 'New project created.',
    'notify.remove-section.confirm':
      'Delete section "%s" along with %d cue(s) inside it?',
    'notify.remove-reference.confirm':
      'Remove reference audio from this project?',
    'notify.project-opened': 'Project opened successfully.',
    'notify.project-saved': '.mcue file downloaded. Reference audio stays on this device.',
    'notify.reference-connected': 'Reference audio connected.',
    'notify.reference-choose-error': 'Failed to choose reference audio.',
    'notify.reference-link-error': 'Failed to link reference audio.',
    'notify.reference-file-mismatch':
      'File does not match reference audio "%s". Choose the exact same file.',
    'notify.cue-created': 'Cue created.',
    'notify.cue-cached': 'Cue ready (from cache).',
    'notify.cue-error': 'Failed to create cue.',
    'notify.cue-render-error': 'Failed to render cue.',
    'notify.cue-empty-error': 'Cue text is still empty.',
    'notify.cue-too-long': 'Cue text exceeds %d characters.',
    'notify.project-open-error': 'Failed to open .mcue file.',
    'notify.cues-all-have-audio': 'All cues already have audio.',
    'notify.cues-rendered': '%d cue(s) created.',
    'notify.cues-partial': '%d succeeded, %d failed. %s',
    'notify.playback-error': 'Failed to start playback.',
    'notify.preview-error': 'Reference audio failed to play in this browser.',
    'notify.preview-blocked':
      'Playback blocked by browser. Press Play once more.',
    'notify.section-added': 'Add at least one song section first.',
    'notify.section-title': 'Section',
    'notify.section-empty-name': 'Untitled',

    // ---------- project bar ----------
    'project.title-label': 'Song title',
    'project.title-placeholder': 'Song name',
    'project.sections-count': '%d sections · %s · %d cue',
    'project.output':
      'Output: click + cue stereo to audio interface. Recommended: Chrome/Edge desktop or iPad, not Bluetooth.',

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
    'arrange.ruler-click':
      'Click to move playhead and select section. Play button starts from playhead. Click reference waveform to adjust, drag blocks/waveform directly on timeline.',
    'arrange.track.click': 'Click',
    'arrange.track.cue': 'Cue',
    'arrange.track.reference': 'Ref',
    'arrange.track.click-title': 'Click (metronome)',
    'arrange.track.cue-title': 'Cue TTS',
    'arrange.track.reference-title': 'Reference audio',
    'arrange.mute': 'Mute',
    'arrange.unmute': 'Unmute',
    'arrange.volume': 'Volume %s (%d%%)',
    'arrange.master-db': 'dB',
    'arrange.cue-empty':
      'No cues yet. Click "+ Cue at playhead" then fill in the text in inspector.',
    'arrange.cue-empty-placeholder': '(cue empty)',
    'arrange.position-label': '%s · bar %d beat %d',
    'arrange.cue-aria': 'Cue %s at %s',
    'arrange.help':
      'Click the ruler to move the playhead and select a section. Play starts from the playhead. Click the reference waveform for settings, drag blocks/waveforms directly on the timeline.',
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
    'live.reference-connected': 'Reference audio connected',
    'live.reference-disconnected': 'Reference audio not connected',
    'live.no-reference': 'No reference audio',
    'live.reference-warning':
      'Reference audio is not connected this session. Connect via the Editor tab to play along.',
    'live.missing-cues':
      '%d cue(s) have no audio and will not play. Render in Editor first.',
    'live.start': 'Start',
    'live.previous': 'Previous',
    'live.next': 'Next',
    'live.cue-empty': '(empty text)',
    'live.cue-position': '%s bar %d beat %d',

    // ---------- inspector ----------
    'inspector.title': 'Inspector',
    'inspector.choose-item': 'Select an item on the timeline',
    'inspector.choose-item-body':
      'Click the ruler to select section and move playhead. Click cue block to edit its text, sound, and level. Click waveform or reference lane to set file, offset, and volume.',
    'inspector.cue': 'Cue',
    'inspector.cue-position': '%s · bar %d beat %d',
    'inspector.audio-ready': 'Audio ready',
    'inspector.not-rendered': 'Not rendered',
    'inspector.cue-text': 'Cue text (TTS) · %d/%d',
    'inspector.cue-placeholder': 'Example: "Reff, 1 2 3 4" or "Guitar solo, 4 bar"',
    'inspector.beat': 'Beat',
    'inspector.section': 'Section',
    'inspector.section-number': 'Section %d',
    'inspector.section-name': 'Section name',
    'inspector.section-name-placeholder': '',
    'inspector.delete-section': 'Delete section',
    'inspector.duration': 'Duration %s',
    'inspector.section-deleted-note':
      'Duration of this section is %s. Deleting the section will also delete cues inside it.',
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
    'inspector.no-backing-track':
      'No backing track yet. File stays on this device and is not uploaded.',
    'inspector.choose-reference': 'Choose reference audio',
    'inspector.reading-file': 'Reading file…',
    'inspector.offset-label': 'Reference offset (seconds)',
    'inspector.offset-minus': '-10 ms',
    'inspector.offset-plus': '+10 ms',
    'inspector.offset-earlier': 'Shift reference 10 milliseconds earlier',
    'inspector.offset-later': 'Shift reference 10 milliseconds later',
    'inspector.offset-reset': 'Reset',
    'inspector.offset-unit': 's',
    'inspector.snap': 'Snap to beat grid when waveform is moved',
    'inspector.volume-label': 'Reference volume (%d%%)',
    'inspector.volume-aria': 'Reference audio volume',
    'inspector.offset-note':
      'Positive = reference starts later. Drag waveform in Reference lane, or use the buttons/input above.',
    'inspector.no-reference-connected-editor':
      'Reference audio not connected this session. Connect via Editor tab to play along.',
    'inspector.go-editor': 'Go to Editor',
    'inspector.missing-cues':
      '%d cue(s) have no audio and will not play. Render in Editor first.',
    'inspector.next-cue': 'Next cue',
    'inspector.next-cue-empty': 'No cues after this position.',
    'inspector.next-cue-not-rendered': ' · not rendered',
    'inspector.shortcuts-space': 'start / stop',
    'inspector.shortcuts-arrows': 'jump section',
    'inspector.shortcuts-esc': 'stop',
    'inspector.stage-notes-title': 'Before performing',
    'inspector.stage-notes-1':
      'Use USB audio interface cable to mixer/IEM, not Bluetooth.',
    'inspector.stage-notes-2':
      'Keep screen on and do not lock device; install app as PWA.',
    'inspector.stage-notes-3':
      'All cues and reference audio are available offline after opening once.',
    'inspector.stage-notes-4':
      'No WAV export: .mcue file stores sequence, not reference audio.',
  },
  id: {
    // ---------- layout / brand ----------
    'brand.name': 'ClickCue',
    'brand.tagline': 'Click track & audio cue untuk musikis monitoring in-ear',
    'brand.meta.description':
      'Buat click track dan cue TTS untuk musikis monitoring in-ear. Tanpa login, jalan offline, file .mcue bisa dibagi antar perangkat.',

    // ---------- landing page ----------
    'nav.home': 'ClickCue',
    'nav.features': 'Fitur',
    'nav.how-it-works': 'Cara kerja',
    'nav.open-studio': 'Buka Studio',
    'badge': 'Tanpa login · Offline-first · File .mcue',
    'hero.title': 'Click dan cue di telinga,<br/>tempo tetap terkunci.',
    'hero.lead':
      'ClickCue menyusun click track dan audio cue untuk musikis monitoring in-ear. Atur tempo per bagian, tulis cue, render suaranya, lalu tampil dengan backing track yang tetap di perangkatmu.',
    'hero.cta.open-studio': 'Buka Studio',
    'hero.cta.how-it-works': 'Lihat caranya',
    'hero.note':
      'Butuh Chrome/Edge di laptop atau Safari di iPad. Output stereo ke audio interface, bukan Bluetooth.',
    'mock.title': 'lagu-baru.mcue',
    'mock.pill': 'Siap offline',
    'mock.label.verse': 'Verse',
    'mock.meta': '120 BPM · 4/4 · 8 bar',
    'mock.cue.tag': 'Bar 5 · ketuk 1',
    'mock.cue.text': '“Reff, 1 2 3 4”',
    'mock.play': 'Mulai',
    'mock.meta2': 'Bar 5 · ketuk 1',
    'strip.account': 'Mulai tanpa akun',
    'strip.account.body': 'Buka, susun lagu, langsung dipakai latihan.',
    'strip.backing': 'Backing track tidak di-upload',
    'strip.backing.body': 'File tetap lokal dan dihubungkan lagi saat buka project.',
    'strip.share': 'Sequence bisa dibagikan',
    'strip.share.body': 'File .mcue membawa susunan cue beserta audionya.',
    'features.title': 'Fitur',
    'features.heading': 'Semua yang dibutuhkan untuk tetap di jalur',
    'features.body':
      'Dibuat untuk pemakaian panggung: cepat, bisa diandalkan, dan tidak bergantung internet.',
    'feature.click.title': 'Click presisi, bukan timer JavaScript',
    'feature.click.body':
      'Semua click dijadwalkan di jam Web Audio. Aksen ketuk pertama, subdivisi, BPM, dan birama bisa beda per bagian lagu.',
    'feature.voice.title': 'Cue suara dari teks',
    'feature.voice.body':
      'Tulis "Reff, 1 2 3 4" atau "Gitar solo, 4 bar". Google TTS merender suaranya, lalu audio disimpan di project dan cache perangkat.',
    'feature.file.title': 'Project .mcue yang bisa dibagi',
    'feature.file.body':
      'Satu file berisi sequence, posisi click dan cue, plus audio TTS-nya. Kirim ke band lewat chat atau cloud drive.',
    'feature.local.title': 'Backing track tetap di perangkatmu',
    'feature.local.body':
      'Audio referensi tidak pernah di-upload. File project hanya menyimpan sidiknya, lalu app meminta file yang cocok.',
    'feature.live.title': 'Mode live dengan keyboard',
    'feature.live.body':
      'Hitung masuk, mulai, stop, lompat bagian pakai Spasi dan panah. Layar panggung menunjukkan bagian, bar, ketuk, dan cue berikutnya.',
    'feature.offline.title': 'Jalan offline saat tampil',
    'feature.offline.body':
      'Setelah dibuka sekali, app shell, cue, dan project tersedia tanpa internet. Cocok untuk panggung dengan wifi seadanya.',
    'steps.title': 'Cara kerja',
    'steps.heading': 'Dari ide lagu ke panggung dalam tiga langkah',
    'step1.title': 'Susun bagian dan tempo',
    'step1.body':
      'Tambah Verse, Reff, Bridge. Isi BPM, birama, jumlah bar, dan subdivisi click per bagian.',
    'step2.title': 'Tulis dan render cue',
    'step2.body':
      'Letakkan cue di bar dan ketuk tertentu, lalu generate suaranya. Audio ikut tersimpan di project.',
    'step3.title': 'Pilih backing, masuk mode live',
    'step3.body':
      'Hubungkan audio referensi lokal, mulai dengan hitung masuk, dan kendalikan bagian dari keyboard.',
    'cta.title': 'Gratis dipakai',
    'cta.heading': 'Siap bikin click track pertamamu?',
    'cta.body':
      'Tidak perlu daftar. Project tersimpan di perangkatmu dan bisa dibawa dalam satu file .mcue.',
    'cta.button': 'Buka Studio',
    'footer.tagline': 'Click track & audio cue untuk musikis monitoring in-ear.',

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
      'Audio referensi belum terhubung di sesi ini — hubungkan lewat inspector.',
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
      'Mulai project baru? Project yang sedang terbuka akan diganti (simpan .mcue dulu kalau perlu).',
    'notify.new-project.created': 'Project baru dibuat.',
    'notify.remove-section.confirm':
      'Hapus bagian "%s" beserta %d cue di dalamnya?',
    'notify.remove-reference.confirm':
      'Hapus audio referensi dari project ini?',
    'notify.project-opened': 'Project berhasil dibuka.',
    'notify.project-saved': 'File .mcue diunduh. Audio referensi tetap di perangkat ini.',
    'notify.reference-connected': 'Audio referensi terhubung.',
    'notify.reference-choose-error': 'Gagal memilih audio referensi.',
    'notify.reference-link-error': 'Gagal menghubungkan audio referensi.',
    'notify.reference-file-mismatch':
      'File tidak cocok dengan audio referensi "%s". Pilih file yang sama persis.',
    'notify.cue-created': 'Cue dibuat.',
    'notify.cue-cached': 'Cue siap (diambil dari cache).',
    'notify.cue-error': 'Gagal membuat cue.',
    'notify.cue-render-error': 'Gagal merender cue.',
    'notify.cue-empty-error': 'Teks cue masih kosong.',
    'notify.cue-too-long': 'Teks cue melebihi %d karakter.',
    'notify.project-open-error': 'Gagal membuka file .mcue.',
    'notify.cues-all-have-audio': 'Semua cue sudah punya audio.',
    'notify.cues-rendered': '%d cue dibuat.',
    'notify.cues-partial': '%d berhasil, %d gagal. %s',
    'notify.playback-error': 'Gagal memulai pemutaran.',
    'notify.preview-error': 'Audio referensi gagal diputar di browser ini.',
    'notify.preview-blocked': 'Pemutaran diblokir browser. Tekan Putar sekali lagi.',
    'notify.section-added': 'Tambahkan minimal satu bagian lagu dulu.',
    'notify.section-title': 'Bagian',
    'notify.section-empty-name': 'Tanpa nama',

    // ---------- project bar ----------
    'project.title-label': 'Judul lagu',
    'project.title-placeholder': 'Nama lagu',
    'project.sections-count': '%d bagian · %s · %d cue',
    'project.output':
      'Output: click + cue stereo ke audio interface. Rekomendasi: Chrome/Edge desktop atau iPad, bukan Bluetooth.',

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
    'arrange.ruler-click':
      'Klik ruler untuk memindahkan playhead dan memilih bagian. Tombol Putar mulai dari playhead. Klik waveform referensi untuk pengaturan, geser blok/waveform langsung di timeline.',
    'arrange.track.click': 'Click',
    'arrange.track.cue': 'Cue',
    'arrange.track.reference': 'Ref',
    'arrange.track.click-title': 'Click (metronom)',
    'arrange.track.cue-title': 'Cue TTS',
    'arrange.track.reference-title': 'Audio referensi',
    'arrange.mute': 'Mute',
    'arrange.unmute': 'Unmute',
    'arrange.volume': 'Volume %s (%d%%)',
    'arrange.master-db': 'dB',
    'arrange.cue-empty':
      'Belum ada cue. Klik "+ Cue di playhead" lalu isi teksnya di inspector.',
    'arrange.cue-empty-placeholder': '(cue kosong)',
    'arrange.position-label': '%s · bar %d ketuk %d',
    'arrange.cue-aria': 'Cue %s di %s',
    'arrange.help':
      'Klik ruler untuk memindahkan playhead dan memilih bagian. Tombol Putar mulai dari playhead. Klik waveform referensi untuk pengaturan, geser blok/waveform langsung di timeline.',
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
    'live.reference-connected': 'Audio referensi terhubung',
    'live.reference-disconnected': 'Audio referensi belum terhubung',
    'live.no-reference': 'Tanpa audio referensi',
    'live.reference-warning':
      'Audio referensi belum terhubung di sesi ini. Hubungkan lewat tab Editor agar ikut berbunyi.',
    'live.missing-cues':
      '%d cue belum punya audio dan tidak akan berbunyi. Render dulu di Editor.',
    'live.start': 'Mulai',
    'live.previous': 'Sebelumnya',
    'live.next': 'Berikutnya',
    'live.cue-empty': '(teks kosong)',
    'live.cue-position': '%s bar %d ketuk %d',

    // ---------- inspector ----------
    'inspector.title': 'Inspector',
    'inspector.choose-item': 'Pilih item di timeline',
    'inspector.choose-item-body':
      'Klik ruler untuk memilih bagian dan memindah playhead. Klik blok cue untuk mengedit teks, suara, dan levelnya. Klik waveform atau lane referensi untuk mengatur file, offset, dan volumenya.',
    'inspector.cue': 'Cue',
    'inspector.cue-position': '%s · bar %d ketuk %d',
    'inspector.audio-ready': 'Audio siap',
    'inspector.not-rendered': 'Belum di-render',
    'inspector.cue-text': 'Teks cue (TTS) · %d/%d',
    'inspector.cue-placeholder': 'Contoh: "Reff, 1 2 3 4" atau "Gitar solo, 4 bar"',
    'inspector.beat': 'Ketuk',
    'inspector.section': 'Bagian',
    'inspector.section-number': 'Bagian %d',
    'inspector.section-name': 'Nama bagian',
    'inspector.section-name-placeholder': '',
    'inspector.delete-section': 'Hapus bagian',
    'inspector.duration': 'Durasi %s',
    'inspector.section-deleted-note':
      'Durasi bagian ini %s. Menghapus bagian juga akan menghapus cue di dalamnya.',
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
    'inspector.no-backing-track':
      'Belum ada backing track. File tetap di perangkat ini dan tidak di-upload.',
    'inspector.choose-reference': 'Pilih audio referensi',
    'inspector.reading-file': 'Membaca file…',
    'inspector.offset-label': 'Offset referensi (detik)',
    'inspector.offset-minus': '-10 ms',
    'inspector.offset-plus': '+10 ms',
    'inspector.offset-earlier': 'Geser referensi 10 milidetik lebih awal',
    'inspector.offset-later': 'Geser referensi 10 milidetik lebih lambat',
    'inspector.offset-reset': 'Reset',
    'inspector.offset-unit': 's',
    'inspector.snap': 'Snap ke grid ketuk saat waveform digeser',
    'inspector.volume-label': 'Volume referensi (%d%%)',
    'inspector.volume-aria': 'Volume audio referensi',
    'inspector.offset-note':
      'Positif = referensi mulai lebih lambat. Geser waveform di lane Referensi, atau gunakan tombol/input ini.',
    'inspector.no-reference-connected-editor':
      'Audio referensi belum terhubung di sesi ini. Hubungkan lewat tab Editor agar ikut berbunyi.',
    'inspector.go-editor': 'Ke Editor',
    'inspector.missing-cues':
      '%d cue belum punya audio dan tidak akan berbunyi. Render dulu di Editor.',
    'inspector.next-cue': 'Cue berikutnya',
    'inspector.next-cue-empty': 'Tidak ada cue setelah posisi ini.',
    'inspector.next-cue-not-rendered': ' · belum di-render',
    'inspector.shortcuts-space': 'mulai / stop',
    'inspector.shortcuts-arrows': 'pindah bagian',
    'inspector.shortcuts-esc': 'stop',
    'inspector.stage-notes-title': 'Sebelum tampil',
    'inspector.stage-notes-1':
      'Gunakan kabel USB audio interface ke mixer/IEM, bukan Bluetooth.',
    'inspector.stage-notes-2':
      'Layar tetap menyala dan jangan kunci perangkat; pasang app sebagai PWA.',
    'inspector.stage-notes-3':
      'Semua cue dan audio referensi tersedia offline setelah dibuka sekali.',
    'inspector.stage-notes-4':
      'Tidak ada export WAV: file .mcue menyimpan sequence, bukan audio referensi.',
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
