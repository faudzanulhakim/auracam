import { useCallback, useEffect, useRef, useState } from "react";
import { EffectsEngine } from "./effects";
import { classifyHands, GESTURE_LABELS, GestureStabilizer } from "./gestures";
import { CanvasRecorder } from "./recorder";
import type {
  EffectType,
  HandLandmarkerLike,
  ImageSegmenterLike,
  NormalizedPoint,
} from "./types";

const VISION_BUNDLE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
const WASM_BASE_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const SEGMENTER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

const EFFECT_LIST: { id: EffectType; label: string; gestureTitle: string; gestureDesc: string; badge: string }[] = [
  { id: "rain", label: "Hujan", badge: "01", gestureTitle: "Jempol ke Bawah", gestureDesc: "Awan mendung dan hujan turun" },
  { id: "hearts", label: "Hati", badge: "02", gestureTitle: "Hati Dua Tangan", gestureDesc: "Hati merah melayang dari tangan" },
  { id: "lasers", label: "Laser", badge: "03", gestureTitle: "Pose Rock (Telunjuk & Kelingking)", gestureDesc: "Sorot laser disko di belakang badan" },
  { id: "thumbsup", label: "Jempol", badge: "04", gestureTitle: "Satu Jempol ke Atas", gestureDesc: "Gelembung jempol emas" },
  { id: "balloons", label: "Balon", badge: "05", gestureTitle: "Dua Jari (Peace)", gestureDesc: "Balon warna-warni melayang naik" },
  { id: "confetti", label: "Konfeti", badge: "06", gestureTitle: "Telapak Terbuka", gestureDesc: "Taburan konfeti pesta" },
  { id: "fireworks", label: "Petasan", badge: "07", gestureTitle: "Dua Jempol ke Atas", gestureDesc: "Kembang api di belakang badan" },
];

type StatusKind = "idle" | "loading" | "ready" | "detected";
type BeautyLevel = 0 | 1 | 2;

const BEAUTY_CSS_FILTER: Record<BeautyLevel, string> = {
  0: "none",
  1: "brightness(1.06) saturate(1.05)",
  2: "brightness(1.1) saturate(1.08)",
};

const BEAUTY_CAPTURE_FILTER: Record<BeautyLevel, string> = {
  0: "none",
  1: "brightness(1.06) saturate(1.05)",
  2: "brightness(1.1) saturate(1.08)",
};

const BEAUTY_LABELS: Record<BeautyLevel, string> = {
  0: "Perhalus wajah: Mati",
  1: "Perhalus wajah: Halus",
  2: "Perhalus wajah: Maksimal",
};

function computeFitRect(
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  mode: "cover" | "contain",
): { drawW: number; drawH: number; offsetX: number; offsetY: number } {
  const videoRatio = (vw || 1280) / (vh || 720);
  const canvasRatio = cw / ch;

  let drawW = cw;
  let drawH = ch;
  let offsetX = 0;
  let offsetY = 0;

  const fitByWidth = mode === "contain" ? canvasRatio < videoRatio : canvasRatio > videoRatio;
  if (fitByWidth) {
    drawH = cw / videoRatio;
    offsetY = (ch - drawH) * 0.5;
  } else {
    drawW = ch * videoRatio;
    offsetX = (cw - drawW) * 0.5;
  }

  return { drawW, drawH, offsetX, offsetY };
}

function drawFitVideo(
  ctx2d: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLCanvasElement,
  cw: number,
  ch: number,
  mirror: boolean,
  shiftX = 0,
  shiftY = 0,
): void {
  const vw = source instanceof HTMLVideoElement ? source.videoWidth || 1280 : source.width || 1280;
  const vh = source instanceof HTMLVideoElement ? source.videoHeight || 720 : source.height || 720;
  const { drawW, drawH, offsetX, offsetY } = computeFitRect(vw, vh, cw, ch, "cover");

  ctx2d.save();
  if (shiftX !== 0 || shiftY !== 0) {
    ctx2d.translate(shiftX, shiftY);
  }
  if (mirror) {
    ctx2d.translate(cw, 0);
    ctx2d.scale(-1, 1);
  }
  ctx2d.drawImage(source, offsetX, offsetY, drawW, drawH);
  ctx2d.restore();
}

function mapVideoPointToCanvas(
  pt: NormalizedPoint,
  vw: number,
  vh: number,
  cw: number,
  ch: number,
  mirror: boolean,
): NormalizedPoint {
  const { drawW, drawH, offsetX, offsetY } = computeFitRect(vw, vh, cw, ch, "cover");

  const rawX = mirror ? 1 - pt.x : pt.x;
  return {
    x: (offsetX + rawX * drawW) / cw,
    y: (offsetY + pt.y * drawH) / ch,
  };
}
function drawDemoBackdrop(ctx2d: CanvasRenderingContext2D, cw: number, ch: number, nowSec: number): void {
  const grad = ctx2d.createLinearGradient(0, 0, cw, ch);
  grad.addColorStop(0, "#151923");
  grad.addColorStop(0.55, "#1f2433");
  grad.addColorStop(1, "#0d0f15");
  ctx2d.fillStyle = grad;
  ctx2d.fillRect(0, 0, cw, ch);

  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 1.4);
  const orb = ctx2d.createRadialGradient(
    cw * 0.5,
    ch * 0.48,
    10,
    cw * 0.5,
    ch * 0.48,
    Math.min(cw, ch) * 0.42,
  );
  orb.addColorStop(0, `rgba(255, 255, 255, ${0.07 + pulse * 0.03})`);
  orb.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx2d.fillStyle = orb;
  ctx2d.fillRect(0, 0, cw, ch);
}

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const sec = String(totalSec % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

export function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const effectsRef = useRef<EffectsEngine | null>(null);
  const stabilizerRef = useRef(new GestureStabilizer({ holdMs: 180, cooldownMs: 450 }));
  const recorderRef = useRef<CanvasRecorder | null>(null);

  const handLandmarkerRef = useRef<HandLandmarkerLike | null>(null);
  const imageSegmenterRef = useRef<ImageSegmenterLike | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);

  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskImageDataRef = useRef<ImageData | null>(null);
  const beautyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beautyHalfCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const mirrorRef = useRef(true);
  const landmarksRef = useRef(false);
  const beautyRef = useRef<BeautyLevel>(0);
  const demoRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const recTimerRef = useRef<number | null>(null);

  const [overlayOpen, setOverlayOpen] = useState(true);
  const [stateNote, setStateNote] = useState("");
  const [statusKind, setStatusKind] = useState<StatusKind>("idle");
  const [statusText, setStatusText] = useState("Kamera mati");

  const [mirrorMode, setMirrorMode] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [beautyLevel, setBeautyLevel] = useState<BeautyLevel>(0);
  const [micEnabled, setMicEnabled] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [activeFx, setActiveFx] = useState<EffectType | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recTime, setRecTime] = useState("00:00");
  const [toast, setToast] = useState<{ message: string; url: string; filename: string } | null>(null);

  useEffect(() => {
    mirrorRef.current = mirrorMode;
  }, [mirrorMode]);

  useEffect(() => {
    landmarksRef.current = showLandmarks;
  }, [showLandmarks]);

  useEffect(() => {
    beautyRef.current = beautyLevel;
  }, [beautyLevel]);

  useEffect(() => {
    if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
      const polyfillUrl = "https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js";
      import(/* @vite-ignore */ polyfillUrl).catch(() => {});
    }
    effectsRef.current = new EffectsEngine();
    fgCanvasRef.current = document.createElement("canvas");
    maskCanvasRef.current = document.createElement("canvas");
    beautyCanvasRef.current = document.createElement("canvas");
    beautyHalfCanvasRef.current = document.createElement("canvas");
    if (canvasRef.current) {
      recorderRef.current = new CanvasRecorder(canvasRef.current);
    }

    return () => {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      audioStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
    };
  }, []);

  const triggerEffect = useCallback(
    (type: EffectType, origin: NormalizedPoint = { x: 0.5, y: 0.5 }, fromGesture = false) => {
      effectsRef.current?.trigger(type, origin, { fromGesture });
      setStatusKind("detected");
      setStatusText(GESTURE_LABELS[type]);
      setActiveFx(type);

      if (!fromGesture) {
        window.setTimeout(() => {
          if (!demoRef.current && mediaStreamRef.current) {
            setStatusKind("ready");
            setStatusText("Siap. Tunjukkan gestur");
          } else if (demoRef.current) {
            setStatusKind("ready");
            setStatusText("Mode Demo · pilih efek");
          }
          setActiveFx(null);
        }, 1800);
      }
    },
    [],
  );

  const loadModels = useCallback(async () => {
    if (handLandmarkerRef.current) return;
    setStatusKind("loading");
    setStatusText("Menyiapkan pelacak tangan...");
    const vision = (await import(/* @vite-ignore */ VISION_BUNDLE_URL)) as {
      FilesetResolver: { forVisionTasks(url: string): Promise<unknown> };
      HandLandmarker: { createFromOptions(fileset: unknown, opts: unknown): Promise<HandLandmarkerLike> };
      ImageSegmenter: { createFromOptions(fileset: unknown, opts: unknown): Promise<ImageSegmenterLike> };
    };
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_BASE_URL);

    try {
      handLandmarkerRef.current = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: "GPU" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    } catch {
      handLandmarkerRef.current = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.45,
        minHandPresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
    }

    if (!imageSegmenterRef.current) {
      try {
        imageSegmenterRef.current = await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: SEGMENTER_MODEL_URL, delegate: "GPU" },
          runningMode: "VIDEO",
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      } catch {
        try {
          imageSegmenterRef.current = await vision.ImageSegmenter.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: SEGMENTER_MODEL_URL, delegate: "CPU" },
            runningMode: "VIDEO",
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        } catch {
          imageSegmenterRef.current = null;
        }
      }
    }
  }, []);

  const startCamera = useCallback(
    async (targetFacing: "user" | "environment" = facingMode) => {
      setStateNote("");
      demoRef.current = false;
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;

      try {
        setStatusKind("loading");
        setStatusText("Membuka kamera...");
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("HTTPS_REQUIRED");
        }
        const isPortraitScreen = window.innerHeight > window.innerWidth;
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: isPortraitScreen
              ? { facingMode: { ideal: targetFacing } }
              : {
                  facingMode: { ideal: targetFacing },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: targetFacing },
            audio: false,
          });
        }
        mediaStreamRef.current = stream;
        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.playsInline = true;
          videoEl.setAttribute("playsinline", "true");
          videoEl.setAttribute("webkit-playsinline", "true");
          videoEl.muted = true;
          videoEl.srcObject = stream;
          await videoEl.play();
        }
        setOverlayOpen(false);
      } catch (err) {
        const errorName = err instanceof Error ? err.name : "";
        const isInsecure = err instanceof Error && err.message === "HTTPS_REQUIRED";
        setStatusKind("idle");
        setStatusText("Kamera tidak tersedia");
        setOverlayOpen(true);
        setStateNote(
          isInsecure
            ? "Browser ponsel mewajibkan HTTPS untuk akses kamera. Buka lewat link HTTPS atau pakai Mode Demo."
            : errorName === "NotAllowedError"
              ? "Akses kamera belum diizinkan. Buka izin kamera di browser atau pakai Mode Demo."
              : "Kamera perangkat tidak terbaca. Anda masih bisa mencoba Mode Demo.",
        );
        return;
      }

      try {
        await loadModels();
        setStatusKind("ready");
        setStatusText("Siap. Tunjukkan gestur");
      } catch {
        setStatusKind("ready");
        setStatusText("Kamera aktif · tombol manual");
      }
    },
    [facingMode, loadModels],
  );

  const startDemoMode = useCallback(() => {
    demoRef.current = true;
    setOverlayOpen(false);
    setStatusKind("ready");
    setStatusText("Mode Demo · pilih efek");
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastVideoTime = -1;
    let lastDetectAt = 0;
    let lastSegmentAt = 0;
    let hasCachedFg = false;
    let latestHands: NormalizedPoint[][] = [];
    let activeGesture: EffectType | null = null;
    let lastGestureSeenAt = 0;

    const resizeCanvas = (canvas: HTMLCanvasElement) => {
      const rect = canvas.getBoundingClientRect();
      const maxDpr = rect.width >= 900 ? 1 : 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const drawBeautySmooth = (
      targetCtx: CanvasRenderingContext2D,
      video: HTMLVideoElement,
      cw: number,
      ch: number,
      mirror: boolean,
      level: BeautyLevel,
    ) => {
      if (level === 0) return;
      const beautyCanvas = beautyCanvasRef.current;
      const halfCanvas = beautyHalfCanvasRef.current;
      if (!beautyCanvas || !halfCanvas) return;

      const bw = 240;
      const bh = Math.max(135, Math.round((bw * (video.videoHeight || 720)) / (video.videoWidth || 1280)));
      const hw = 120;
      const hh = Math.max(68, Math.round(bh * 0.5));

      if (beautyCanvas.width !== bw || beautyCanvas.height !== bh) {
        beautyCanvas.width = bw;
        beautyCanvas.height = bh;
      }
      if (halfCanvas.width !== hw || halfCanvas.height !== hh) {
        halfCanvas.width = hw;
        halfCanvas.height = hh;
      }

      const bCtx = beautyCanvas.getContext("2d");
      const hCtx = halfCanvas.getContext("2d");
      if (!bCtx || !hCtx) return;

      bCtx.imageSmoothingEnabled = true;
      bCtx.imageSmoothingQuality = "high";
      hCtx.imageSmoothingEnabled = true;
      hCtx.imageSmoothingQuality = "high";

      // Piramida 240 -> 120 -> 240 agar blur halus merata tanpa efek kotak 8-bit
      bCtx.drawImage(video, 0, 0, bw, bh);
      hCtx.drawImage(beautyCanvas, 0, 0, hw, hh);
      bCtx.drawImage(halfCanvas, 0, 0, bw, bh);

      targetCtx.save();
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.imageSmoothingQuality = "high";
      targetCtx.globalCompositeOperation = "source-over";
      targetCtx.globalAlpha = level === 1 ? 0.32 : 0.48;
      drawFitVideo(targetCtx, beautyCanvas, cw, ch, mirror);
      targetCtx.restore();
    };

    const compositePerson = (
      targetCtx: CanvasRenderingContext2D,
      video: HTMLVideoElement,
      cw: number,
      ch: number,
      mirror: boolean,
      now: number,
    ) => {
      const segmenter = imageSegmenterRef.current;
      const fgCanvas = fgCanvasRef.current;
      const maskCanvas = maskCanvasRef.current;
      if (!segmenter || !fgCanvas || !maskCanvas) return;

      const fgCtx = fgCanvas.getContext("2d");
      const maskCtx = maskCanvas.getContext("2d");
      if (!fgCtx || !maskCtx) return;

      const segIntervalMs = cw < 768 ? 85 : 55;
      if (!hasCachedFg || now - lastSegmentAt >= segIntervalMs || fgCanvas.width !== cw || fgCanvas.height !== ch) {
        lastSegmentAt = now;
        const segResult = segmenter.segmentForVideo(video, now);
        const masks = segResult?.confidenceMasks;
        if (!masks || masks.length === 0) {
          segResult.close?.();
          if (hasCachedFg) targetCtx.drawImage(fgCanvas, 0, 0);
          return;
        }

        const mask = masks.length > 1 ? masks[1] : masks[0];
        const mw: number = mask.width;
        const mh: number = mask.height;
        const data: Float32Array = mask.getAsFloat32Array();

        if (maskCanvas.width !== mw || maskCanvas.height !== mh || !maskImageDataRef.current) {
          maskCanvas.width = mw;
          maskCanvas.height = mh;
          maskImageDataRef.current = maskCtx.createImageData(mw, mh);
        }

        const pixels = maskImageDataRef.current.data;
        for (let y = 0; y < mh; y++) {
          const row = y * mw;
          const hasY = y > 0 && y < mh - 1;
          for (let x = 0; x < mw; x++) {
            const i = row + x;
            const conf =
              hasY && x > 0 && x < mw - 1
                ? (data[i] * 4 + data[i - 1] + data[i + 1] + data[i - mw] + data[i + mw]) * 0.125
                : data[i];
            const alpha = conf <= 0.45 ? 0 : conf >= 0.68 ? 255 : ((conf - 0.45) * 1108) | 0;
            const idx = i * 4;
            pixels[idx] = 255;
            pixels[idx + 1] = 255;
            pixels[idx + 2] = 255;
            pixels[idx + 3] = alpha;
          }
        }
        maskCtx.putImageData(maskImageDataRef.current, 0, 0);
        segResult.close?.();

        if (fgCanvas.width !== cw || fgCanvas.height !== ch) {
          fgCanvas.width = cw;
          fgCanvas.height = ch;
        }

        fgCtx.clearRect(0, 0, cw, ch);
        fgCtx.globalCompositeOperation = "source-over";
        drawFitVideo(fgCtx, video, cw, ch, mirror);
        if (beautyRef.current > 0) {
          drawBeautySmooth(fgCtx, video, cw, ch, mirror, beautyRef.current);
        }
        fgCtx.globalCompositeOperation = "destination-in";
        drawFitVideo(fgCtx, maskCanvas, cw, ch, mirror);

        // Garis pembatas halus (rim-light) di tepi siluet agar batas badan dan efek latar rapi
        const rim = Math.max(2, Math.round(Math.min(cw, ch) * 0.0045));
        fgCtx.globalCompositeOperation = "destination-over";
        fgCtx.globalAlpha = 0.24;
        drawFitVideo(fgCtx, maskCanvas, cw, ch, mirror, -rim, 0);
        drawFitVideo(fgCtx, maskCanvas, cw, ch, mirror, rim, 0);
        drawFitVideo(fgCtx, maskCanvas, cw, ch, mirror, 0, -rim);
        drawFitVideo(fgCtx, maskCanvas, cw, ch, mirror, 0, rim);
        fgCtx.globalAlpha = 1;
        fgCtx.globalCompositeOperation = "source-over";
        hasCachedFg = true;
      }

      targetCtx.drawImage(fgCanvas, 0, 0);
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const effects = effectsRef.current;
      if (!canvas || !effects) return;

      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) return;

      const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
      lastFrameTime = now;
      resizeCanvas(canvas);

      const cw = canvas.width;
      const ch = canvas.height;
      const hasBg = effects.hasBackgroundEffects();

      if (!demoRef.current && video && video.readyState >= 2) {
        if (video.currentTime < lastVideoTime) {
          hasCachedFg = false;
        }
        if (recorderRef.current?.isRecording) {
          if (beautyRef.current > 0 && "filter" in ctx) {
            ctx.filter = BEAUTY_CAPTURE_FILTER[beautyRef.current];
          }
          drawFitVideo(ctx, video, cw, ch, mirrorRef.current);
          if ("filter" in ctx) {
            ctx.filter = "none";
          }
        } else {
          ctx.clearRect(0, 0, cw, ch);
        }

        if (!hasBg && beautyRef.current > 0) {
          drawBeautySmooth(ctx, video, cw, ch, mirrorRef.current, beautyRef.current);
        }

        if (hasBg) {
          effects.drawBackground(ctx, cw, ch);
          try {
            compositePerson(ctx, video, cw, ch, mirrorRef.current, now);
          } catch {
            // Abaikan error segmentasi frame tunggal agar loop tidak berhenti
          }
        }

        const detectIntervalMs = cw < 768 ? 80 : 90;
        if (handLandmarkerRef.current && video.currentTime !== lastVideoTime && now - lastDetectAt >= detectIntervalMs) {
          lastVideoTime = video.currentTime;
          lastDetectAt = now;
          try {
            const result = handLandmarkerRef.current.detectForVideo(video, now);
            latestHands = result.landmarks || [];
            const videoAspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 1;
            const { gesture, origin } = classifyHands(latestHands, videoAspect);

            if (gesture) {
              lastGestureSeenAt = now;
              if (gesture === activeGesture) {
                effects.keepAlive(gesture);
              }
            } else if (activeGesture && now - lastGestureSeenAt > 240) {
              const fadeSec = activeGesture === "lasers" ? 1.8 : 0.95;
              effects.release(activeGesture, fadeSec);
              activeGesture = null;
              setStatusKind("ready");
              setStatusText("Siap. Tunjukkan gestur");
              setActiveFx(null);
            }

            const triggered = stabilizerRef.current.update(gesture, now);
            if (triggered) {
              activeGesture = triggered;
              const mappedOrigin = origin
                ? mapVideoPointToCanvas(origin, video.videoWidth, video.videoHeight, cw, ch, mirrorRef.current)
                : { x: 0.5, y: 0.5 };
              triggerEffect(triggered, mappedOrigin, true);
            }
          } catch {
            // Abaikan error deteksi frame tunggal
          }
        }

        if (landmarksRef.current && latestHands.length) {
          ctx.save();
          ctx.fillStyle = "#ffd60a";
          for (const hand of latestHands) {
            for (const pt of hand) {
              const mapped = mapVideoPointToCanvas(
                pt,
                video.videoWidth,
                video.videoHeight,
                cw,
                ch,
                mirrorRef.current,
              );
              ctx.beginPath();
              ctx.arc(mapped.x * cw, mapped.y * ch, 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      } else {
        drawDemoBackdrop(ctx, cw, ch, now / 1000);
        if (hasBg) {
          effects.drawBackground(ctx, cw, ch);
        }
      }

      effects.drawForeground(ctx, cw, ch, dt);
      effects.advance(dt);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [triggerEffect]);

  const showCaptureToast = (message: string, url: string, filename: string) => {
    setToast({ message, url, filename });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 8000);
  };

  const toggleMic = async () => {
    if (!micEnabled) {
      try {
        audioStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
        setMicEnabled(true);
      } catch {
        setMicEnabled(false);
      }
    } else {
      audioStreamRef.current?.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
      setMicEnabled(false);
    }
  };

  const cycleBeauty = () => {
    const next = ((beautyLevel + 1) % 3) as BeautyLevel;
    setBeautyLevel(next);
    setStatusKind(next > 0 ? "detected" : demoRef.current || mediaStreamRef.current ? "ready" : "idle");
    setStatusText(BEAUTY_LABELS[next]);
    window.setTimeout(() => {
      if (!demoRef.current && mediaStreamRef.current) {
        setStatusKind("ready");
        setStatusText("Siap. Tunjukkan gestur");
      } else if (demoRef.current) {
        setStatusKind("ready");
        setStatusText("Mode Demo · pilih efek");
      }
    }, 1600);
  };

  const flipCamera = async () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    setMirrorMode(next === "user");
    if (!demoRef.current) {
      await startCamera(next);
    }
  };

  const takePhoto = async () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const recorder = recorderRef.current;
    if (!canvas || !recorder) return;

    if (!demoRef.current && video && video.readyState >= 2) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.save();
        ctx.globalCompositeOperation = "destination-over";
        if (beautyRef.current > 0 && "filter" in ctx) {
          ctx.filter = BEAUTY_CAPTURE_FILTER[beautyRef.current];
        }
        drawFitVideo(ctx, video, canvas.width, canvas.height, mirrorRef.current);
        ctx.restore();
      }
    }
    const result = await recorder.capturePhoto();
    if (result) {
      showCaptureToast("Foto siap", result.url, `auracam-${Date.now()}.${result.ext}`);
    }
  };

  const toggleRecord = async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;

    if (!recorder.isRecording) {
      try {
        recorder.start(micEnabled ? audioStreamRef.current : null);
        setIsRecording(true);
        const startMs = Date.now();
        setRecTime("00:00");
        if (recTimerRef.current) window.clearInterval(recTimerRef.current);
        recTimerRef.current = window.setInterval(() => {
          if (!recorderRef.current?.isRecording) {
            if (recTimerRef.current) window.clearInterval(recTimerRef.current);
            return;
          }
          setRecTime(formatDuration(Date.now() - startMs));
        }, 250);
      } catch (err) {
        setStatusKind("idle");
        setStatusText(err instanceof Error ? err.message : "Gagal merekam");
      }
    } else {
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      setIsRecording(false);
      const result = await recorder.stop();
      if (result) {
        showCaptureToast("Rekaman siap", result.url, `auracam-${Date.now()}.${result.ext}`);
      }
    }
  };

  return (
    <main className="studio" id="studio">
      <video
        ref={videoRef}
        id="camera-feed"
        className={mirrorMode ? "is-mirrored" : undefined}
        style={beautyLevel > 0 ? { filter: BEAUTY_CSS_FILTER[beautyLevel] } : undefined}
        playsInline
        muted
        autoPlay
      />
      <canvas ref={canvasRef} id="stage" aria-label="Tampilan kamera dengan efek reaksi gestur" />

      {overlayOpen && (
        <section className="state-overlay" aria-live="polite">
          <div className="state-card">
            <div className="state-badge">AURACAM</div>
            <h1>Kamera Siap Reaksi</h1>
            <p>
              Beri isyarat tangan di depan lensa untuk memunculkan hujan, hati, sorot disko, dan petasan.
            </p>
            <div className="state-actions">
              <button type="button" className="btn-primary" onClick={() => startCamera()}>
                Buka Kamera
              </button>
              <button type="button" className="btn-secondary" onClick={startDemoMode}>
                Mode Demo
              </button>
            </div>
            {stateNote && <p className="state-note">{stateNote}</p>}
          </div>
        </section>
      )}

      <header className="hud-top">
        <div className="hud-left">
          <div className="status-pill" data-state={statusKind} role="status" aria-live="polite">
            <span className="status-dot" aria-hidden="true" />
            <span>{statusText}</span>
          </div>
          {isRecording && (
            <div className="rec-timer" aria-live="off">
              <span className="rec-dot" aria-hidden="true" />
              <span>{recTime}</span>
            </div>
          )}
        </div>

        <div className="hud-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={BEAUTY_LABELS[beautyLevel]}
            aria-pressed={beautyLevel > 0}
            title={BEAUTY_LABELS[beautyLevel]}
            onClick={cycleBeauty}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
              <path d="M20 3v4" />
              <path d="M22 5h-4" />
            </svg>
            {beautyLevel > 0 && <span className="icon-badge">{beautyLevel}</span>}
          </button>

          <button
            type="button"
            className="icon-btn"
            id="btn-mic"
            aria-label="Aktifkan mikrofon saat merekam"
            aria-pressed={micEnabled}
            title="Mikrofon"
            onClick={toggleMic}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" x2="12" y1="19" y2="22" />
              <line className="mic-slash" x1="3" x2="21" y1="3" y2="21" />
            </svg>
          </button>

          <button
            type="button"
            className="icon-btn"
            aria-label="Balik tampilan cermin"
            aria-pressed={mirrorMode}
            title="Mode Cermin"
            onClick={() => setMirrorMode((v) => !v)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h3" />
              <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
              <path d="M12 2v20" />
            </svg>
          </button>

          <button
            type="button"
            className="icon-btn"
            aria-label="Tampilkan titik rangka tangan"
            aria-pressed={showLandmarks}
            title="Titik Tangan"
            onClick={() => setShowLandmarks((v) => !v)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" />
              <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" />
              <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" />
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
            </svg>
          </button>

          <button type="button" className="pill-btn" popoverTarget="guide-popover">
            Panduan
          </button>
        </div>
      </header>

      <aside id="guide-popover" popover="auto" aria-labelledby="guide-title">
        <div className="popover-head">
          <h2 id="guide-title">Panduan Gestur</h2>
          <button
            type="button"
            className="icon-btn-sm"
            popoverTarget="guide-popover"
            popoverTargetAction="hide"
            aria-label="Tutup panduan"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <p className="popover-sub">Tahan posisi tangan sepersekian detik hingga efek muncul.</p>
        <ul className="gesture-list">
          {EFFECT_LIST.map((item) => (
            <li key={item.id}>
              <span className="g-badge" aria-hidden="true">{item.badge}</span>
              <div>
                <strong>{item.gestureTitle}</strong>
                <span>{item.gestureDesc}</span>
              </div>
            </li>
          ))}
        </ul>
      </aside>

      {toast && (
        <div className="capture-toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          <a href={toast.url} download={toast.filename} className="toast-link">
            Unduh
          </a>
        </div>
      )}

      <footer className="hud-bottom">
        <nav className="effect-strip" aria-label="Pemicu efek manual">
          {EFFECT_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`fx-chip${activeFx === item.id ? " is-active" : ""}`}
              onClick={() => triggerEffect(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="shutter-row">
          <button type="button" className="tool-btn" aria-label="Ambil foto" title="Ambil Foto" onClick={takePhoto}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          </button>

          <button
            type="button"
            className="shutter-btn"
            aria-label={isRecording ? "Hentikan rekaman video" : "Mulai rekam video"}
            aria-pressed={isRecording}
            onClick={toggleRecord}
          >
            <span className="shutter-core" />
          </button>

          <button type="button" className="tool-btn" aria-label="Ganti kamera depan atau belakang" title="Putar Kamera" onClick={flipCamera}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          </button>
        </div>
      </footer>
    </main>
  );
}
