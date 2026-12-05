/**
 * Perekam video & foto lintas perangkat dari elemen <canvas>.
 */

function pickSupportedMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export class CanvasRecorder {
  constructor(canvas) {
    this.canvas = canvas;
    this.recorder = null;
    this.chunks = [];
    this.lastUrl = null;
    this.isRecording = false;
  }

  start(audioStream = null) {
    if (this.isRecording) return false;
    if (typeof MediaRecorder === "undefined" || !this.canvas.captureStream) {
      throw new Error("Browser ini belum mendukung perekaman video kanvas.");
    }

    const canvasStream = this.canvas.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks()];
    if (audioStream) {
      for (const track of audioStream.getAudioTracks()) {
        tracks.push(track);
      }
    }

    const combined = new MediaStream(tracks);
    const mimeType = pickSupportedMimeType();
    const options = mimeType ? { mimeType } : undefined;

    this.chunks = [];
    this.recorder = new MediaRecorder(combined, options);
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.recorder.start(250);
    this.isRecording = true;
    return true;
  }

  stop() {
    return new Promise((resolve, reject) => {
      if (!this.recorder || !this.isRecording) {
        resolve(null);
        return;
      }

      this.recorder.onstop = () => {
        this.isRecording = false;
        const mimeType = this.recorder.mimeType || "video/webm";
        const blob = new Blob(this.chunks, { type: mimeType });
        if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
        this.lastUrl = URL.createObjectURL(blob);
        const ext = mimeType.includes("mp4") ? "mp4" : "webm";
        resolve({ url: this.lastUrl, ext, blob });
      };

      this.recorder.onerror = (err) => {
        this.isRecording = false;
        reject(err);
      };

      this.recorder.stop();
    });
  }

  capturePhoto() {
    return new Promise((resolve) => {
      this.canvas.toBlob((blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
        this.lastUrl = URL.createObjectURL(blob);
        resolve({ url: this.lastUrl, ext: "png", blob });
      }, "image/png");
    });
  }
}
