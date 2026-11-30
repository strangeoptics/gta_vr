import * as THREE from 'three';
import type { AABB, CameraZoneVolume } from '../types';

export type TimeOfDayPreset = 'auto' | 'afternoon' | 'golden' | 'night';
export type WeatherMode = 'auto' | 'clear' | 'rain' | 'storm';
export type TimePhaseId = 'afternoon' | 'golden' | 'night' | 'dawn';

export interface RainShelterSource {
  readonly cameraZones: readonly CameraZoneVolume[];
  queryColliders(minX: number, maxX: number, minZ: number, maxZ: number, out: AABB[]): readonly AABB[];
}

export interface AtmosphereSnapshot {
  readonly timeOfDay: number; // 0..1 continuous cycle (0.0 = 14:00, 0.34 = 18:05 Golden Hour, 0.72 = 22:40 Night)
  readonly clockText: string; // e.g. "18:10"
  readonly phaseId: TimePhaseId;
  readonly phaseLabel: string; // German label
  readonly timePreset: TimeOfDayPreset;
  readonly weatherMode: WeatherMode;
  readonly weatherLabel: string; // German label
  readonly weatherIcon: string;
  readonly rainIntensity: number; // 0..1
  readonly stormIntensity: number; // 0..1
  readonly lightningFlash: number; // 0..1
  readonly isNight: boolean;
}

export interface AtmosphereLightingOutput {
  readonly sunDir: THREE.Vector3;
  readonly sunColor: THREE.Color;
  sunIntensity: number;
  readonly hemiSkyColor: THREE.Color;
  readonly hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  readonly rimColor: THREE.Color;
  rimIntensity: number;
  accentScale: number;
  neonPulseScale: number;
  readonly fogColor: THREE.Color;
  fogDensity: number;
  readonly skyZenith: THREE.Color;
  readonly skyMid: THREE.Color;
  readonly skyHorizon: THREE.Color;
  readonly skySunColor: THREE.Color;
  starVisibility: number;
  cloudDarkness: number;
  lightningFlash: number;
  readonly lightningDir: THREE.Vector3;
  readonly oceanDeep: THREE.Color;
  readonly oceanShallow: THREE.Color;
  readonly oceanSkyReflect: THREE.Color;
  readonly oceanSunColor: THREE.Color;
  rainIntensity: number;
  stormIntensity: number;
}

interface PaletteKeyframe {
  readonly t: number;
  readonly sunDir: [number, number, number];
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly rimColor: number;
  readonly rimIntensity: number;
  readonly accentScale: number;
  readonly neonPulseScale: number;
  readonly fogColor: number;
  readonly fogDensity: number;
  readonly skyZenith: number;
  readonly skyMid: number;
  readonly skyHorizon: number;
  readonly skySun: number;
  readonly starVisibility: number;
  readonly oceanDeep: number;
  readonly oceanShallow: number;
  readonly oceanSkyReflect: number;
  readonly oceanSun: number;
}

// Continuous 24h cycle anchored at t=0.0 (14:00 Nachmittag) -> t=0.34 (18:10 Golden Hour) -> t=0.72 (22:40 Neon-Nacht) -> t=1.0 (14:00)
const KEYFRAMES: readonly PaletteKeyframe[] = [
  {
    // 0.00 — Nachmittag (14:00): Bright Miami coastal sun, turquoise sky, crisp daylight
    t: 0.0,
    sunDir: [0.46, 0.44, -0.77],
    sunColor: 0xfff0d4,
    sunIntensity: 2.15,
    hemiSky: 0xbce4ff,
    hemiGround: 0x3f465e,
    hemiIntensity: 1.08,
    rimColor: 0x89c4ff,
    rimIntensity: 0.44,
    accentScale: 0.25,
    neonPulseScale: 0.72,
    fogColor: 0x7aa4c4,
    fogDensity: 0.00115,
    skyZenith: 0x1c69b5,
    skyMid: 0x5ca4d8,
    skyHorizon: 0xffd7a8,
    skySun: 0xfff3cc,
    starVisibility: 0.0,
    oceanDeep: 0x0b3a66,
    oceanShallow: 0x1f8fa3,
    oceanSkyReflect: 0x7bc2e6,
    oceanSun: 0xffe8b0,
  },
  {
    // 0.24 — Später Nachmittag (17:00): Warming light approaching Golden Hour
    t: 0.24,
    sunDir: [0.54, 0.26, -0.80],
    sunColor: 0xffcf94,
    sunIntensity: 2.02,
    hemiSky: 0xffcda8,
    hemiGround: 0x332d52,
    hemiIntensity: 0.96,
    rimColor: 0x7b92e0,
    rimIntensity: 0.46,
    accentScale: 0.65,
    neonPulseScale: 0.9,
    fogColor: 0x614468,
    fogDensity: 0.00145,
    skyZenith: 0x1b346b,
    skyMid: 0x784c82,
    skyHorizon: 0xffa064,
    skySun: 0xffe0a3,
    starVisibility: 0.0,
    oceanDeep: 0x0c2c4f,
    oceanShallow: 0x1e7588,
    oceanSkyReflect: 0xc27b8e,
    oceanSun: 0xffc67c,
  },
  {
    // 0.34 — Golden Hour (18:10): Signature Palm City '86 sunset look
    t: 0.34,
    sunDir: [0.58, 0.13, -0.80],
    sunColor: 0xffb16e,
    sunIntensity: 1.9,
    hemiSky: 0xffa987,
    hemiGround: 0x261f47,
    hemiIntensity: 0.88,
    rimColor: 0x6b7de0,
    rimIntensity: 0.48,
    accentScale: 1.0,
    neonPulseScale: 1.0,
    fogColor: 0x3a2042,
    fogDensity: 0.0017,
    skyZenith: 0x131136,
    skyMid: 0x6f2c6c,
    skyHorizon: 0xff7b4d,
    skySun: 0xffd38a,
    starVisibility: 0.08,
    oceanDeep: 0x0c1f3a,
    oceanShallow: 0x1d5e72,
    oceanSkyReflect: 0xc85a7c,
    oceanSun: 0xffae5c,
  },
  {
    // 0.50 — Dämmerung / Vice Dusk (20:00): Magenta-indigo twilight, neon waking up
    t: 0.5,
    sunDir: [0.52, 0.12, -0.84],
    sunColor: 0xd96e8c,
    sunIntensity: 0.92,
    hemiSky: 0x6c5ea8,
    hemiGround: 0x1a1436,
    hemiIntensity: 0.58,
    rimColor: 0x5c72e8,
    rimIntensity: 0.52,
    accentScale: 1.35,
    neonPulseScale: 1.12,
    fogColor: 0x1d1336,
    fogDensity: 0.00195,
    skyZenith: 0x090822,
    skyMid: 0x2c164a,
    skyHorizon: 0x8c2e66,
    skySun: 0xff7888,
    starVisibility: 0.58,
    oceanDeep: 0x081329,
    oceanShallow: 0x143b54,
    oceanSkyReflect: 0x6b2c68,
    oceanSun: 0xd46a8e,
  },
  {
    // 0.68 — Neon-Nacht (22:15): Deep Miami night, glowing neon streets & twinkling stars
    t: 0.68,
    sunDir: [-0.42, 0.36, 0.83], // Moonlit angle (keeps shadow map clean!)
    sunColor: 0x7698e0,
    sunIntensity: 0.52,
    hemiSky: 0x3b4e8c,
    hemiGround: 0x140e2b,
    hemiIntensity: 0.44,
    rimColor: 0x6a44b8,
    rimIntensity: 0.48,
    accentScale: 1.55,
    neonPulseScale: 1.2,
    fogColor: 0x100b24,
    fogDensity: 0.0021,
    skyZenith: 0x040514,
    skyMid: 0x0e1130,
    skyHorizon: 0x251440,
    skySun: 0x9cb8ff,
    starVisibility: 1.0,
    oceanDeep: 0x050b1c,
    oceanShallow: 0x0e2842,
    oceanSkyReflect: 0x342058,
    oceanSun: 0x7d9ee8,
  },
  {
    // 0.84 — Späte Nacht (02:00): Still deep neon night before dawn
    t: 0.84,
    sunDir: [-0.26, 0.32, 0.91],
    sunColor: 0x7092d8,
    sunIntensity: 0.48,
    hemiSky: 0x384882,
    hemiGround: 0x120d26,
    hemiIntensity: 0.42,
    rimColor: 0x6242b0,
    rimIntensity: 0.46,
    accentScale: 1.5,
    neonPulseScale: 1.18,
    fogColor: 0x110c26,
    fogDensity: 0.00205,
    skyZenith: 0x050618,
    skyMid: 0x121438,
    skyHorizon: 0x2a1848,
    skySun: 0xa4c0ff,
    starVisibility: 0.95,
    oceanDeep: 0x050c1e,
    oceanShallow: 0x102b46,
    oceanSkyReflect: 0x38245e,
    oceanSun: 0x82a2eb,
  },
  {
    // 0.92 — Morgengrauen (06:30): Soft pastel Miami sunrise over the Atlantic
    t: 0.92,
    sunDir: [0.64, 0.16, -0.75],
    sunColor: 0xffb88c,
    sunIntensity: 1.45,
    hemiSky: 0xffc6b8,
    hemiGround: 0x2d2b4c,
    hemiIntensity: 0.82,
    rimColor: 0x769be6,
    rimIntensity: 0.45,
    accentScale: 0.65,
    neonPulseScale: 0.9,
    fogColor: 0x5c4260,
    fogDensity: 0.0015,
    skyZenith: 0x1d356e,
    skyMid: 0x855388,
    skyHorizon: 0xff9a78,
    skySun: 0xffe4b3,
    starVisibility: 0.1,
    oceanDeep: 0x0b2a4d,
    oceanShallow: 0x1d6c80,
    oceanSkyReflect: 0xc97b8a,
    oceanSun: 0xffc088,
  },
];

// Full smooth day/night loop duration (7 real minutes)
const DAY_CYCLE_DURATION_SEC = 420;
const INITIAL_TIME_OF_DAY = 0.34; // Start in iconic Golden Hour (~18:10)

const STORM_SKY_ZENITH = new THREE.Color(0x0c1020);
const STORM_SKY_MID = new THREE.Color(0x1f2538);
const STORM_SKY_HORIZON = new THREE.Color(0x3a4054);
const STORM_FOG_COLOR = new THREE.Color(0x23293a);
const LIGHTNING_TINT = new THREE.Color(0xd0e6ff);
const TMP_COLOR_A = new THREE.Color();
const TMP_COLOR_B = new THREE.Color();

export interface AtmosphereCallbacks {
  readonly onThunder?: (distanceNorm: number) => void;
  readonly onWeatherShift?: (weatherLabel: string, isStorm: boolean) => void;
}

/**
 * Dynamic 1986 Palm City day/night cycle (Nachmittag -> Golden Hour -> Neon-Nacht)
 * and tropical Miami summer rain & thunderstorm system.
 * Zero per-frame allocations; modulates existing lights, sky/ocean shaders, fog, and a single-draw-call rain curtain.
 */
export class AtmosphereWeatherSystem {
  private timeOfDay = INITIAL_TIME_OF_DAY;
  private timePreset: TimeOfDayPreset = 'auto';
  private weatherMode: WeatherMode = 'auto';

  // Smooth weather state
  private rainIntensity = 0;
  private stormIntensity = 0;
  private autoWeatherTarget: 'clear' | 'rain' | 'storm' = 'clear';
  private autoWeatherTimer = 145; // Start clear for ~2.4 min before first optional Miami summer shower
  private lastNotifiedStorm = false;

  // Lightning & delayed thunder state
  private lightningTimer = 8.0;
  private lightningFlash = 0;
  private lightningDoublePending = false;
  private lightningDoubleTimer = 0;
  private thunderDelayTimer = -1;
  private thunderDistanceNorm = 0.5;

  // Reusable output object (0 per-frame allocations)
  public readonly output: AtmosphereLightingOutput = {
    sunDir: new THREE.Vector3(0.58, 0.13, -0.80).normalize(),
    sunColor: new THREE.Color(0xffb16e),
    sunIntensity: 1.9,
    hemiSkyColor: new THREE.Color(0xffa987),
    hemiGroundColor: new THREE.Color(0x261f47),
    hemiIntensity: 0.88,
    rimColor: new THREE.Color(0x6b7de0),
    rimIntensity: 0.48,
    accentScale: 1.0,
    neonPulseScale: 1.0,
    fogColor: new THREE.Color(0x3a2042),
    fogDensity: 0.0017,
    skyZenith: new THREE.Color(0x131136),
    skyMid: new THREE.Color(0x6f2c6c),
    skyHorizon: new THREE.Color(0xff7b4d),
    skySunColor: new THREE.Color(0xffd38a),
    starVisibility: 0.08,
    cloudDarkness: 0.0,
    lightningFlash: 0.0,
    lightningDir: new THREE.Vector3(-0.6, 0.25, -0.75).normalize(),
    oceanDeep: new THREE.Color(0x0c1f3a),
    oceanShallow: new THREE.Color(0x1d5e72),
    oceanSkyReflect: new THREE.Color(0xc85a7c),
    oceanSunColor: new THREE.Color(0xffae5c),
    rainIntensity: 0,
    stormIntensity: 0,
  };

  // Single-draw-call rain curtain around player (VR-friendly LineSegments)
  private readonly rainGroup = new THREE.Group();
  private readonly rainGeometry: THREE.BufferGeometry;
  private readonly rainMaterial: THREE.LineBasicMaterial;
  private readonly rainLines: THREE.LineSegments;
  private readonly rainDropCount = 720;
  private readonly rainPositions: Float32Array;
  private readonly rainSeeds: Float32Array; // [x, y, z, speed] per drop
  private readonly rainHalfW = 19;
  private readonly rainHeight = 16;
  private shelterSource: RainShelterSource | null = null;
  private readonly rawColliderScratch: AABB[] = [];
  private readonly roofColliderScratch: AABB[] = [];
  private readonly nearbyZonesScratch: CameraZoneVolume[] = [];

  private callbacks: AtmosphereCallbacks = {};

  constructor(parent: THREE.Object3D) {
    this.rainGroup.name = 'MiamiRainCurtain';
    this.rainPositions = new Float32Array(this.rainDropCount * 6);
    this.rainSeeds = new Float32Array(this.rainDropCount * 4);

    for (let i = 0; i < this.rainDropCount; i++) {
      const i4 = i * 4;
      this.rainSeeds[i4] = (Math.random() * 2 - 1) * this.rainHalfW;
      this.rainSeeds[i4 + 1] = Math.random() * this.rainHeight;
      this.rainSeeds[i4 + 2] = (Math.random() * 2 - 1) * this.rainHalfW;
      this.rainSeeds[i4 + 3] = 17.5 + Math.random() * 6.5;
    }

    this.rainGeometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.rainPositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    this.rainGeometry.setAttribute('position', posAttr);

    this.rainMaterial = new THREE.LineBasicMaterial({
      color: 0xb9d8f8,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(this.rainGeometry, this.rainMaterial);
    this.rainLines.name = 'MiamiRainLines';
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.rainGroup.add(this.rainLines);
    parent.add(this.rainGroup);

    this.evaluateKeyframes();
  }

  public bindCallbacks(callbacks: AtmosphereCallbacks): void {
    this.callbacks = callbacks;
  }

  public setShelterSource(source: RainShelterSource): void {
    this.shelterSource = source;
  }

  public setTimePreset(preset: TimeOfDayPreset): void {
    this.timePreset = preset;
    if (preset === 'afternoon') {
      this.timeOfDay = 0.08;
    } else if (preset === 'golden') {
      this.timeOfDay = 0.34;
    } else if (preset === 'night') {
      this.timeOfDay = 0.72;
    }
    this.evaluateKeyframes();
  }

  public getTimePreset(): TimeOfDayPreset {
    return this.timePreset;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.weatherMode = mode;
    if (mode === 'storm') {
      this.lightningTimer = Math.min(this.lightningTimer, 2.2);
    }
  }

  public getWeatherMode(): WeatherMode {
    return this.weatherMode;
  }

  public triggerLightningNow(): void {
    this.spawnLightningBolt();
  }

  /** Applies host-authoritative time-of-day and weather state on multiplayer guest clients. */
  public syncRemoteState(
    timeOfDay: number,
    timePreset: TimeOfDayPreset,
    weatherMode: WeatherMode,
    rainIntensity: number,
    stormIntensity: number
  ): void {
    this.timePreset = timePreset;
    this.weatherMode = weatherMode;
    this.timeOfDay = ((timeOfDay % 1) + 1) % 1;
    this.rainIntensity = THREE.MathUtils.clamp(rainIntensity, 0, 1);
    this.stormIntensity = THREE.MathUtils.clamp(stormIntensity, 0, 1);
    this.evaluateKeyframes();
  }

  public getRainIntensity(): number {
    return this.rainIntensity;
  }

  public getStormIntensity(): number {
    return this.stormIntensity;
  }

  public setRainVisible(visible: boolean): void {
    this.rainLines.visible = visible && this.rainIntensity > 0.02;
  }

  public getSnapshot(): AtmosphereSnapshot {
    // Map timeOfDay [0..1) -> 24h clock where 0.0 = 14:00, 0.34 = 18:05, 0.72 = 22:38
    const totalHours = (14 + this.timeOfDay * 24) % 24;
    const hh = Math.floor(totalHours);
    const mm = Math.floor((totalHours - hh) * 60);
    const clockText = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    let phaseId: TimePhaseId = 'golden';
    let phaseLabel = 'Golden Hour';
    if (this.timeOfDay < 0.25) {
      phaseId = 'afternoon';
      phaseLabel = 'Nachmittag';
    } else if (this.timeOfDay < 0.52) {
      phaseId = 'golden';
      phaseLabel = 'Golden Hour';
    } else if (this.timeOfDay < 0.88) {
      phaseId = 'night';
      phaseLabel = 'Neon-Nacht';
    } else {
      phaseId = 'dawn';
      phaseLabel = 'Morgendämmerung';
    }

    let weatherLabel = 'Klar';
    let weatherIcon = phaseId === 'night' ? '🌙' : phaseId === 'afternoon' ? '☀️' : '🌇';
    if (this.stormIntensity > 0.35) {
      weatherLabel = 'Gewitter';
      weatherIcon = '⛈️';
    } else if (this.rainIntensity > 0.18) {
      weatherLabel = 'Regenschauer';
      weatherIcon = '🌧️';
    }

    return {
      timeOfDay: this.timeOfDay,
      clockText,
      phaseId,
      phaseLabel,
      timePreset: this.timePreset,
      weatherMode: this.weatherMode,
      weatherLabel,
      weatherIcon,
      rainIntensity: this.rainIntensity,
      stormIntensity: this.stormIntensity,
      lightningFlash: this.lightningFlash,
      isNight: phaseId === 'night',
    };
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    exteriorVisible: boolean,
    vrMode: boolean
  ): void {
    const stepDt = Math.min(dt, 0.05);

    // 1. Advance continuous time-of-day when in 'auto' mode
    if (this.timePreset === 'auto') {
      this.timeOfDay = (this.timeOfDay + stepDt / DAY_CYCLE_DURATION_SEC) % 1.0;
    }

    // 2. Resolve target weather intensity
    let targetRain = 0;
    let targetStorm = 0;
    if (this.weatherMode === 'clear') {
      targetRain = 0;
      targetStorm = 0;
    } else if (this.weatherMode === 'rain') {
      targetRain = 0.72;
      targetStorm = 0.08;
    } else if (this.weatherMode === 'storm') {
      targetRain = 1.0;
      targetStorm = 1.0;
    } else {
      // Automatic Miami coastal summer weather cycle
      this.autoWeatherTimer -= stepDt;
      if (this.autoWeatherTimer <= 0) {
        if (this.autoWeatherTarget === 'clear') {
          this.autoWeatherTarget = Math.random() < 0.55 ? 'storm' : 'rain';
          this.autoWeatherTimer = 50 + Math.random() * 35;
        } else {
          this.autoWeatherTarget = 'clear';
          this.autoWeatherTimer = 150 + Math.random() * 110;
        }
      }
      if (this.autoWeatherTarget === 'rain') {
        targetRain = 0.68;
        targetStorm = 0.12;
      } else if (this.autoWeatherTarget === 'storm') {
        targetRain = 1.0;
        targetStorm = 0.95;
      }
    }

    const weatherRate = stepDt * 0.16;
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, weatherRate * 2.4);
    this.stormIntensity += (targetStorm - this.stormIntensity) * Math.min(1, weatherRate * 2.0);
    if (Math.abs(targetRain - this.rainIntensity) < 0.002) this.rainIntensity = targetRain;
    if (Math.abs(targetStorm - this.stormIntensity) < 0.002) this.stormIntensity = targetStorm;

    const isStormNow = this.stormIntensity > 0.45;
    if (isStormNow !== this.lastNotifiedStorm) {
      this.lastNotifiedStorm = isStormNow;
      this.callbacks.onWeatherShift?.(isStormNow ? 'Miami-Sommergewitter' : 'Aufklarend', isStormNow);
    }

    // 3. Distant lightning & delayed rolling thunder
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - stepDt * 5.8);
    }
    if (this.lightningDoublePending) {
      this.lightningDoubleTimer -= stepDt;
      if (this.lightningDoubleTimer <= 0) {
        this.lightningDoublePending = false;
        this.lightningFlash = 0.72 + Math.random() * 0.28;
      }
    }
    if (this.thunderDelayTimer >= 0) {
      this.thunderDelayTimer -= stepDt;
      if (this.thunderDelayTimer <= 0) {
        this.thunderDelayTimer = -1;
        this.callbacks.onThunder?.(this.thunderDistanceNorm);
      }
    }

    if (this.stormIntensity > 0.3) {
      this.lightningTimer -= stepDt;
      if (this.lightningTimer <= 0) {
        this.spawnLightningBolt();
      }
    } else {
      this.lightningTimer = Math.max(this.lightningTimer, 4.0);
    }

    // 4. Evaluate smooth interpolated atmosphere & lighting palette
    this.evaluateKeyframes();

    // 5. Update single-draw-call rain streaks around the player
    const showRain = exteriorVisible && this.rainIntensity > 0.025;
    this.rainLines.visible = showRain;
    if (showRain) {
      this.updateRainCurtain(stepDt, playerPos, vrMode);
    }
  }

  private spawnLightningBolt(): void {
    this.lightningFlash = 0.85 + Math.random() * 0.15;
    if (Math.random() < 0.62) {
      this.lightningDoublePending = true;
      this.lightningDoubleTimer = 0.11 + Math.random() * 0.09;
    }
    // Distant lightning azimuth (mostly over the ocean / horizon)
    const angle = Math.random() * Math.PI * 2;
    this.output.lightningDir.set(Math.cos(angle), 0.18 + Math.random() * 0.22, Math.sin(angle)).normalize();

    this.thunderDistanceNorm = 0.15 + Math.random() * 0.78;
    this.thunderDelayTimer = 0.65 + this.thunderDistanceNorm * 2.25;
    this.lightningTimer = 6.5 + Math.random() * 9.5;
  }

  private updateRainCurtain(dt: number, playerPos: THREE.Vector3, vrMode: boolean): void {
    const activeDrops = vrMode ? Math.floor(this.rainDropCount * 0.55) : this.rainDropCount;
    const windX = 2.6 + this.stormIntensity * 3.8;
    const windZ = -1.1 - this.stormIntensity * 1.4;
    const streakLen = 0.52 + this.stormIntensity * 0.28;
    const baseY = playerPos.y - 1.5;

    // Pre-gather nearby indoor camera zones & overhead roof/building AABBs once per frame (zero allocations)
    const nearbyZones = this.nearbyZonesScratch;
    const nearbyRoofs = this.roofColliderScratch;
    nearbyZones.length = 0;
    nearbyRoofs.length = 0;
    if (this.shelterSource) {
      const qMinX = playerPos.x - this.rainHalfW - 0.8;
      const qMaxX = playerPos.x + this.rainHalfW + 0.8;
      const qMinZ = playerPos.z - this.rainHalfW - 0.8;
      const qMaxZ = playerPos.z + this.rainHalfW + 0.8;
      const zones = this.shelterSource.cameraZones;
      for (let i = 0; i < zones.length; i++) {
        const cz = zones[i];
        if (cz.maxX >= qMinX && cz.minX <= qMaxX && cz.maxZ >= qMinZ && cz.minZ <= qMaxZ) {
          nearbyZones.push(cz);
        }
      }
      const raw = this.shelterSource.queryColliders(qMinX, qMaxX, qMinZ, qMaxZ, this.rawColliderScratch);
      const minRoofY = playerPos.y + 0.2;
      for (let i = 0; i < raw.length; i++) {
        const b = raw[i];
        if (b.maxY >= minRoofY && b.maxX - b.minX >= 1.4 && b.maxZ - b.minZ >= 1.4) {
          nearbyRoofs.push(b);
        }
      }
    }
    const zoneCount = nearbyZones.length;
    const roofCount = nearbyRoofs.length;

    for (let i = 0; i < activeDrops; i++) {
      const i4 = i * 4;
      const speed = this.rainSeeds[i4 + 3] * (0.85 + this.stormIntensity * 0.35);

      let lx = this.rainSeeds[i4] + windX * dt;
      let ly = this.rainSeeds[i4 + 1] - speed * dt;
      let lz = this.rainSeeds[i4 + 2] + windZ * dt;

      if (ly < 0) {
        ly += this.rainHeight;
        lx = (Math.random() * 2 - 1) * this.rainHalfW;
        lz = (Math.random() * 2 - 1) * this.rainHalfW;
      } else {
        if (lx > this.rainHalfW) lx -= this.rainHalfW * 2;
        else if (lx < -this.rainHalfW) lx += this.rainHalfW * 2;
        if (lz > this.rainHalfW) lz -= this.rainHalfW * 2;
        else if (lz < -this.rainHalfW) lz += this.rainHalfW * 2;
      }

      this.rainSeeds[i4] = lx;
      this.rainSeeds[i4 + 1] = ly;
      this.rainSeeds[i4 + 2] = lz;

      const i6 = i * 6;
      const wx = playerPos.x + lx;
      const wy = baseY + ly;
      const wz = playerPos.z + lz;

      let sheltered = false;
      for (let z = 0; z < zoneCount; z++) {
        const cz = nearbyZones[z];
        if (
          wx >= cz.minX - 0.35 &&
          wx <= cz.maxX + 0.35 &&
          wz >= cz.minZ - 0.35 &&
          wz <= cz.maxZ + 0.35 &&
          wy <= Math.max(cz.maxPlayerY, cz.maxCamY) + 0.9
        ) {
          sheltered = true;
          break;
        }
      }
      if (!sheltered) {
        for (let r = 0; r < roofCount; r++) {
          const b = nearbyRoofs[r];
          if (wx >= b.minX && wx <= b.maxX && wz >= b.minZ && wz <= b.maxZ && wy <= b.maxY) {
            sheltered = true;
            break;
          }
        }
      }

      if (sheltered) {
        // Collapse sheltered raindrop into a degenerate zero-length segment (discarded by GPU)
        this.rainPositions[i6] = 0;
        this.rainPositions[i6 + 1] = -9999;
        this.rainPositions[i6 + 2] = 0;
        this.rainPositions[i6 + 3] = 0;
        this.rainPositions[i6 + 4] = -9999;
        this.rainPositions[i6 + 5] = 0;
      } else {
        this.rainPositions[i6] = wx;
        this.rainPositions[i6 + 1] = wy;
        this.rainPositions[i6 + 2] = wz;
        this.rainPositions[i6 + 3] = wx - windX * 0.032;
        this.rainPositions[i6 + 4] = wy + streakLen;
        this.rainPositions[i6 + 5] = wz - windZ * 0.032;
      }
    }

    this.rainGeometry.setDrawRange(0, activeDrops * 2);
    const posAttr = this.rainGeometry.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.rainMaterial.opacity = Math.min(0.42, this.rainIntensity * (0.28 + this.stormIntensity * 0.14));
  }

  private evaluateKeyframes(): void {
    const t = this.timeOfDay;
    const n = KEYFRAMES.length;
    let idxA = n - 1;
    let idxB = 0;

    for (let i = 0; i < n; i++) {
      if (t >= KEYFRAMES[i].t) {
        idxA = i;
        idxB = (i + 1) % n;
      }
    }

    const a = KEYFRAMES[idxA];
    const b = KEYFRAMES[idxB];
    const span = idxB === 0 ? 1.0 - a.t + b.t : b.t - a.t;
    const rawFrac = idxB === 0 && t < a.t ? (1.0 - a.t + t) / span : (t - a.t) / span;
    const f = rawFrac * rawFrac * (3 - 2 * rawFrac); // smoothstep

    const out = this.output;
    out.sunDir
      .set(
        a.sunDir[0] + (b.sunDir[0] - a.sunDir[0]) * f,
        a.sunDir[1] + (b.sunDir[1] - a.sunDir[1]) * f,
        a.sunDir[2] + (b.sunDir[2] - a.sunDir[2]) * f
      )
      .normalize();

    lerpHex(out.sunColor, a.sunColor, b.sunColor, f);
    out.sunIntensity = a.sunIntensity + (b.sunIntensity - a.sunIntensity) * f;
    lerpHex(out.hemiSkyColor, a.hemiSky, b.hemiSky, f);
    lerpHex(out.hemiGroundColor, a.hemiGround, b.hemiGround, f);
    out.hemiIntensity = a.hemiIntensity + (b.hemiIntensity - a.hemiIntensity) * f;
    lerpHex(out.rimColor, a.rimColor, b.rimColor, f);
    out.rimIntensity = a.rimIntensity + (b.rimIntensity - a.rimIntensity) * f;
    out.accentScale = a.accentScale + (b.accentScale - a.accentScale) * f;
    out.neonPulseScale = a.neonPulseScale + (b.neonPulseScale - a.neonPulseScale) * f;

    lerpHex(out.fogColor, a.fogColor, b.fogColor, f);
    out.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * f;

    lerpHex(out.skyZenith, a.skyZenith, b.skyZenith, f);
    lerpHex(out.skyMid, a.skyMid, b.skyMid, f);
    lerpHex(out.skyHorizon, a.skyHorizon, b.skyHorizon, f);
    lerpHex(out.skySunColor, a.skySun, b.skySun, f);
    out.starVisibility = a.starVisibility + (b.starVisibility - a.starVisibility) * f;

    lerpHex(out.oceanDeep, a.oceanDeep, b.oceanDeep, f);
    lerpHex(out.oceanShallow, a.oceanShallow, b.oceanShallow, f);
    lerpHex(out.oceanSkyReflect, a.oceanSkyReflect, b.oceanSkyReflect, f);
    lerpHex(out.oceanSunColor, a.oceanSun, b.oceanSun, f);

    // Apply Miami summer rain & thunderstorm atmospheric darkening
    const overcast = Math.min(1, this.rainIntensity * 0.55 + this.stormIntensity * 0.45);
    out.cloudDarkness = overcast;
    if (overcast > 0.005) {
      out.skyZenith.lerp(STORM_SKY_ZENITH, overcast * 0.78);
      out.skyMid.lerp(STORM_SKY_MID, overcast * 0.72);
      out.skyHorizon.lerp(STORM_SKY_HORIZON, overcast * 0.68);
      out.fogColor.lerp(STORM_FOG_COLOR, overcast * 0.75);
      out.fogDensity += overcast * 0.0018;
      out.sunIntensity *= 1.0 - overcast * 0.68;
      out.hemiIntensity *= 1.0 - overcast * 0.25;
      out.starVisibility *= 1.0 - overcast * 0.92;
      out.accentScale += overcast * 0.28;
      out.oceanSkyReflect.lerp(STORM_SKY_MID, overcast * 0.65);
      out.oceanSunColor.multiplyScalar(1.0 - overcast * 0.72);
    }

    // Apply distant lightning illumination flash (modulating existing lights only!)
    const flash = this.lightningFlash;
    out.lightningFlash = flash;
    if (flash > 0.01) {
      out.hemiSkyColor.lerp(LIGHTNING_TINT, flash * 0.65);
      out.hemiIntensity += flash * 0.85;
      out.rimColor.lerp(LIGHTNING_TINT, flash * 0.75);
      out.rimIntensity += flash * 1.15;
      out.fogColor.lerp(LIGHTNING_TINT, flash * 0.22);
    }

    out.rainIntensity = this.rainIntensity;
    out.stormIntensity = this.stormIntensity;
  }

  public dispose(): void {
    this.rainGeometry.dispose();
    this.rainMaterial.dispose();
    this.rainGroup.removeFromParent();
  }
}

function lerpHex(out: THREE.Color, hexA: number, hexB: number, t: number): void {
  TMP_COLOR_A.setHex(hexA);
  TMP_COLOR_B.setHex(hexB);
  out.copy(TMP_COLOR_A).lerp(TMP_COLOR_B, t);
}
