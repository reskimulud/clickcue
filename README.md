# ClickCue

Aplikasi web untuk membuat click track dan cue suara (Google TTS) bagi musisi yang memakai in-ear monitoring. Tanpa login, project disimpan di perangkat, bisa jalan offline, dan dibagikan sebagai file `.mcue`.

## Isi repo

```
apps/web   Next.js 16 (landing page + /studio, PWA, engine Web Audio, .mcue)
apps/api   NestJS 12 + Fastify 5 (proxy TTS Google, rate limit, budget harian)
```

Semua package di-pin eksak; `package-lock.json` di-commit. Versi terverifikasi saat scaffold: Node 26.15.1 LTS, Next 16.5.3, React 19.3.1, TypeScript 7.1.2, NestJS 12.7.6, Fastify 5.12.10. Build & test juga sudah dijalankan di Node 25.2.1.

## Development lokal (tanpa Docker)

```bash
npm install
npm run dev:api   # http://localhost:3001  (NestJS + Fastify)
npm run dev:web   # http://localhost:3000  (Next.js)
```

Environment:

- `apps/api/.env` — contoh di `.env.example`. Minimal `GOOGLE_TTS_API_KEY` agar tombol Generate berfungsi.
- `apps/web/.env.local` — `NEXT_PUBLIC_API_URL=http://localhost:3001`.
- Tanpa Upstash, rate limit dan budget harian disimpan in-memory per proses (cukup untuk dev; produksi serverless wajib Upstash).

Script lain:

```bash
npm test            # unit test timeline, .mcue, cache key TTS, validasi/budget API
npm run build       # build API + web
npm run audit:ci    # npm audit --omit=dev --audit-level=high (gate CI)
```

## Konfigurasi TTS (Google Cloud)

1. Aktifkan Cloud Text-to-Speech API di project Google Cloud dengan billing aktif.
2. Buat API key, isi `GOOGLE_TTS_API_KEY` di API. Key hanya dipakai server.
3. Pasang **quota limit** (karakter/hari) dan **budget alert** di Google Cloud.
4. Opsional: batasi `WEB_ORIGIN`, `TTS_DAILY_CHAR_LIMIT` (default 200.000 karakter/hari), `TTS_RATE_LIMIT` (default 30 request / 10 menit / IP).

Default voice memakai pilihan Google untuk `id-ID` (WaveNet/Standard masuk kuota gratis bulanan). Voice bisa diisi manual per cue, mis. `id-ID-Wavenet-A`.

Rate limit + budget counter memakai Upstash Redis REST (tanpa SDK):

```
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

## Alur pakai

1. `/studio` → judul project di bar atas; timeline arrangement di kanan, panel kontekstual di kiri (tanpa scroll halaman di desktop). Klik ruler untuk memindah playhead + memilih bagian; klik blok cue untuk mengeditnya; klik/gunakan lane referensi untuk memilih audio referensi. Blok cue dan waveform referensi bisa digeser langsung di timeline. Lebar blok cue mengikuti durasi audio hasil render (fallback lebar teks bila belum di-render); durasi hanya di-cache di memori.
2. Klik **+ Cue di playhead**, isi teks, tekan **Generate** atau **Render semua cue**.
3. Pilih audio referensi lokal (tidak di-upload; file project hanya menyimpan sidik SHA-256). Offset referensi (detik, positif = mulai lebih lambat) disimpan di project; waveform hanya dihitung di memori.
4. Tiap lane (Click, Cue, Referensi) punya volume 0–150% (disimpan di project) dan mute/unmute (hanya sesi ini, tidak disimpan). Perubahan volume/mute saat playback langsung berlaku. Meter dB per lane (post-fader) dan master ada di panel; skala RMS dBFS −60…0, bukan LUFS.
5. **Putar** di editor memutar click + cue + referensi (dengan mix yang sama) mulai dari playhead tanpa hitung masuk. **Simpan .mcue** → ZIP berisi `project.json` + `audio/*.mp3`.
6. **Mode Live**: Spasi mulai/stop, panah kiri/kanan pindah bagian (mulai ulang dari bagian itu dengan hitung masuk), Esc stop; offset referensi dan mix yang sama tetap dipakai.

Output stereo ke audio interface → mixer/IEM. Bukan untuk Bluetooth atau speaker HP.

## Format `.mcue`

- ZIP tanpa kompresi tambahan (MP3 sudah terkompresi).
- `project.json`: `format`, `id`, `updatedAt`, `song` (title, sections, cues, reference fingerprint, referenceGain, clickGain, cueGain, referenceOffset), `audio` (cache key → mimeType). Semua gain dibatasi 0–1.5; project lama tanpa `referenceOffset`/gain dimigrasikan ke 0 untuk offset dan default 1 (click/cue) / 0.7 (referensi). Status mute tidak disimpan.
- `audio/<cacheKey>.mp3`: hasil TTS yang direferensikan cue.
- Audio referensi hanya disimpan sebagai `{ name, size, sha256 }`. Saat project dibuka di perangkat lain, app meminta file yang cocok (pencocokan hash); Chrome/Edge bisa mengingat `FileSystemFileHandle`, Safari/iPad memilih ulang file.
- Cache TTS perangkat ada di IndexedDB (`tts`), autosave project di `kv`, handle referensi di `handles`.

## Deploy

### Vercel (tahap pertama)

Dua project dari repo yang sama:

- Web: Root Directory `apps/web`, env `NEXT_PUBLIC_API_URL` = URL publik API.
- API: Root Directory `apps/api`, env `GOOGLE_TTS_API_KEY`, `WEB_ORIGIN` (origin web), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.

API Nest berjalan sebagai Vercel Function (Fluid compute). Jangan mengandalkan disk; cache TTS server memang belum dipakai — audio di-cache di client dan di-embed ke `.mcue`.

### VPS (Docker)

Dockerfile disiapkan, tetapi belum diuji di mesin ini (tidak ada Docker lokal). Langkah:

```bash
cp .env.example .env   # isi DOMAIN, API_DOMAIN, NEXT_PUBLIC_API_URL, WEB_ORIGIN, GOOGLE_TTS_API_KEY, Upstash
docker compose up -d --build
```

- `web` port 3000, `api` port 3001 (tidak dipublikasikan), `caddy` menangani HTTPS untuk `DOMAIN` dan `API_DOMAIN`.
- Arahkan DNS `DOMAIN` dan `API_DOMAIN` ke VPS sebelum start agar Caddy bisa mengambil sertifikat.
- `apps/api/.env` tidak dipakai di Docker; env masuk lewat `env_file` compose.

## Batasan yang diketahui

- Tidak ada export WAV/audio; `.mcue` adalah satu-satunya format ekspor.
- Belum ada login/akun, project server, dan pembayaran.
- Multi-bus terpisah per musisi tidak didukung browser; output stereo ke mixer.
- Meter level adalah RMS dBFS tanpa kalibrasi LUFS/peak hold; mute lane bersifat sesi (reset saat reload/buka project).
- Cache audio TTS global di server ditunda; reuse saat ini via IndexedDB client + embed `.mcue`.
- Service worker hanya didaftarkan di build produksi dan cache app-shell bersifat runtime (buka `/studio` saat online sekali sebelum offline).
- Web MIDI belum diimplementasikan; kontrol live lewat keyboard.
