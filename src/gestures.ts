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
  return dTip > dPip * 1.15 && dTip > dMcp * 1.3;
}

function isFingerCurled(lm: NormalizedPoint[], tipIdx: number, pipIdx: number): boolean {
  const wrist = lm[0];
  return dist(wrist, lm[tipIdx]) < dist(wrist, lm[pipIdx]) * 1.06;
}

function isThumbExtended(lm: NormalizedPoint[]): boolean {
  const pinkyMcp = lm[17];
  return dist(lm[4], pinkyMcp) > dist(lm[3], pinkyMcp) * 1.12;
}

function classifySingleHand(lm: NormalizedPoint[]): EffectType | null {
  const indexExt = isFingerExtended(lm, 8, 6, 5);
  const middleExt = isFingerExtended(lm, 12, 10, 9);
  const ringExt = isFingerExtended(lm, 16, 14, 13);
  const pinkyExt = isFingerExtended(lm, 20, 18, 17);

  const indexCurled = isFingerCurled(lm, 8, 6);
  const middleCurled = isFingerCurled(lm, 12, 10);
  const ringCurled = isFingerCurled(lm, 16, 14);
  const pinkyCurled = isFingerCurled(lm, 20, 18);

  const palmSize = dist(lm[0], lm[9]) || 0.1;

  // 1. Kunci Pose Rock / ILY (Telunjuk & kelingking terbuka, tengah & manis menekuk) -> Laser Pesta
  if (indexExt && pinkyExt && middleCurled && ringCurled) {
    return "lasers";
  }

  // 2. Kunci Pose Peace / Victory (Telunjuk & tengah terbuka & terpisah, manis & kelingking menekuk) -> Balon
  if (indexExt && middleExt && ringCurled && pinkyCurled) {
    if (dist(lm[8], lm[12]) > palmSize * 0.22) {
      return "balloons";
    }
  }

  // 3. Kunci Pose Telapak Terbuka (Semua 4 jari + ibu jari terbuka lebar) -> Konfeti
  if (indexExt && middleExt && ringExt && pinkyExt && isThumbExtended(lm)) {
    if (dist(lm[8], lm[20]) > palmSize * 0.5) {
      return "confetti";
    }
  }

  // 4. Kunci Pose Jempol ke Atas / ke Bawah (Semua 4 jari menekuk rapat & jempol menjulur jelas keluar dari kepalan)
  if (indexCurled && middleCurled && ringCurled && pinkyCurled && isThumbExtended(lm)) {
    const thumbDy = lm[4].y - lm[2].y;
    const thumbDx = Math.abs(lm[4].x - lm[2].x);
    const thumbOut = dist(lm[4], lm[5]) > palmSize * 0.52;

    if (thumbOut && Math.abs(thumbDy) > palmSize * 0.48 && Math.abs(thumbDy) > thumbDx * 0.9) {
      return thumbDy < 0 ? "thumbsup" : "rain";
    }
  }

  return null;
}

function isTwoHandHeart(handA: NormalizedPoint[], handB: NormalizedPoint[]): boolean {
  // Jangan anggap sebagai hati jika salah satu tangan terbuka lebar (telapak terbuka = Konfeti)
  if (classifySingleHand(handA) === "confetti" || classifySingleHand(handB) === "confetti") {
    return false;
  }

  const palmA = dist(handA[0], handA[9]) || 0.12;
  const palmB = dist(handB[0], handB[9]) || 0.12;
  const avgPalm = (palmA + palmB) * 0.5;

  const indexDist = dist(handA[8], handB[8]);
  const thumbDist = dist(handA[4], handB[4]);
  const avgIndexY = (handA[8].y + handB[8].y) * 0.5;
  const avgThumbY = (handA[4].y + handB[4].y) * 0.5;

  // Ujung telunjuk dan ujung jempol harus benar-benar bertemu/sangat dekat membentuk hati
  return (
    indexDist < avgPalm * 0.62 &&
    thumbDist < avgPalm * 0.62 &&
    avgThumbY > avgIndexY + avgPalm * 0.12
  );
}

export function classifyHands(hands: NormalizedPoint[][]): GestureResult {
  if (!hands || hands.length === 0) {
    return { gesture: null, origin: null };
  }

  // Prioritas 1: Gestur dua tangan (Hati & Dua Jempol ke Atas)
  if (hands.length >= 2) {
    if (isTwoHandHeart(hands[0], hands[1])) {
      const cx = (hands[0][8].x + hands[1][8].x + hands[0][4].x + hands[1][4].x) / 4;
      const cy = (hands[0][8].y + hands[1][8].y + hands[0][4].y + hands[1][4].y) / 4;
      return { gesture: "hearts", origin: { x: cx, y: cy } };
    }

    const g0 = classifySingleHand(hands[0]);
    const g1 = classifySingleHand(hands[1]);
    if (g0 === "thumbsup" && g1 === "thumbsup") {
      const cx = (hands[0][4].x + hands[1][4].x) * 0.5;
      const cy = (hands[0][4].y + hands[1][4].y) * 0.5;
      return { gesture: "fireworks", origin: { x: cx, y: cy } };
    }
    if (g0 === "rain" && g1 === "rain") {
      const cx = (hands[0][4].x + hands[1][4].x) * 0.5;
      const cy = (hands[0][4].y + hands[1][4].y) * 0.5;
      return { gesture: "rain", origin: { x: cx, y: cy } };
    }
  }

  // Prioritas 2: Gestur satu tangan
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
  private candidateHits = 0;
  private lastTriggeredAt = new Map<EffectType, number>();

  constructor({ holdMs = 260, cooldownMs = 450 }: { holdMs?: number; cooldownMs?: number } = {}) {
    this.holdMs = holdMs;
    this.cooldownMs = cooldownMs;
  }

  update(gesture: EffectType | null, now = performance.now()): EffectType | null {
    if (!gesture) {
      this.candidate = null;
      this.candidateStart = 0;
      this.candidateHits = 0;
      return null;
    }

    if (gesture !== this.candidate) {
      this.candidate = gesture;
      this.candidateStart = now;
      this.candidateHits = 1;
      return null;
    }

    this.candidateHits += 1;
    if (this.candidateHits < 3 || now - this.candidateStart < this.holdMs) {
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
