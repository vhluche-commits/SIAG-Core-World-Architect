import JSZip from 'jszip';
import { validateArenaLayout } from './slaArena';
import { generateBalanceDeltaMarkdown, validateMovesetAndAccessories } from './slaBalance';
import { SLA_CONSTANTS } from './slaSeed';
import type {
  AccessoryItem,
  ArenaLayout,
  FighterSlot,
  SlaProjectState,
  UtilityAiProfile,
} from './slaTypes';

export type SlaExportFileKey =
  | 'moveset_balance'
  | 'accessories_balance'
  | 'balance_delta'
  | 'utility_ai_profiles'
  | 'arena_layout';

export function generateMovesetBalanceJson(fighters: FighterSlot[]): string {
  const payload = {
    schema: 'sla.moveset_balance.v1',
    project: 'The Slaughter~out!?',
    target_engine: 'Godot 4.8',
    scope: 'data-only-no-core-rewrite',
    invariants: {
      base_hp: SLA_CONSTANTS.BASE_HP,
      max_sp: SLA_CONSTANTS.MAX_SP,
      max_jp: SLA_CONSTANTS.MAX_JP,
      jankie_link_trigger_jp: SLA_CONSTANTS.JANKIE_LINK_JP,
      fps: SLA_CONSTANTS.FPS,
      moves_per_fighter: SLA_CONSTANTS.MOVES_PER_FIGHTER,
      total_bunker_slots: SLA_CONSTANTS.TOTAL_BUNKER_SLOTS,
    },
    fighters: fighters.map((f) => ({
      slot_number: f.slotNumber,
      id: f.id,
      codename: f.codename,
      archetype: f.archetype,
      status: f.status,
      base_hp: f.baseHp,
      walk_speed_mps: f.walkSpeedMps,
      dash_speed_mps: f.dashSpeedMps,
      moves:
        f.status === 'classified_locked'
          ? []
          : f.moves.map((m) => ({
              id: m.id,
              slot_index: m.slotIndex,
              name: m.name,
              input_notation: m.inputNotation,
              training_combo_drill_tag: m.drillTag,
              sp_cost: m.spCost,
              sp_gain: m.spGain,
              jp_cost: m.jpCost,
              jp_gain: m.jpGain,
              base_damage: m.baseDamage,
              chip_damage: m.chipDamage,
              guard_damage: m.guardDamage,
              frames_60fps: {
                startup: m.startupFrames,
                active: m.activeFrames,
                recovery: m.recoveryFrames,
                total: m.startupFrames + m.activeFrames + m.recoveryFrames,
                on_hit_advantage: m.onHitAdvantage,
                on_block_advantage: m.onBlockAdvantage,
              },
            })),
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function generateAccessoriesBalanceJson(accessories: AccessoryItem[]): string {
  const payload = {
    schema: 'sla.accessories_balance.v1',
    project: 'The Slaughter~out!?',
    target_engine: 'Godot 4.8',
    scope: 'data-only-no-core-rewrite',
    total_accessories: accessories.length,
    accessories: accessories.map((a) => ({
      id: a.id,
      slot_index: a.slotIndex,
      name: a.name,
      category: a.category,
      modifier_type: a.modifierType,
      target_stat: a.targetStat,
      value: a.value,
      enabled: a.enabled,
      notes: a.notes,
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function generateUtilityAiProfilesJson(profiles: UtilityAiProfile[]): string {
  const payload = {
    schema: 'sla.utility_ai_profiles.v1',
    project: 'The Slaughter~out!?',
    target_engine: 'Godot 4.8',
    scope: 'data-only-no-core-rewrite',
    profiles: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      difficulty_tier: p.difficultyTier,
      description: p.description,
      distance_bands_m: {
        close_max: 2.2,
        mid_max: 5.0,
      },
      distance_weights: p.distanceWeights,
      tuning: {
        block_reaction_threshold: p.blockReactionThreshold,
        guard_break_propensity: p.guardBreakPropensity,
        sp_spend_threshold: p.spSpendThreshold,
        jankie_link_trigger_jp: p.jankieLinkTriggerJp,
        jankie_link_urgency_weight: p.jankieLinkUrgencyWeight,
        substitution_l1_window_ms: p.substitutionL1WindowMs,
        substitution_l1_chance_pct: p.substitutionL1Chance,
        human_reaction_delay_ms: p.humanReactionDelayMs,
        anti_spam_decay: p.antiSpamDecay,
      },
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function generateArenaLayoutJson(arena: ArenaLayout): string {
  const validation = validateArenaLayout(arena);
  const payload = {
    schema: 'sla.arena_layout.v1',
    project: 'The Slaughter~out!?',
    target_engine: 'Godot 4.8',
    coordinate_system: {
      units: 'meters',
      x_axis: 'left_right',
      y_axis: 'up',
      forward_axis: '-Z',
    },
    arena_id: arena.arenaId,
    name: arena.name,
    theme: arena.theme,
    bounds: {
      width_m: arena.widthMeters,
      depth_m: arena.depthMeters,
      ring_margin_m: arena.ringMarginMeters,
      min_y: arena.minY,
      kill_plane_y: arena.killPlaneY,
      spawn_clear_radius_m: arena.spawnClearRadiusMeters,
    },
    validation_summary: {
      valid: validation.filter((v) => v.severity === 'error').length === 0,
      error_count: validation.filter((v) => v.severity === 'error').length,
      warning_count: validation.filter((v) => v.severity === 'warning').length,
    },
    spawns: arena.spawns.map((s) => ({
      id: s.id,
      role: s.role,
      label: s.label,
      position: s.position,
      facing_yaw_deg: s.facingYawDeg,
      clear_radius_m: arena.spawnClearRadiusMeters,
    })),
    props: arena.props.map((p) => ({
      id: p.id,
      name: p.name,
      asset_3dforge: p.asset3DForge,
      body_type: p.bodyType,
      position: p.position,
      radius_m: p.radiusMeters,
      height_m: p.heightMeters,
      destructible: p.destructible,
      hp: p.hp,
    })),
    triggers: arena.triggers.map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      position: t.position,
      radius_m: t.radiusMeters,
      intensity: t.intensity,
    })),
    camera_anchors: arena.cameraAnchors.map((c) => ({
      id: c.id,
      kind: c.kind,
      label: c.label,
      position: c.position,
      look_at: c.lookAt,
      fov_deg: c.fovDeg,
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function getArenaFilename(arenaId: string): string {
  const clean = (arenaId || 'parcheggio_slug').replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
  return `arena_layout_${clean}.json`;
}

export function generateSlaBundleManifest(
  files: string[],
  balanceIssueCount: number,
  arenaErrorCount: number
): string {
  const manifest = {
    source_app: 'SIAG-Core-World-Architect',
    project: 'The Slaughter~out!?',
    target_engine: 'Godot 4.8',
    scope: 'data-only-no-core-rewrite',
    target_path_hint: 'C:\\SLA\\data\\',
    exported_at: new Date().toISOString(),
    validation: {
      balance_issues: balanceIssueCount,
      arena_errors: arenaErrorCount,
    },
    files,
  };
  return JSON.stringify(manifest, null, 2);
}

export function buildSlaZipArchive(
  project: SlaProjectState,
  baseline: SlaProjectState,
  selectedKeys: SlaExportFileKey[]
): { zip: JSZip; filenames: string[]; manifestJson: string } {
  const zip = new JSZip();
  const activeArena =
    project.arenas.find((a) => a.arenaId === project.activeArenaId) ?? project.arenas[0];

  const filenames: string[] = [];

  if (selectedKeys.includes('moveset_balance')) {
    const name = 'moveset_balance.json';
    zip.file(name, generateMovesetBalanceJson(project.fighters));
    filenames.push(name);
  }
  if (selectedKeys.includes('accessories_balance')) {
    const name = 'accessories_balance.json';
    zip.file(name, generateAccessoriesBalanceJson(project.accessories));
    filenames.push(name);
  }
  if (selectedKeys.includes('balance_delta')) {
    const name = 'BALANCE_DELTA.md';
    zip.file(
      name,
      generateBalanceDeltaMarkdown(
        baseline.fighters,
        project.fighters,
        baseline.accessories,
        project.accessories
      )
    );
    filenames.push(name);
  }
  if (selectedKeys.includes('utility_ai_profiles')) {
    const name = 'utility_ai_profiles.json';
    zip.file(name, generateUtilityAiProfilesJson(project.utilityProfiles));
    filenames.push(name);
  }
  if (selectedKeys.includes('arena_layout') && activeArena) {
    const name = getArenaFilename(activeArena.arenaId);
    zip.file(name, generateArenaLayoutJson(activeArena));
    filenames.push(name);
  }

  const balanceIssues = validateMovesetAndAccessories(project.fighters, project.accessories);
  const arenaErrors = activeArena
    ? validateArenaLayout(activeArena).filter((i) => i.severity === 'error').length
    : 0;

  const manifestJson = generateSlaBundleManifest(
    [...filenames, 'sla_bundle_manifest.json'],
    balanceIssues.length,
    arenaErrors
  );
  zip.file('sla_bundle_manifest.json', manifestJson);

  return {
    zip,
    filenames: [...filenames, 'sla_bundle_manifest.json'],
    manifestJson,
  };
}

export async function downloadSlaZipBundle(
  project: SlaProjectState,
  baseline: SlaProjectState,
  selectedKeys: SlaExportFileKey[]
): Promise<string[]> {
  const { zip, filenames } = buildSlaZipArchive(project, baseline, selectedKeys);
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'sla_core_data_bundle.zip';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return filenames;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
