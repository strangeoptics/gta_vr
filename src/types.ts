import type * as THREE from 'three';
import type { NewsTvController } from './world/NewsTvController';
import type { SafeSpaceCameraPreset, SafeSpaceHandle } from './world/SafeSpaceRoom';
import type { GeorgianPianoHandle } from './world/georgian/GeorgianPiano';
import type { CashPickupsHandle } from './world/CashPickups';
import type { PoliceStationHandle } from './world/PoliceStation';
import type { PayNSprayHandle } from './world/paynspray/PayNSprayGarage';
import type { ParkingGarageHandle } from './world/parking/ParkingGarageBuilder';
import type { ParkingMissionHudSnapshot } from './world/parking/ParkingMissionController';
import type { NightclubHandle } from './world/nightclub/NightclubDistrict';
import type { NightclubHooks } from './world/nightclub/NightclubMechanics';
import type { ArcadeHallHandle } from './world/arcade/ArcadeHall';
import type { MuscleBeachHandle } from './world/gym/MuscleBeachGym';
import type { PalmPierFishingHandle } from './world/fishing/PalmPierFishing';
import type { FishingHooks, FishingHudSnapshot } from './world/fishing/FishingCatalog';
import type { PlayerTentHandle } from './world/tent/PlayerTent';
import type { ShopId } from './player/ShopCatalog';
import type { WantedPhase } from './police/WantedSystem';
import type { CharacterRig } from './world/kit/CharacterFactory';
import type {
  BazookaActionResult,
  BazookaCookingService,
  BazookaOrderHudSnapshot,
} from './world/bazooka/BazookaCookingService';
import type { BazookaBackroomHandle } from './world/bazooka/BazookaBackroom';
import type {
  AtmosphereSnapshot,
  TimeOfDayPreset,
  WeatherMode,
} from './world/AtmosphereWeatherSystem';
import type { ZombieHudSnapshot } from './zombie/ZombieTypes';

export interface SafeSpaceHooks {
  onOpenWardrobe: (ctx?: { locationLabel?: string; preset?: SafeSpaceCameraPreset }) => void;
  onOpenWeapons: (ctx?: { locationLabel?: string; preset?: SafeSpaceCameraPreset }) => void;
  onWatchTv: (ctx?: {
    locationLabel?: string;
    preset?: SafeSpaceCameraPreset;
    tv?: NewsTvController;
  }) => void;
  onSaveGame: (locationLabel?: string) => void;
  onRestInTent?: () => void;
  hasHotelRoomKey: () => boolean;
  onRentHotelRoom: () => void;
  hasVillaKey?: () => boolean;
  onRentVilla?: () => void;
  onHealAtVilla?: (sourceLabel: string) => void;
  onToggleVillaFirePit?: (lit: boolean) => void;
  isPickupCollected?: (pickupId: string) => boolean;
}

export interface ShopHooks {
  onOpenShop: (shopId: ShopId) => void;
  onCollectCash: (pickupId: string, amount: number, label: string) => void;
  onDonate?: (recipientId: string, amount: number, recipientName: string) => void;
  onBuyIceCream?: (price: number, flavor: string) => void;
  onJobNotice?: (message: string) => void;
  onCompleteJob?: (jobId: string, reward: number, label: string) => void;
  onBazookaAction?: (result: BazookaActionResult) => void;
  onLockedBike?: (bikeName: string) => void;
}

export interface PoliceStationHooks {
  onPayBail: () => boolean;
  onJailReleased: () => void;
  onStealEvidenceCash: () => boolean;
  onStealEvidenceAmmo: () => boolean;
  onCellDoorToggled?: (closed: boolean) => void;
}

export interface ArcadeHooks {
  onSpendCoin: (amount: number, gameTitle: string) => boolean;
  onEarnPrize: (amount: number, gameTitle: string) => void;
  onNotice: (message: string) => void;
  onStartArcadePlay?: (gameTitle: string) => void;
  onStopArcadePlay?: () => void;
  getPlayerName?: () => string;
}

export interface GymHooks {
  getFitnessStrength: () => number;
  getFitnessStamina: () => number;
  onGainStrength: (delta: number, source: string) => void;
  onGainStamina: (delta: number, source: string) => void;
  onDrinkWater: () => void;
  onNotice: (message: string) => void;
}

export interface CameraZoneVolume {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly maxPlayerY: number;
  readonly distance: number;
  readonly height: number;
  readonly maxCamY: number;
  readonly yLift: number;
  readonly blendSpeed: number;
  readonly minClipDist: number;
  readonly clipPad: number;
}

export interface WorldZoneVolume {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly priority: number;
  readonly resolveName: (x: number, y: number, z: number) => string;
}

export interface UpdatableWorldSubsystem {
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SeatTarget {
  seatPosition: THREE.Vector3;
  facingYaw: number;
  lateralHalfWidth?: number;
  exitPosition: THREE.Vector3;
}

export interface WorldInteractable {
  id: string;
  label: string;
  getLabel?: () => string;
  position: THREE.Vector3;
  radius: number;
  targetPosition?: THREE.Vector3;
  targetYaw?: number;
  requiresHotelKey?: boolean;
  seat?: SeatTarget;
  onInteract?: () => void;
}

export interface ConsumablePropSpec {
  readonly kind: 'drink' | 'food';
  readonly healAmount: number;
  readonly effect?: 'fire-burp' | 'tipsy' | 'chill';
  readonly venueLabel: string;
  readonly respawnPos: THREE.Vector3;
  readonly respawnDelaySec?: number;
}

export interface GrabbableProp {
  id: string;
  label: string;
  mesh: THREE.Object3D;
  /** Approximate grab radius around the prop's center in meters. */
  grabRadius: number;
  /** Local vertical offset from mesh origin to visual center. */
  centerOffsetY: number;
  /** World linear velocity while flying/falling after being thrown. */
  velocity: THREE.Vector3;
  /** Local angular velocity while tumbling in the air. */
  angularVelocity: THREE.Vector3;
  /** Optional bounce restitution on ground impact (0..1, default 0.34). */
  bounciness?: number;
  /** True while currently held by a VR hand. */
  held: boolean;
  /** True while resting motionless on the ground. */
  sleeping: boolean;
  /** Optional edible/drinkable metadata for VR mouth-consumption. */
  consumable?: ConsumablePropSpec;
  /** True for grabbable optical binoculars that trigger telephoto zoom when held to the eyes. */
  isBinoculars?: boolean;
}

export interface PhysicalElevatorButton {
  readonly id: 'hedera-lobby' | 'hedera-floor3';
  readonly worldPos: THREE.Vector3;
  readonly buttonMesh: THREE.Mesh;
  readonly ringMat: THREE.MeshStandardMaterial;
  readonly baseLocalZ: number;
  readonly requiresHotelKey: boolean;
  readonly targetPosition: THREE.Vector3;
  readonly targetYaw: number;
}

export interface CliffVillaSafeHandle {
  readonly dialWorldPos: THREE.Vector3;
  readonly dialMesh: THREE.Object3D;
  readonly doorPivot: THREE.Object3D;
  readonly ledMats: readonly THREE.MeshStandardMaterial[];
  readonly combination: readonly [number, number, number];
  isUnlocked(): boolean;
  setUnlocked(unlocked: boolean): void;
  setDialAngle(angleRad: number): void;
  onUnlockCollect(): void;
}

export interface PettableAnimalHandle {
  readonly id: string;
  readonly name: string;
  readonly species: 'dog' | 'cat';
  /** Approximate grab/petting radius around the back/head center in meters. */
  readonly petRadius: number;
  /** Writes the pet's current world-space back/head center into `out`. */
  getPetWorldPosition(out: THREE.Vector3): THREE.Vector3;
  /** Applies continuous petting stimulation (0..1) and optional heart burst. */
  applyPetting(intensity: number, spawnHeart?: boolean): void;
}

export interface PetShopInteractiveHandle {
  readonly pets: readonly PettableAnimalHandle[];
  readonly fetchBall: GrabbableProp | null;
  readonly isActive: () => boolean;
  bindFetchEvents(hooks: {
    onDogBark?: (happy: boolean) => void;
    onDogFetchReturn?: (dogName: string) => void;
  }): void;
}

export interface SupermarketProductRecord {
  readonly prop: GrabbableProp;
  readonly price: number;
  readonly healAmount: number;
  readonly kind: 'drink' | 'food';
  readonly respawnPos: THREE.Vector3;
  scanned: boolean;
  paid: boolean;
}

export interface SupermarketCheckoutHandle {
  readonly scannerWorldPos: THREE.Vector3;
  readonly handoverWorldPos: THREE.Vector3;
  readonly products: readonly SupermarketProductRecord[];
  readonly isActive: () => boolean;
  getTotalDue(): number;
  getScannedCount(): number;
  tryScanProduct(propId: string): SupermarketProductRecord | null;
  completePayment(): { paidTotal: number; itemCount: number };
  triggerScannerFlash(colorHex: number): void;
  update(elapsed: number, dt: number): void;
}

export interface RagdollNpc {
  readonly rig: CharacterRig;
  ragdollActive: boolean;
  fleeing?: boolean;
  ragdollTimer: number;
  ragdollSettled: boolean;
  /** Center-of-mass (pelvis) world position & linear/angular velocity. */
  comX: number;
  comY: number;
  comZ: number;
  velX: number;
  velY: number;
  velZ: number;
  angVelX: number;
  angVelY: number;
  angVelZ: number;
  /** Center-of-mass orientation quaternion (x, y, z, w). */
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  /** Re-hit cooldown so a car can push/tumble a downed ragdoll without per-frame spam. */
  hitCooldown: number;
  /** Spring-damper limb angular velocities (14 floats: arms, forearms, legs, shins, torso, head). */
  readonly limbVel: Float32Array;
  /** Randomized per-impact sprawl target offsets so every fall looks unique. */
  readonly sprawlSeed: Float32Array;
  homeX: number;
  homeY: number;
  homeZ: number;
  homeYaw: number;
  onHit?: () => void;
}

export interface SpaceElevatorHooks {
  onLaunchToOrbit: () => void;
  onReturnToEarth: () => void;
  onToggleSpacesuit: () => void;
  hasSpacesuit: () => boolean;
  onAirlockNotice: (message: string) => void;
  onAirlockHiss: () => void;
  onAirlockWarning: () => void;
  onAirlockCycleTriggered?: (targetVacuum: boolean) => void;
}

export type TimeEra = '1986' | 'cretaceous' | 'backrooms' | 'orbit';

export interface MinimapDinoMarker {
  x: number;
  z: number;
  large: boolean;
  predator?: boolean;
  hunting?: boolean;
}

export interface PredatorRuntimeHooks {
  onBreakoutRoar: () => void;
  onLoseInterest: () => void;
  onResumeHunt: () => void;
  onRoar: (distance: number) => void;
  onFootstep: (distance: number) => void;
  onBitePlayer: (damage: number, dirX: number, dirZ: number) => void;
  onBiteVehicle: (damage: number, dirX: number, dirZ: number) => void;
  onVolcanoWarning?: () => void;
  onVolcanoErupt?: () => void;
  onVolcanoRumble?: (intensity: number) => void;
}

export type VesselKind = 'yacht' | 'sailboat' | 'superyacht' | 'cargo';

export interface DrivableVesselSpec {
  readonly id: string;
  readonly name: string;
  readonly kind: VesselKind;
  readonly root: THREE.Group;
  readonly homeX: number;
  readonly homeZ: number;
  readonly homeYaw: number;
  readonly length: number;
  readonly beam: number;
  readonly draftRadius: number;
  readonly maxForwardSpeed: number;
  readonly maxReverseSpeed: number;
  readonly accel: number;
  readonly turnRate: number;
  readonly chaseDist: number;
  readonly chaseHeight: number;
  readonly lookAhead: number;
  /** Local-space helm/cockpit offset for VR camera rig (local +Z = bow) */
  readonly helmOffset: { x: number; y: number; z: number };
  /** Local-space boarding points where [F] works on foot (local +Z = bow) */
  readonly boardOffsets: ReadonlyArray<{ x: number; y: number; z: number; radius: number }>;
  /** Home dock landing spot in world coords when returning to berth */
  readonly homeDockExit: { x: number; y: number; z: number; yaw: number };
  /** Optional hook to toggle static pier gangways / walkable moored deck colliders */
  readonly setMooredAtHome?: (moored: boolean) => void;
}

export interface MinimapVesselMarker {
  x: number;
  z: number;
  yaw: number;
  length: number;
  beam: number;
  active: boolean;
  kind: VesselKind;
}

export interface BazookaStaffDoorHandle {
  readonly doorX: number;
  readonly doorY: number;
  readonly doorZ: number;
  isClosed(): boolean;
  setDoorState(open: boolean, broken: boolean, immediate?: boolean): void;
  setOnDoorChanged(cb: (open: boolean, broken: boolean) => void): void;
  countBracingProps(grabbables: readonly GrabbableProp[]): number;
  applyZombieDoorPush(
    pushingZombieCount: number,
    grabbables: readonly GrabbableProp[],
    dt: number
  ): 'idle' | 'blocked' | 'rattling' | 'forced_open';
}

export interface World {
  readonly colliders: AABB[];
  readonly solidVehicleColliders: AABB[];
  readonly worldMeshes: THREE.Object3D[];
  readonly interactables: WorldInteractable[];
  readonly grabbables: GrabbableProp[];
  readonly ragdollNpcs: RagdollNpc[];
  readonly harborVessels?: readonly DrivableVesselSpec[];
  readonly safeSpace: SafeSpaceHandle | null;
  readonly cliffVilla?: SafeSpaceHandle | null;
  readonly playerTent?: PlayerTentHandle | null;
  readonly georgianPiano?: GeorgianPianoHandle | null;
  readonly policeStation: PoliceStationHandle | null;
  readonly payNSpray: PayNSprayHandle | null;
  readonly parkingGarage?: ParkingGarageHandle | null;
  readonly nightclub?: NightclubHandle | null;
  readonly arcade?: ArcadeHallHandle | null;
  readonly gym?: MuscleBeachHandle | null;
  readonly fishing?: PalmPierFishingHandle | null;
  readonly bazookaCooking: BazookaCookingService | null;
  readonly bazookaStaffDoor?: BazookaStaffDoorHandle | null;
  readonly bazookaBackroom?: BazookaBackroomHandle | null;
  readonly hederaElevatorButtons?: readonly PhysicalElevatorButton[];
  readonly cliffVillaSafe?: CliffVillaSafeHandle | null;
  readonly petShopInteractive?: PetShopInteractiveHandle | null;
  readonly supermarketCheckout?: SupermarketCheckoutHandle | null;
  readonly spaceBaseClimber?: THREE.Group | null;
  setVillaFirePitLit?(lit: boolean, immediate?: boolean): void;
  applyRemoteSpaceAirlock?(targetVacuum: boolean, immediate?: boolean, peerName?: string): void;
  readonly cashPickups: CashPickupsHandle;
  readonly bounds: WorldBounds;
  readonly vehicleBounds: WorldBounds;
  getEra(): TimeEra;
  setEra(era: TimeEra): void;
  setBothErasVisibleForCompile?(enabled: boolean): void;
  setForceAllVisible?(enabled: boolean): void;
  getPortalCullingStats?(): { culled: number; total: number };
  getDinoMinimapMarkers?(): readonly MinimapDinoMarker[];
  bindPredatorHooks?(hooks: PredatorRuntimeHooks): void;
  setPredatorTargetContext?(inVehicle: boolean, deloreanX: number, deloreanZ: number): void;
  pushBackPredator?(focusPos: THREE.Vector3): void;
  queryColliders(minX: number, maxX: number, minZ: number, maxZ: number, out?: AABB[]): readonly AABB[];
  queryVehicleColliders(minX: number, maxX: number, minZ: number, maxZ: number, out?: AABB[]): readonly AABB[];
  queryCameraMeshes(p0: THREE.Vector3, p1: THREE.Vector3, out?: THREE.Object3D[]): readonly THREE.Object3D[];
  getGroundHeight(x: number, z: number, currentY?: number): number;
  getWaterSurfaceY?(x: number, z: number): number;
  getZoneName(x: number, y: number, z: number): string;
  getCameraZone(x: number, y: number, z: number): CameraZoneVolume | null;
  isPlayerInZeroG?(playerPos: THREE.Vector3): boolean;
  setOceanVisible?(visible: boolean): void;
  setVrMode?(enabled: boolean, playerPos?: THREE.Vector3): void;
  getAtmosphereSnapshot?(): AtmosphereSnapshot;
  setTimeOfDayPreset?(preset: TimeOfDayPreset): void;
  setWeatherMode?(mode: WeatherMode): void;
  syncAtmosphere?(
    timeOfDay: number,
    timePreset: TimeOfDayPreset,
    weatherMode: WeatherMode,
    rainIntensity: number,
    stormIntensity: number
  ): void;
  triggerLightningNow?(): void;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3, viewForward?: THREE.Vector3): void;
}

export type CameraMode = 'first' | 'third';

export interface VrSeatPose {
  /** Anchored headset X/Z in `vr.cameraRig` local space (captured on entry or seat recenter). */
  anchorX: number;
  anchorZ: number;
  /** Anchored headset horizontal yaw in `vr.cameraRig` local space so entry always faces straight forward. */
  anchorYaw: number;
  /** Live headset Y height above floor in meters (cancelled out so head height does not shift cockpit eye level). */
  liveHeadY: number;
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  /** Optional proportional steering override in [-1, 1] (+1 = left, -1 = right), used by physical VR steering wheel. */
  steerAnalog?: number;
  sprint: boolean;
  jump: boolean;
  handbrake: boolean;
  interactPressed: boolean;
  toggleCameraPressed: boolean;
  toggleMusicPressed: boolean;
  cycleRadioPressed?: boolean;
}

export interface BlockConfig {
  col: 0 | 1;
  row: 0 | 1 | 2;
  centerX: number;
  centerZ: number;
  name: string;
  reserved?: boolean;
}

export interface BackroomsHooks {
  onAmbientSound(
    kind: 'footsteps' | 'movement' | 'retreat' | 'shriek',
    x: number,
    y: number,
    z: number,
    gainScale?: number
  ): void;
}

export interface WeatherHooks {
  onThunder?: (distanceNorm: number) => void;
  onWeatherShift?: (weatherLabel: string, isStorm: boolean) => void;
}

export interface CityBuildConfig {
  blocks?: BlockConfig[];
  safeSpaceHooks?: SafeSpaceHooks;
  shopHooks?: ShopHooks;
  policeStationHooks?: PoliceStationHooks;
  nightclubHooks?: NightclubHooks;
  arcadeHooks?: ArcadeHooks;
  gymHooks?: GymHooks;
  fishingHooks?: FishingHooks;
  spaceElevatorHooks?: SpaceElevatorHooks;
  backroomsHooks?: BackroomsHooks;
  weatherHooks?: WeatherHooks;
}

export interface MinimapVehicleMarker {
  x: number;
  z: number;
  yaw: number;
  active: boolean;
  isBicycle?: boolean;
}

export interface MinimapPoliceMarker {
  x: number;
  z: number;
  yaw: number;
  isVehicle: boolean;
  alerted: boolean;
}

export interface MinimapRemotePlayerMarker {
  x: number;
  z: number;
  yaw: number;
  name: string;
}

export interface PoliceBannerState {
  title: string;
  subtitle: string;
  variant: 'arrested' | 'wasted';
}

export interface HudState {
  visible: boolean;
  paused: boolean;
  hasStarted: boolean;
  devPanelOpen: boolean;
  safeSpaceUiOpen: boolean;
  cameraMode: CameraMode;
  musicEnabled: boolean;
  radioStationLabel?: string | null;
  weatherClockLabel?: string | null;
  multiplayerLabel?: string | null;
  money: number;
  health: number;
  weaponName: string | null;
  weaponAmmo: number | null;
  showCrosshair?: boolean;
  crosshairShotgun?: boolean;
  zoneName: string;
  promptText: string | null;
  inVehicle: boolean;
  isBicycle?: boolean;
  isDelorean: boolean;
  isKitt: boolean;
  speedKmh: number;
  timeEra: TimeEra;
  isZeroG?: boolean;
  fluxCooldownSec: number;
  fluxReady: boolean;
  kittSubtitle: { speaker: string; text: string } | null;
  wantedLevel: number;
  wantedPhase: WantedPhase;
  policeBanner: PoliceBannerState | null;
  bazookaOrder: BazookaOrderHudSnapshot | null;
  parkingMission?: ParkingMissionHudSnapshot | null;
  fishing?: FishingHudSnapshot | null;
  zombie?: ZombieHudSnapshot | null;
}
