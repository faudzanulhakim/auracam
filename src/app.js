import { classifyHands, GestureStabilizer, GESTURE_LABELS } from "./gestures.js";
import { EffectsEngine } from "./effects.js";
import { CanvasRecorder } from "./recorder.js";

// Fallback polyfill popover hanya jika browser belum mendukung native Popover API
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js").catch(() => {});
}

const VISION_BUNDLE_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
const WASM_BASE_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const HAND_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const SEGMENTER_MODEL_URL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

const videoEl = document.getElementById("camera-feed");
const canvasEl = document.getElementById("stage");
const ctx = canvasEl.getContext("2d");

const stateOverlay = document.getElementById("camera-state");
const stateNote = document.getElementById("state-note");
const btnStartCamera = document.getElementById("btn-start-camera");
const btnDemoMode = document.getElementById("btn-demo-mode");

const statusPill = document.getElementById("status-pill");
const statusText = document.getElementById("status-text");
const recTimerEl = document.getElementById("rec-timer");
const recTimeEl = document.getElementById("rec-time");

const btnMic = document.getElementById("btn-mic");
const btnMirror = document.getElementById("btn-mirror");
const btnLandmarks = document.getElementById("btn-landmarks");
const btnPhoto = document.getElementById("btn-photo");
const btnRecord = document.getElementById("btn-record");
const btnFlip = document.getElementById("btn-flip");

const captureToast = document.getElementById("capture-toast");
const toastMessage = document.getElementById("toast-message");
const toastDownload = document.getElementById("toast-download");
const fxChips = Array.from(document.querySelectorAll(".fx-chip"));

const effects = new EffectsEngine();
const stabilizer = new GestureStabilizer({ holdMs: 240, cooldownMs: 1200 });
const recorder = new CanvasRecorder(canvasEl);

let handLandmarker = null;
let imageSegmenter = null;
let mediaStream = null;
let audioStream = null;
let facingMode = "user";
let mirrorMode = true;
let showLandmarks = false;
let micEnabled = false;
let demoMode = false;
let lastVideoTime = -1;
let lastDetectAt = 0;
let lastSegmentAt = 0;
let hasCachedFg = false;
let lastFrameTime = performance.now();
let latestHands = [];
let recInterval = null;
let recStartMs = 0;
let toastTimer = null;
let activeGesture = null;
let lastGestureSeenAt = 0;

// Kanvas offscreen untuk memisahkan orang (foreground) dari efek laser belakang
const fgCanvas = document.createElement("canvas");
const fgCtx = fgCanvas.getContext("2d");
const maskCanvas = document.createElement("canvas");
const maskCtx = maskCanvas.getContext("2d");
let maskImageData = null;

function setStatus(state, text) {
  statusPill.dataset.state = state;
  statusText.textContent = text;
}

function resizeCanvas() {
  const rect = canvasEl.getBoundingClientRect();
  const maxDpr = rect.width >= 900 ? 1 : 1.25;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvasEl.width !== w || canvasEl.height !== h) {
    canvasEl.width = w;
    canvasEl.height = h;
  }
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

async function loadHandTracker() {
  if (handLandmarker) return handLandmarker;
  setStatus("loading", "Memuat model gestur...");
  const vision = await import(VISION_BUNDLE_URL);
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_BASE_URL);

  handLandmarker = await vision.HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: HAND_MODEL_URL,
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.5,
  });

  // Muat segmentasi orang secara terpisah agar tidak mengganggu kamera jika gagal
  if (!imageSegmenter) {
    try {
      imageSegmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: SEGMENTER_MODEL_URL,
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
    } catch (segErr) {
      console.warn("Segmentasi GPU gagal, mencoba CPU:", segErr);
      try {
        imageSegmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: SEGMENTER_MODEL_URL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      } catch (cpuErr) {
        console.warn("Segmentasi tidak tersedia:", cpuErr);
        imageSegmenter = null;
      }
    }
  }

  return handLandmarker;
}

async function startCamera() {
  stateNote.textContent = "";
  demoMode = false;
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }

  try {
    setStatus("loading", "Membuka kamera...");
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode,
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });

    videoEl.srcObject = mediaStream;
    await videoEl.play();
    stateOverlay.hidden = true;
  } catch (err) {
    console.error("Camera error:", err);
    setStatus("idle", "Kamera tidak tersedia");
    stateOverlay.hidden = false;
    stateNote.textContent =
      err?.name === "NotAllowedError"
        ? "Izin kamera ditolak. Aktifkan izin kamera di browser atau gunakan Mode Demo."
        : "Gagal mengakses kamera di perangkat ini. Anda tetap bisa mencoba Mode Demo.";
    return;
  }

  try {
    await loadHandTracker();
    setStatus("ready", "Kamera siap: coba gestur!");
  } catch (modelErr) {
    console.error("Model load error:", modelErr);
    setStatus("ready", "Kamera aktif (pemicu manual)");
  }
}

function startDemoMode() {
  demoMode = true;
  stateOverlay.hidden = true;
  setStatus("ready", "Mode Demo: pilih efek di bawah");
}

function drawCoverVideo(ctx2d, source, cw, ch, mirror) {
  const vw = source.videoWidth || source.width || 1280;
  const vh = source.videoHeight || source.height || 720;
  const videoRatio = vw / vh;
  const canvasRatio = cw / ch;

  let drawW = cw;
  let drawH = ch;
  let offsetX = 0;
  let offsetY = 0;

  if (canvasRatio > videoRatio) {
    drawH = cw / videoRatio;
    offsetY = (ch - drawH) * 0.5;
  } else {
    drawW = ch * videoRatio;
    offsetX = (cw - drawW) * 0.5;
  }

  ctx2d.save();
  if (mirror) {
    ctx2d.translate(cw, 0);
    ctx2d.scale(-1, 1);
  }
  ctx2d.drawImage(source, offsetX, offsetY, drawW, drawH);
  ctx2d.restore();
}

function drawDemoBackdrop(ctx2d, cw, ch, nowSec) {
  const grad = ctx2d.createLinearGradient(0, 0, cw, ch);
  grad.addColorStop(0, "#151923");
  grad.addColorStop(0.55, "#1f2433");
  grad.addColorStop(1, "#0d0f15");
  ctx2d.fillStyle = grad;
  ctx2d.fillRect(0, 0, cw, ch);

  // Siluet lembut agar efek laser & hujan tetap terlihat kontras
  const pulse = 0.5 + 0.5 * Math.sin(nowSec * 1.4);
  const orb = ctx2d.createRadialGradient(cw * 0.5, ch * 0.48, 10, cw * 0.5, ch * 0.48, Math.min(cw, ch) * 0.42);
  orb.addColorStop(0, `rgba(255, 255, 255, ${0.07 + pulse * 0.03})`);
  orb.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx2d.fillStyle = orb;
  ctx2d.fillRect(0, 0, cw, ch);
}

function drawHandLandmarks(ctx2d, hands, cw, ch, mirror) {
  if (!showLandmarks || !hands.length) return;
  ctx2d.save();
  ctx2d.fillStyle = "#ffd60a";
  for (const hand of hands) {
    for (const pt of hand) {
      const x = (mirror ? 1 - pt.x : pt.x) * cw;
      const y = pt.y * ch;
      ctx2d.beginPath();
      ctx2d.arc(x, y, 4, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }
  ctx2d.restore();
}

function triggerEffect(type, origin, fromGesture = false) {
  effects.trigger(type, origin, { fromGesture });
  const label = GESTURE_LABELS[type] || type;
  setStatus("detected", `Efek aktif: ${label}`);

  fxChips.forEach((chip) => {
    chip.classList.toggle("is-active", chip.dataset.fx === type);
  });

  if (!fromGesture) {
    setTimeout(() => {
      if (!demoMode && mediaStream) {
        setStatus("ready", "Kamera siap: coba gestur!");
      } else if (demoMode) {
        setStatus("ready", "Mode Demo: pilih efek di bawah");
      }
      fxChips.forEach((chip) => chip.classList.remove("is-active"));
    }, 1800);
  }
}

function compositeSegmentedPerson(targetCtx, video, cw, ch, mirror, now) {
  if (!imageSegmenter) return;

  // Batasi segmentasi ke ~20fps agar renderLoop tetap stabil 60fps
  if (!hasCachedFg || now - lastSegmentAt >= 50 || fgCanvas.width !== cw || fgCanvas.height !== ch) {
    lastSegmentAt = now;
    const segResult = imageSegmenter.segmentForVideo(video, now);
    const masks = segResult?.confidenceMasks;
    if (!masks || masks.length === 0) {
      segResult?.close?.();
      if (hasCachedFg) targetCtx.drawImage(fgCanvas, 0, 0);
      return;
    }

    // Pada selfie_segmenter, indeks 0 = background, indeks 1 = person (foreground)
    const isSingleBgMask = masks.length === 1;
    const mask = isSingleBgMask ? masks[0] : masks[1];
    const mw = mask.width;
    const mh = mask.height;
    const data = mask.getAsFloat32Array();

    if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
      maskCanvas.width = mw;
      maskCanvas.height = mh;
      maskImageData = maskCtx.createImageData(mw, mh);
    }

    const pixels = maskImageData.data;
    for (let i = 0, len = data.length; i < len; i++) {
      const conf = isSingleBgMask ? 1 - data[i] : data[i];
      const alpha = conf <= 0.35 ? 0 : conf >= 0.72 ? 255 : ((conf - 0.35) * 689) | 0;
      const idx = i * 4;
      pixels[idx] = 255;
      pixels[idx + 1] = 255;
      pixels[idx + 2] = 255;
      pixels[idx + 3] = alpha;
    }
    maskCtx.putImageData(maskImageData, 0, 0);
    segResult.close();

    if (fgCanvas.width !== cw || fgCanvas.height !== ch) {
      fgCanvas.width = cw;
      fgCanvas.height = ch;
    }

    fgCtx.clearRect(0, 0, cw, ch);
    fgCtx.globalCompositeOperation = "source-over";
    drawCoverVideo(fgCtx, video, cw, ch, mirror);

    fgCtx.globalCompositeOperation = "destination-in";
    drawCoverVideo(fgCtx, maskCanvas, cw, ch, mirror);
    fgCtx.globalCompositeOperation = "source-over";
    hasCachedFg = true;
  }

  targetCtx.drawImage(fgCanvas, 0, 0);
}

function renderLoop(now) {
  requestAnimationFrame(renderLoop);
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;
  resizeCanvas();

  const cw = canvasEl.width;
  const ch = canvasEl.height;
  const hasBg = effects.hasBackgroundEffects();

  if (!demoMode && videoEl.readyState >= 2) {
    // Saat tidak merekam, <video> tampil native 60fps di belakang canvas transparan
    if (recorder.isRecording) {
      drawCoverVideo(ctx, videoEl, cw, ch, mirrorMode);
    } else {
      ctx.clearRect(0, 0, cw, ch);
    }

    if (hasBg) {
      effects.drawBackground(ctx, cw, ch);
      try {
        compositeSegmentedPerson(ctx, videoEl, cw, ch, mirrorMode, now);
      } catch (segErr) {
        console.warn("Segmentasi frame gagal:", segErr);
      }
    }

    if (handLandmarker && videoEl.currentTime !== lastVideoTime && now - lastDetectAt >= 90) {
      lastVideoTime = videoEl.currentTime;
      lastDetectAt = now;
      try {
        const result = handLandmarker.detectForVideo(videoEl, now);
        latestHands = result.landmarks || [];
        const { gesture, origin } = classifyHands(latestHands);

        if (gesture) {
          lastGestureSeenAt = now;
          if (gesture === activeGesture) {
            effects.keepAlive(gesture);
          }
        } else if (activeGesture && now - lastGestureSeenAt > 240) {
          const fadeSec = activeGesture === "lasers" ? 1.8 : 0.55;
          effects.release(activeGesture, fadeSec);
          activeGesture = null;
          setStatus("ready", "Kamera siap: coba gestur!");
          fxChips.forEach((chip) => chip.classList.remove("is-active"));
        }

        const triggered = stabilizer.update(gesture, now);
        if (triggered) {
          activeGesture = triggered;
          const mappedOrigin = origin
            ? { x: mirrorMode ? 1 - origin.x : origin.x, y: origin.y }
            : { x: 0.5, y: 0.5 };
          triggerEffect(triggered, mappedOrigin, true);
        }
      } catch (detErr) {
        console.warn("Deteksi gestur frame gagal:", detErr);
      }
    }

    drawHandLandmarks(ctx, latestHands, cw, ch, mirrorMode);
  } else {
    drawDemoBackdrop(ctx, cw, ch, now / 1000);
    if (hasBg) {
      effects.drawBackground(ctx, cw, ch);
    }
  }

  effects.drawForeground(ctx, cw, ch, dt);
  effects.advance(dt);
}

function showCaptureToast(message, url, filename) {
  toastMessage.textContent = message;
  toastDownload.href = url;
  toastDownload.download = filename;
  captureToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    captureToast.hidden = true;
  }, 8000);
}

function formatDuration(ms) {
  const totalSec = Math.floor(ms / 1000);
  const min = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const sec = String(totalSec % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

// Event Listeners
btnStartCamera.addEventListener("click", startCamera);
btnDemoMode.addEventListener("click", startDemoMode);

btnMirror.addEventListener("click", () => {
  mirrorMode = !mirrorMode;
  videoEl.classList.toggle("is-mirrored", mirrorMode);
  btnMirror.setAttribute("aria-pressed", String(mirrorMode));
});

btnLandmarks.addEventListener("click", () => {
  showLandmarks = !showLandmarks;
  btnLandmarks.setAttribute("aria-pressed", String(showLandmarks));
});

btnMic.addEventListener("click", async () => {
  if (!micEnabled) {
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micEnabled = true;
      btnMic.setAttribute("aria-pressed", "true");
    } catch {
      micEnabled = false;
      btnMic.setAttribute("aria-pressed", "false");
    }
  } else {
    audioStream?.getTracks().forEach((t) => t.stop());
    audioStream = null;
    micEnabled = false;
    btnMic.setAttribute("aria-pressed", "false");
  }
});

btnFlip.addEventListener("click", async () => {
  facingMode = facingMode === "user" ? "environment" : "user";
  mirrorMode = facingMode === "user";
  videoEl.classList.toggle("is-mirrored", mirrorMode);
  btnMirror.setAttribute("aria-pressed", String(mirrorMode));
  if (!demoMode) {
    await startCamera();
  }
});

btnPhoto.addEventListener("click", async () => {
  // Gambar frame video ke kanvas sesaat sebelum snapshot agar foto menyertakan kamera + efek
  if (!demoMode && videoEl.readyState >= 2) {
    const cw = canvasEl.width;
    const ch = canvasEl.height;
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    drawCoverVideo(ctx, videoEl, cw, ch, mirrorMode);
    ctx.restore();
  }
  const result = await recorder.capturePhoto();
  if (result) {
    showCaptureToast("Foto siap disimpan", result.url, `reaksi-${Date.now()}.${result.ext}`);
  }
});

btnRecord.addEventListener("click", async () => {
  if (!recorder.isRecording) {
    try {
      recorder.start(micEnabled ? audioStream : null);
      btnRecord.setAttribute("aria-pressed", "true");
      btnRecord.setAttribute("aria-label", "Hentikan rekaman video");
      recStartMs = Date.now();
      recTimeEl.textContent = "00:00";
      recTimerEl.hidden = false;
      recInterval = setInterval(() => {
        recTimeEl.textContent = formatDuration(Date.now() - recStartMs);
      }, 250);
    } catch (err) {
      setStatus("idle", err.message);
    }
  } else {
    clearInterval(recInterval);
    recTimerEl.hidden = true;
    btnRecord.setAttribute("aria-pressed", "false");
    btnRecord.setAttribute("aria-label", "Mulai rekam video");
    const result = await recorder.stop();
    if (result) {
      showCaptureToast("Video siap disimpan", result.url, `reaksi-${Date.now()}.${result.ext}`);
    }
  }
});

fxChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const fx = chip.dataset.fx;
    if (fx) triggerEffect(fx);
  });
});

requestAnimationFrame(renderLoop);
