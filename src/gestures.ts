import type { EffectType, GestureResult, NormalizedPoint } from "./types";

function dist(a: NormalizedPoint, b: NormalizedPoint, aspect = 1): number {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

function isFingerExtended(
  lm: NormalizedPoint[],
  tipIdx: number,
  pipIdx: number,
  mcpIdx: number,
  aspect: number,
): boolean {
  const wrist = lm[0];
  const dTip = dist(wrist, lm[tipIdx], aspect);
  const dPip = dist(wrist, lm[pipIdx], aspect);
  const dMcp = dist(wrist, lm[mcpIdx], aspect);
  return dTip > dPip * 1.12 && dTip > dMcp * 1.25;
}

function isFingerCurled(
  lm: NormalizedPoint[],
  tipIdx: number,
  pipIdx: number,
  aspect: number,
): boolean {
  const wrist = lm[0];
  return dist(wrist, lm[tipIdx], aspect) < dist(wrist, lm[pipIdx], aspect) * 1.08;
}

function isThumbExtended(lm: NormalizedPoint[], aspect: number): boolean {
  const pinkyMcp = lm[17];
  return dist(lm[4], pinkyMcp, aspect) > dist(lm[3], pinkyMcp, aspect) * 1.1;
}

function classifySingleHand(lm: NormalizedPoint[], aspect: number): EffectType | null {
  const indexExt = isFingerExtended(lm, 8, 6, 5, aspect);
  const middleExt = isFingerExtended(lm, 12, 10, 9, aspect);
  const ringExt = isFingerExtended(lm, 16, 14, 13, aspect);
  const pinkyExt = isFingerExtended(lm, 20, 18, 17, aspect);

  const indexCurled = isFingerCurled(lm, 8, 6, aspect);
  const middleCurled = isFingerCurled(lm, 12, 10, aspect);
  const ringCurled = isFingerCurled(lm, 16, 14, aspect);
  const pinkyCurled = isFingerCurled(lm, 20, 18, aspect);

  const palmSize = dist(lm[0], lm[9], aspect) || 0.1;

  // 1. Kunci Pose Rock / ILY (Telunjuk & kelingking terbuka, tengah & manis menekuk) -> Laser Disko
  if (indexExt && pinkyExt && middleCurled && ringCurled) {
    return "lasers";
  }

  // 2. Kunci Pose Peace / Victory (Telunjuk & tengah terbuka & terpisah, manis & kelingking menekuk) -> Balon
  if (indexExt && middleExt && ringCurled && pinkyCurled) {
    if (dist(lm[8], lm[12], aspect) > palmSize * 0.2) {
      return "balloons";
    }
  }

  // 3. Kunci Pose Telapak Terbuka (Semua 4 jari + ibu jari terbuka lebar) -> Konfeti
  if (indexExt && middleExt && ringExt && pinkyExt && isThumbExtended(lm, aspect)) {
    if (dist(lm[8], lm[20], aspect) > palmSize * 0.45) {
      return "confetti";
    }
  }

  // 4. Kunci Pose Jempol ke Atas / ke Bawah (Semua 4 jari menekuk & jempol menjulur vertikal)
  if (indexCurled && middleCurled && ringCurled && pinkyCurled && isThumbExtended(lm, aspect)) {
    const thumbDy = lm[4].y - lm[2].y;
    const thumbDx = Math.abs(lm[4].x - lm[2].x) * aspect;
    const thumbOut = dist(lm[4], lm[5], aspect) > palmSize * 0.46;

    if (thumbOut && Math.abs(thumbDy) > palmSize * 0.42 && Math.abs(thumbDy) > thumbDx * 0.78) {
      return thumbDy < 0 ? "thumbsup" : "rain";
    }
  }

  return null;
}

function isTwoHandHeart(
  handA: NormalizedPoint[],
  handB: NormalizedPoint[],
  aspect: number,
): boolean {
  if (
    classifySingleHand(handA, aspect) === "confetti" ||
    classifySingleHand(handB, aspect) === "confetti"
  ) {
    return false;
  }

  const palmA = dist(handA[0], handA[9], aspect) || 0.12;
  const palmB = dist(handB[0], handB[9], aspect) || 0.12;
  const avgPalm = (palmA + palmB) * 0.5;

  const indexDist = dist(handA[8], handB[8], aspect);
  const thumbDist = dist(handA[4], handB[4], aspect);
  const avgIndexY = (handA[8].y + handB[8].y) * 0.5;
  const avgThumbY = (handA[4].y + handB[4].y) * 0.5;

  return (
    indexDist < avgPalm * 0.75 &&
    thumbDist < avgPalm * 0.75 &&
    avgThumbY > avgIndexY + avgPalm * 0.1
  );
}

export function classifyHands(hands: NormalizedPoint[][], aspect = 1): GestureResult {
  if (!hands || hands.length === 0) {
    return { gesture: null, origin: null };
  }

  // Prioritas 1: Gestur dua tangan (Hati, Dua Jempol ke Atas -> Petasan, Dua Jempol ke Bawah -> Hujan)
  if (hands.length >= 2) {
    if (isTwoHandHeart(hands[0], hands[1], aspect)) {
      const cx = (hands[0][8].x + hands[1][8].x + hands[0][4].x + hands[1][4].x) / 4;
      const cy = (hands[0][8].y + hands[1][8].y + hands[0][4].y + hands[1][4].y) / 4;
      return { gesture: "hearts", origin: { x: cx, y: cy } };
    }

    const g0 = classifySingleHand(hands[0], aspect);
    const g1 = classifySingleHand(hands[1], aspect);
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
    const g = classifySingleHand(lm, aspect);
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
  private missStreak = 0;
  private lastTriggeredAt = new Map<EffectType, number>();

  constructor({ holdMs = 180, cooldownMs = 450 }: { holdMs?: number; cooldownMs?: number } = {}) {
    this.holdMs = holdMs;
    this.cooldownMs = cooldownMs;
  }

  update(gesture: EffectType | null, now = performance.now()): EffectType | null {
    if (!gesture) {
      this.missStreak += 1;
      // Toleransi 1 frame kosong agar getaran kamera HP tidak mereset hitungan gestur
      if (this.missStreak >= 2) {
        this.candidate = null;
        this.candidateStart = 0;
        this.candidateHits = 0;
      }
      return null;
    }

    this.missStreak = 0;

    if (gesture !== this.candidate) {
      this.candidate = gesture;
      this.candidateStart = now;
      this.candidateHits = 1;
      return null;
    }

    this.candidateHits += 1;
    if (this.candidateHits < 2 || now - this.candidateStart < this.holdMs) {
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
  rain: "Hujan",
  hearts: "Hati",
  lasers: "Laser Disko",
  thumbsup: "Jempol",
  balloons: "Balon",
  confetti: "Konfeti",
  fireworks: "Petasan",
};
