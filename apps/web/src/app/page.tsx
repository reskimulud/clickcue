import Link from 'next/link';
import type { ReactNode } from 'react';

function Mark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 15l7-10 7 10" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="18" r="2.2" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

function FeatureIcon({ name }: { name: 'click' | 'voice' | 'file' | 'local' | 'live' | 'offline' }) {
  const paths: Record<typeof name, ReactNode> = {
    click: (
      <>
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        <circle cx="12" cy="12" r="3.5" />
        <path d="M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
      </>
    ),
    voice: (
      <>
        <path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" strokeLinecap="round" />
      </>
    ),
    file: (
      <>
        <path d="M7 3h7l5 5v13H7z" strokeLinejoin="round" />
        <path d="M14 3v5h5M10 13h6M10 17h6" strokeLinecap="round" />
      </>
    ),
    local: (
      <>
        <path d="M3 7h7l2 2h9v10H3z" strokeLinejoin="round" />
        <path d="M12 12v4M10 14h4" strokeLinecap="round" />
      </>
    ),
    live: (
      <>
        <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
        <path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8" strokeLinecap="round" />
      </>
    ),
    offline: (
      <>
        <path d="M12 20h.01" strokeLinecap="round" />
        <path d="M8.5 16.5a5 5 0 017 0M5.5 13.5a9 9 0 0113 0M2.5 10.5a13 13 0 0119 0" strokeLinecap="round" />
      </>
    ),
  };
  return (
    <span className="feature-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8">
        {paths[name]}
      </svg>
    </span>
  );
}

const features = [
  {
    icon: 'click' as const,
    title: 'Click presisi, bukan timer JavaScript',
    body: 'Semua click dijadwalkan di jam Web Audio. Aksen ketuk pertama, subdivisi, BPM, dan birama bisa beda per bagian lagu.',
  },
  {
    icon: 'voice' as const,
    title: 'Cue suara dari teks',
    body: 'Tulis "Reff, 1 2 3 4" atau "Gitar solo, 4 bar". Google TTS merender suaranya, lalu audio disimpan di project dan cache perangkat.',
  },
  {
    icon: 'file' as const,
    title: 'Project .mcue yang bisa dibagi',
    body: 'Satu file berisi sequence, posisi click dan cue, plus audio TTS-nya. Kirim ke band lewat chat atau cloud drive.',
  },
  {
    icon: 'local' as const,
    title: 'Backing track tetap di perangkatmu',
    body: 'Audio referensi tidak pernah di-upload. File project hanya menyimpan sidiknya, lalu app meminta file yang cocok.',
  },
  {
    icon: 'live' as const,
    title: 'Mode live dengan keyboard',
    body: 'Hitung masuk, mulai, stop, lompat bagian pakai Spasi dan panah. Layar panggung menunjukkan bagian, bar, ketuk, dan cue berikutnya.',
  },
  {
    icon: 'offline' as const,
    title: 'Jalan offline saat tampil',
    body: 'Setelah dibuka sekali, app shell, cue, dan project tersedia tanpa internet. Cocok untuk panggung dengan wifi seadanya.',
  },
];

export default function LandingPage() {
  return (
    <div className="landing">
      <header className="nav">
        <div className="nav-inner">
          <Link href="/" className="brand" aria-label="ClickCue beranda">
            <Mark />
            <span>ClickCue</span>
          </Link>
          <nav className="nav-links" aria-label="Navigasi utama">
            <a href="#fitur">Fitur</a>
            <a href="#cara-kerja">Cara kerja</a>
            <Link href="/studio" className="btn primary small">
              Buka Studio
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-copy">
            <span className="badge">Tanpa login · Offline-first · File .mcue</span>
            <h1>
              Click dan cue di telinga,
              <br />
              <span className="grad-text">tempo tetap terkunci.</span>
            </h1>
            <p className="lead">
              ClickCue menyusun click track dan cue suara untuk in-ear monitoring musisi. Atur tempo per
              bagian, tulis cue, render suaranya, lalu tampil dengan backing track yang tetap di
              perangkatmu.
            </p>
            <div className="hero-cta">
              <Link href="/studio" className="btn primary big">
                Buka Studio
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <a href="#cara-kerja" className="btn subtle big">
                Lihat cara kerjanya
              </a>
            </div>
            <p className="hero-note">
              Butuh Chrome/Edge di laptop atau Safari di iPad. Output stereo ke audio interface, bukan
              Bluetooth.
            </p>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="mock-window">
              <div className="mock-bar">
                <span className="mock-dot" />
                <span className="mock-title">lagu-baru.mcue</span>
                <span className="pill ok">Siap offline</span>
              </div>
              <div className="mock-body">
                <div className="mock-row">
                  <span className="mock-label">Verse</span>
                  <span className="mock-meta">120 BPM · 4/4 · 8 bar</span>
                </div>
                <div className="mock-clicks">
                  {Array.from({ length: 16 }).map((_, index) => (
                    <span
                      key={index}
                      className={index % 4 === 0 ? 'beat accent' : index % 2 === 0 ? 'beat' : 'beat sub'}
                    />
                  ))}
                </div>
                <div className="mock-cue">
                  <span className="mock-cue-tag">Bar 5 · ketuk 1</span>
                  <strong>“Reff, 1 2 3 4”</strong>
                  <span className="mock-wave">
                    {[6, 14, 20, 10, 24, 16, 8, 22, 12, 18, 6, 14, 20, 9, 16, 7].map((height, index) => (
                      <i key={index} style={{ height: `${height}px` }} />
                    ))}
                  </span>
                </div>
                <div className="mock-controls">
                  <span className="mock-play">Mulai</span>
                  <span className="mock-rect">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="mock-meta">Bar 5 · ketuk 1</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="strip" aria-label="Keunggulan singkat">
          <div className="strip-item">
            <strong>Mulai tanpa akun</strong>
            <span>Buka, susun lagu, langsung dipakai latihan.</span>
          </div>
          <div className="strip-item">
            <strong>Backing track tidak di-upload</strong>
            <span>File tetap lokal dan dihubungkan lagi saat buka project.</span>
          </div>
          <div className="strip-item">
            <strong>Sequence bisa dibagikan</strong>
            <span>File .mcue membawa susunan cue beserta audionya.</span>
          </div>
        </section>

        <section id="fitur" className="features">
          <div className="section-head">
            <span className="eyebrow">Fitur</span>
            <h2>Semua yang dibutuhkan untuk tetap di jalur</h2>
            <p>Dibuat untuk pemakaian panggung: cepat, bisa diandalkan, dan tidak bergantung internet.</p>
          </div>
          <div className="feature-grid">
            {features.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <FeatureIcon name={feature.icon} />
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="cara-kerja" className="steps">
          <div className="section-head">
            <span className="eyebrow">Cara kerja</span>
            <h2>Dari ide lagu ke panggung dalam tiga langkah</h2>
          </div>
          <ol className="step-grid">
            <li>
              <span className="step-num">1</span>
              <h3>Susun bagian dan tempo</h3>
              <p>Tambah Verse, Reff, Bridge. Isi BPM, birama, jumlah bar, dan subdivisi click per bagian.</p>
            </li>
            <li>
              <span className="step-num">2</span>
              <h3>Tulis dan render cue</h3>
              <p>Letakkan cue di bar dan ketuk tertentu, lalu generate suaranya. Audio ikut tersimpan di project.</p>
            </li>
            <li>
              <span className="step-num">3</span>
              <h3>Pilih backing, masuk mode live</h3>
              <p>Hubungkan audio referensi lokal, mulai dengan hitung masuk, dan kendalikan bagian dari keyboard.</p>
            </li>
          </ol>
        </section>

        <section className="cta-band">
          <div>
            <span className="eyebrow">Gratis dipakai</span>
            <h2>Siap bikin click track pertamamu?</h2>
            <p>Tidak perlu daftar. Project tersimpan di perangkatmu dan bisa dibawa dalam satu file .mcue.</p>
          </div>
          <Link href="/studio" className="btn primary big">
            Buka Studio
          </Link>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <Link href="/" className="brand">
            <Mark />
            <span>ClickCue</span>
          </Link>
          <p>Click track &amp; cue suara untuk in-ear monitoring musisi.</p>
        </div>
      </footer>
    </div>
  );
}
