import type {
  DistanceBand,
  UtilityActionKey,
  UtilityActionScore,
  UtilityAiProfile,
  UtilitySimInput,
} from './slaTypes';

export const UTILITY_ACTION_LABELS: Record<UtilityActionKey, string> = {
  attack_base: 'Attacco Base',
  guard_break: 'Guard Break',
  special_sp: 'Speciale SP',
  jankie_link: 'Jankie Link (JP=100)',
  substitution_l1: 'Sostituzione L1',
  grab_proximity: 'Presa Ravvicinata',
  block: 'Parata Reattiva',
  dash_approach: 'Dash Avvicinamento',
  backdash: 'Backdash / Spacing',
};

export function resolveDistanceBand(distanceMeters: number): DistanceBand {
  if (distanceMeters <= 2.2) return 'close';
  if (distanceMeters <= 5.0) return 'mid';
  return 'far';
}

export function evaluateUtilityActions(
  profile: UtilityAiProfile,
  sim: UtilitySimInput
): UtilityActionScore[] {
  const band = resolveDistanceBand(sim.distanceMeters);
  const w = profile.distanceWeights[band];

  const reactionFactor = Math.max(0.55, Math.min(1.15, 1.22 - profile.humanReactionDelayMs / 650));
  const lowHpFactor = sim.selfHp < 300 ? 0.14 : 0;

  const candidates: {
    action: UtilityActionKey;
    raw: number;
    eligible: boolean;
    reason: string;
  }[] = [];

  // 1. Attack Base
  let baseAttack = w.attack_base;
  if (sim.opponentState === 'knockdown') baseAttack *= 0.25;
  if (sim.opponentState === 'blocking') baseAttack *= 0.65;
  candidates.push({
    action: 'attack_base',
    raw: baseAttack,
    eligible: true,
    reason: `Peso distanza (${band}) ${w.attack_base.toFixed(2)}`,
  });

  // 2. Guard Break
  let gb = w.guard_break * (0.65 + profile.guardBreakPropensity * 0.65);
  let gbReason = `Propensione GB ${(profile.guardBreakPropensity * 100).toFixed(0)}%`;
  if (sim.opponentState === 'blocking') {
    gb += 0.38 * profile.guardBreakPropensity;
    gbReason = 'Avversario in parata: bonus Guard Break attivo';
  }
  const gbEligible = sim.selfSp >= 10;
  if (!gbEligible) {
    gb = 0;
    gbReason = 'SP insufficienti (< 10 SP)';
  }
  candidates.push({ action: 'guard_break', raw: gb, eligible: gbEligible, reason: gbReason });

  // 3. Special SP
  const spEligible = sim.selfSp >= profile.spSpendThreshold && sim.selfSp >= 25;
  let spScore = 0;
  let spReason = `Sotto soglia spesa SP (${sim.selfSp}/${profile.spSpendThreshold})`;
  if (spEligible) {
    const spSurplus = (sim.selfSp - profile.spSpendThreshold) / 100;
    spScore = w.special_sp + spSurplus * 0.25 + (sim.opponentHp < 220 ? 0.16 : 0);
    spReason = `SP disponibili (${sim.selfSp} >= ${profile.spSpendThreshold})`;
  }
  candidates.push({ action: 'special_sp', raw: spScore, eligible: spEligible, reason: spReason });

  // 4. Jankie Link (strict trigger JP == 100)
  const jlEligible = sim.selfJp >= profile.jankieLinkTriggerJp && sim.distanceMeters <= 4.8;
  let jlScore = 0;
  let jlReason =
    sim.selfJp < 100
      ? `Richiede JP = 100 (attuale: ${sim.selfJp})`
      : 'Bersaglio fuori portata utile (> 4.8m)';
  if (jlEligible) {
    jlScore =
      w.jankie_link * profile.jankieLinkUrgencyWeight +
      (sim.opponentHp <= 350 ? 0.22 : 0) +
      lowHpFactor;
    jlReason = `Trigger JP=100 attivo · urgenza ${profile.jankieLinkUrgencyWeight.toFixed(2)}x`;
  }
  candidates.push({ action: 'jankie_link', raw: jlScore, eligible: jlEligible, reason: jlReason });

  // 5. Substitution L1
  const subEligible = sim.opponentState === 'attacking' && sim.selfSp >= 20 && sim.distanceMeters <= 3.0;
  let subScore = 0;
  let subReason =
    sim.opponentState !== 'attacking'
      ? 'Attivabile solo sotto attacco avversario'
      : sim.selfSp < 20
        ? 'Richiede 20 SP per L1'
        : 'Fuori raggio di scambio (> 3.0m)';
  if (subEligible) {
    const windowFactor = Math.min(1.2, profile.substitutionL1WindowMs / 240);
    subScore = (profile.substitutionL1Chance / 100) * 1.12 * windowFactor * reactionFactor + lowHpFactor;
    subReason = `Finestra ${profile.substitutionL1WindowMs}ms · prob. ${profile.substitutionL1Chance}%`;
  }
  candidates.push({
    action: 'substitution_l1',
    raw: subScore,
    eligible: subEligible,
    reason: subReason,
  });

  // 6. Grab Proximity
  const grabEligible = sim.distanceMeters <= 1.8 && sim.opponentState !== 'knockdown';
  let grabScore = 0;
  let grabReason = sim.distanceMeters > 1.8 ? 'Richiede distanza <= 1.8m' : 'Avversario a terra';
  if (grabEligible) {
    grabScore = w.grab_proximity + (sim.opponentState === 'blocking' ? 0.32 : 0);
    grabReason =
      sim.opponentState === 'blocking'
        ? 'Punisce parata ravvicinata con presa'
        : `Distanza presa ottimale (${sim.distanceMeters.toFixed(1)}m)`;
  }
  candidates.push({
    action: 'grab_proximity',
    raw: grabScore,
    eligible: grabEligible,
    reason: grabReason,
  });

  // 7. Block
  let blockScore = w.block;
  let blockReason = `Soglia parata ${(profile.blockReactionThreshold * 100).toFixed(0)}%`;
  if (sim.opponentState === 'attacking') {
    const reactionBonus = Math.max(0, 1 - profile.blockReactionThreshold) * 0.72 * reactionFactor;
    blockScore += reactionBonus + lowHpFactor;
    blockReason = `Reazione su attacco (delay ${profile.humanReactionDelayMs}ms)`;
  } else if (sim.opponentState === 'knockdown') {
    blockScore *= 0.2;
  }
  candidates.push({ action: 'block', raw: blockScore, eligible: true, reason: blockReason });

  // 8. Dash Approach
  let dashScore = w.dash_approach;
  if (sim.distanceMeters <= 1.6) dashScore *= 0.2;
  if (sim.opponentState === 'knockdown' && sim.distanceMeters > 2.2) dashScore += 0.25;
  candidates.push({
    action: 'dash_approach',
    raw: dashScore,
    eligible: true,
    reason: `Chiusura gap (${sim.distanceMeters.toFixed(1)}m)`,
  });

  // 9. Backdash
  let backScore = w.backdash + (sim.selfHp < 280 && sim.distanceMeters < 2.4 ? 0.24 : 0);
  if (sim.distanceMeters > 6.0) backScore *= 0.35;
  candidates.push({
    action: 'backdash',
    raw: backScore,
    eligible: true,
    reason: 'Riposizionamento difensivo / reset neutral',
  });

  // Apply anti-spam decay to repeated action
  const scored: UtilityActionScore[] = candidates.map((c) => {
    const isRepeated = sim.lastAction === c.action && sim.repeatCount > 0;
    const decayMultiplier = isRepeated
      ? Math.max(0.15, Math.pow(1 - profile.antiSpamDecay, sim.repeatCount))
      : 1.0;
    const finalScore = c.eligible ? Number((c.raw * decayMultiplier).toFixed(3)) : 0;
    return {
      action: c.action,
      label: UTILITY_ACTION_LABELS[c.action],
      distanceBand: band,
      rawScore: Number(c.raw.toFixed(3)),
      decayMultiplier: Number(decayMultiplier.toFixed(2)),
      finalScore,
      eligible: c.eligible,
      reason: isRepeated
        ? `${c.reason} · anti-spam x${decayMultiplier.toFixed(2)}`
        : c.reason,
    };
  });

  return scored.sort((a, b) => b.finalScore - a.finalScore);
}

export interface DistanceCurveSample {
  distance: number;
  attack_base: number;
  guard_break: number;
  special_sp: number;
  dash_approach: number;
  block: number;
}

export function sampleDistanceCurves(profile: UtilityAiProfile): DistanceCurveSample[] {
  const distances = [0.8, 1.5, 2.2, 3.0, 4.0, 5.0, 6.5, 8.0];
  return distances.map((d) => {
    const scores = evaluateUtilityActions(profile, {
      distanceMeters: d,
      selfHp: 750,
      opponentHp: 750,
      selfSp: 60,
      selfJp: 45,
      opponentState: 'neutral',
      lastAction: null,
      repeatCount: 0,
    });
    const byKey = new Map(scores.map((s) => [s.action, s.finalScore]));
    return {
      distance: d,
      attack_base: byKey.get('attack_base') ?? 0,
      guard_break: byKey.get('guard_break') ?? 0,
      special_sp: byKey.get('special_sp') ?? 0,
      dash_approach: byKey.get('dash_approach') ?? 0,
      block: byKey.get('block') ?? 0,
    };
  });
}
