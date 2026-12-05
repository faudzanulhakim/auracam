/**
 * Klasifikasi gestur tangan berbasis MediaPipe HandLandmarker (21 landmark per tangan).
 * Mengembalikan nama efek: 'rain' | 'hearts' | 'lasers' | 'thumbsup' | 'balloons' | 'confetti' | null
 */

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function isFingerExtended(lm, tipIdx, pipIdx, mcpIdx) {
  const wrist = lm[0];
  const dTip = dist(wrist, lm[tipIdx]);
  const dPip = dist(wrist, lm[pipIdx]);
  const dMcp = dist(wrist, lm[mcpIdx]);
  return dTip > dPip * 1.12 && dTip > dMcp * 1.25;
}

function isThumbExtended(lm) {
  const pinkyMcp = lm[17];
  const thumbTip = lm[4];
  const thumbIp = lm[3];
  return dist(thumbTip, pinkyMcp) > dist(thumbIp, pinkyMcp) * 1.08;
}

function classifySingleHand(lm) {
  const index = isFingerExtended(lm, 8, 6, 5);
  const middle = isFingerExtended(lm, 12, 10, 9);
  const ring = isFingerExtended(lm, 16, 14, 13);
  const pinky = isFingerExtended(lm, 20, 18, 17);
  const thumb = isThumbExtended(lm);

  // 1. Pose Rock / ILY (Telunjuk & kelingking terangkat, tengah & manis menekuk) -> Laser Pesta
  if (index && pinky && !middle && !ring) {
    return "lasers";
  }

  // 2. Jempol ke atas / ke bawah (keempat jari lain menekuk, toleran terhadap sudut miring)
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

function isTwoHandHeart(handA, handB) {
  const palmA = dist(handA[0], handA[9]) || 0.12;
  const palmB = dist(handB[0], handB[9]) || 0.12;
  const avgPalm = (palmA + palmB) * 0.5;

  const indexDist = dist(handA[8], handB[8]);
  const thumbDist = dist(handA[4], handB[4]);
  const avgIndexY = (handA[8].y + handB[8].y) * 0.5;
  const avgThumbY = (handA[4].y + handB[4].y) * 0.5;

  return indexDist < avgPalm * 1.45 && thumbDist < avgPalm * 1.55 && avgThumbY > avgIndexY;
}

export function classifyHands(hands) {
  if (!hands || hands.length === 0) {
    return { gesture: null, origin: null };
  }

  if (hands.length >= 2 && isTwoHandHeart(hands[0], hands[1])) {
    const cx = (hands[0][8].x + hands[1][8].x + hands[0][4].x + hands[1][4].x) / 4;
    const cy = (hands[0][8].y + hands[1][8].y + hands[0][4].y + hands[1][4].y) / 4;
    return { gesture: "hearts", origin: { x: cx, y: cy } };
  }

  for (const lm of hands) {
    const g = classifySingleHand(lm);
    if (g) {
      return { gesture: g, origin: { x: lm[9].x, y: lm[9].y } };
    }
  }

  return { gesture: null, origin: null };
}

/**
 * Penstabil gestur: membutuhkan tahan ~350ms sebelum memicu efek,
 * dengan cooldown agar efek tidak terpicu berulang-ulang tanpa jeda.
 */
export class GestureStabilizer {
  constructor({ holdMs = 180, cooldownMs = 450 } = {}) {
    this.holdMs = holdMs;
    this.cooldownMs = cooldownMs;
    this.candidate = null;
    this.candidateStart = 0;
    this.lastTriggeredAt = new Map();
  }

  update(gesture, now = performance.now()) {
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

export const GESTURE_LABELS = {
  rain: "Awan Hujan",
  hearts: "Hati 3D",
  lasers: "Laser Pesta",
  thumbsup: "Jempol OK",
  balloons: "Balon",
  confetti: "Konfeti",
};
