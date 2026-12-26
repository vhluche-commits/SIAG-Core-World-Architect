export type SlaModule = 'balancer' | 'utility_ai' | 'arena_3d';

export type TrainingComboDrillTag =
  | 'base'
  | 'guard_break'
  | 'special_sp'
  | 'jankie_link'
  | 'substitution_l1'
  | 'grab_proximity';

export interface MoveEntry {
  id: string;
  slotIndex: number; // 1..15
  name: string;
  inputNotation: string;
  drillTag: TrainingComboDrillTag;
  spCost: number;
  spGain: number;
  jpCost: number;
  jpGain: number;
  baseDamage: number;
  chipDamage: number;
  guardDamage: number;
  startupFrames: number;
  activeFrames: number;
  recoveryFrames: number;
  onHitAdvantage: number;
  onBlockAdvantage: number;
}

export type FighterSlotStatus = 'active' | 'classified_locked' | 'classified_draft';

export interface FighterSlot {
  slotNumber: number; // 1..16 (Top Secret Bunker File)
  id: string;
  codename: string;
  archetype: string;
  status: FighterSlotStatus;
  baseHp: 1000; // Fixed Alpha 0.6 core invariant
  maxSp: 100;
  maxJp: 100;
  walkSpeedMps: number;
  dashSpeedMps: number;
  moves: MoveEntry[]; // Exactly 15 moves for active/draft fighters
}

export type AccessoryModifierType = 'percent' | 'flat';

export type AccessoryTargetStat =
  | 'attackDamage'
  | 'guardDamage'
  | 'spGain'
  | 'jpGain'
  | 'chipDamage'
  | 'moveSpeed'
  | 'defenseReduction';

export interface AccessoryItem {
  id: string;
  slotIndex: number; // 1..21
  name: string;
  category: 'offense' | 'guard' | 'meter' | 'mobility' | 'defense';
  modifierType: AccessoryModifierType;
  targetStat: AccessoryTargetStat;
  value: number;
  enabled: boolean;
  notes: string;
}

export interface BalanceIssue {
  id: string;
  severity: 'error' | 'warning';
  scope: 'fighter' | 'move' | 'accessory';
  entityLabel: string;
  code:
    | 'INFINITE_COMBO_RISK'
    | 'INVALID_JANKIE_JP'
    | 'INVALID_SP_COST'
    | 'ANOMALOUS_DAMAGE'
    | 'CHIP_EXCEEDS_BASE'
    | 'INVALID_FRAME_DATA'
    | 'MOVE_COUNT_MISMATCH'
    | 'EXTREME_ACCESSORY';
  message: string;
}

export type DistanceBand = 'close' | 'mid' | 'far';

export type UtilityActionKey =
  | 'attack_base'
  | 'guard_break'
  | 'special_sp'
  | 'jankie_link'
  | 'substitution_l1'
  | 'grab_proximity'
  | 'block'
  | 'dash_approach'
  | 'backdash';

export interface DistanceWeights {
  attack_base: number;
  guard_break: number;
  special_sp: number;
  jankie_link: number;
  grab_proximity: number;
  block: number;
  dash_approach: number;
  backdash: number;
}

export interface UtilityAiProfile {
  id: string;
  name: string;
  difficultyTier: 'recluta' | 'aggressivo' | 'difensivo' | 'boss_torneo' | 'custom';
  description: string;
  distanceWeights: Record<DistanceBand, DistanceWeights>;
  blockReactionThreshold: number; // 0..1
  guardBreakPropensity: number; // 0..1
  spSpendThreshold: number; // 0..100
  jankieLinkTriggerJp: 100; // Fixed trigger rule JP == 100
  jankieLinkUrgencyWeight: number; // 0.5..2.0
  substitutionL1WindowMs: number; // ms window
  substitutionL1Chance: number; // 0..100%
  humanReactionDelayMs: number; // simulated input delay ms
  antiSpamDecay: number; // 0..0.8 penalty per repeat
}

export type OpponentSimState = 'neutral' | 'attacking' | 'blocking' | 'knockdown';

export interface UtilitySimInput {
  distanceMeters: number;
  selfHp: number;
  opponentHp: number;
  selfSp: number;
  selfJp: number;
  opponentState: OpponentSimState;
  lastAction: UtilityActionKey | null;
  repeatCount: number;
}

export interface UtilityActionScore {
  action: UtilityActionKey;
  label: string;
  distanceBand: DistanceBand;
  rawScore: number;
  decayMultiplier: number;
  finalScore: number;
  eligible: boolean;
  reason: string;
}

export interface Vec3Meters {
  x: number;
  y: number;
  z: number;
}

export type SpawnRole = 'P1' | 'P2' | 'DUMMY';

export interface ArenaSpawnPoint {
  id: string;
  role: SpawnRole;
  label: string;
  position: Vec3Meters;
  facingYawDeg: number;
}

export type PropBodyType = 'RigidBody3D' | 'StaticBody3D';

export interface ArenaProp {
  id: string;
  name: string;
  asset3DForge: string;
  bodyType: PropBodyType;
  position: Vec3Meters;
  radiusMeters: number;
  heightMeters: number;
  destructible: boolean;
  hp: number;
}

export type ArenaTriggerKind = 'hazard_burn' | 'slow_zone' | 'sp_vent' | 'wall_bounce_pad';

export interface ArenaTrigger {
  id: string;
  name: string;
  kind: ArenaTriggerKind;
  position: Vec3Meters;
  radiusMeters: number;
  intensity: number;
}

export type CameraAnchorKind = 'intro' | 'neutral' | 'corner' | 'ko';

export interface ArenaCameraAnchor {
  id: string;
  kind: CameraAnchorKind;
  label: string;
  position: Vec3Meters;
  lookAt: Vec3Meters;
  fovDeg: number;
}

export interface ArenaLayout {
  arenaId: string;
  name: string;
  theme: string;
  widthMeters: number; // X span: [-width/2, +width/2]
  depthMeters: number; // Z span: [-depth/2, +depth/2], -Z is forward in Godot
  ringMarginMeters: number;
  minY: number; // 0.0
  killPlaneY: number; // -2.0
  spawnClearRadiusMeters: number; // 2.4
  spawns: ArenaSpawnPoint[];
  props: ArenaProp[];
  triggers: ArenaTrigger[];
  cameraAnchors: ArenaCameraAnchor[];
}

export interface ArenaValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'SPAWN_OUT_OF_BOUNDS'
    | 'PROP_IN_SPAWN_CLEAR_ZONE'
    | 'NAN_COORDINATE'
    | 'BELOW_MIN_Y'
    | 'INVALID_KILL_PLANE'
    | 'MISSING_SPAWN'
    | 'MISSING_CAMERA_ANCHOR';
  entityId?: string;
  message: string;
}

export interface SlaProjectState {
  schemaVersion: string;
  updatedAt: string;
  fighters: FighterSlot[];
  accessories: AccessoryItem[];
  utilityProfiles: UtilityAiProfile[];
  arenas: ArenaLayout[];
  activeArenaId: string;
}
