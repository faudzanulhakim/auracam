import type { CaptureResult } from "./types";

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export class CanvasRecorder {
  private canvas: HTMLCanvasElement;
  private recorder: MediaRecorder | null = null;
  private canvasStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private lastUrl: string | null = null;
  public isRecording = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  start(audioStream: MediaStream | null = null): boolean {
    if (this.isRecording) return false;
    if (typeof MediaRecorder === "undefined" || !this.canvas.captureStream) {
      throw new Error("Browser ini belum mendukung perekaman video kanvas.");
    }

    const canvasStream = this.canvas.captureStream(30);
    this.canvasStream = canvasStream;
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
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
    this.recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.recorder.start(250);
    this.isRecording = true;
    return true;
  }

  stop(): Promise<CaptureResult | null> {
    return new Promise((resolve, reject) => {
      if (!this.recorder || !this.isRecording) {
        resolve(null);
        return;
      }

      const activeRecorder = this.recorder;
      activeRecorder.onstop = () => {
        this.isRecording = false;
        this.canvasStream?.getTracks().forEach((t) => t.stop());
        this.canvasStream = null;
        const mimeType = activeRecorder.mimeType || "video/webm";
        const blob = new Blob(this.chunks, { type: mimeType });
        if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
        this.lastUrl = URL.createObjectURL(blob);
        const ext = mimeType.includes("mp4") ? "mp4" : "webm";
        resolve({ url: this.lastUrl, ext, blob });
      };

      activeRecorder.onerror = (err) => {
        this.isRecording = false;
        this.canvasStream?.getTracks().forEach((t) => t.stop());
        this.canvasStream = null;
        reject(err);
      };

      activeRecorder.stop();
    });
  }

  capturePhoto(): Promise<CaptureResult | null> {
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
