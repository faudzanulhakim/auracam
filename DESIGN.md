# DESIGN.md: AuraCam

## Arah Visual (Direction)
- **Surface kind**: Tool / Camera Viewfinder Studio (`app-native`)
- **Direction decision**: `delegated` (cross-device camera viewfinder inspired by native mobile camera hardware & studio monitors)
- **World / Material**: Obsidian Viewfinder Chrome (`#0b0c0f` matte dark glass over full-bleed live video) dengan aksen **Shutter Coral** (`#ff3b30`) dan **Active Gold** (`#ffd60a`) untuk indikator deteksi gestur.

## Visual Traits & Material System
- **Kanvas utama**: Full-bleed viewport (`100dvh`) dengan latar video kamera sebagai elemen dominan.
- **Kontrol HUD mengambang**: Permukaan semi-transparan gelap (`rgba(15, 17, 22, 0.72)`) dengan border halus `1px solid rgba(255, 255, 255, 0.12)` dan `backdrop-filter: blur(14px)`.
- **Tipografi**: `Plus Jakarta Sans` untuk label UI yang bersih dan `JetBrains Mono` untuk timer rekaman dan status FPS/deteksi.
- **Skala & Aksesibilitas**:
  - Target sentuh minimum `44×44px` pada layar sentuh (`pointer: coarse`).
  - Safe-area padding (`env(safe-area-inset-*)`) agar kontrol tidak tertutup notch atau home bar iPhone/Android.
  - Panduan gestur disembunyikan di dalam `<div popover>` native agar viewfinder tetap bersih dan fokus pada kamera.
  - Mendukung `prefers-reduced-motion` untuk transisi UI.
