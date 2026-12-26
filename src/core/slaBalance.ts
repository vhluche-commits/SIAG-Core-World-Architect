import { SLA_CONSTANTS } from './slaSeed';
import type { AccessoryItem, BalanceIssue, FighterSlot, MoveEntry } from './slaTypes';

export interface MoveDeltaEntry {
  fighterId: string;
  fighterName: string;
  moveId: string;
  moveName: string;
  changes: { field: string; before: string | number; after: string | number }[];
}

export interface AccessoryDeltaEntry {
  accessoryId: string;
  accessoryName: string;
  changes: { field: string; before: string | number | boolean; after: string | number | boolean }[];
}

export interface BalanceDeltaReport {
  fighterStatusChanges: { slotNumber: number; codename: string; before: string; after: string }[];
  moveDeltas: MoveDeltaEntry[];
  accessoryDeltas: AccessoryDeltaEntry[];
  totalChanges: number;
}

export function validateMovesetAndAccessories(
  fighters: FighterSlot[],
  accessories: AccessoryItem[]
): BalanceIssue[] {
  const issues: BalanceIssue[] = [];

  for (const fighter of fighters) {
    if (fighter.status === 'classified_locked') continue;

    if (fighter.baseHp !== SLA_CONSTANTS.BASE_HP) {
      issues.push({
        id: `hp-${fighter.id}`,
        severity: 'error',
        scope: 'fighter',
        entityLabel: fighter.codename,
        code: 'ANOMALOUS_DAMAGE',
        message: `HP base non conforme (${fighter.baseHp}): deve restare fisso a 1000 HP (invariante Alpha 0.6).`,
      });
    }

    if (fighter.moves.length !== SLA_CONSTANTS.MOVES_PER_FIGHTER) {
      issues.push({
        id: `count-${fighter.id}`,
        severity: 'error',
        scope: 'fighter',
        entityLabel: fighter.codename,
        code: 'MOVE_COUNT_MISMATCH',
        message: `Conteggio mosse non valido (${fighter.moves.length}/15): ogni fighter SLA deve avere esattamente 15 mosse.`,
      });
    }

    for (const move of fighter.moves) {
      const label = `${fighter.codename} · #${move.slotIndex} ${move.name}`;

      // 1. Frame data validity
      if (move.startupFrames <= 0 || move.activeFrames <= 0 || move.recoveryFrames <= 0) {
        issues.push({
          id: `frame-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'INVALID_FRAME_DATA',
          message: `Frame data invalido (Startup/Active/Recovery devono essere >= 1 a 60 FPS).`,
        });
      }

      // 2. Infinite combo detection: self-linking base move (onHit >= startup) or extreme hitstun
      if (move.drillTag === 'base' && move.onHitAdvantage >= move.startupFrames) {
        issues.push({
          id: `inf-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'INFINITE_COMBO_RISK',
          message: `Rischio combo infinita: on-hit (+${move.onHitAdvantage}f) >= startup (${move.startupFrames}f) su mossa base ripetibile.`,
        });
      } else if (move.drillTag === 'base' && move.onHitAdvantage >= 12) {
        issues.push({
          id: `inf-warn-${move.id}`,
          severity: 'warning',
          scope: 'move',
          entityLabel: label,
          code: 'INFINITE_COMBO_RISK',
          message: `Vantaggio on-hit elevato (+${move.onHitAdvantage}f) su mossa base: verificare loop in TrainingComboDrill.`,
        });
      }

      // 3. SP / JP coherence
      if (move.spCost < 0 || move.spGain < 0 || move.jpCost < 0 || move.jpGain < 0) {
        issues.push({
          id: `neg-meter-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'INVALID_SP_COST',
          message: `Costi o guadagni SP/JP negativi non ammessi.`,
        });
      }

      if (move.drillTag === 'jankie_link' && move.jpCost !== SLA_CONSTANTS.JANKIE_LINK_JP) {
        issues.push({
          id: `jp-req-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'INVALID_JANKIE_JP',
          message: `Trigger Jankie Link incoerente: jpCost è ${move.jpCost}, deve essere esattamente 100.`,
        });
      }

      if (move.drillTag !== 'jankie_link' && move.jpCost > 0) {
        issues.push({
          id: `jp-nonlink-${move.id}`,
          severity: 'warning',
          scope: 'move',
          entityLabel: label,
          code: 'INVALID_JANKIE_JP',
          message: `Mossa "${move.drillTag}" consuma ${move.jpCost} JP: in SLA solo jankie_link consuma JP.`,
        });
      }

      if (move.drillTag === 'special_sp' && move.spCost <= 0) {
        issues.push({
          id: `sp-zero-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'INVALID_SP_COST',
          message: `Mossa special_sp senza costo SP (spCost = ${move.spCost}).`,
        });
      }

      if (move.drillTag === 'special_sp' && move.spGain >= move.spCost && move.spCost > 0) {
        issues.push({
          id: `sp-loop-${move.id}`,
          severity: 'warning',
          scope: 'move',
          entityLabel: label,
          code: 'INVALID_SP_COST',
          message: `Mossa special_sp guadagna (${move.spGain}) >= costo (${move.spCost}): genera SP infinito.`,
        });
      }

      // 4. Damage anomalies against 1000 HP budget
      if (move.baseDamage < 0 || move.chipDamage < 0 || move.guardDamage < 0) {
        issues.push({
          id: `neg-dmg-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'ANOMALOUS_DAMAGE',
          message: `Valori di danno negativi non validi.`,
        });
      }

      if (move.chipDamage > move.baseDamage && move.baseDamage > 0) {
        issues.push({
          id: `chip-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'CHIP_EXCEEDS_BASE',
          message: `Chip damage (${move.chipDamage}) supera il danno base (${move.baseDamage}).`,
        });
      }

      const maxAllowedByTag: Record<MoveEntry['drillTag'], number> = {
        base: 145,
        guard_break: 160,
        grab_proximity: 170,
        substitution_l1: 60,
        special_sp: 260,
        jankie_link: 420,
      };
      const limit = maxAllowedByTag[move.drillTag];
      if (move.baseDamage > limit) {
        issues.push({
          id: `dmg-cap-${move.id}`,
          severity: 'error',
          scope: 'move',
          entityLabel: label,
          code: 'ANOMALOUS_DAMAGE',
          message: `Danno anomalo (${move.baseDamage} / 1000 HP, ${(move.baseDamage / 10).toFixed(1)}%) per categoria "${move.drillTag}" (soglia max ${limit}).`,
        });
      }
    }
  }

  // 5. Accessories anti-imbalance check
  for (const acc of accessories) {
    if (!acc.enabled) continue;
    if (acc.modifierType === 'percent' && Math.abs(acc.value) > 30) {
      issues.push({
        id: `acc-pct-${acc.id}`,
        severity: 'error',
        scope: 'accessory',
        entityLabel: `#${acc.slotIndex} ${acc.name}`,
        code: 'EXTREME_ACCESSORY',
        message: `Modificatore percentuale estremo (${acc.value}% su ${acc.targetStat}): soglia sicurezza ±30% rispetto ai 1000 HP.`,
      });
    }
    if (acc.modifierType === 'flat' && acc.targetStat === 'attackDamage' && acc.value > 45) {
      issues.push({
        id: `acc-flat-${acc.id}`,
        severity: 'warning',
        scope: 'accessory',
        entityLabel: `#${acc.slotIndex} ${acc.name}`,
        code: 'EXTREME_ACCESSORY',
        message: `Bonus danno flat elevato (+${acc.value}): rischio scaling eccessivo sulle combo multi-hit.`,
      });
    }
  }

  return issues;
}

const COMPARED_MOVE_FIELDS: (keyof MoveEntry)[] = [
  'name',
  'drillTag',
  'spCost',
  'spGain',
  'jpCost',
  'jpGain',
  'baseDamage',
  'chipDamage',
  'guardDamage',
  'startupFrames',
  'activeFrames',
  'recoveryFrames',
  'onHitAdvantage',
  'onBlockAdvantage',
];

export function computeBalanceDelta(
  baselineFighters: FighterSlot[],
  currentFighters: FighterSlot[],
  baselineAccessories: AccessoryItem[],
  currentAccessories: AccessoryItem[]
): BalanceDeltaReport {
  const baseFighterMap = new Map(baselineFighters.map((f) => [f.slotNumber, f]));
  const fighterStatusChanges: BalanceDeltaReport['fighterStatusChanges'] = [];
  const moveDeltas: MoveDeltaEntry[] = [];

  for (const curr of currentFighters) {
    const base = baseFighterMap.get(curr.slotNumber);
    if (!base) continue;

    if (base.status !== curr.status || base.codename !== curr.codename) {
      fighterStatusChanges.push({
        slotNumber: curr.slotNumber,
        codename: curr.codename,
        before: `${base.codename} (${base.status})`,
        after: `${curr.codename} (${curr.status})`,
      });
    }

    const baseMoveMap = new Map(base.moves.map((m) => [m.slotIndex, m]));
    for (const cm of curr.moves) {
      const bm = baseMoveMap.get(cm.slotIndex);
      if (!bm) continue;
      const changes: MoveDeltaEntry['changes'] = [];
      for (const field of COMPARED_MOVE_FIELDS) {
        if (bm[field] !== cm[field]) {
          changes.push({
            field,
            before: bm[field] as string | number,
            after: cm[field] as string | number,
          });
        }
      }
      if (changes.length > 0) {
        moveDeltas.push({
          fighterId: curr.id,
          fighterName: curr.codename,
          moveId: cm.id,
          moveName: cm.name,
          changes,
        });
      }
    }
  }

  const baseAccMap = new Map(baselineAccessories.map((a) => [a.id, a]));
  const accessoryDeltas: AccessoryDeltaEntry[] = [];

  for (const ca of currentAccessories) {
    const ba = baseAccMap.get(ca.id);
    if (!ba) continue;
    const changes: AccessoryDeltaEntry['changes'] = [];
    for (const field of ['name', 'modifierType', 'targetStat', 'value', 'enabled'] as const) {
      if (ba[field] !== ca[field]) {
        changes.push({ field, before: ba[field], after: ca[field] });
      }
    }
    if (changes.length > 0) {
      accessoryDeltas.push({
        accessoryId: ca.id,
        accessoryName: ca.name,
        changes,
      });
    }
  }

  const totalChanges =
    fighterStatusChanges.length +
    moveDeltas.reduce((acc, m) => acc + m.changes.length, 0) +
    accessoryDeltas.reduce((acc, a) => acc + a.changes.length, 0);

  return {
    fighterStatusChanges,
    moveDeltas,
    accessoryDeltas,
    totalChanges,
  };
}

export function generateBalanceDeltaMarkdown(
  baselineFighters: FighterSlot[],
  currentFighters: FighterSlot[],
  baselineAccessories: AccessoryItem[],
  currentAccessories: AccessoryItem[]
): string {
  const delta = computeBalanceDelta(
    baselineFighters,
    currentFighters,
    baselineAccessories,
    currentAccessories
  );
  const issues = validateMovesetAndAccessories(currentFighters, currentAccessories);
  const activeCount = currentFighters.filter((f) => f.status === 'active').length;
  const draftCount = currentFighters.filter((f) => f.status === 'classified_draft').length;
  const lockedCount = currentFighters.filter((f) => f.status === 'classified_locked').length;

  const lines: string[] = [
    '# BALANCE_DELTA — The Slaughter~out!? (Godot 4.8)',
    '',
    '> Report incrementale data-only generato da **SIAG Core & World Architect** (`C:\\SLA`).',
    '> **Regola Core:** Nessuna riscrittura dei moduli Alpha 0.6 (1000 HP / SP / JP, Torneo 4/8/12/16, Scontro Diretto 2P).',
    '',
    '## 1. Riepilogo Slot Top Secret Bunker File',
    `- **Fighter Attivi:** ${activeCount} (${activeCount * 15} mosse)`,
    `- **Slot CLASSIFIED in Bozza:** ${draftCount}`,
    `- **Slot CLASSIFIED Bloccati:** ${lockedCount}`,
    `- **Accessori Configurati:** ${currentAccessories.length} (${currentAccessories.filter((a) => a.enabled).length} abilitati)`,
    `- **Delta Rilevati rispetto a Baseline Alpha 0.6:** ${delta.totalChanges}`,
    `- **Segnalazioni Validatore Anti-Squilibrio:** ${issues.length} (${issues.filter((i) => i.severity === 'error').length} errori, ${issues.filter((i) => i.severity === 'warning').length} avvisi)`,
    '',
  ];

  if (delta.fighterStatusChanges.length > 0) {
    lines.push('## 2. Modifiche Stato Slot Fighter');
    lines.push('| Slot | Prima | Dopo |');
    lines.push('| :--- | :--- | :--- |');
    for (const sc of delta.fighterStatusChanges) {
      lines.push(`| #${String(sc.slotNumber).padStart(2, '0')} | ${sc.before} | ${sc.after} |`);
    }
    lines.push('');
  }

  lines.push('## 3. Delta Frame Data & Moveset (`moveset_balance.json`)');
  if (delta.moveDeltas.length === 0) {
    lines.push('_Nessuna modifica rispetto alla baseline Alpha 0.6._');
  } else {
    lines.push('| Fighter | Mossa | Campo | Baseline | Nuovo Valore |');
    lines.push('| :--- | :--- | :--- | ---: | ---: |');
    for (const md of delta.moveDeltas) {
      for (const ch of md.changes) {
        lines.push(`| ${md.fighterName} | ${md.moveName} | \`${ch.field}\` | ${ch.before} | **${ch.after}** |`);
      }
    }
  }
  lines.push('');

  lines.push('## 4. Delta Accessori (`accessories_balance.json`)');
  if (delta.accessoryDeltas.length === 0) {
    lines.push('_Nessuna modifica agli accessori rispetto alla baseline Alpha 0.6._');
  } else {
    lines.push('| Accessorio | Campo | Baseline | Nuovo Valore |');
    lines.push('| :--- | :--- | ---: | ---: |');
    for (const ad of delta.accessoryDeltas) {
      for (const ch of ad.changes) {
        lines.push(`| ${ad.accessoryName} | \`${ch.field}\` | ${String(ch.before)} | **${String(ch.after)}** |`);
      }
    }
  }
  lines.push('');

  lines.push('## 5. Esito Validatore Anti-Squilibrio');
  if (issues.length === 0) {
    lines.push('- Tutte le verifiche (combo infinite, coerenza SP/JP, Jankie Link JP=100, budget 1000 HP) risultano **CONFORMI**.');
  } else {
    for (const issue of issues) {
      lines.push(`- **[${issue.severity.toUpperCase()} · ${issue.code}]** ${issue.entityLabel}: ${issue.message}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}
