import * as THREE from 'three';
import { wrapAngle } from '../engine/mathUtils';
import { resolveVehicleCollision, type VehicleObstacle } from '../engine/Physics';
import type { MovingVehicleHitbox } from '../engine/RagdollSystem';
import type { AABB, InputState, MinimapVehicleMarker, TimeEra, VrSeatPose, World } from '../types';
import {
  BOARDWALK_HEIGHT,
  ROAD_CENTERS_X,
  ROAD_CENTERS_Z,
} from '../world/CityLayout';
import type { SavedVillaVehicle } from '../player/PlayerProfiles';
import {
  VILLA_FORECOURT_Y,
  VILLA_PARKING_BAYS,
  VILLA_SAVE_PARKING_BOUNDS,
} from '../world/cliffcoast/CliffCoastLayout';
import { BOULEVARD_BIKE_STATIONS } from '../world/BoardwalkLife';
import {
  isInsideParkingGarageFootprint,
  ROOFTOP_CAR_SPAWN,
} from '../world/parking/ParkingLayout';
import { CRETACEOUS_LANDING_SPAWN } from '../world/prehistoric/PrehistoricLayout';
import {
  BICYCLE_WHEEL_RADIUS,
  buildBeachCruiser,
} from './BicycleBuilder';
import { buildRetroCar, type BuiltCar, type CarStyle } from './CarBuilder';
import { buildCybertruck } from './CybertruckBuilder';
import { buildDeLorean } from './DeLoreanBuilder';
import { DeloreanVfx } from './DeloreanVfx';
import { buildFleetwoodBounder } from './BounderBuilder';
import { buildKitt } from './KittBuilder';
import { KittVfx } from './KittVfx';
import { buildPoliceCruiser } from './PoliceCarBuilder';
import { updatePoliceLightbar, updateWheelSpinAndSteer } from './VehicleKit';
import {
  VR_EYE_ABOVE_COCKPIT,
  VR_EYE_BEHIND_COCKPIT,
} from '../vr/VrCockpitSystem';
import {
  CURB_PARKING_OFFSET,
  TrafficController,
  createTrafficAgentTransform,
  getCurbParkedSpawns,
  getInitialTrafficSpawns,
  type TrafficAgentState,
  type TrafficSpawnSpec,
} from './TrafficController';
import type { NetTrafficCarTuple, NetVehicleState } from '../net/MultiplayerTypes';

export interface VehicleCrashEvent {
  vehicle: VehicleInstance;
  damage: number;
  justDestroyed: boolean;
}

export interface VehicleUpdateCallbacks {
  onTimeJump?: (targetEra: TimeEra) => void;
  onFluxReady?: () => void;
  onCrash?: (event: VehicleCrashEvent) => void;
  onKittTurboBoost?: () => void;
  onKittStunt?: () => void;
  onKittWanted?: () => void;
  onBikeBell?: () => void;
  /** Optional on-foot player position so autonomous traffic brakes politely for pedestrians. */
  playerPos?: THREE.Vector3;
}

interface VehicleDamageVfx {
  smokeGroup: THREE.Group;
  smokePuffs: THREE.Mesh[];
  smokeMat: THREE.MeshStandardMaterial;
  fireGroup: THREE.Group;
  flames: Array<{ mesh: THREE.Mesh; baseScaleY: number }>;
  jetSparks: THREE.Mesh[];
}

export interface VehicleInstance {
  id: string;
  name: string;
  isBicycle: boolean;
  isDelorean: boolean;
  isKitt: boolean;
  isElectric: boolean;
  isPolice: boolean;
  requiresVillaKey: boolean;
  sirenOn: boolean;
  car: BuiltCar;
  x: number;
  y: number;
  z: number;
  vy: number;
  airborne: boolean;
  airTime: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  driftSlip: number;
  crankAngle: number;
  bikeLean: number;
  bellCooldown: number;
  halfLength: number;
  radius: number;
  height: number;
  wheelRadius: number;
  health: number;
  destroyed: boolean;
  burnedOut: boolean;
  despawned: boolean;
  destroyedElapsed: number;
  damageCooldown: number;
  damageVfx: VehicleDamageVfx;
  baseHeadlightIntensity: number;
  baseTaillightIntensity: number;
  timeJumpCooldown: number;
  fireTrailTimer: number;
  lightningTimer: number;
  turboBoostCooldown: number;
  turboBoostFlashTimer: number;
  highSpeedPursuitTimer: number;
  lastPaintPrimaryHex?: number;
  lastPaintSecondaryHex?: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  spawnYaw: number;
  exportRespawnTimer: number;
  initialTrafficSpec?: TrafficSpawnSpec;
  ai?: TrafficAgentState;
}

interface VehicleRegistrationConfig {
  id: string;
  name: string;
  car: BuiltCar;
  x: number;
  y?: number;
  z: number;
  yaw: number;
  isBicycle?: boolean;
  isDelorean?: boolean;
  isKitt?: boolean;
  isElectric?: boolean;
  isPolice?: boolean;
  requiresVillaKey?: boolean;
  halfLength?: number;
  radius?: number;
  height?: number;
  wheelRadius?: number;
  initialTrafficSpec?: TrafficSpawnSpec;
  ai?: TrafficAgentState;
}

interface TimeJumpDestination {
  x: number;
  z: number;
  yaw: number;
}

const ENTER_RADIUS = 3.8;
const BICYCLE_ENTER_RADIUS = 2.15;
const BICYCLE_CRUISE_SPEED = 9.8;   // ~35 km/h relaxed boulevard cruising
const BICYCLE_SPRINT_SPEED = 13.6;  // ~49 km/h standing sprint ([Shift])
const BICYCLE_REVERSE_SPEED = -3.2;
const BICYCLE_HOP_VY = 6.4;         // [Leertaste] Bunny-Hop impulse
const MAX_FORWARD_SPEED = 42.0; // ~151 km/h for GTA 6 Vice City boulevards
const MAX_REVERSE_SPEED = -11.0;
const ENGINE_ACCEL = 23.5;
const BRAKE_DECEL = 36.0;
const COAST_DRAG = 5.2;

const FIRE_TRAIL_SPEED_RATIO = 0.80;
const FIRE_TRAIL_INTERVAL = 0.032;
const TIME_JUMP_SPEED_RATIO = 0.985;
const LIGHTNING_INTERVAL = 0.045;
const TIME_JUMP_COOLDOWN = 16.0;
export const CRETACEOUS_FLUX_COOLDOWN = 60.0;
const TIME_JUMP_ROLLOUT_SPEED = MAX_FORWARD_SPEED * 0.62;
const VEHICLE_GRAVITY = 24.0;
const KITT_TURBO_BOOST_VY = 11.4;
const KITT_TURBO_BOOST_MIN_SPEED = 18.5;
const KITT_TURBO_BOOST_SPEED_ADD = 7.5;
const KITT_TURBO_BOOST_SPEED_CAP_MULT = 1.18;
const KITT_TURBO_BOOST_COOLDOWN = 3.2;
const KITT_TURBO_BOOST_FLASH_DURATION = 0.65;
const BURN_DURATION_SEC = 60.0;   // 1 minute of active fire before burning out
const WRECK_DESPAWN_SEC = 300.0;  // 5 minutes until burned-out wreck disappears

const OCEAN_DRIVE_WEST_CURB_X = ROAD_CENTERS_X[2] - CURB_PARKING_OFFSET;
const OCEAN_DRIVE_EAST_CURB_X = ROAD_CENTERS_X[2] + CURB_PARKING_OFFSET;

// Curated straight boulevard entry points derived from CityLayout road centers
const TIME_JUMP_DESTINATIONS: readonly TimeJumpDestination[] = [
  { x: ROAD_CENTERS_X[2], z: 82, yaw: Math.PI },       // Ocean Drive South -> North
  { x: ROAD_CENTERS_X[2], z: -82, yaw: 0 },            // Ocean Drive North -> South
  { x: ROAD_CENTERS_X[0], z: 82, yaw: Math.PI },       // West Ave South -> North
  { x: ROAD_CENTERS_X[0], z: -82, yaw: 0 },            // West Ave North -> South
  { x: -82, z: ROAD_CENTERS_Z[1], yaw: Math.PI * 0.5 }, // Sunset Blvd West -> East
  { x: 82, z: ROAD_CENTERS_Z[1], yaw: -Math.PI * 0.5 }, // Sunset Blvd East -> West
  { x: ROAD_CENTERS_X[1], z: -82, yaw: 0 },            // Central Ave North -> South
  { x: ROAD_CENTERS_X[1], z: 82, yaw: Math.PI },       // Central Ave South -> North
];

export class VehicleSystem {
  private readonly scene: THREE.Scene;
  private readonly vehicles: VehicleInstance[] = [];
  private readonly deloreanVfx: DeloreanVfx;
  private readonly kittVfx: KittVfx;
  private readonly traffic = new TrafficController();
  private activeVehicle: VehicleInstance | null = null;
  private currentEra: TimeEra = '1986';
  private fluxRechargingInDinoEra = false;
  private prevSirenKeyDown = false;
  private prevBikeBellKeyDown = false;
  private prevBikeHopKeyDown = false;
  private controlLocked = false;
  private vrSeatYOffset = 0;
  private vrHiddenCar: BuiltCar | null = null;
  private cameraOverridePos: THREE.Vector3 | null = null;
  private cameraOverrideLookAt: THREE.Vector3 | null = null;

  // Shared damage VFX geometries & materials across all vehicles
  private readonly smokeGeo = new THREE.DodecahedronGeometry(0.32, 1);
  private readonly flameConeGeo = new THREE.ConeGeometry(0.15, 1.0, 5);
  private readonly jetConeGeo = new THREE.ConeGeometry(0.085, 0.72, 5);
  private readonly flameOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xff7b1c,
    emissive: 0xff5a00,
    emissiveIntensity: 1.85,
    roughness: 0.3,
  });
  private readonly flameHotMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffb703,
    emissiveIntensity: 2.1,
    roughness: 0.2,
  });
  private readonly lithiumArcMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  private readonly charredMat = new THREE.MeshStandardMaterial({
    color: 0x242428,
    roughness: 0.94,
    metalness: 0.14,
  });

  private readonly camTargetPos = new THREE.Vector3();
  private readonly camLookAt = new THREE.Vector3();
  private readonly camPosSmoothed = new THREE.Vector3();
  private readonly nearbyVehicleColliders: AABB[] = [];
  private camInitialized = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.deloreanVfx = new DeloreanVfx(scene);
    this.kittVfx = new KittVfx(scene);

    // 1. DeLorean DMC-12 parked at Ocean Drive West sidewalk (facing South, right-hand curb)
    this.registerVehicle({
      id: 'car-delorean',
      name: 'DeLorean DMC-12',
      car: buildDeLorean(),
      x: OCEAN_DRIVE_WEST_CURB_X,
      z: -12.0,
      yaw: 0,
      isDelorean: true,
    });

    // 2. K.I.T.T. (1982 Pontiac Firebird Trans Am) parked at Ocean Drive West sidewalk
    this.registerVehicle({
      id: 'car-kitt',
      name: 'K.I.T.T. (1982 Trans Am)',
      car: buildKitt(),
      x: OCEAN_DRIVE_WEST_CURB_X,
      z: 36.0,
      yaw: 0,
      isKitt: true,
      halfLength: 2.38,
      radius: 1.02,
      wheelRadius: 0.35,
    });

    // 3. 1986 Fleetwood Bounder RV ("The Krystal Ship" from Breaking Bad) parked at Ocean Drive West sidewalk
    this.registerVehicle({
      id: 'car-bounder',
      name: "Fleetwood Bounder '86",
      car: buildFleetwoodBounder(),
      x: OCEAN_DRIVE_WEST_CURB_X + 0.15,
      z: 74.0,
      yaw: 0,
      halfLength: 4.05,
      radius: 1.24,
      wheelRadius: 0.44,
    });

    // 4. High-detail Tesla Cybertruck parked at Ocean Drive East sidewalk (facing North)
    this.registerVehicle({
      id: 'car-cybertruck',
      name: 'Tesla Cybertruck',
      car: buildCybertruck(),
      x: OCEAN_DRIVE_EAST_CURB_X - 0.1,
      z: 54.0,
      yaw: Math.PI,
      isElectric: true,
      halfLength: 2.82,
      radius: 1.08,
      wheelRadius: 0.44,
    });

    // 4b. Hijackable PCPD Cruiser '86 parked right outside the PCPD Precinct on Central Street
    this.registerVehicle({
      id: 'car-pcpd-cruiser',
      name: "PCPD Cruiser '86",
      car: buildPoliceCruiser('86-00'),
      x: ROAD_CENTERS_X[1] - CURB_PARKING_OFFSET,
      z: 36.5,
      yaw: 0,
      isPolice: true,
      halfLength: 2.35,
      radius: 1.02,
      wheelRadius: 0.35,
    });

    // 5. Classic 80s Miami sports cars parked along Ocean Drive East sidewalk
    const retroSpawns: Array<{ id: string; style: CarStyle; x: number; z: number; yaw: number }> = [
      {
        id: 'car-testarossa',
        style: {
          name: "Cheetah '86",
          bodyColor: 0xf7f2eb,
          accentColor: 0xff3e9d,
          interiorColor: 0x261d2b,
        },
        x: OCEAN_DRIVE_EAST_CURB_X,
        z: 16.0,
        yaw: Math.PI,
      },
      {
        id: 'car-flamingo',
        style: {
          name: "Infernus '86",
          bodyColor: 0xff4c7c,
          accentColor: 0x2cf6ff,
          interiorColor: 0x1e1b29,
        },
        x: OCEAN_DRIVE_EAST_CURB_X,
        z: -28.0,
        yaw: Math.PI,
      },
      {
        id: 'car-marina-gt',
        style: {
          name: "Stabia Spider '86",
          bodyColor: 0xfacc15,
          accentColor: 0x1e293b,
          interiorColor: 0x241d26,
        },
        x: OCEAN_DRIVE_EAST_CURB_X,
        z: -178.0,
        yaw: Math.PI,
      },
      {
        id: 'car-harbor-coupe',
        style: {
          name: "Harbor Coupe '85",
          bodyColor: 0x38bdf8,
          accentColor: 0xf8fafc,
          interiorColor: 0x1b202b,
        },
        x: OCEAN_DRIVE_WEST_CURB_X,
        z: -228.0,
        yaw: 0,
      },
    ];

    for (const sp of retroSpawns) {
      this.registerVehicle({
        id: sp.id,
        name: sp.style.name,
        car: buildRetroCar(sp.style),
        x: sp.x,
        z: sp.z,
        yaw: sp.yaw,
      });
    }

    // 5a. Exclusive Cliffside Villa Supercar ("Stinger GT '86" on Forecourt VIP Bay 0)
    const villaVipBay = VILLA_PARKING_BAYS[0];
    this.registerVehicle({
      id: 'car-villa-stinger',
      name: "Stinger GT '86",
      car: buildRetroCar({
        name: "Stinger GT '86",
        bodyColor: 0xdcd6c8,
        accentColor: 0x2a2622,
        interiorColor: 0x2b1d16,
      }),
      x: villaVipBay.x,
      y: VILLA_FORECOURT_Y,
      z: villaVipBay.z,
      yaw: villaVipBay.yaw,
      requiresVillaKey: true,
    });

    // 5b. Unlocked rideable 1980s Beach Cruisers at the Boulevard / Promenade bike racks
    for (const station of BOULEVARD_BIKE_STATIONS) {
      this.registerVehicle({
        id: `bike-boulevard-${station.stationId}`,
        name: station.unlockedStyle.name,
        car: buildBeachCruiser(station.unlockedStyle),
        x: station.unlockedX,
        y: BOARDWALK_HEIGHT,
        z: station.unlockedZ,
        yaw: station.unlockedYaw,
        isBicycle: true,
        halfLength: 0.88,
        radius: 0.32,
        height: 1.02,
        wheelRadius: BICYCLE_WHEEL_RADIUS,
      });
    }

    // 6. Additional curb-parked 80s cars along sidewalks across all city blocks
    // (relocate the last curb car onto the Sunset Parkhaus '86 rooftop deck to stay within VR tri budget)
    const curbSpawns = getCurbParkedSpawns();
    for (let i = 0; i < curbSpawns.length; i++) {
      const parked = curbSpawns[i];
      const isRooftopSlot = i === curbSpawns.length - 1;
      this.registerVehicle({
        id: isRooftopSlot ? 'car-parking-rooftop' : parked.id,
        name: isRooftopSlot ? "Banshee '86" : parked.style.name,
        car: buildRetroCar(
          isRooftopSlot
            ? {
                name: "Banshee '86",
                bodyColor: 0x0ea5e9,
                accentColor: 0xf8fafc,
                interiorColor: 0x1a1c28,
              }
            : parked.style
        ),
        x: isRooftopSlot ? ROOFTOP_CAR_SPAWN.x : parked.x,
        y: isRooftopSlot ? ROOFTOP_CAR_SPAWN.y : undefined,
        z: isRooftopSlot ? ROOFTOP_CAR_SPAWN.z : parked.z,
        yaw: isRooftopSlot ? ROOFTOP_CAR_SPAWN.yaw : parked.yaw,
      });
    }

    // 7. Autonomous AI traffic cars cruising on the right-hand lanes of the 3x3 road network
    for (const trafficSpec of getInitialTrafficSpawns()) {
      const init = createTrafficAgentTransform(trafficSpec);
      this.registerVehicle({
        id: trafficSpec.id,
        name: trafficSpec.style.name,
        car: buildRetroCar(trafficSpec.style),
        x: init.x,
        z: init.z,
        yaw: init.yaw,
        initialTrafficSpec: trafficSpec,
        ai: init.ai,
      });
    }
  }

  private registerVehicle(cfg: VehicleRegistrationConfig): void {
    const isElectric = cfg.isElectric ?? false;
    const isBicycle = cfg.isBicycle ?? false;
    const initY = cfg.y ?? 0;
    cfg.car.root.position.set(cfg.x, initY, cfg.z);
    cfg.car.root.rotation.y = cfg.yaw;
    if (isBicycle) {
      cfg.car.root.rotation.z = 0.085; // Subtle lean onto deployed left-side kickstand while parked
    }
    this.scene.add(cfg.car.root);

    this.vehicles.push({
      id: cfg.id,
      name: cfg.name,
      isBicycle,
      isDelorean: cfg.isDelorean ?? false,
      isKitt: cfg.isKitt ?? false,
      isElectric,
      isPolice: cfg.isPolice ?? false,
      requiresVillaKey: cfg.requiresVillaKey ?? false,
      sirenOn: false,
      car: cfg.car,
      x: cfg.x,
      y: initY,
      z: cfg.z,
      vy: 0,
      airborne: false,
      airTime: 0,
      yaw: cfg.yaw,
      speed: 0,
      steerAngle: 0,
      driftSlip: 0,
      crankAngle: 0,
      bikeLean: isBicycle ? 0.085 : 0,
      bellCooldown: 0,
      halfLength: cfg.halfLength ?? 2.25,
      radius: cfg.radius ?? 1.02,
      height:
        cfg.height ??
        ((cfg.halfLength ?? 2.25) > 3.2
          ? 3.0
          : isElectric
            ? 1.78
            : cfg.isPolice
              ? 1.42
              : 1.24),
      wheelRadius: cfg.wheelRadius ?? 0.34,
      health: 100,
      destroyed: false,
      burnedOut: false,
      despawned: false,
      destroyedElapsed: 0,
      damageCooldown: 0,
      damageVfx: this.createDamageVfx(cfg.car.root, isElectric),
      baseHeadlightIntensity: cfg.car.headlightMat.emissiveIntensity,
      baseTaillightIntensity: cfg.car.taillightMat.emissiveIntensity,
      timeJumpCooldown: 0,
      fireTrailTimer: 0,
      lightningTimer: 0,
      turboBoostCooldown: 0,
      turboBoostFlashTimer: 0,
      highSpeedPursuitTimer: 0,
      spawnX: cfg.x,
      spawnY: initY,
      spawnZ: cfg.z,
      spawnYaw: cfg.yaw,
      exportRespawnTimer: 0,
      initialTrafficSpec: cfg.initialTrafficSpec,
      ai: cfg.ai,
    });
  }

  private createDamageVfx(parent: THREE.Group, isElectric: boolean): VehicleDamageVfx {
    const smokeGroup = new THREE.Group();
    smokeGroup.visible = false;
    parent.add(smokeGroup);

    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
    });
    const smokePuffs: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(this.smokeGeo, smokeMat);
      smokeGroup.add(puff);
      smokePuffs.push(puff);
    }

    const fireGroup = new THREE.Group();
    fireGroup.visible = false;
    parent.add(fireGroup);

    const flames: Array<{ mesh: THREE.Mesh; baseScaleY: number }> = [];
    const jetSparks: THREE.Mesh[] = [];

    if (isElectric) {
      const spots: Array<[number, number, number, number, boolean]> = [
        [-0.95, 0.45, 0.8, 0.55, false],
        [0.95, 0.45, 0.8, 0.55, false],
        [-0.98, 0.45, -0.1, 0.68, true],
        [0.98, 0.45, -0.1, 0.68, true],
        [-0.95, 0.45, -1.0, 0.62, false],
        [0.95, 0.45, -1.0, 0.62, false],
        [0.0, 0.48, 0.2, 0.72, true],
        [0.0, 1.38, -1.65, 0.78, false],
        [-0.55, 1.44, -1.35, 0.65, true],
        [0.55, 1.44, -1.35, 0.65, false],
        [0.0, 1.15, 1.9, 0.58, false],
        [0.0, 1.85, 0.2, 0.52, true],
      ];
      for (const [fx, fy, fz, h, hot] of spots) {
        const mesh = new THREE.Mesh(
          this.flameConeGeo,
          hot ? this.flameHotMat : this.flameOrangeMat
        );
        mesh.position.set(fx, fy + h * 0.45, fz);
        fireGroup.add(mesh);
        flames.push({ mesh, baseScaleY: h });
      }

      for (const side of [-1, 1]) {
        for (const jz of [-0.55, 0.45]) {
          const jet = new THREE.Mesh(this.jetConeGeo, this.lithiumArcMat);
          jet.rotation.z = -side * Math.PI * 0.46;
          jet.position.set(side * 1.18, 0.42, jz);
          fireGroup.add(jet);
          jetSparks.push(jet);
        }
      }
    } else {
      const spots: Array<[number, number, number, number]> = [
        [0, 0.82, 1.55, 0.52],
        [-0.36, 0.8, 1.45, 0.42],
        [0.36, 0.8, 1.45, 0.42],
        [0, 0.86, 1.25, 0.48],
      ];
      for (const [fx, fy, fz, h] of spots) {
        const mesh = new THREE.Mesh(this.flameConeGeo, this.flameOrangeMat);
        mesh.position.set(fx, fy + h * 0.4, fz);
        fireGroup.add(mesh);
        flames.push({ mesh, baseScaleY: h });
      }
    }

    return { smokeGroup, smokePuffs, smokeMat, fireGroup, flames, jetSparks };
  }

  public isDriving(): boolean {
    return this.activeVehicle !== null;
  }

  public isPassenger(): boolean {
    return this.passengerVehicle !== null;
  }

  public getPassengerVehicle(): VehicleInstance | null {
    return this.passengerVehicle;
  }

  public getRemoteDriverName(vehicleId: string): string | null {
    return this.remoteDriverNames.get(vehicleId) ?? null;
  }

  public getRemoteRadioIndex(vehicleId: string): number | null {
    const idx = this.remoteRadioIndices.get(vehicleId);
    return idx !== undefined ? idx : null;
  }

  public isControlLocked(): boolean {
    return this.controlLocked;
  }

  public setControlLocked(locked: boolean): void {
    this.controlLocked = locked;
    if (locked && this.activeVehicle) {
      this.activeVehicle.steerAngle = 0;
      this.activeVehicle.driftSlip = 0;
    }
  }

  public setCameraOverride(pos: THREE.Vector3 | null, lookAt: THREE.Vector3 | null): void {
    this.cameraOverridePos = pos;
    this.cameraOverrideLookAt = lookAt;
  }

  /**
   * Restores vehicle HP to 100%, clears visual damage/smoke/fire VFX,
   * and applies a fresh primary + secondary paint coat.
   */
  public repairAndRepaint(v: VehicleInstance, primaryHex: number, secondaryHex: number): void {
    v.health = 100;
    v.destroyed = false;
    v.burnedOut = false;
    v.destroyedElapsed = 0;
    v.damageCooldown = 0;
    v.steerAngle = 0;
    v.driftSlip = 0;
    v.car.root.rotation.x = 0;
    v.car.root.rotation.z = 0;
    v.damageVfx.smokeGroup.visible = false;
    v.damageVfx.fireGroup.visible = false;

    if (v.car.primaryPaintMat) {
      v.car.primaryPaintMat.color.setHex(primaryHex);
      v.car.primaryPaintMat.needsUpdate = true;
    }
    if (v.car.secondaryPaintMat) {
      v.car.secondaryPaintMat.color.setHex(secondaryHex);
      v.car.secondaryPaintMat.needsUpdate = true;
    }
    v.lastPaintPrimaryHex = primaryHex;
    v.lastPaintSecondaryHex = secondaryHex;
  }

  /**
   * Smoothly guides a control-locked vehicle toward a target position and yaw
   * (used by Pay 'n' Spray automated bay entry/exit). Returns true on arrival.
   */
  public stepAutopilot(
    v: VehicleInstance,
    targetX: number,
    targetZ: number,
    targetYaw: number,
    maxSpeedMps: number,
    dt: number,
    world: World
  ): boolean {
    const dx = targetX - v.x;
    const dz = targetZ - v.z;
    const dist = Math.hypot(dx, dz);

    const yawDiff = wrapAngle(targetYaw - v.yaw);

    const stepYaw = Math.sign(yawDiff) * Math.min(Math.abs(yawDiff), dt * 3.4);
    v.yaw += stepYaw;

    if (dist > 0.08) {
      const move = Math.min(dist, Math.max(1.8, Math.min(maxSpeedMps, dist * 2.4)) * dt);
      v.x += (dx / dist) * move;
      v.z += (dz / dist) * move;
      const fwdDot = (dx / dist) * Math.sin(v.yaw) + (dz / dist) * Math.cos(v.yaw);
      v.speed = (move / Math.max(0.001, dt)) * (fwdDot >= 0 ? 1 : -1);
    } else {
      v.x = targetX;
      v.z = targetZ;
      v.speed = 0;
    }

    v.y = world.getGroundHeight(v.x, v.z);
    v.vy = 0;
    v.airborne = false;
    v.car.root.position.set(v.x, v.y, v.z);
    v.car.root.rotation.y = v.yaw;
    return dist <= 0.14 && Math.abs(yawDiff) <= 0.05;
  }

  public getActiveVehicle(): VehicleInstance | null {
    return this.activeVehicle;
  }

  public getSpeedKmh(): number {
    const v = this.activeVehicle ?? this.passengerVehicle;
    if (!v) return 0;
    return Math.round(Math.abs(v.speed) * 3.6);
  }

  public isTimeJumpReady(): boolean {
    const v = this.activeVehicle;
    if (!v || !v.isDelorean || v.destroyed || v.health < 100 || v.timeJumpCooldown > 0) {
      return false;
    }
    return v.speed / MAX_FORWARD_SPEED >= TIME_JUMP_SPEED_RATIO;
  }

  /**
   * Returns the nearest damaged (< 100% HP, non-destroyed) vehicle when the on-foot player
   * is standing directly in front of its hood (`Motorhaube`, local +Z nose).
   */
  public getNearestRepairableHood(playerPos: THREE.Vector3): VehicleInstance | null {
    if (this.activeVehicle) return null;
    let best: VehicleInstance | null = null;
    let bestDistSq = Infinity;

    if (this.currentEra === 'backrooms' || this.currentEra === 'orbit') return null;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (
        v.despawned ||
        v.destroyed ||
        v.isBicycle ||
        v.health >= 100 ||
        (this.currentEra === 'cretaceous' && !v.isDelorean)
      ) {
        continue;
      }

      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const dx = playerPos.x - v.x;
      const dz = playerPos.z - v.z;
      const localZ = dx * fwdX + dz * fwdZ;
      const localX = dx * fwdZ - dz * fwdX;

      if (
        localZ >= v.halfLength - 0.65 &&
        localZ <= v.halfLength + 1.95 &&
        Math.abs(localX) <= v.radius + 0.95
      ) {
        const hoodX = v.x + fwdX * v.halfLength;
        const hoodZ = v.z + fwdZ * v.halfLength;
        const dSq = (playerPos.x - hoodX) ** 2 + (playerPos.z - hoodZ) ** 2;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = v;
        }
      }
    }
    return best;
  }

  public spawnHoodRepairSparks(v: VehicleInstance): void {
    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    this.deloreanVfx.spawnElectricSparks(
      v.x + fwdX * (v.halfLength * 0.72),
      v.y + 0.35,
      v.z + fwdZ * (v.halfLength * 0.72),
      v.yaw,
      3
    );
  }

  public repairAtHood(v: VehicleInstance): void {
    v.health = 100;
    v.damageCooldown = 0;
    v.damageVfx.smokeGroup.visible = false;
    this.spawnHoodRepairSparks(v);
  }

  /**
   * Applies an external heavy impact (e.g. T-Rex bite/ram) to a vehicle, reducing HP
   * so it loses top speed until repaired at the hood, without causing a Cretaceous soft-lock.
   */
  public applyPredatorImpact(
    v: VehicleInstance,
    damage: number,
    dirX: number,
    dirZ: number,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  ): boolean {
    if (v.destroyed || v.damageCooldown > 0) return false;
    const minHealth = this.currentEra === 'cretaceous' && v.isDelorean ? 15 : 10;
    v.health = Math.max(minHealth, v.health - damage);
    v.damageCooldown = 0.9;
    v.x = THREE.MathUtils.clamp(v.x + dirX * 2.2, bounds.minX, bounds.maxX);
    v.z = THREE.MathUtils.clamp(v.z + dirZ * 2.2, bounds.minZ, bounds.maxZ);
    v.vy = 3.2;
    v.airborne = true;
    v.speed *= 0.45;
    this.deloreanVfx.spawnElectricSparks(v.x, v.y + 0.35, v.z, v.yaw, 6);
    return true;
  }

  public getDelorean(): VehicleInstance | null {
    for (let i = 0; i < this.vehicles.length; i++) {
      if (this.vehicles[i].isDelorean) return this.vehicles[i];
    }
    return null;
  }

  public getFluxCooldownSec(): number {
    const delorean = this.getDelorean();
    if (!delorean || delorean.timeJumpCooldown <= 0) return 0;
    return Math.ceil(delorean.timeJumpCooldown);
  }

  public isFluxReady(): boolean {
    const delorean = this.getDelorean();
    return Boolean(delorean && !delorean.destroyed && delorean.timeJumpCooldown <= 0);
  }

  public setEra(era: TimeEra): void {
    this.currentEra = era;
    if (era === '1986') {
      this.fluxRechargingInDinoEra = false;
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (era === 'backrooms' || era === 'orbit') {
        v.car.root.visible = false;
      } else if (era === 'cretaceous') {
        v.car.root.visible = v.isDelorean && !v.despawned;
      } else {
        v.car.root.visible = !v.despawned;
      }
    }
  }

  public isKittTurboBoostReady(): boolean {
    const v = this.activeVehicle;
    if (!v || !v.isKitt || v.destroyed || v.airborne) return false;
    return v.turboBoostCooldown <= 0;
  }

  public getEngineLoad(): { active: boolean; speedRatio: number; throttle: number } {
    if (!this.activeVehicle || this.activeVehicle.isBicycle) {
      return { active: false, speedRatio: 0, throttle: 0 };
    }
    return {
      active: true,
      speedRatio: Math.min(1, Math.abs(this.activeVehicle.speed) / MAX_FORWARD_SPEED),
      throttle: Math.abs(this.activeVehicle.speed) > 0.2 ? 1 : 0.2,
    };
  }

  private findNearestByFilter(
    playerPos: THREE.Vector3,
    predicate: (v: VehicleInstance) => boolean
  ): VehicleInstance | null {
    if (this.activeVehicle || this.currentEra === 'backrooms' || this.currentEra === 'orbit') return null;
    let best: VehicleInstance | null = null;
    let bestDistSq = Infinity;

    for (const v of this.vehicles) {
      if (
        v.despawned ||
        (this.currentEra === 'cretaceous' && !v.isDelorean) ||
        Math.abs(playerPos.y - v.y) > 2.4 ||
        !predicate(v)
      ) {
        continue;
      }
      const dx = playerPos.x - v.x;
      const dz = playerPos.z - v.z;
      const d2 = dx * dx + dz * dz;
      const maxRadius = v.isBicycle
        ? BICYCLE_ENTER_RADIUS
        : Math.max(ENTER_RADIUS, v.halfLength + 1.1);
      if (d2 < maxRadius * maxRadius && d2 < bestDistSq) {
        bestDistSq = d2;
        best = v;
      }
    }
    return best;
  }

  public getNearestEnterable(playerPos: THREE.Vector3): VehicleInstance | null {
    return this.findNearestByFilter(
      playerPos,
      (v) => !v.destroyed && !this.remoteControlledIds.has(v.id)
    );
  }

  /**
   * Returns the nearest remotely-driven car (non-bicycle) that the local player can board
   * as a passenger with [F].
   */
  public getNearestPassengerVehicle(
    playerPos: THREE.Vector3
  ): { vehicle: VehicleInstance; driverName: string } | null {
    const v = this.findNearestByFilter(
      playerPos,
      (cand) => !cand.destroyed && !cand.isBicycle && this.remoteControlledIds.has(cand.id)
    );
    if (!v) return null;
    return {
      vehicle: v,
      driverName: this.remoteDriverNames.get(v.id) ?? 'Mitspieler',
    };
  }

  public enterAsPassenger(vehicle: VehicleInstance, currentCameraPos: THREE.Vector3): void {
    this.passengerVehicle = vehicle;
    this.camPosSmoothed.copy(currentCameraPos);
    this.camInitialized = true;
  }

  public exitPassenger(world: World): { x: number; y: number; z: number; yaw: number } | null {
    const v = this.passengerVehicle;
    if (!v) return null;
    this.passengerVehicle = null;

    // Exit cleanly on the right-hand (passenger) side of the vehicle
    const rightX = Math.cos(v.yaw);
    const rightZ = -Math.sin(v.yaw);
    const exitX = THREE.MathUtils.clamp(v.x + rightX * 2.2, world.bounds.minX + 1, world.bounds.maxX - 1);
    const exitZ = THREE.MathUtils.clamp(v.z + rightZ * 2.2, world.bounds.minZ + 1, world.bounds.maxZ - 1);
    const exitY = world.getGroundHeight(exitX, exitZ, v.y);

    return {
      x: exitX,
      y: exitY,
      z: exitZ,
      yaw: v.yaw + Math.PI,
    };
  }

  public getNearestDestroyed(playerPos: THREE.Vector3): VehicleInstance | null {
    return this.findNearestByFilter(playerPos, (v) => v.destroyed);
  }

  public enterVehicle(vehicle: VehicleInstance, currentCameraPos: THREE.Vector3): void {
    if (vehicle.ai) {
      this.traffic.releaseLocksFor(vehicle.id);
      vehicle.ai = undefined;
    }
    this.activeVehicle = vehicle;
    this.camPosSmoothed.copy(currentCameraPos);
    this.camInitialized = true;
    vehicle.car.headlightMat.emissiveIntensity = Math.max(vehicle.baseHeadlightIntensity, 2.1);
  }

  public exitVehicle(world: World): { x: number; y: number; z: number; yaw: number } | null {
    const v = this.activeVehicle;
    if (!v) return null;

    this.activeVehicle = null;
    if (v.isBicycle) {
      v.car.headlightMat.emissiveIntensity = v.baseHeadlightIntensity;
      v.car.taillightMat.emissiveIntensity = v.baseTaillightIntensity;
    } else {
      const keepHeroGlow = v.isDelorean || v.isKitt;
      v.car.headlightMat.emissiveIntensity = keepHeroGlow ? v.baseHeadlightIntensity * 0.85 : 1.4;
      v.car.taillightMat.emissiveIntensity = keepHeroGlow ? v.baseTaillightIntensity * 0.75 : 1.3;
    }
    if (v.car.reverseLightMat) {
      v.car.reverseLightMat.emissiveIntensity = 0.65;
    }

    const leftX = Math.cos(v.yaw);
    const leftZ = -Math.sin(v.yaw);
    const exitDist = v.isBicycle ? 0.85 : 2.1;
    const exitX = THREE.MathUtils.clamp(v.x - leftX * exitDist, world.bounds.minX + 1, world.bounds.maxX - 1);
    const exitZ = THREE.MathUtils.clamp(v.z - leftZ * exitDist, world.bounds.minZ + 1, world.bounds.maxZ - 1);
    const exitY = world.getGroundHeight(exitX, exitZ, v.y);

    return {
      x: exitX,
      y: exitY,
      z: exitZ,
      yaw: v.yaw + Math.PI,
    };
  }

  /**
   * Exports/sells the currently driven vehicle at the Cargo Port:
   * unseats the player, hides the car, and schedules a 75s street respawn
   * for regular traffic & curb-parked vehicles so the city never runs dry.
   */
  public sellActiveVehicle(): void {
    const v = this.activeVehicle;
    if (!v) return;

    this.activeVehicle = null;
    if (v.ai) {
      this.traffic.releaseLocksFor(v.id);
      v.ai = undefined;
    }
    v.speed = 0;
    v.vy = 0;
    v.airborne = false;
    v.steerAngle = 0;
    v.driftSlip = 0;
    v.sirenOn = false;
    v.despawned = true;
    v.car.root.visible = false;
    v.car.headlightMat.emissiveIntensity = 1.4;
    v.car.taillightMat.emissiveIntensity = 1.3;
    if (v.car.reverseLightMat) {
      v.car.reverseLightMat.emissiveIntensity = 0.65;
    }

    if (!v.id.startsWith('car-pcpd-stolen-')) {
      v.exportRespawnTimer = 75.0;
    }
  }

  private respawnExportedVehicle(v: VehicleInstance): void {
    v.despawned = false;
    v.destroyed = false;
    v.burnedOut = false;
    v.destroyedElapsed = 0;
    v.health = 100;
    v.damageCooldown = 0;
    v.speed = 0;
    v.vy = 0;
    v.airborne = false;
    v.steerAngle = 0;
    v.driftSlip = 0;
    v.sirenOn = false;
    v.damageVfx.smokeGroup.visible = false;
    v.damageVfx.fireGroup.visible = false;

    if (v.initialTrafficSpec) {
      const init = createTrafficAgentTransform(v.initialTrafficSpec);
      v.x = init.x;
      v.y = 0;
      v.z = init.z;
      v.yaw = init.yaw;
      v.ai = init.ai;
    } else {
      v.x = v.spawnX;
      v.y = v.spawnY;
      v.z = v.spawnZ;
      v.yaw = v.spawnYaw;
    }
    v.car.root.position.set(v.x, v.y, v.z);
    v.car.root.rotation.set(0, v.yaw, 0);
    v.car.root.visible = this.currentEra === '1986';
  }

  /**
   * Captures up to 3 vehicles currently parked on the Cliffside Villa forecourt
   * so they persist across reloads and player profile switches.
   */
  public captureVillaParkedVehicles(): SavedVillaVehicle[] {
    const saved: SavedVillaVehicle[] = [];
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (
        v.despawned ||
        v.destroyed ||
        v.isBicycle ||
        v.id === 'car-villa-stinger' ||
        v.id.startsWith('car-pcpd-stolen-')
      ) {
        continue;
      }
      if (
        v.x >= VILLA_SAVE_PARKING_BOUNDS.minX &&
        v.x <= VILLA_SAVE_PARKING_BOUNDS.maxX &&
        v.z >= VILLA_SAVE_PARKING_BOUNDS.minZ &&
        v.z <= VILLA_SAVE_PARKING_BOUNDS.maxZ
      ) {
        saved.push({
          vehicleId: v.id,
          x: Math.round(v.x * 100) / 100,
          z: Math.round(v.z * 100) / 100,
          yaw: Math.round(v.yaw * 1000) / 1000,
          primaryPaintHex: v.lastPaintPrimaryHex,
          health: Math.round(v.health),
        });
        if (saved.length >= 3) break;
      }
    }
    return saved;
  }

  /**
   * Restores vehicles saved in a player profile onto the Cliffside Villa forecourt bays,
   * returning any previously parked cars from another profile back to their home spawns first.
   */
  public applyVillaSavedVehicles(saved: readonly SavedVillaVehicle[], world: World): void {
    const savedIds = new Set(saved.map((s) => s.vehicleId));
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (
        v.id !== 'car-villa-stinger' &&
        !savedIds.has(v.id) &&
        v.x >= VILLA_SAVE_PARKING_BOUNDS.minX &&
        v.x <= VILLA_SAVE_PARKING_BOUNDS.maxX &&
        v.z >= VILLA_SAVE_PARKING_BOUNDS.minZ &&
        v.z <= VILLA_SAVE_PARKING_BOUNDS.maxZ
      ) {
        this.respawnExportedVehicle(v);
      }
    }

    for (let i = 0; i < saved.length; i++) {
      const entry = saved[i];
      const v = this.vehicles.find((cand) => cand.id === entry.vehicleId);
      if (!v || v.isBicycle) continue;
      if (v.ai) {
        this.traffic.releaseLocksFor(v.id);
        v.ai = undefined;
      }
      v.despawned = false;
      v.destroyed = false;
      v.burnedOut = false;
      v.destroyedElapsed = 0;
      v.speed = 0;
      v.vy = 0;
      v.airborne = false;
      v.steerAngle = 0;
      v.driftSlip = 0;
      v.health = entry.health ?? 100;
      v.x = entry.x;
      v.z = entry.z;
      v.y = world.getGroundHeight(entry.x, entry.z);
      v.yaw = entry.yaw;
      if (entry.primaryPaintHex !== undefined && v.car.primaryPaintMat) {
        v.car.primaryPaintMat.color.setHex(entry.primaryPaintHex);
        v.car.primaryPaintMat.needsUpdate = true;
        v.lastPaintPrimaryHex = entry.primaryPaintHex;
      }
      v.car.root.position.set(v.x, v.y, v.z);
      v.car.root.rotation.set(0, v.yaw, 0);
      v.car.root.visible = this.currentEra === '1986';
    }
  }

  private readonly minimapMarkerPool: MinimapVehicleMarker[] = [];
  private readonly activeMinimapMarkers: MinimapVehicleMarker[] = [];
  private readonly remoteControlledIds = new Set<string>();
  private readonly remoteDriverNames = new Map<string, string>();
  private readonly remoteRadioIndices = new Map<string, number>();
  private readonly vehicleById = new Map<string, VehicleInstance>();
  private passengerVehicle: VehicleInstance | null = null;
  private remoteTrafficMode = false;
  private readonly remoteTrafficTargets = new Map<
    string,
    { x: number; z: number; yaw: number; speed: number; steer: number; ageSec: number }
  >();
  private readonly trafficSnapshotOut: NetTrafficCarTuple[] = [];

  public setRemoteTrafficMode(enabled: boolean): void {
    if (this.remoteTrafficMode === enabled) return;
    this.remoteTrafficMode = enabled;
    if (!enabled) {
      this.remoteTrafficTargets.clear();
    }
  }

  /** Packs all active host-simulated AI traffic vehicles into compact tuples for multiplayer broadcast. */
  public getTrafficSnapshot(): readonly NetTrafficCarTuple[] {
    let count = 0;
    if (this.currentEra !== '1986') {
      this.trafficSnapshotOut.length = 0;
      return this.trafficSnapshotOut;
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.ai || v.despawned || v === this.activeVehicle || this.remoteControlledIds.has(v.id)) {
        continue;
      }
      const rx = Math.round(v.x * 100) / 100;
      const rz = Math.round(v.z * 100) / 100;
      const ryaw = Math.round(v.yaw * 1000) / 1000;
      const rspd = Math.round(v.speed * 100) / 100;
      const rstr = Math.round(v.steerAngle * 1000) / 1000;
      let tuple = this.trafficSnapshotOut[count];
      if (!tuple) {
        tuple = [v.id, rx, rz, ryaw, rspd, rstr];
        this.trafficSnapshotOut[count] = tuple;
      } else {
        tuple[0] = v.id;
        tuple[1] = rx;
        tuple[2] = rz;
        tuple[3] = ryaw;
        tuple[4] = rspd;
        tuple[5] = rstr;
      }
      count++;
    }
    this.trafficSnapshotOut.length = count;
    return this.trafficSnapshotOut;
  }

  /** Stores incoming host AI traffic positions on non-host multiplayer clients. */
  public applyRemoteTrafficSnapshot(cars: readonly NetTrafficCarTuple[]): void {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!Array.isArray(c) || c.length < 6) continue;
      const id = c[0];
      let target = this.remoteTrafficTargets.get(id);
      if (!target) {
        target = { x: c[1], z: c[2], yaw: c[3], speed: c[4], steer: c[5], ageSec: 0 };
        this.remoteTrafficTargets.set(id, target);
      } else {
        target.x = c[1];
        target.z = c[2];
        target.yaw = c[3];
        target.speed = c[4];
        target.steer = c[5];
        target.ageSec = 0;
      }
    }
  }

  /**
   * Applies smoothly interpolated transforms and visual state for vehicles currently
   * driven by remote multiplayer peers, pausing local AI traffic on those vehicles.
   */
  public syncRemoteVehicles(remoteVehicles: readonly NetVehicleState[]): void {
    this.remoteControlledIds.clear();
    this.remoteDriverNames.clear();
    this.remoteRadioIndices.clear();
    if (remoteVehicles.length === 0) return;

    if (this.vehicleById.size !== this.vehicles.length) {
      this.vehicleById.clear();
      for (let i = 0; i < this.vehicles.length; i++) {
        const veh = this.vehicles[i];
        this.vehicleById.set(veh.id, veh);
      }
    }

    // RemotePlayerManager already outputs smoothly interpolated snapshot poses — apply directly (no double-smoothing lag!)
    for (let i = 0; i < remoteVehicles.length; i++) {
      const rv = remoteVehicles[i];
      const v = this.vehicleById.get(rv.id);
      if (!v || v === this.activeVehicle) continue;

      this.remoteControlledIds.add(v.id);
      if (rv.driverName) {
        this.remoteDriverNames.set(v.id, rv.driverName);
      }
      if (typeof rv.radioIdx === 'number' && Number.isFinite(rv.radioIdx)) {
        this.remoteRadioIndices.set(v.id, rv.radioIdx);
      }
      if (v.ai) {
        this.traffic.releaseLocksFor(v.id);
        v.ai = undefined;
      }
      if (v.despawned) {
        v.despawned = false;
        v.car.root.visible = this.currentEra === '1986' || (this.currentEra === 'cretaceous' && v.isDelorean);
      }

      v.x = rv.x;
      v.y = rv.y;
      v.z = rv.z;
      v.yaw = rv.yaw;
      v.speed = rv.speed;
      v.steerAngle = rv.steerAngle;
      v.sirenOn = rv.sirenOn;
      v.airborne = rv.airborne;
      v.vy = 0;
      v.crankAngle = rv.crankAngle;
      v.bikeLean = rv.bikeLean;
      v.health = rv.health;
      v.destroyed = rv.destroyed;

      if (
        typeof rv.paintPrimaryHex === 'number' &&
        rv.paintPrimaryHex !== v.lastPaintPrimaryHex &&
        v.car.primaryPaintMat
      ) {
        v.car.primaryPaintMat.color.setHex(rv.paintPrimaryHex);
        v.car.primaryPaintMat.needsUpdate = true;
        v.lastPaintPrimaryHex = rv.paintPrimaryHex;
      }
      if (
        typeof rv.paintSecondaryHex === 'number' &&
        rv.paintSecondaryHex !== v.lastPaintSecondaryHex &&
        v.car.secondaryPaintMat
      ) {
        v.car.secondaryPaintMat.color.setHex(rv.paintSecondaryHex);
        v.car.secondaryPaintMat.needsUpdate = true;
        v.lastPaintSecondaryHex = rv.paintSecondaryHex;
      }

      if (!v.destroyed) {
        v.car.headlightMat.emissiveIntensity = Math.max(v.baseHeadlightIntensity, 2.1);
        v.car.taillightMat.emissiveIntensity = rv.speed < -0.2 ? 1.8 : v.baseTaillightIntensity;
      }
    }
  }

  public getMinimapMarkers(): MinimapVehicleMarker[] {
    this.activeMinimapMarkers.length = 0;
    let poolIdx = 0;
    if (this.currentEra === 'backrooms' || this.currentEra === 'orbit') return [];
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.despawned || (this.currentEra === 'cretaceous' && !v.isDelorean)) continue;
      let marker = this.minimapMarkerPool[poolIdx];
      if (!marker) {
        marker = { x: 0, z: 0, yaw: 0, active: false, isBicycle: false };
        this.minimapMarkerPool.push(marker);
      }
      marker.x = v.x;
      marker.z = v.z;
      marker.yaw = v.yaw;
      marker.active = v === this.activeVehicle;
      marker.isBicycle = v.isBicycle;
      this.activeMinimapMarkers.push(marker);
      poolIdx++;
    }
    return this.activeMinimapMarkers;
  }

  private applyBurnedOutChar(v: VehicleInstance): void {
    v.car.root.traverse((obj) => {
      if (obj === v.damageVfx.smokeGroup || obj === v.damageVfx.fireGroup) return;
      if (obj.parent === v.damageVfx.smokeGroup || obj.parent === v.damageVfx.fireGroup) return;
      if (obj instanceof THREE.Mesh) {
        obj.material = this.charredMat;
      }
    });
  }

  private pickTimeJumpDestination(currentX: number, currentZ: number): TimeJumpDestination {
    let first: TimeJumpDestination = TIME_JUMP_DESTINATIONS[0];
    let second: TimeJumpDestination = TIME_JUMP_DESTINATIONS[1];
    let firstDistSq = -1;
    let secondDistSq = -1;

    for (const dest of TIME_JUMP_DESTINATIONS) {
      const dx = dest.x - currentX;
      const dz = dest.z - currentZ;
      const d2 = dx * dx + dz * dz;
      if (d2 > firstDistSq) {
        second = first;
        secondDistSq = firstDistSq;
        first = dest;
        firstDistSq = d2;
      } else if (d2 > secondDistSq) {
        second = dest;
        secondDistSq = d2;
      }
    }

    return Math.random() < 0.65 ? first : second;
  }

  public update(
    dt: number,
    elapsed: number,
    input: InputState,
    world: World,
    camera: THREE.PerspectiveCamera,
    callbacks?: VehicleUpdateCallbacks,
    vrRig?: THREE.Group,
    vrSeatPose?: VrSeatPose
  ): void {
    const stepDt = Math.min(dt, 0.05);

    for (const v of this.vehicles) {
      if (v.despawned) {
        if (v.exportRespawnTimer > 0 && this.currentEra === '1986') {
          v.exportRespawnTimer = Math.max(0, v.exportRespawnTimer - stepDt);
          if (v.exportRespawnTimer === 0) {
            const refX = this.activeVehicle
              ? this.activeVehicle.x
              : (callbacks?.playerPos?.x ?? 0);
            const refZ = this.activeVehicle
              ? this.activeVehicle.z
              : (callbacks?.playerPos?.z ?? 0);
            const dx = refX - v.spawnX;
            const dz = refZ - v.spawnZ;
            if (dx * dx + dz * dz >= 55 * 55) {
              this.respawnExportedVehicle(v);
            } else {
              v.exportRespawnTimer = 6.0;
            }
          }
        }
        continue;
      }
      if (this.currentEra === 'cretaceous' && !v.isDelorean) continue;

      if (this.updateDestroyedLifecycle(v, stepDt)) {
        continue;
      }

      const isActive = v === this.activeVehicle && !v.destroyed;
      const isRemoteControlled = !isActive && this.remoteControlledIds.has(v.id);
      if (v.isPolice) {
        if (isActive) {
          if (input.sprint && !this.prevSirenKeyDown) {
            v.sirenOn = !v.sirenOn;
          }
          this.prevSirenKeyDown = input.sprint;
        }
        updatePoliceLightbar(v.car, v.sirenOn && !v.destroyed, elapsed);
      }
      if (v.timeJumpCooldown > 0) {
        const prevCd = v.timeJumpCooldown;
        v.timeJumpCooldown = Math.max(0, v.timeJumpCooldown - stepDt);
        if (
          v.isDelorean &&
          prevCd > 0 &&
          v.timeJumpCooldown === 0 &&
          this.fluxRechargingInDinoEra
        ) {
          this.fluxRechargingInDinoEra = false;
          callbacks?.onFluxReady?.();
        }
      }
      if (v.damageCooldown > 0) v.damageCooldown = Math.max(0, v.damageCooldown - stepDt);
      if (v.turboBoostCooldown > 0) {
        v.turboBoostCooldown = Math.max(0, v.turboBoostCooldown - stepDt);
      }
      if (v.turboBoostFlashTimer > 0) {
        v.turboBoostFlashTimer = Math.max(0, v.turboBoostFlashTimer - stepDt);
      }
      if (v.bellCooldown > 0) {
        v.bellCooldown = Math.max(0, v.bellCooldown - stepDt);
      }

      if (isRemoteControlled) {
        // Position, velocity, steering & elevation are driven smoothly by syncRemoteVehicles()
      } else if (v.ai && !isActive) {
        if (this.remoteTrafficMode) {
          const t = this.remoteTrafficTargets.get(v.id);
          if (t) {
            if (t.ageSec < 0.45) {
              const predDt = Math.min(stepDt, 0.45 - t.ageSec);
              t.ageSec += stepDt;
              if (Math.abs(t.speed) > 0.08) {
                t.x += Math.sin(t.yaw) * t.speed * predDt;
                t.z += Math.cos(t.yaw) * t.speed * predDt;
              }
            }
            const dx = t.x - v.x;
            const dz = t.z - v.z;
            if (dx * dx + dz * dz > 24 * 24) {
              v.x = t.x;
              v.z = t.z;
              v.yaw = t.yaw;
            } else {
              const alpha = 1 - Math.exp(-12 * stepDt);
              v.x += dx * alpha;
              v.z += dz * alpha;
              v.yaw = wrapAngle(v.yaw + wrapAngle(t.yaw - v.yaw) * alpha);
            }
            v.speed = THREE.MathUtils.lerp(v.speed, t.speed, 1 - Math.exp(-12 * stepDt));
            v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, t.steer, 1 - Math.exp(-12 * stepDt));
          }
        } else {
          this.traffic.updateAgent(v, this.vehicles, stepDt, callbacks?.playerPos);
        }
      } else if (isActive && this.controlLocked) {
        // Externally driven (e.g. Pay 'n' Spray automated bay sequence)
        v.car.taillightMat.emissiveIntensity = v.baseTaillightIntensity;
        if (v.car.reverseLightMat) {
          v.car.reverseLightMat.emissiveIntensity = v.speed < -0.2 ? 2.6 : 0.65;
        }
      } else if (v.isBicycle) {
        this.updateBicycleControls(v, isActive, stepDt, input, callbacks?.onBikeBell);
        this.updateMovementAndCollision(v, stepDt, world, callbacks?.onCrash);
      } else {
        this.updateDrivingControls(v, isActive, stepDt, input);
        this.updateMovementAndCollision(v, stepDt, world, callbacks?.onCrash);
      }

      const groundY = world.getGroundHeight(v.x, v.z, v.y);
      if (!isRemoteControlled) {
        // Hug smooth downhill road grades cleanly without micro-hopping
        if (!v.airborne && v.vy <= 0 && v.y > groundY && v.y - groundY <= 0.36) {
          v.y = groundY;
          v.vy = 0;
        }
        if (v.airborne || v.vy > 0 || v.y > groundY + 0.01) {
          v.vy -= VEHICLE_GRAVITY * stepDt;
          v.y += v.vy * stepDt;
          v.airTime += stepDt;
          if (v.y <= groundY) {
            v.y = groundY;
            v.vy = 0;
            const completedStunt = v.airborne && v.airTime >= 0.45;
            v.airborne = false;
            v.airTime = 0;
            if (completedStunt && v.isKitt && isActive) {
              callbacks?.onKittStunt?.();
            }
          }
        } else {
          v.y = groundY;
          v.vy = 0;
          v.airborne = false;
          v.airTime = 0;
        }
      }
      const isAirborne = v.airborne || Math.abs(v.y - groundY) > 0.15;

      if (v.isDelorean) {
        this.updateDeloreanMechanics(
          v,
          isActive,
          isAirborne,
          groundY,
          stepDt,
          elapsed,
          input,
          world,
          callbacks?.onTimeJump
        );
      }

      if (v.isKitt) {
        this.updateKittMechanics(v, isActive, stepDt, elapsed, input, callbacks);
      }

      v.car.root.position.set(v.x, v.y, v.z);
      v.car.root.rotation.order = 'YXZ';
      v.car.root.rotation.y = v.yaw;
      let slopePitch = 0;
      if (!v.airborne && (v.z > 240.0 || isInsideParkingGarageFootprint(v.x, v.z))) {
        const sinY = Math.sin(v.yaw);
        const cosY = Math.cos(v.yaw);
        const aheadY = world.getGroundHeight(v.x + sinY * 1.8, v.z + cosY * 1.8, v.y);
        const behindY = world.getGroundHeight(v.x - sinY * 1.8, v.z - cosY * 1.8, v.y);
        if (Math.abs(aheadY - behindY) < 1.35) {
          slopePitch = -Math.atan2(aheadY - behindY, 3.6);
        }
      }
      const targetPitch = v.airborne
        ? THREE.MathUtils.clamp(-v.vy * 0.024, -0.22, 0.2)
        : slopePitch;
      v.car.root.rotation.x = THREE.MathUtils.lerp(
        v.car.root.rotation.x,
        targetPitch,
        Math.min(1, stepDt * 12)
      );

      if (v.isBicycle) {
        this.updateBicycleVisuals(v, isActive, stepDt, input);
        updateWheelSpinAndSteer(v.car, v.speed, stepDt, v.wheelRadius, v.steerAngle, 1.0);
      } else {
        this.updateDamageVfx(v, elapsed);
        updateWheelSpinAndSteer(v.car, v.speed, stepDt, v.wheelRadius, v.steerAngle, 0.85);
      }
    }

    this.deloreanVfx.update(stepDt, elapsed);
    this.kittVfx.update(stepDt);

    const cameraVehicle = this.activeVehicle ?? this.passengerVehicle;
    if (cameraVehicle) {
      if (vrRig) {
        this.syncVrHiddenCar(cameraVehicle.car);
        this.updateVrCockpitRig(cameraVehicle, vrRig, vrSeatPose);
        if (this.passengerVehicle && !this.activeVehicle) {
          // Shift VR rig 0.42 m to the passenger seat on the vehicle's right side
          vrRig.position.x += Math.cos(cameraVehicle.yaw) * 0.42;
          vrRig.position.z -= Math.sin(cameraVehicle.yaw) * 0.42;
        }
      } else {
        this.syncVrHiddenCar(null);
        this.updateChaseCamera(stepDt, cameraVehicle, camera);
      }
    } else {
      this.syncVrHiddenCar(null);
    }
  }

  /** Returns true if the vehicle despawned this tick and should skip further updates. */
  private updateDestroyedLifecycle(v: VehicleInstance, stepDt: number): boolean {
    if (!v.destroyed) return false;
    v.destroyedElapsed += stepDt;
    if (!v.burnedOut && v.destroyedElapsed >= BURN_DURATION_SEC) {
      v.burnedOut = true;
      v.damageVfx.fireGroup.visible = false;
      this.applyBurnedOutChar(v);
    }
    if (v.destroyedElapsed >= WRECK_DESPAWN_SEC) {
      v.despawned = true;
      v.car.root.visible = false;
      return true;
    }
    return false;
  }

  private updateBicycleControls(
    v: VehicleInstance,
    isActive: boolean,
    stepDt: number,
    input: InputState,
    onBikeBell?: () => void
  ): void {
    if (!isActive) {
      const drag = 6.5 * stepDt;
      v.speed = Math.abs(v.speed) <= drag ? 0 : v.speed - Math.sign(v.speed) * drag;
      v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, 0.12, Math.min(1, stepDt * 5));
      v.driftSlip = 0;
      return;
    }

    const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    // [Shift] rings the brass dome bell (edge-triggered) and engages standing sprint cadence!
    if (input.sprint && !this.prevBikeBellKeyDown && v.bellCooldown <= 0) {
      v.bellCooldown = 0.48;
      onBikeBell?.();
    }
    this.prevBikeBellKeyDown = input.sprint;

    // [Leertaste] Bunny-Hop while grounded
    if (input.jump && !this.prevBikeHopKeyDown && !v.airborne) {
      v.vy = BICYCLE_HOP_VY;
      v.airborne = true;
      v.airTime = 0;
    }
    this.prevBikeHopKeyDown = input.jump;

    const pedalAccel = input.sprint ? 15.8 : 11.2;
    const maxFwd = input.sprint ? BICYCLE_SPRINT_SPEED : BICYCLE_CRUISE_SPEED;

    if (throttle > 0) {
      v.speed += (v.speed < 0 ? 22.0 : pedalAccel) * stepDt;
      if (v.speed > maxFwd) {
        v.speed = Math.max(maxFwd, v.speed - 6.0 * stepDt);
      }
    } else if (throttle < 0) {
      v.speed -= (v.speed > 0.25 ? 24.0 : 7.5) * stepDt;
    } else {
      const coastDrag = 2.35 * stepDt;
      v.speed = Math.abs(v.speed) <= coastDrag ? 0 : v.speed - Math.sign(v.speed) * coastDrag;
    }

    v.speed = THREE.MathUtils.clamp(v.speed, BICYCLE_REVERSE_SPEED, BICYCLE_SPRINT_SPEED);

    const dynamoGlow = THREE.MathUtils.clamp(Math.abs(v.speed) * 0.22, 0.45, 2.0);
    v.car.headlightMat.emissiveIntensity = dynamoGlow;
    v.car.taillightMat.emissiveIntensity = throttle < 0 && v.speed > 0.4 ? 1.85 : 0.95;

    const targetSteer = steerInput * 0.62;
    v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, targetSteer, Math.min(1, stepDt * 12));

    const speedFactor = Math.min(1, Math.abs(v.speed) / 2.2);
    const reverseSign = v.speed >= -0.05 ? 1 : -1;
    v.yaw += v.steerAngle * 2.95 * speedFactor * reverseSign * stepDt;
    v.driftSlip = 0;
  }

  private updateBicycleVisuals(
    v: VehicleInstance,
    isActive: boolean,
    stepDt: number,
    input: InputState
  ): void {
    // Freewheel crankset: spins briskly while pedaling forward, coasts stationary when gliding, reverses when backing up
    if (isActive && input.forward && v.speed > 0.05) {
      const cadenceMult = input.sprint ? 1.18 : 1.0;
      v.crankAngle =
        (v.crankAngle + ((v.speed * stepDt) / (v.wheelRadius * 1.65)) * cadenceMult) %
        (Math.PI * 2);
    } else if (v.speed < -0.05) {
      v.crankAngle =
        (v.crankAngle + (v.speed * stepDt) / (v.wheelRadius * 1.65)) % (Math.PI * 2);
    }

    if (v.car.crankPivot) {
      v.car.crankPivot.rotation.x = v.crankAngle;
    }
    if (v.car.pedalPivots) {
      for (let i = 0; i < v.car.pedalPivots.length; i++) {
        v.car.pedalPivots[i].rotation.x = -v.crankAngle;
      }
    }

    // Fold kickstand cleanly up along chainstay while riding; deploy down while parked
    if (v.car.kickstandPivot) {
      const ksRate = Math.min(1, stepDt * 12);
      const targetKsX = isActive ? -1.18 : 0;
      const targetKsZ = isActive ? -0.35 : 0;
      v.car.kickstandPivot.rotation.x = THREE.MathUtils.lerp(
        v.car.kickstandPivot.rotation.x,
        targetKsX,
        ksRate
      );
      v.car.kickstandPivot.rotation.z = THREE.MathUtils.lerp(
        v.car.kickstandPivot.rotation.z,
        targetKsZ,
        ksRate
      );
    }

    // Natural two-wheel banking lean into corners while riding, or subtle kickstand rest tilt while parked
    const speedLeanFactor = Math.min(1, Math.abs(v.speed) / 6.5);
    const targetLean = isActive
      ? -v.steerAngle * speedLeanFactor * 0.42
      : Math.abs(v.speed) < 0.1
        ? 0.085
        : 0;
    v.bikeLean = THREE.MathUtils.lerp(v.bikeLean, targetLean, Math.min(1, stepDt * 10));
    v.car.root.rotation.z = v.bikeLean;
  }

  private updateDrivingControls(
    v: VehicleInstance,
    isActive: boolean,
    stepDt: number,
    input: InputState
  ): void {
    if (!isActive) {
      const drag = 10 * stepDt;
      v.speed = Math.abs(v.speed) <= drag ? 0 : v.speed - Math.sign(v.speed) * drag;
      v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, 0, Math.min(1, stepDt * 6));
      v.driftSlip = THREE.MathUtils.lerp(v.driftSlip, 0, Math.min(1, stepDt * 6));
      return;
    }

    const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const steerInput =
      input.steerAnalog !== undefined
        ? THREE.MathUtils.clamp(input.steerAnalog, -1, 1)
        : (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const handbrake = input.handbrake;
    // Any crash damage (< 100% HP) caps engine power below 88 MPH until repaired at the hood!
    const healthPerf = v.health >= 100 ? 1.0 : 0.56 + 0.34 * (v.health / 100);

    if (throttle > 0) {
      v.speed += (v.speed < 0 ? BRAKE_DECEL : ENGINE_ACCEL * healthPerf) * stepDt;
    } else if (throttle < 0) {
      v.speed -= (v.speed > 0.3 ? BRAKE_DECEL : ENGINE_ACCEL * 0.65 * healthPerf) * stepDt;
    } else {
      const drag = COAST_DRAG * stepDt;
      v.speed = Math.abs(v.speed) <= drag ? 0 : v.speed - Math.sign(v.speed) * drag;
    }

    if (handbrake) {
      const hbDrag = 14.0 * stepDt;
      v.speed = Math.abs(v.speed) <= hbDrag ? 0 : v.speed - Math.sign(v.speed) * hbDrag;
    }

    const maxForward =
      v.isKitt && (v.airborne || v.turboBoostFlashTimer > 0)
        ? MAX_FORWARD_SPEED * KITT_TURBO_BOOST_SPEED_CAP_MULT
        : MAX_FORWARD_SPEED * healthPerf;
    v.speed = THREE.MathUtils.clamp(v.speed, MAX_REVERSE_SPEED, maxForward);

    const braking = (throttle < 0 && v.speed > 0.5) || handbrake;
    v.car.taillightMat.emissiveIntensity = braking
      ? Math.max(v.baseTaillightIntensity * 1.4, 2.4)
      : v.baseTaillightIntensity;

    if (v.car.reverseLightMat) {
      v.car.reverseLightMat.emissiveIntensity = v.speed < -0.2 ? 2.6 : 0.65;
    }

    const targetSteer = steerInput * 0.52;
    v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, targetSteer, Math.min(1, stepDt * 10));

    const speedFactor = Math.min(1, Math.abs(v.speed) / 4.5);
    const reverseSign = v.speed >= -0.05 ? 1 : -1;
    const turnRate = (handbrake ? 3.2 : 2.25) * speedFactor * reverseSign;
    v.yaw += v.steerAngle * turnRate * stepDt;

    const targetSlip = handbrake && Math.abs(v.speed) > 6 ? steerInput * 0.28 : 0;
    v.driftSlip = THREE.MathUtils.lerp(v.driftSlip, targetSlip, Math.min(1, stepDt * 7));
  }

  private updateMovementAndCollision(
    v: VehicleInstance,
    stepDt: number,
    world: World,
    onCrash?: (event: VehicleCrashEvent) => void
  ): void {
    if (Math.abs(v.speed) <= 0.005) return;

    const moveAngle = v.yaw - v.driftSlip;
    const nx = v.x + Math.sin(moveAngle) * v.speed * stepDt;
    const nz = v.z + Math.cos(moveAngle) * v.speed * stepDt;

    const pad = v.halfLength + v.radius + 2.5;
    const localVehicleColliders = world.queryVehicleColliders(
      nx - pad,
      nx + pad,
      nz - pad,
      nz + pad,
      this.nearbyVehicleColliders
    );

    const col = resolveVehicleCollision(
      nx,
      nz,
      v.yaw,
      v.halfLength,
      v.radius,
      localVehicleColliders,
      world.vehicleBounds,
      v.y
    );

    v.x = col.x;
    v.z = col.z;

    let hitObstacle = col.collided;
    let hitNx = col.collided ? col.normalX : 0;
    let hitNz = col.collided ? col.normalZ : 0;
    const impactSpeed = Math.abs(v.speed);

    for (const other of this.vehicles) {
      if (
        other === v ||
        other.despawned ||
        (this.currentEra === 'cretaceous' && !other.isDelorean) ||
        Math.abs(v.y - other.y) > 2.4
      ) {
        continue;
      }
      const dx = v.x - other.x;
      const dz = v.z - other.z;
      const minDist = v.radius + other.radius + 1.05;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 1e-6) {
        const dist = Math.sqrt(dSq);
        const push = minDist - dist;
        const nxVeh = dx / dist;
        const nzVeh = dz / dist;
        v.x += nxVeh * push;
        v.z += nzVeh * push;
        hitNx += nxVeh;
        hitNz += nzVeh;
        hitObstacle = true;
      }
    }

    if (!hitObstacle) return;

    if (v.isBicycle) {
      v.speed *= 0.68;
      return;
    }

    // Compute true normal impact speed (head-on vs shallow roadside graze)
    const normalLen = Math.hypot(hitNx, hitNz);
    let normalImpact = impactSpeed;
    if (normalLen > 1e-5) {
      const invLen = 1 / normalLen;
      const velX = Math.sin(moveAngle) * v.speed;
      const velZ = Math.cos(moveAngle) * v.speed;
      normalImpact = Math.max(0, -(velX * hitNx * invLen + velZ * hitNz * invLen));
    }
    const impactRatio = impactSpeed > 0.01 ? THREE.MathUtils.clamp(normalImpact / impactSpeed, 0, 1) : 1;

    // Shallow curb/roadside scrapes (< 8.5 m/s normal impact) glide cleanly without crash damage
    if (normalImpact >= 8.5 && v.damageCooldown <= 0 && !v.destroyed) {
      const damage = Math.max(
        4,
        Math.round(Math.min(82, Math.pow((normalImpact - 7.5) * 1.15, 1.38)))
      );
      const minHealth = this.currentEra === 'cretaceous' && v.isDelorean ? 15 : 0;
      v.health = Math.max(minHealth, v.health - damage);
      v.damageCooldown = 0.65;
      const justDestroyed = v.health <= 0;
      if (justDestroyed) {
        v.destroyed = true;
        v.speed = 0;
        v.vy = 0;
        v.airborne = false;
        v.car.headlightMat.emissiveIntensity = 0;
        v.car.taillightMat.emissiveIntensity = 0;
        if (v.car.reverseLightMat) v.car.reverseLightMat.emissiveIntensity = 0;
        if (v.car.scannerLeds) {
          for (const led of v.car.scannerLeds) {
            (led.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
          }
        }
      }
      onCrash?.({ vehicle: v, damage, justDestroyed });
    }

    // Smooth wall-sliding speed retention: grazing keeps ~85-96% speed, frontal hits slow down cleanly
    const speedKeep = THREE.MathUtils.clamp(0.96 - impactRatio * 0.52, 0.44, 0.96);
    v.speed *= speedKeep;
  }

  private updateDeloreanMechanics(
    v: VehicleInstance,
    isActive: boolean,
    isAirborne: boolean,
    groundY: number,
    stepDt: number,
    elapsed: number,
    input: InputState,
    world: World,
    onTimeJump?: (targetEra: TimeEra) => void
  ): void {
    const speedRatio = Math.max(0, v.speed) / MAX_FORWARD_SPEED;

    if (v.car.fluxMat) {
      if (speedRatio >= TIME_JUMP_SPEED_RATIO) {
        v.car.fluxMat.emissiveIntensity = 3.2 + Math.sin(elapsed * 26) * 0.8;
      } else if (speedRatio >= FIRE_TRAIL_SPEED_RATIO) {
        v.car.fluxMat.emissiveIntensity = 2.6;
      } else {
        v.car.fluxMat.emissiveIntensity = 2.2;
      }
    }

    if (speedRatio >= FIRE_TRAIL_SPEED_RATIO && !isAirborne) {
      v.fireTrailTimer -= stepDt;
      while (v.fireTrailTimer <= 0) {
        v.fireTrailTimer += FIRE_TRAIL_INTERVAL;
        this.deloreanVfx.spawnFireTrailPair(v.x, groundY, v.z, v.yaw, 1.45, false);
      }
    } else {
      v.fireTrailTimer = 0;
    }

    if (speedRatio >= TIME_JUMP_SPEED_RATIO) {
      v.lightningTimer -= stepDt;
      while (v.lightningTimer <= 0) {
        v.lightningTimer += LIGHTNING_INTERVAL;
        const arcCount = Math.random() < 0.5 ? 1 : 2;
        for (let a = 0; a < arcCount; a++) {
          this.deloreanVfx.spawnLightningArc(v.x, v.y, v.z, v.yaw, 1.0);
        }
        this.deloreanVfx.spawnElectricSparks(v.x, v.y, v.z, v.yaw, 3);
      }
    } else {
      v.lightningTimer = 0;
    }

    if (
      isActive &&
      input.sprint &&
      v.health >= 100 &&
      speedRatio >= TIME_JUMP_SPEED_RATIO &&
      !isAirborne &&
      v.timeJumpCooldown <= 0
    ) {
      this.executeDeloreanTimeJump(v, groundY, world, onTimeJump);
    }
  }

  private executeDeloreanTimeJump(
    v: VehicleInstance,
    groundY: number,
    world: World,
    onTimeJump?: (targetEra: TimeEra) => void
  ): void {
    this.deloreanVfx.spawnTimeJumpBurst(v.x, groundY, v.z, v.yaw, 6, 8, true);

    const nextEra: TimeEra = this.currentEra === '1986' ? 'cretaceous' : '1986';
    world.setEra(nextEra);
    this.setEra(nextEra);

    const dest =
      nextEra === 'cretaceous'
        ? CRETACEOUS_LANDING_SPAWN
        : this.pickTimeJumpDestination(v.x, v.z);
    const arrivalGroundY = world.getGroundHeight(dest.x, dest.z);
    v.x = dest.x;
    v.y = arrivalGroundY;
    v.z = dest.z;
    v.yaw = dest.yaw;
    v.vy = 0;
    v.airborne = false;
    v.airTime = 0;
    v.speed = TIME_JUMP_ROLLOUT_SPEED;
    v.steerAngle = 0;
    v.driftSlip = 0;
    v.timeJumpCooldown =
      nextEra === 'cretaceous' ? CRETACEOUS_FLUX_COOLDOWN : TIME_JUMP_COOLDOWN;
    this.fluxRechargingInDinoEra = nextEra === 'cretaceous';
    v.fireTrailTimer = FIRE_TRAIL_INTERVAL;
    v.lightningTimer = LIGHTNING_INTERVAL;
    this.camInitialized = false;

    this.deloreanVfx.spawnTimeJumpBurst(v.x, arrivalGroundY, v.z, v.yaw, 5, 6, true);
    onTimeJump?.(nextEra);
  }

  private executeKittTurboBoost(
    v: VehicleInstance,
    callbacks?: VehicleUpdateCallbacks
  ): void {
    v.vy = KITT_TURBO_BOOST_VY;
    v.airborne = true;
    v.airTime = 0;
    const maxBoostSpeed = MAX_FORWARD_SPEED * KITT_TURBO_BOOST_SPEED_CAP_MULT;
    v.speed = Math.min(
      maxBoostSpeed,
      Math.max(KITT_TURBO_BOOST_MIN_SPEED, v.speed + KITT_TURBO_BOOST_SPEED_ADD)
    );
    v.turboBoostCooldown = KITT_TURBO_BOOST_COOLDOWN;
    v.turboBoostFlashTimer = KITT_TURBO_BOOST_FLASH_DURATION;
    this.kittVfx.spawnTurboBoostBurst(v.x, v.y, v.z, v.yaw);
    callbacks?.onKittTurboBoost?.();
  }

  /** Directly triggers K.I.T.T.'s Turbo-Boost (e.g. from the physical VR cockpit button). */
  public triggerActiveKittTurboBoost(callbacks?: VehicleUpdateCallbacks): boolean {
    const v = this.activeVehicle;
    if (!v || !v.isKitt || v.destroyed || v.airborne || v.turboBoostCooldown > 0) {
      return false;
    }
    this.executeKittTurboBoost(v, callbacks);
    return true;
  }

  /** Directly triggers the DeLorean 88-MPH Time Jump (e.g. from the physical VR Time Circuits switch). */
  public triggerActiveDeloreanTimeJump(
    world: World,
    onTimeJump?: (targetEra: TimeEra) => void
  ): boolean {
    const v = this.activeVehicle;
    if (!v || !v.isDelorean || v.destroyed || v.health < 100 || v.timeJumpCooldown > 0) {
      return false;
    }
    const groundY = world.getGroundHeight(v.x, v.z);
    const isAirborne = v.airborne || Math.abs(v.y - groundY) > 0.15;
    const speedRatio = Math.max(0, v.speed) / MAX_FORWARD_SPEED;
    if (isAirborne || speedRatio < TIME_JUMP_SPEED_RATIO) {
      return false;
    }
    this.executeDeloreanTimeJump(v, groundY, world, onTimeJump);
    return true;
  }

  /** Toggles the PCPD siren on the active police cruiser (returns the new siren state). */
  public toggleActiveSiren(): boolean {
    const v = this.activeVehicle;
    if (!v || !v.isPolice || v.destroyed) return false;
    v.sirenOn = !v.sirenOn;
    return v.sirenOn;
  }

  /** Sets a vertical eye-height calibration offset for the VR cockpit rig (clamped to [-0.45, 0.45] m). */
  public setVrSeatYOffset(offset: number): void {
    this.vrSeatYOffset = THREE.MathUtils.clamp(offset, -0.45, 0.45);
  }

  public getVrSeatYOffset(): number {
    return this.vrSeatYOffset;
  }

  private updateKittMechanics(
    v: VehicleInstance,
    isActive: boolean,
    stepDt: number,
    elapsed: number,
    input: InputState,
    callbacks?: VehicleUpdateCallbacks
  ): void {
    // 1. Animated 6-segment red front scanner LED sweep (faster & brighter during Turbo-Boost)
    const scannerLeds = v.car.scannerLeds;
    if (scannerLeds && scannerLeds.length > 0 && !v.destroyed) {
      const sweepRate = v.turboBoostFlashTimer > 0 ? 15.0 : 3.8;
      const boostGlow = v.turboBoostFlashTimer > 0 ? 7.5 : 4.4;
      const sweepPos = ((Math.sin(elapsed * sweepRate) + 1) * 0.5) * (scannerLeds.length - 1);
      for (let s = 0; s < scannerLeds.length; s++) {
        const dist = Math.abs(s - sweepPos);
        const glow = Math.max(0.15, boostGlow - dist * 2.2);
        (scannerLeds[s].material as THREE.MeshStandardMaterial).emissiveIntensity = glow;
      }
    }

    // 2. Turbo-Boost jump trigger (Shift while grounded & off cooldown)
    if (isActive && input.sprint && !v.airborne && v.turboBoostCooldown <= 0) {
      this.executeKittTurboBoost(v, callbacks);
    }

    // 3. High-speed reckless driving / pursuit attention trigger for K.I.T.T. AI ('wanted')
    if (isActive && Math.abs(v.speed) >= MAX_FORWARD_SPEED * 0.9) {
      v.highSpeedPursuitTimer += stepDt;
      if (v.highSpeedPursuitTimer >= 4.5) {
        v.highSpeedPursuitTimer = 0;
        callbacks?.onKittWanted?.();
      }
    } else if (v.highSpeedPursuitTimer > 0) {
      v.highSpeedPursuitTimer = Math.max(0, v.highSpeedPursuitTimer - stepDt * 0.5);
    }
  }

  private updateDamageVfx(v: VehicleInstance, elapsed: number): void {
    const vfx = v.damageVfx;
    const postBurnSmokeFade = v.burnedOut
      ? Math.max(0, 1 - (v.destroyedElapsed - BURN_DURATION_SEC) / 90.0)
      : 1.0;
    const showSmoke = (v.health < 100 || v.destroyed) && postBurnSmokeFade > 0.02;
    vfx.smokeGroup.visible = showSmoke;

    if (showSmoke) {
      const darkSmoke = v.health < 35 || (v.destroyed && !v.burnedOut);
      const lightSmoke = v.health >= 70 && !v.destroyed;
      vfx.smokeMat.color.setHex(darkSmoke ? 0x18181b : lightSmoke ? 0x9ca3af : 0x71717a);
      vfx.smokeMat.opacity = (darkSmoke ? 0.78 : lightSmoke ? 0.28 : 0.48) * postBurnSmokeFade;
      const originZ = v.isElectric ? -0.2 : 1.45;
      const originY = v.isElectric ? 1.25 : 0.9;
      for (let i = 0; i < vfx.smokePuffs.length; i++) {
        const cycle = (elapsed * (darkSmoke ? 1.15 : 0.65) + i / vfx.smokePuffs.length) % 1;
        const puff = vfx.smokePuffs[i];
        const spread = cycle * (v.isElectric && v.destroyed && !v.burnedOut ? 1.1 : 0.65);
        puff.position.set(
          Math.sin(elapsed * 2.0 + i * 1.9) * spread,
          originY + cycle * (v.destroyed ? 3.2 : 2.1),
          originZ + Math.cos(elapsed * 1.7 + i * 2.3) * spread
        );
        const sc = (0.45 + cycle * (darkSmoke ? 2.1 : 1.35)) * (0.5 + 0.5 * postBurnSmokeFade);
        puff.scale.setScalar(sc);
      }
    }

    const isBurning = v.destroyed && !v.burnedOut;
    vfx.fireGroup.visible = isBurning;
    if (isBurning) {
      const burnFade =
        v.destroyedElapsed > BURN_DURATION_SEC - 10.0
          ? Math.max(0.05, (BURN_DURATION_SEC - v.destroyedElapsed) / 10.0)
          : 1.0;
      for (let i = 0; i < vfx.flames.length; i++) {
        const { mesh, baseScaleY } = vfx.flames[i];
        const flick =
          (0.78 + Math.sin(elapsed * 13.0 + i * 1.7) * 0.34 + Math.cos(elapsed * 19.0 + i) * 0.14) *
          burnFade;
        mesh.scale.set(
          0.85 + flick * 0.22,
          baseScaleY * flick * (v.isElectric ? 1.25 : 0.95),
          0.85 + flick * 0.22
        );
      }
      for (let i = 0; i < vfx.jetSparks.length; i++) {
        const j = vfx.jetSparks[i];
        const pulse = (0.55 + Math.abs(Math.sin(elapsed * 18.0 + i * 2.4)) * 0.95) * burnFade;
        j.scale.set(0.8, pulse, 0.8);
      }
    }
  }

  private syncVrHiddenCar(nextCar: BuiltCar | null): void {
    if (this.vrHiddenCar === nextCar) return;
    if (this.vrHiddenCar?.vrCockpitHidden) {
      for (let i = 0; i < this.vrHiddenCar.vrCockpitHidden.length; i++) {
        this.vrHiddenCar.vrCockpitHidden[i].visible = true;
      }
    }
    this.vrHiddenCar = nextCar;
    if (nextCar?.vrCockpitHidden) {
      for (let i = 0; i < nextCar.vrCockpitHidden.length; i++) {
        nextCar.vrCockpitHidden[i].visible = false;
      }
    }
  }

  /**
   * Writes the world-space steering-wheel center of the active vehicle into `posOut`
   * and returns its yaw & pitch (zero allocations). Returns `null` for bicycles or when not driving.
   */
  public getActiveVrCockpitTransform(
    posOut: THREE.Vector3
  ): { yaw: number; pitch: number } | null {
    const v = this.activeVehicle;
    if (!v || v.isBicycle) return null;
    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const leftX = Math.cos(v.yaw);
    const leftZ = -Math.sin(v.yaw);

    const spec = v.car.vrCockpitOffset;
    const isLargeRv = v.halfLength > 3.2;
    const cockpitFwd = spec ? spec.fwd : isLargeRv ? 3.66 : 0.44;
    const cockpitLeft = spec ? spec.left : isLargeRv ? 0.56 : 0.40;
    const cockpitY = spec ? spec.y : isLargeRv ? 1.74 : v.isElectric ? 1.24 : 0.82;

    posOut.set(
      v.x + fwdX * cockpitFwd + leftX * cockpitLeft,
      v.y + cockpitY,
      v.z + fwdZ * cockpitFwd + leftZ * cockpitLeft
    );
    return { yaw: v.yaw, pitch: v.car.root.rotation.x };
  }

  private updateVrCockpitRig(
    v: VehicleInstance,
    vrRig: THREE.Group,
    vrSeatPose?: VrSeatPose
  ): void {
    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const leftX = Math.cos(v.yaw);
    const leftZ = -Math.sin(v.yaw);

    let targetEyeX: number;
    let targetEyeY: number;
    let targetEyeZ: number;

    if (v.isBicycle) {
      targetEyeX = v.x - fwdX * 0.22;
      targetEyeY = v.y + 1.62;
      targetEyeZ = v.z - fwdZ * 0.22;
    } else {
      // Derive driver eye position DIRECTLY from the car's fixed cockpit (steering wheel) anchor!
      const spec = v.car.vrCockpitOffset;
      const isLargeRv = v.halfLength > 3.2;
      const cockpitFwd = spec ? spec.fwd : isLargeRv ? 3.66 : 0.44;
      const cockpitLeft = spec ? spec.left : isLargeRv ? 0.56 : 0.40;
      const cockpitY = spec ? spec.y : isLargeRv ? 1.74 : v.isElectric ? 1.24 : 0.82;

      const eyeFwd = cockpitFwd - VR_EYE_BEHIND_COCKPIT;
      targetEyeX = v.x + fwdX * eyeFwd + leftX * cockpitLeft;
      targetEyeY = v.y + cockpitY + VR_EYE_ABOVE_COCKPIT;
      targetEyeZ = v.z + fwdZ * eyeFwd + leftZ * cockpitLeft;
    }

    const anchorX = vrSeatPose?.anchorX ?? 0;
    const anchorZ = vrSeatPose?.anchorZ ?? 0;
    const anchorYaw = vrSeatPose?.anchorYaw ?? 0;
    const liveHeadY = vrSeatPose?.liveHeadY ?? 1.5;

    const rigYaw = v.yaw + Math.PI - anchorYaw;
    const cosR = Math.cos(rigYaw);
    const sinR = Math.sin(rigYaw);
    const offX = anchorX * cosR + anchorZ * sinR;
    const offZ = -anchorX * sinR + anchorZ * cosR;

    vrRig.position.set(
      targetEyeX - offX,
      targetEyeY - liveHeadY + this.vrSeatYOffset,
      targetEyeZ - offZ
    );
    vrRig.rotation.y = rigYaw;
  }

  private updateChaseCamera(dt: number, v: VehicleInstance, camera: THREE.PerspectiveCamera): void {
    if (this.cameraOverridePos && this.cameraOverrideLookAt) {
      const rate = 1 - Math.exp(-dt * 5.0);
      this.camPosSmoothed.lerp(this.cameraOverridePos, rate);
      camera.position.copy(this.camPosSmoothed);
      camera.lookAt(this.cameraOverrideLookAt);
      return;
    }

    const fwdX = Math.sin(v.yaw);
    const fwdZ = Math.cos(v.yaw);
    const speedBoost = Math.min(1.6, Math.abs(v.speed) * 0.055);
    const sizeExtra = Math.max(0, v.halfLength - 2.4);
    const chaseDist = v.isBicycle
      ? 4.45 + speedBoost * 0.55
      : 7.4 + sizeExtra * 2.1 + speedBoost;
    const chaseHeight = v.isBicycle
      ? 2.02 + speedBoost * 0.12
      : 3.05 + sizeExtra * 0.95 + speedBoost * 0.2;

    this.camTargetPos.set(
      v.x - fwdX * chaseDist,
      v.y + chaseHeight,
      v.z - fwdZ * chaseDist
    );

    if (!this.camInitialized) {
      this.camPosSmoothed.copy(this.camTargetPos);
      this.camInitialized = true;
    } else {
      const followRate = 1 - Math.exp(-dt * 6.5);
      this.camPosSmoothed.lerp(this.camTargetPos, followRate);
    }

    camera.position.copy(this.camPosSmoothed);
    const lookAhead = v.isBicycle ? 2.8 : 3.8;
    const lookHeight = v.isBicycle ? 1.22 : 1.15;
    this.camLookAt.set(v.x + fwdX * lookAhead, v.y + lookHeight, v.z + fwdZ * lookAhead);
    camera.lookAt(this.camLookAt);
  }

  /**
   * Appends solid oriented-box obstacles for all active non-despawned vehicles
   * into `out` using a pre-allocated object `pool` (zero per-frame allocations).
   */
  public appendPlayerObstacles(
    out: VehicleObstacle[],
    pool: VehicleObstacle[],
    poolIndex: number
  ): number {
    let idx = poolIndex;
    if (this.currentEra === 'backrooms' || this.currentEra === 'orbit') return idx;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (
        v.despawned ||
        v === this.activeVehicle ||
        (this.currentEra === 'cretaceous' && !v.isDelorean)
      ) {
        continue;
      }
      let slot = pool[idx];
      if (!slot) {
        slot = { x: 0, y: 0, z: 0, yaw: 0, halfWidth: 1, halfLength: 2.2, height: 1.24 };
        pool.push(slot);
      }
      slot.x = v.x;
      slot.y = v.y;
      slot.z = v.z;
      slot.yaw = v.yaw;
      slot.halfWidth = v.radius;
      slot.halfLength = v.halfLength;
      slot.height = v.height;
      out.push(slot);
      idx++;
    }
    return idx;
  }

  /**
   * Spawns a drivable PCPD Cruiser at the exact transform of a hijacked PoliceSystem cruiser
   * and immediately seats the player behind the wheel with siren active.
   */
  public spawnAndEnterHijackedPoliceCruiser(
    x: number,
    y: number,
    z: number,
    yaw: number,
    unitNumber: string,
    cameraPos: THREE.Vector3
  ): VehicleInstance {
    const id = `car-pcpd-stolen-${unitNumber}-${this.vehicles.length}`;
    this.registerVehicle({
      id,
      name: `PCPD Cruiser ${unitNumber}`,
      car: buildPoliceCruiser(unitNumber),
      x,
      z,
      yaw,
      isPolice: true,
      halfLength: 2.35,
      radius: 1.02,
      wheelRadius: 0.35,
    });
    const spawned = this.vehicles[this.vehicles.length - 1];
    spawned.y = y;
    spawned.car.root.position.y = y;
    spawned.sirenOn = true;
    this.enterVehicle(spawned, cameraPos);
    return spawned;
  }

  /**
   * Appends moving vehicle hitboxes for pedestrian ragdoll impact detection
   * using a pre-allocated pool (zero per-frame allocations).
   */
  public appendMovingHitboxes(
    out: MovingVehicleHitbox[],
    pool: MovingVehicleHitbox[],
    poolIndex: number
  ): number {
    let idx = poolIndex;
    if (this.currentEra === 'backrooms' || this.currentEra === 'orbit') return idx;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (
        v.despawned ||
        (this.currentEra === 'cretaceous' && !v.isDelorean) ||
        Math.abs(v.speed) < 0.6
      ) {
        continue;
      }
      let slot = pool[idx];
      if (!slot) {
        slot = {
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          speed: 0,
          halfWidth: 1,
          halfLength: 2.2,
          isPlayer: false,
        };
        pool.push(slot);
      }
      slot.x = v.x;
      slot.y = v.y;
      slot.z = v.z;
      slot.yaw = v.yaw;
      slot.speed = v.speed;
      slot.halfWidth = v.radius;
      slot.halfLength = v.halfLength;
      slot.isPlayer = v === this.activeVehicle;
      out.push(slot);
      idx++;
    }
    return idx;
  }
}
