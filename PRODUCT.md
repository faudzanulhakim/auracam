# PRODUCT.md: AuraCam

## Ringkasan Produk
Aplikasi web kamera lintas perangkat (ponsel iOS/Android dan desktop) yang meniru fitur **Reactions** bawaan kamera iPhone (iOS 17+). Pengguna cukup mengarahkan gestur tangan ke kamera untuk memicu efek visual *real-time* di layar dan merekam hasilnya menjadi video atau foto.

## Target Pengguna & Kebutuhan
- Kreator konten & pengguna umum di Android, Windows, macOS, dan iOS yang ingin memakai efek reaksi gestur kamera ala iPhone langsung dari browser tanpa instalasi aplikasi.
- Harus responsif di layar sentuh (target tombol >= 44×44px, aman dari notch/safe-area) maupun desktop.

## Fitur Inti
1. **Live Camera Viewfinder**: Kamera depan/belakang dengan opsi *mirror* (cermin) untuk mode selfie.
2. **Deteksi Gestur Tangan Real-Time (MediaPipe HandLandmarker)**:
   - Dua/satu jempol ke bawah → **Awan Hujan**
   - Gestur hati dua tangan → **Hati 3D Melayang**
   - Gestur "Rock" (telunjuk & kelingking) → **Lampu Laser Pesta**
   - Jempol ke atas → **Reaksi Jempol**
   - Gestur Peace (2 jari) → **Balon Terbang**
   - Telapak tangan terbuka (5 jari) → **Konfeti Pesta**
3. **Rekam Video & Ambil Foto**: Merekam kanvas kamera beserta efek animasi menjadi file video (`.webm`/`.mp4`) atau foto (`.png`).
4. **Panduan Gestur & Pemicu Manual**: Popover panduan gestur yang ringkas serta tombol pemicu manual untuk uji coba cepat.
