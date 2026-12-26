import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSlaProject } from './slaSeed';
import {
  computeBalanceDelta,
  generateBalanceDeltaMarkdown,
  validateMovesetAndAccessories,
} from './slaBalance';
import { evaluateUtilityActions } from './slaUtilityAi';
import { validateArenaLayout } from './slaArena';
import { buildSlaZipArchive } from './slaExporters';

test('Alpha 0.6 baseline has 16 bunker slots (7 active x 15 moves = 105 + 9 CLASSIFIED), 21 accessories, and zero balance issues', () => {
  const project = createInitialSlaProject();
  assert.equal(project.fighters.length, 16);

  const active = project.fighters.filter((f) => f.status === 'active');
  const classified = project.fighters.filter((f) => f.status === 'classified_locked');
  assert.equal(active.length, 7);
  assert.equal(classified.length, 9);

  const totalActiveMoves = active.reduce((sum, f) => sum + f.moves.length, 0);
  assert.equal(totalActiveMoves, 105);
  assert.ok(active.every((f) => f.baseHp === 1000 && f.moves.length === 15));
  assert.equal(project.accessories.length, 21);

  const issues = validateMovesetAndAccessories(project.fighters, project.accessories);
  assert.equal(issues.length, 0);
});

test('Anti-imbalance validator detects infinite combos, invalid Jankie Link JP!=100, anomalous damage, and generates BALANCE_DELTA.md', () => {
  const baseline = createInitialSlaProject();
  const modified = createInitialSlaProject();

  // Break 1: Infinite combo on base Jab (onHit >= startup)
  modified.fighters[0].moves[0].onHitAdvantage = 8;
  modified.fighters[0].moves[0].startupFrames = 5;

  // Break 2: Invalid Jankie Link JP cost (must be 100)
  modified.fighters[0].moves[14].jpCost = 50;

  // Break 3: Anomalous damage vs 1000 HP
  modified.fighters[0].moves[1].baseDamage = 320;

  // Break 4: Extreme accessory percent modifier
  modified.accessories[0].value = 55;

  const issues = validateMovesetAndAccessories(modified.fighters, modified.accessories);
  assert.ok(issues.some((i) => i.code === 'INFINITE_COMBO_RISK'));
  assert.ok(issues.some((i) => i.code === 'INVALID_JANKIE_JP'));
  assert.ok(issues.some((i) => i.code === 'ANOMALOUS_DAMAGE'));
  assert.ok(issues.some((i) => i.code === 'EXTREME_ACCESSORY'));

  const delta = computeBalanceDelta(
    baseline.fighters,
    modified.fighters,
    baseline.accessories,
    modified.accessories
  );
  assert.ok(delta.totalChanges >= 4);

  const md = generateBalanceDeltaMarkdown(
    baseline.fighters,
    modified.fighters,
    baseline.accessories,
    modified.accessories
  );
  assert.ok(md.includes('BALANCE_DELTA'));
  assert.ok(md.includes('onHitAdvantage'));
  assert.ok(md.includes('INVALID_JANKIE_JP'));
});

test('Utility AI evaluates JP=100 Jankie Link highest in range, applies anti-spam decay, and scores L1 substitution on attack', () => {
  const project = createInitialSlaProject();
  const boss = project.utilityProfiles.find((p) => p.id === 'ai_boss_torneo')!;

  const jpReady = evaluateUtilityActions(boss, {
    distanceMeters: 1.8,
    selfHp: 450,
    opponentHp: 300,
    selfSp: 60,
    selfJp: 100,
    opponentState: 'neutral',
    lastAction: null,
    repeatCount: 0,
  });
  assert.equal(jpReady[0].action, 'jankie_link');

  const noJp = evaluateUtilityActions(boss, {
    distanceMeters: 1.8,
    selfHp: 450,
    opponentHp: 300,
    selfSp: 60,
    selfJp: 65,
    opponentState: 'neutral',
    lastAction: null,
    repeatCount: 0,
  });
  const jlEntry = noJp.find((a) => a.action === 'jankie_link')!;
  assert.equal(jlEntry.eligible, false);
  assert.equal(jlEntry.finalScore, 0);

  // Anti-spam decay reduces repeated action score
  const freshAttack = noJp.find((a) => a.action === 'attack_base')!.finalScore;
  const spammed = evaluateUtilityActions(boss, {
    distanceMeters: 1.8,
    selfHp: 450,
    opponentHp: 300,
    selfSp: 60,
    selfJp: 65,
    opponentState: 'neutral',
    lastAction: 'attack_base',
    repeatCount: 2,
  });
  const decayedAttack = spammed.find((a) => a.action === 'attack_base')!.finalScore;
  assert.ok(decayedAttack < freshAttack);

  // L1 Substitution eligible when opponent is attacking with SP >= 20
  const underAttack = evaluateUtilityActions(boss, {
    distanceMeters: 1.6,
    selfHp: 260,
    opponentHp: 700,
    selfSp: 40,
    selfJp: 20,
    opponentState: 'attacking',
    lastAction: null,
    repeatCount: 0,
  });
  const subEntry = underAttack.find((a) => a.action === 'substitution_l1')!;
  assert.equal(subEntry.eligible, true);
  assert.ok(subEntry.finalScore > 0.7);
});

test('Arena validator checks Godot metric bounds, 2.4m RigidBody3D spawn clear zone, and NaN coordinates', () => {
  const project = createInitialSlaProject();
  const slugArena = structuredClone(project.arenas[0]);

  assert.equal(validateArenaLayout(slugArena).length, 0);

  // Place a RigidBody3D prop right inside Spawn P1's 2.4m clear zone
  slugArena.props[0].position = { x: -3.2, y: 0, z: 0.2 };
  // Move Spawn P2 outside bounds
  slugArena.spawns[1].position = { x: 15.0, y: 0, z: 0 };
  // Inject NaN coordinate in trigger
  slugArena.triggers[0].position.x = Number.NaN;

  const issues = validateArenaLayout(slugArena);
  assert.ok(issues.some((i) => i.code === 'PROP_IN_SPAWN_CLEAR_ZONE'));
  assert.ok(issues.some((i) => i.code === 'SPAWN_OUT_OF_BOUNDS'));
  assert.ok(issues.some((i) => i.code === 'NAN_COORDINATE'));
});

test('Unified SLA ZIP archive includes all selected data files and exact sla_bundle_manifest.json schema', async () => {
  const baseline = createInitialSlaProject();
  const project = createInitialSlaProject();

  const { zip, filenames, manifestJson } = buildSlaZipArchive(project, baseline, [
    'moveset_balance',
    'accessories_balance',
    'balance_delta',
    'utility_ai_profiles',
    'arena_layout',
  ]);

  assert.ok(filenames.includes('moveset_balance.json'));
  assert.ok(filenames.includes('accessories_balance.json'));
  assert.ok(filenames.includes('BALANCE_DELTA.md'));
  assert.ok(filenames.includes('utility_ai_profiles.json'));
  assert.ok(filenames.includes('arena_layout_parcheggio_slug.json'));
  assert.ok(filenames.includes('sla_bundle_manifest.json'));

  const manifest = JSON.parse(manifestJson);
  assert.equal(manifest.source_app, 'SIAG-Core-World-Architect');
  assert.equal(manifest.project, 'The Slaughter~out!?');
  assert.equal(manifest.target_engine, 'Godot 4.8');
  assert.equal(manifest.scope, 'data-only-no-core-rewrite');
  assert.deepEqual(manifest.files, filenames);

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  assert.ok(bytes.byteLength > 1000);
});
