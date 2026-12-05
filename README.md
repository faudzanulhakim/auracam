# AuraCam

Aplikasi web kamera reaksi gestur lintas perangkat (**React + TypeScript + Vite**) yang terinspirasi dari fitur **Reactions** bawaan kamera iPhone (iOS 17+). Cukup arahkan gestur tangan ke kamera untuk memicu efek visual secara *real-time* dan merekamnya menjadi video atau foto.

## Fitur Utama

- **Deteksi Gestur Tangan Real-Time (MediaPipe HandLandmarker):**
  - **Jempol ke Bawah** (`👎`) → Awan mendung & hujan deras
  - **Hati Dua Tangan** (`🫶`) → Hujan ikon hati 3D melayang
  - **Pose Rock** (`🤟` / `🤘`) → Lampu sorot laser pesta di belakang siluet tubuh (*Selfie Segmentation*)
  - **Jempol ke Atas** (`👍`) → Gelembung jempol emas
  - **Dua Jari / Peace** (`✌️`) → Balon warna-warni melayang
  - **Telapak Terbuka** (`🖐️`) → Konfeti pesta
  - **Dua Jempol ke Atas** (`👍👍`) → Petasan / Kembang api
- **Performa Halus 60fps:** Feed kamera berjalan *native* di layer video sementara kanvas transparan merender efek secara terpisah, lengkap dengan *sprite offscreen* dan segmentasi orang di belakang efek laser.
- **Rekam Video & Foto:** Simpan hasil rekaman (`.mp4` / `.webm`) lengkap dengan opsi mikrofon, atau ambil foto (`.png`) langsung dari browser.
- **Lintas Perangkat & Mode Demo:** Mendukung kamera depan/belakang, mode cermin, tampilan *safe-area* untuk ponsel, serta **Mode Demo** untuk uji coba tanpa kamera.

## Teknologi

- **UI & State:** React 19 + TypeScript + Vite
- **AI / Computer Vision:** `@mediapipe/tasks-vision` (`HandLandmarker` & `ImageSegmenter`)
- **Grafis & Perekaman:** HTML5 Canvas 2D + `MediaRecorder` API

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:8000` di browser.

> **Catatan untuk perangkat mobile:** Akses kamera (`getUserMedia`) pada perangkat non-localhost memerlukan koneksi **HTTPS** (misalnya lewat GitHub Pages, Netlify, Vercel, atau HTTPS tunnel).

## Build Produksi

```bash
npm run build
```
