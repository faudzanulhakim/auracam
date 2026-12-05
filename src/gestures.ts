import type { EffectType, GestureResult, NormalizedPoint } from "./types";

function dist(a: NormalizedPoint, b: NormalizedPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFingerExtended(
  lm: NormalizedPoint[],
  tipIdx: number,
  pipIdx: number,
  mcpIdx: number,
): boolean {
  const wrist = lm[0];
  const dTip = dist(wrist, lm[tipIdx]);
  const dPip = dist(wrist, lm[pipIdx]);
  const dMcp = dist(wrist, lm[mcpIdx]);
  return dTip > dPip * 1.12 && dTip > dMcp * 1.25;
}

function classifySingleHand(lm: NormalizedPoint[]): EffectType | null {
  const index = isFingerExtended(lm, 8, 6, 5);
  const middle = isFingerExtended(lm, 12, 10, 9);
  const ring = isFingerExtended(lm, 16, 14, 13);
  const pinky = isFingerExtended(lm, 20, 18, 17);

  // 1. Pose Rock / ILY (Telunjuk & kelingking terangkat) -> Laser Pesta
  if (index && pinky && !middle && !ring) {
    return "lasers";
  }

  // 2. Jempol ke atas / ke bawah (empat jari lain menekuk, toleran sudut miring)
  if (!index && !middle && !ring && !pinky) {
    const thumbDy = lm[4].y - lm[2].y;
    const thumbDx = Math.abs(lm[4].x - lm[2].x);
    const palmSize = dist(lm[0], lm[9]) || 0.1;

    if (Math.abs(thumbDy) > palmSize * 0.35 && Math.abs(thumbDy) > thumbDx * 0.65) {
      return thumbDy < 0 ? "thumbsup" : "rain";
    }
  }

  // 3. Peace / Victory (Telunjuk & tengah terangkat) -> Balon
  if (index && middle && !ring && !pinky) {
    return "balloons";
  }

  // 4. Telapak tangan terbuka (4 jari utama terangkat) -> Konfeti
  if (index && middle && ring && pinky) {
    return "confetti";
  }

  return null;
}

function isTwoHandHeart(handA: NormalizedPoint[], handB: NormalizedPoint[]): boolean {
  const palmA = dist(handA[0], handA[9]) || 0.12;
  const palmB = dist(handB[0], handB[9]) || 0.12;
  const avgPalm = (palmA + palmB) * 0.5;

  const indexDist = dist(handA[8], handB[8]);
  const thumbDist = dist(handA[4], handB[4]);
  const avgIndexY = (handA[8].y + handB[8].y) * 0.5;
  const avgThumbY = (handA[4].y + handB[4].y) * 0.5;

  return indexDist < avgPalm * 1.45 && thumbDist < avgPalm * 1.55 && avgThumbY > avgIndexY;
}

export function classifyHands(hands: NormalizedPoint[][]): GestureResult {
  if (!hands || hands.length === 0) {
    return { gesture: null, origin: null };
  }

  if (hands.length >= 2 && isTwoHandHeart(hands[0], hands[1])) {
    const cx = (hands[0][8].x + hands[1][8].x + hands[0][4].x + hands[1][4].x) / 4;
    const cy = (hands[0][8].y + hands[1][8].y + hands[0][4].y + hands[1][4].y) / 4;
    return { gesture: "hearts", origin: { x: cx, y: cy } };
  }

  // Dua jempol ke atas -> Petasan / Kembang Api (ala iOS Reactions)
  if (hands.length >= 2 && classifySingleHand(hands[0]) === "thumbsup" && classifySingleHand(hands[1]) === "thumbsup") {
    const cx = (hands[0][4].x + hands[1][4].x) * 0.5;
    const cy = (hands[0][4].y + hands[1][4].y) * 0.5;
    return { gesture: "fireworks", origin: { x: cx, y: cy } };
  }

  for (const lm of hands) {
    const g = classifySingleHand(lm);
    if (g) {
      return { gesture: g, origin: { x: lm[9].x, y: lm[9].y } };
    }
  }

  return { gesture: null, origin: null };
}

export class GestureStabilizer {
  private holdMs: number;
  private cooldownMs: number;
  private candidate: EffectType | null = null;
  private candidateStart = 0;
  private lastTriggeredAt = new Map<EffectType, number>();

  constructor({ holdMs = 180, cooldownMs = 450 }: { holdMs?: number; cooldownMs?: number } = {}) {
    this.holdMs = holdMs;
    this.cooldownMs = cooldownMs;
  }

  update(gesture: EffectType | null, now = performance.now()): EffectType | null {
    if (!gesture) {
      this.candidate = null;
      this.candidateStart = 0;
      return null;
    }

    if (gesture !== this.candidate) {
      this.candidate = gesture;
      this.candidateStart = now;
      return null;
    }

    if (now - this.candidateStart < this.holdMs) {
      return null;
    }

    const prev = this.lastTriggeredAt.get(gesture) ?? 0;
    if (now - prev < this.cooldownMs) {
      return null;
    }

    this.lastTriggeredAt.set(gesture, now);
    this.candidateStart = now;
    return gesture;
  }
}

export const GESTURE_LABELS: Record<EffectType, string> = {
  rain: "Awan Hujan",
  hearts: "Hati 3D",
  lasers: "Laser Pesta",
  thumbsup: "Jempol OK",
  balloons: "Balon",
  confetti: "Konfeti",
  fireworks: "Petasan",
};
