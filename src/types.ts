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
