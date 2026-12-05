export type EffectType =
  | "rain"
  | "hearts"
  | "lasers"
  | "thumbsup"
  | "balloons"
  | "confetti"
  | "fireworks";

export interface NormalizedPoint {
  x: number;
  y: number;
  z?: number;
}

export interface GestureResult {
  gesture: EffectType | null;
  origin: NormalizedPoint | null;
}

export interface CaptureResult {
  url: string;
  ext: "mp4" | "webm" | "png";
  blob: Blob;
}

export interface HandLandmarkerLike {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): {
    landmarks?: NormalizedPoint[][];
  };
}

export interface ConfidenceMaskLike {
  width: number;
  height: number;
  getAsFloat32Array(): Float32Array;
}

export interface ImageSegmenterLike {
  segmentForVideo(video: HTMLVideoElement, timestampMs: number): {
    confidenceMasks?: ConfidenceMaskLike[];
    close?(): void;
  };
}
