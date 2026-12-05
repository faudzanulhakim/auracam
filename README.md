# AuraCam

Aplikasi web kamera reaksi gestur lintas perangkat (**React + TypeScript + Vite**) yang terinspirasi dari fitur **Reactions** bawaan kamera iPhone (iOS 17+). Arahkan isyarat tangan ke kamera untuk memunculkan efek visual secara *real-time* dan merekam hasilnya menjadi video atau foto langsung dari browser desktop maupun ponsel.

## Efek & Gestur Tangan

| Gestur | Efek | Keterangan |
| --- | --- | --- |
| Jempol ke Bawah (`👎`) | **Hujan** | Awan mendung dan rintik hujan |
| Hati Dua Tangan (`🫶`) | **Hati** | Hati merah 3D melayang dari posisi tangan |
| Pose Rock (`🤟` / `🤘`) | **Laser Disko** | Sorot laser disko di belakang siluet tubuh |
| Satu Jempol ke Atas (`👍`) | **Jempol** | Gelembung jempol emas |
| Dua Jari / Peace (`✌️`) | **Balon** | Balon warna-warni melayang naik |
| Telapak Terbuka (`🖐️`) | **Konfeti** | Taburan konfeti pesta |
| Dua Jempol ke Atas (`👍👍`) | **Petasan** | Roket dan ledakan kembang api di belakang badan |

Seluruh efek juga dapat dipicu secara manual melalui strip tombol di bagian bawah layar atau diuji tanpa kamera lewat **Mode Demo**.

## Fitur & Optimasi

- **Performa 60fps:** Feed kamera berjalan *native* di layer `<video>`, sementara kanvas transparan merender efek secara terpisah menggunakan *sprite offscreen*, *batching* partikel, dan konteks `desynchronized`.
- **Segmentasi Tubuh Real-Time:** Efek **Laser Disko** dan **Petasan** berjalan di belakang siluet tubuh/kepala menggunakan MediaPipe `ImageSegmenter`.
- **Siap Web Mobile:** Mendukung kamera depan/belakang dengan *fallback* constraint, mode cermin, *fallback* AI `GPU → CPU`, *throttling* adaptif untuk layar kecil, `safe-area-inset`, serta `touch-action: manipulation`.
- **Rekam Video & Foto:** Simpan rekaman kanvas (`.mp4` / `.webm`, dengan opsi mikrofon) atau ambil foto (`.png`).

## Teknologi

- **UI & State:** React 19, TypeScript, Vite
- **AI / Computer Vision:** `@mediapipe/tasks-vision` (`HandLandmarker` & `ImageSegmenter`)
- **Grafis & Perekaman:** HTML5 Canvas 2D + `MediaRecorder` API

## Struktur Proyek

- `src/App.tsx` — Komponen utama kamera, loop render, dan kontrol UI
- `src/gestures.ts` — Deteksi postur tangan ketat & `GestureStabilizer`
- `src/effects.ts` — Engine 7 efek visual (Hujan, Hati, Laser Disko, Jempol, Balon, Konfeti, Petasan)
- `src/recorder.ts` — Perekam video & foto dari kanvas
- `src/types.ts` — Definisi tipe TypeScript

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:8000` di browser.

> **Catatan untuk web mobile:** Browser ponsel (iOS Safari & Android Chrome) mewajibkan koneksi **HTTPS** agar izin kamera (`getUserMedia`) dapat digunakan di luar `localhost` (misalnya melalui GitHub Pages, Vercel, atau Netlify).

## Build Produksi

```bash
npm run build
```

## Lisensi

[MIT](LICENSE)
