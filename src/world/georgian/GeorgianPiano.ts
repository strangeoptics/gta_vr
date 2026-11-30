import * as THREE from 'three';
import { createCanvas, makeCanvasTexture } from '../kit/MaterialLibrary';

/**
 * Interactive Web-Audio Concert Grand Piano for The Georgian Hotel Lobby.
 * Supports:
 * - Desktop: 2-octave Art Deco HTML overlay (mouse/touch + QWERTZ/QWERTY keyboard + 3 demo songs)
 * - 3D World: 25 individually animated 3D piano keys (C4..C6) that physically depress when played
 * - WebXR VR: Two-handed direct physical hand-touch playing with Quest haptic feedback,
 *   PLUS right-controller laser-pointer playing on both the 3D keys and 3D music-stand demo buttons!
 */

interface PianoKeyDef {
  readonly note: string;
  readonly midi: number;
  readonly freq: number;
  readonly isBlack: boolean;
  readonly keyHint: string;
  readonly codes: readonly string[];
}

interface DemoStep {
  readonly delayMs: number;
  readonly notes: readonly string[];
  readonly durationSec: number;
}

interface DemoSong {
  readonly id: string;
  readonly label: string;
  readonly steps: readonly DemoStep[];
}

interface Key3DMeshEntry {
  readonly key: PianoKeyDef;
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshStandardMaterial;
  readonly baseY: number;
  readonly centerX: number;
  readonly centerZ: number;
  readonly halfX: number;
  readonly halfZ: number;
  pressAmount: number;
}

export interface GeorgianPianoVrStatus {
  nearPiano: boolean;
  pointingAtPiano: boolean;
}

export interface GeorgianPianoHandle {
  setVrActive(active: boolean): void;
  setOnNotePlayed(cb: (note: string, durationSec: number) => void): void;
  playRemoteNote(note: string, durationSec: number, listenerPos: THREE.Vector3): void;
  updateVr(
    leftHandPos: THREE.Vector3,
    rightHandPos: THREE.Vector3,
    aimOrigin: THREE.Vector3 | null,
    aimDir: THREE.Vector3 | null,
    triggerJustPressed: boolean,
    onHaptic?: (hand: 'left' | 'right', intensity: number, durationMs: number) => void
  ): GeorgianPianoVrStatus;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const KEY_BINDINGS: ReadonlyArray<{ hint: string; codes: readonly string[] }> = [
  { hint: 'A', codes: ['KeyA'] },                 // C4
  { hint: 'W', codes: ['KeyW'] },                 // C#4
  { hint: 'S', codes: ['KeyS'] },                 // D4
  { hint: 'E', codes: ['KeyE'] },                 // D#4
  { hint: 'D', codes: ['KeyD'] },                 // E4
  { hint: 'F', codes: ['KeyF'] },                 // F4
  { hint: 'T', codes: ['KeyT'] },                 // F#4
  { hint: 'G', codes: ['KeyG'] },                 // G4
  { hint: 'Y', codes: ['KeyY', 'KeyZ'] },         // G#4
  { hint: 'H', codes: ['KeyH'] },                 // A4
  { hint: 'U', codes: ['KeyU'] },                 // A#4
  { hint: 'J', codes: ['KeyJ'] },                 // B4
  { hint: 'K', codes: ['KeyK'] },                 // C5
  { hint: 'O', codes: ['KeyO'] },                 // C#5
  { hint: 'L', codes: ['KeyL'] },                 // D5
  { hint: 'P', codes: ['KeyP'] },                 // D#5
  { hint: 'Ö', codes: ['Semicolon'] },            // E5
  { hint: 'Ä', codes: ['Quote'] },                // F5
  { hint: '1', codes: ['Digit1'] },               // F#5
  { hint: '2', codes: ['Digit2'] },               // G5
  { hint: '3', codes: ['Digit3'] },               // G#5
  { hint: '4', codes: ['Digit4'] },               // A5
  { hint: '5', codes: ['Digit5'] },               // A#5
  { hint: '6', codes: ['Digit6'] },               // B5
  { hint: '7', codes: ['Digit7'] },               // C6
];

const PIANO_KEYS: readonly PianoKeyDef[] = KEY_BINDINGS.map((bind, i) => {
  const midi = 60 + i; // C4 (60) .. C6 (84)
  const name = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return {
    note: `${name}${octave}`,
    midi,
    freq: midiToFreq(midi),
    isBlack: name.includes('#'),
    keyHint: bind.hint,
    codes: bind.codes,
  };
});

const DEMO_SONGS: readonly DemoSong[] = [
  {
    id: 'art-deco-jazz',
    label: '♪ 1933 Art-Deco Jazz',
    steps: [
      { delayMs: 0, notes: ['C4', 'E4', 'G4', 'B4'], durationSec: 1.1 },
      { delayMs: 420, notes: ['D5'], durationSec: 0.45 },
      { delayMs: 740, notes: ['E5'], durationSec: 0.55 },
      { delayMs: 1120, notes: ['A4', 'C5', 'E5', 'G5'], durationSec: 1.0 },
      { delayMs: 1580, notes: ['F5'], durationSec: 0.45 },
      { delayMs: 1900, notes: ['E5'], durationSec: 0.5 },
      { delayMs: 2260, notes: ['D4', 'F4', 'A4', 'C5'], durationSec: 1.1 },
      { delayMs: 2720, notes: ['E5'], durationSec: 0.45 },
      { delayMs: 3040, notes: ['D5'], durationSec: 0.5 },
      { delayMs: 3420, notes: ['G4', 'B4', 'D5', 'F5'], durationSec: 1.05 },
      { delayMs: 3920, notes: ['E5'], durationSec: 0.5 },
      { delayMs: 4320, notes: ['C4', 'E4', 'G4', 'C5', 'E5'], durationSec: 1.8 },
    ],
  },
  {
    id: 'miami-sunset',
    label: "♪ Miami Sunset '86",
    steps: [
      { delayMs: 0, notes: ['A4', 'C5', 'E5'], durationSec: 0.8 },
      { delayMs: 300, notes: ['A5'], durationSec: 0.5 },
      { delayMs: 600, notes: ['G5'], durationSec: 0.5 },
      { delayMs: 900, notes: ['E5'], durationSec: 0.6 },
      { delayMs: 1260, notes: ['F4', 'A4', 'C5'], durationSec: 0.8 },
      { delayMs: 1560, notes: ['F5'], durationSec: 0.5 },
      { delayMs: 1860, notes: ['E5'], durationSec: 0.5 },
      { delayMs: 2160, notes: ['C5'], durationSec: 0.6 },
      { delayMs: 2520, notes: ['C4', 'E4', 'G4'], durationSec: 0.8 },
      { delayMs: 2820, notes: ['G5'], durationSec: 0.5 },
      { delayMs: 3120, notes: ['E5'], durationSec: 0.5 },
      { delayMs: 3420, notes: ['D5'], durationSec: 0.6 },
      { delayMs: 3780, notes: ['G4', 'B4', 'D5', 'G5'], durationSec: 1.4 },
    ],
  },
  {
    id: 'moonlight',
    label: '♪ Mondschein-Intro',
    steps: [
      { delayMs: 0, notes: ['C#4', 'G#4'], durationSec: 0.9 },
      { delayMs: 260, notes: ['C#5'], durationSec: 0.7 },
      { delayMs: 520, notes: ['E5'], durationSec: 0.7 },
      { delayMs: 780, notes: ['G#4'], durationSec: 0.7 },
      { delayMs: 1040, notes: ['C#5'], durationSec: 0.7 },
      { delayMs: 1300, notes: ['E5'], durationSec: 0.7 },
      { delayMs: 1560, notes: ['G#4', 'B4'], durationSec: 0.9 },
      { delayMs: 1820, notes: ['C#5'], durationSec: 0.7 },
      { delayMs: 2080, notes: ['E5'], durationSec: 0.7 },
      { delayMs: 2340, notes: ['A4'], durationSec: 0.9 },
      { delayMs: 2600, notes: ['C#5'], durationSec: 0.7 },
      { delayMs: 2860, notes: ['E5'], durationSec: 0.9 },
      { delayMs: 3160, notes: ['G#4', 'C#5', 'E5', 'G#5'], durationSec: 1.6 },
    ],
  },
];

let stylesInjected = false;

function ensurePianoStyles(): void {
  if (stylesInjected) return;
  stylesInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    .georgian-piano-backdrop {
      position: fixed;
      inset: 0;
      z-index: 9500;
      display: none;
      align-items: flex-end;
      justify-content: center;
      padding: 24px 16px 32px;
      background: radial-gradient(circle at 50% 65%, rgba(16, 46, 50, 0.35), rgba(8, 16, 22, 0.72));
      backdrop-filter: blur(4px);
      font-family: "Segoe UI", Georgia, serif;
      user-select: none;
    }
    .georgian-piano-backdrop.is-open { display: flex; }
    .georgian-piano-card {
      width: min(940px, 96vw);
      background: linear-gradient(180deg, #163d42 0%, #0f292d 100%);
      border: 2px solid #e2b242;
      border-radius: 14px;
      box-shadow: 0 22px 60px rgba(0, 0, 0, 0.72), inset 0 0 0 2px rgba(226, 178, 66, 0.22);
      padding: 16px 20px 20px;
      color: #f6eedb;
    }
    .georgian-piano-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .georgian-piano-title {
      font-family: Georgia, serif;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: #f6d16a;
    }
    .georgian-piano-sub {
      font-size: 12px;
      color: #a9dede;
      margin-top: 2px;
    }
    .georgian-piano-note-readout {
      min-width: 78px;
      text-align: center;
      padding: 5px 12px;
      border-radius: 8px;
      background: rgba(10, 26, 29, 0.8);
      border: 1px solid rgba(226, 178, 66, 0.5);
      color: #ffe28a;
      font-weight: 700;
      font-size: 14px;
      letter-spacing: 0.08em;
    }
    .georgian-piano-toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .georgian-piano-btn {
      background: rgba(24, 72, 78, 0.85);
      color: #f6eedb;
      border: 1px solid rgba(226, 178, 66, 0.55);
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.12s, transform 0.08s;
    }
    .georgian-piano-btn:hover { background: rgba(42, 114, 120, 0.95); }
    .georgian-piano-btn.is-close {
      margin-left: auto;
      background: rgba(124, 38, 48, 0.85);
      border-color: rgba(248, 168, 168, 0.55);
    }
    .georgian-piano-btn.is-close:hover { background: rgba(168, 48, 60, 0.95); }
    .georgian-piano-keys {
      position: relative;
      display: flex;
      height: 176px;
      background: #121418;
      border: 2px solid #c99a32;
      border-radius: 8px;
      padding: 4px 4px 6px;
      gap: 2px;
    }
    .georgian-key-white {
      position: relative;
      flex: 1;
      height: 100%;
      background: linear-gradient(180deg, #faf7ef 0%, #ede6d4 88%, #d6ccb4 100%);
      border: 1px solid #9c927d;
      border-radius: 0 0 6px 6px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      padding-bottom: 8px;
      color: #244044;
      font-size: 11px;
      font-weight: 700;
      transition: background 0.06s, transform 0.06s;
    }
    .georgian-key-white.is-active {
      background: linear-gradient(180deg, #ffe799 0%, #f0be42 100%);
      transform: translateY(2px);
      color: #162426;
    }
    .georgian-key-black {
      position: absolute;
      top: 4px;
      width: 4.1%;
      height: 60%;
      z-index: 3;
      background: linear-gradient(180deg, #2d323c 0%, #14171d 88%, #090b0e 100%);
      border: 1px solid #090b0e;
      border-radius: 0 0 5px 5px;
      box-shadow: 0 4px 8px rgba(0, 0, 0, 0.55);
      cursor: pointer;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding-bottom: 6px;
      color: #e8d296;
      font-size: 10px;
      font-weight: 700;
      transition: background 0.06s, transform 0.06s;
    }
    .georgian-key-black.is-active {
      background: linear-gradient(180deg, #4ec6c8 0%, #247b82 100%);
      color: #fff;
      transform: translateY(2px);
    }
    .georgian-key-note { font-size: 9px; opacity: 0.72; margin-top: 2px; }
  `;
  document.head.appendChild(style);
}

function createMusicStandTexture(hoveredRow: number): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(512, 320);
  ctx.fillStyle = '#13363b';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#e4b648';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 308);

  ctx.fillStyle = '#f8d678';
  ctx.font = '700 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('the GEORGIAN · VR-KLAVIER', 256, 40);

  ctx.fillStyle = '#a4dede';
  ctx.font = '600 16px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Tasten mit Händen antippen · oder Demo wählen:', 256, 74);

  const rows = [
    DEMO_SONGS[0].label,
    DEMO_SONGS[1].label,
    DEMO_SONGS[2].label,
    '■ Demo stoppen',
  ];

  for (let i = 0; i < rows.length; i++) {
    const ry = 104 + i * 50;
    const isHover = i === hoveredRow;
    ctx.fillStyle = isHover ? '#2c7e84' : '#1b4b52';
    ctx.fillRect(36, ry, 440, 40);
    ctx.strokeStyle = isHover ? '#ffe28a' : 'rgba(228, 182, 72, 0.55)';
    ctx.lineWidth = isHover ? 3 : 2;
    ctx.strokeRect(36, ry, 440, 40);

    ctx.fillStyle = isHover ? '#ffffff' : '#f4ecd8';
    ctx.font = '700 20px "Segoe UI", Arial, sans-serif';
    ctx.fillText(rows[i], 256, ry + 21);
  }

  return makeCanvasTexture(c);
}

export class GeorgianPianoController implements GeorgianPianoHandle {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private backdrop: HTMLDivElement | null = null;
  private noteReadoutEl: HTMLDivElement | null = null;
  private readonly keyElements = new Map<string, HTMLButtonElement>();
  private readonly codeToKey = new Map<string, PianoKeyDef>();
  private readonly noteToKey = new Map<string, PianoKeyDef>();
  private readonly heldCodes = new Set<string>();
  private readonly demoTimers: number[] = [];
  private openState = false;

  // 3D movable keyboard + VR music-stand demo panel state (zero hot-loop allocations)
  private readonly keys3D: Key3DMeshEntry[] = [];
  private readonly noteToKey3D = new Map<string, Key3DMeshEntry>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly rayTargets: THREE.Object3D[] = [];
  private readonly rayHits: THREE.Intersection[] = [];
  private musicStandMesh: THREE.Mesh | null = null;
  private musicStandMat: THREE.MeshStandardMaterial | null = null;
  private lastHoveredStandRow = -1;
  private pianoOriginX = 0;
  private pianoFloorY = 0;
  private pianoOriginZ = 0;
  private leftTouchedNote: string | null = null;
  private rightTouchedNote: string | null = null;
  private vrActive = false;
  private onNotePlayed: ((note: string, durationSec: number) => void) | null = null;
  private readonly vrStatusOut: GeorgianPianoVrStatus = {
    nearPiano: false,
    pointingAtPiano: false,
  };

  public setOnNotePlayed(cb: (note: string, durationSec: number) => void): void {
    this.onNotePlayed = cb;
  }

  public playRemoteNote(note: string, durationSec: number, listenerPos: THREE.Vector3): void {
    const key = this.noteToKey.get(note);
    if (!key) return;
    const dx = listenerPos.x - this.pianoOriginX;
    const dz = listenerPos.z - this.pianoOriginZ;
    const distSq = dx * dx + dz * dz;
    if (distSq <= 32 * 32) {
      this.playNote(key, durationSec, true);
    } else {
      // Even from further away, depress the 3D key without starting WebAudio
      const key3D = this.noteToKey3D.get(key.note);
      if (key3D) {
        key3D.pressAmount = 1.0;
        key3D.mesh.position.y = key3D.baseY - 0.018;
        key3D.mesh.rotation.z = -0.07;
        key3D.mat.emissiveIntensity = 0.85;
      }
    }
  }

  public setVrActive(active: boolean): void {
    this.vrActive = active;
    if (active && this.openState) {
      this.close();
    }
  }

  constructor() {
    for (const key of PIANO_KEYS) {
      this.noteToKey.set(key.note, key);
      for (const code of key.codes) {
        this.codeToKey.set(code, key);
      }
    }
  }

  /**
   * Builds 25 individual, physically depressible 3D piano keys (C4..C6) and a
   * laser-clickable 3D Art Deco music-stand demo panel directly on the Grand Piano.
   */
  public attach3DKeyboard(parent: THREE.Object3D, pianoX: number, floorY: number, pianoZ: number): void {
    this.pianoOriginX = pianoX;
    this.pianoFloorY = floorY;
    this.pianoOriginZ = pianoZ;

    const keyGroup = new THREE.Group();
    keyGroup.name = 'GeorgianGrandPiano3DKeys';

    const whiteKeys = PIANO_KEYS.filter((k) => !k.isBlack);
    const totalSpanZ = 1.4;
    const whiteStepZ = totalSpanZ / whiteKeys.length; // ~0.093 m per white key (easy to press in VR!)
    const whiteW = whiteStepZ - 0.005;
    const whiteLenX = 0.28;
    const whiteH = 0.05;
    const keyBaseY = floorY + 0.79;
    const keyCenterX = pianoX + 0.88;
    // Pianist faces -X: +Z is LEFT (deep bass C4), -Z is RIGHT (high treble C6)!
    const startZ = pianoZ + totalSpanZ * 0.5;

    const whiteGeo = new THREE.BoxGeometry(whiteLenX, whiteH, whiteW);
    const blackGeo = new THREE.BoxGeometry(0.17, 0.044, whiteW * 0.64);

    let whiteIdx = 0;
    for (const key of PIANO_KEYS) {
      const isBlack = key.isBlack;
      const mat = new THREE.MeshStandardMaterial({
        color: isBlack ? 0x16181f : 0xf6f0e2,
        emissive: isBlack ? 0x24b4ba : 0xe8b434,
        emissiveIntensity: 0,
        roughness: isBlack ? 0.28 : 0.36,
        metalness: isBlack ? 0.25 : 0.04,
      });

      const cx = isBlack ? keyCenterX - 0.055 : keyCenterX;
      const cy = isBlack ? keyBaseY + 0.032 : keyBaseY;
      const cz = isBlack
        ? startZ - whiteIdx * whiteStepZ
        : startZ - (whiteIdx + 0.5) * whiteStepZ;

      const mesh = new THREE.Mesh(isBlack ? blackGeo : whiteGeo, mat);
      mesh.position.set(cx, cy, cz);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.name = `georgian-key-${key.note}`;
      keyGroup.add(mesh);

      const entry: Key3DMeshEntry = {
        key,
        mesh,
        mat,
        baseY: cy,
        centerX: cx,
        centerZ: cz,
        halfX: isBlack ? 0.1 : 0.15,
        halfZ: isBlack ? whiteW * 0.38 : whiteW * 0.52,
        pressAmount: 0,
      };
      this.keys3D.push(entry);
      this.noteToKey3D.set(key.note, entry);
      this.rayTargets.push(mesh);

      if (!isBlack) whiteIdx++;
    }

    // Freestanding Art Deco Brass Pedestal Demo Stand placed cleanly BESIDE the Grand Piano (+Z side)
    const standW = 0.72;
    const standH = 0.46;
    const standX = pianoX + 0.68;
    const standZ = pianoZ + 1.42;
    const standTopY = floorY + 1.32;

    const standBrassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a83c,
      roughness: 0.34,
      metalness: 0.68,
    });
    const standFrameMat = new THREE.MeshStandardMaterial({
      color: 0x13282c,
      roughness: 0.55,
      metalness: 0.25,
    });

    // Grounded weighted brass base + slender brass pedestal column
    const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.05, 14), standBrassMat);
    baseMesh.position.set(standX, floorY + 0.025, standZ);
    keyGroup.add(baseMesh);

    const poleH = standTopY - floorY - 0.16;
    const poleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, poleH, 10), standBrassMat);
    poleMesh.position.set(standX, floorY + 0.05 + poleH * 0.5, standZ);
    keyGroup.add(poleMesh);

    // Angled Art Deco demo board facing toward the pianist (+X, slightly turned inward toward piano bench)
    const standTex = createMusicStandTexture(-1);
    const standMat = new THREE.MeshStandardMaterial({
      map: standTex,
      emissive: 0xffffff,
      emissiveMap: standTex,
      emissiveIntensity: 0.34,
      roughness: 0.45,
    });
    const standHolder = new THREE.Group();
    standHolder.position.set(standX, standTopY, standZ);
    standHolder.rotation.order = 'YXZ';
    standHolder.rotation.y = Math.PI * 0.5 + 0.34;
    standHolder.rotation.x = -0.24;

    const backing = new THREE.Mesh(new THREE.BoxGeometry(standW + 0.05, standH + 0.05, 0.028), standFrameMat);
    backing.position.z = -0.017;
    standHolder.add(backing);

    const lipMesh = new THREE.Mesh(new THREE.BoxGeometry(standW + 0.06, 0.032, 0.06), standBrassMat);
    lipMesh.position.set(0, -standH * 0.5 - 0.018, 0.014);
    standHolder.add(lipMesh);

    const standMesh = new THREE.Mesh(new THREE.PlaneGeometry(standW, standH), standMat);
    standMesh.position.z = 0.002;
    standMesh.name = 'georgian-piano-vr-stand';
    standHolder.add(standMesh);
    keyGroup.add(standHolder);

    this.musicStandMesh = standMesh;
    this.musicStandMat = standMat;
    this.rayTargets.push(standMesh);

    parent.add(keyGroup);
  }

  /**
   * Smoothly animates depressed 3D piano keys springing back to rest (zero allocations).
   */
  public update3D(dt: number): void {
    const decay = Math.min(1, dt * 7.5);
    for (let i = 0; i < this.keys3D.length; i++) {
      const k = this.keys3D[i];
      if (k.pressAmount <= 0.001) continue;
      k.pressAmount = Math.max(0, k.pressAmount - decay);
      k.mesh.position.y = k.baseY - k.pressAmount * 0.018;
      k.mesh.rotation.z = -k.pressAmount * 0.07;
      k.mat.emissiveIntensity = k.pressAmount * 0.85;
    }
  }

  /**
   * Enables two-handed physical VR touch playing AND right-controller laser-pointer
   * playing on both the 3D piano keys and the 3D music-stand demo buttons.
   * Returns true if the VR aim ray is actively pointing at the piano/music-stand.
   */
  public updateVr(
    leftHandPos: THREE.Vector3,
    rightHandPos: THREE.Vector3,
    aimOrigin: THREE.Vector3 | null,
    aimDir: THREE.Vector3 | null,
    triggerJustPressed: boolean,
    onHaptic?: (hand: 'left' | 'right', intensity: number, durationMs: number) => void
  ): GeorgianPianoVrStatus {
    this.vrStatusOut.nearPiano = false;
    this.vrStatusOut.pointingAtPiano = false;
    if (this.keys3D.length === 0) return this.vrStatusOut;

    // Fast proximity gate (0 cost when away from The Georgian Lobby)
    const dxL = leftHandPos.x - (this.pianoOriginX + 0.85);
    const dzL = leftHandPos.z - this.pianoOriginZ;
    const dxR = rightHandPos.x - (this.pianoOriginX + 0.85);
    const dzR = rightHandPos.z - this.pianoOriginZ;
    const distSq = Math.min(dxL * dxL + dzL * dzL, dxR * dxR + dzR * dzR);
    if (distSq > 16.0) {
      this.leftTouchedNote = null;
      this.rightTouchedNote = null;
      this.setHoveredStandRow(-1);
      return this.vrStatusOut;
    }

    this.vrStatusOut.nearPiano = true;

    // Reset passive hover glow on unpressed keys before applying fresh hand/ray hover
    for (let i = 0; i < this.keys3D.length; i++) {
      const k = this.keys3D[i];
      if (k.pressAmount <= 0.001) {
        k.mat.emissiveIntensity = 0;
      }
    }

    // 1. Physical two-handed direct fingertip touch on the 3D piano keys
    this.leftTouchedNote = this.checkHandTouch('left', leftHandPos, this.leftTouchedNote, onHaptic);
    this.rightTouchedNote = this.checkHandTouch('right', rightHandPos, this.rightTouchedNote, onHaptic);

    // 2. Right-controller Aim-Ray playing on 3D keys & 3D Music-Stand Demo Panel
    if (!aimOrigin || !aimDir) {
      this.setHoveredStandRow(-1);
      return this.vrStatusOut;
    }

    this.raycaster.set(aimOrigin, aimDir);
    this.raycaster.near = 0.04;
    this.raycaster.far = 4.5;
    this.rayHits.length = 0;
    this.raycaster.intersectObjects(this.rayTargets, false, this.rayHits);

    if (this.rayHits.length === 0) {
      this.setHoveredStandRow(-1);
      return this.vrStatusOut;
    }

    const hit = this.rayHits[0];
    if (hit.object === this.musicStandMesh && hit.uv) {
      const pxY = (1 - hit.uv.y) * 320;
      const row = pxY >= 104 && pxY <= 304 ? Math.min(3, Math.floor((pxY - 104) / 50)) : -1;
      this.setHoveredStandRow(row);
      if (triggerJustPressed && row >= 0) {
        if (row < DEMO_SONGS.length) {
          this.playDemo(DEMO_SONGS[row], true);
        } else {
          this.stopDemo();
        }
        onHaptic?.('right', 0.45, 32);
      }
      this.vrStatusOut.pointingAtPiano = true;
      return this.vrStatusOut;
    }

    this.setHoveredStandRow(-1);
    for (let i = 0; i < this.keys3D.length; i++) {
      const entry = this.keys3D[i];
      if (entry.mesh === hit.object) {
        if (entry.pressAmount < 0.25) {
          entry.mat.emissiveIntensity = 0.34;
        }
        if (triggerJustPressed) {
          this.playNote(entry.key, 1.45);
          onHaptic?.('right', 0.38, 24);
        }
        this.vrStatusOut.pointingAtPiano = true;
        return this.vrStatusOut;
      }
    }
    return this.vrStatusOut;
  }

  private checkHandTouch(
    hand: 'left' | 'right',
    pos: THREE.Vector3,
    prevNote: string | null,
    onHaptic?: (hand: 'left' | 'right', intensity: number, durationMs: number) => void
  ): string | null {
    // Generous hover zone above the keys (shows soft glow before pressing!) and reliable press zone
    const hoverMaxY = this.pianoFloorY + 1.06;
    const pressMaxY = this.pianoFloorY + 0.9;
    const pressMinY = this.pianoFloorY + 0.66;
    if (pos.y < pressMinY || pos.y > hoverMaxY) return null;

    // Check black keys first (slightly raised on the back half), then white keys
    let hitEntry: Key3DMeshEntry | null = null;
    for (let pass = 0; pass < 2 && !hitEntry; pass++) {
      const wantBlack = pass === 0;
      for (let i = 0; i < this.keys3D.length; i++) {
        const k = this.keys3D[i];
        if (k.key.isBlack !== wantBlack) continue;
        if (
          Math.abs(pos.x - k.centerX) <= k.halfX + 0.045 &&
          Math.abs(pos.z - k.centerZ) <= k.halfZ + 0.004
        ) {
          hitEntry = k;
          break;
        }
      }
    }

    if (!hitEntry) return null;

    // Soft hover cue while fingertip is poised just above the key
    if (pos.y > pressMaxY) {
      if (hitEntry.pressAmount < 0.2) {
        hitEntry.mat.emissiveIntensity = 0.24;
      }
      // Lifting fingertip above pressMaxY resets prevNote so rapid same-key tapping works!
      return null;
    }

    if (hitEntry.key.note !== prevNote) {
      this.playNote(hitEntry.key, 1.45);
      onHaptic?.(hand, 0.42, 24);
    }
    return hitEntry.key.note;
  }

  private setHoveredStandRow(row: number): void {
    if (row === this.lastHoveredStandRow || !this.musicStandMat) return;
    this.lastHoveredStandRow = row;
    const nextTex = createMusicStandTexture(row);
    const prevMap = this.musicStandMat.map;
    this.musicStandMat.map = nextTex;
    this.musicStandMat.emissiveMap = nextTex;
    this.musicStandMat.needsUpdate = true;
    prevMap?.dispose();
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(): void {
    if (this.vrActive) {
      // In VR, start a classy welcome jazz demo right on the 3D keys (HTML overlay isn't visible in XR)
      this.playDemo(DEMO_SONGS[0], true);
      return;
    }
    if (this.openState) return;
    this.openState = true;
    this.ensureUi();
    this.ensureAudio();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.backdrop?.classList.add('is-open');
    window.addEventListener('keydown', this.onKeyDownCapture, true);
    window.addEventListener('keyup', this.onKeyUpCapture, true);
  }

  public close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.stopDemo();
    this.heldCodes.clear();
    this.backdrop?.classList.remove('is-open');
    window.removeEventListener('keydown', this.onKeyDownCapture, true);
    window.removeEventListener('keyup', this.onKeyUpCapture, true);

    const canvas = document.querySelector('canvas');
    if (canvas && !document.pointerLockElement) {
      try {
        void canvas.requestPointerLock?.();
      } catch {
        // Ignore if browser rejects pointer lock outside user gesture
      }
    }
  }

  public dispose(): void {
    this.close();
    this.backdrop?.remove();
    this.backdrop = null;
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
      this.masterGain = null;
    }
  }

  private ensureAudio(): void {
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
  }

  private playNote(key: PianoKeyDef, durationSec = 1.45, fromRemote = false): void {
    if (!fromRemote) {
      this.onNotePlayed?.(key.note, durationSec);
    }
    this.ensureAudio();
    const ctx = this.audioCtx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    const now = ctx.currentTime;

    // Warm acoustic grand piano lowpass filter (bright hammer attack -> mellow sustain)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5200, key.freq * 7.5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(520, key.freq * 1.9), now + durationSec * 0.85);
    filter.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.55, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.18, now + 0.24);
    env.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    filter.connect(env);
    env.connect(master);

    // 3-partial acoustic string voice (fundamental + octave + 12th)
    const partials: Array<{ mult: number; type: OscillatorType; gain: number; detune: number }> = [
      { mult: 1, type: 'triangle', gain: 0.72, detune: 0 },
      { mult: 2, type: 'sine', gain: 0.24, detune: 2.5 },
      { mult: 3, type: 'sine', gain: 0.09, detune: -2.0 },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const pGain = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(key.freq * p.mult, now);
      osc.detune.setValueAtTime(p.detune, now);
      pGain.gain.value = p.gain;
      osc.connect(pGain);
      pGain.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    }

    // Physically depress the matching 3D piano key mesh!
    const key3D = this.noteToKey3D.get(key.note);
    if (key3D) {
      key3D.pressAmount = 1.0;
      key3D.mesh.position.y = key3D.baseY - 0.018;
      key3D.mesh.rotation.z = -0.07;
      key3D.mat.emissiveIntensity = 0.85;
    }

    if (this.noteReadoutEl) {
      this.noteReadoutEl.textContent = `♪ ${key.note}`;
    }
    this.flashKey(key.note, Math.min(480, Math.round(durationSec * 360)));
  }

  private flashKey(note: string, ms: number): void {
    const el = this.keyElements.get(note);
    if (!el) return;
    el.classList.add('is-active');
    const timer = window.setTimeout(() => {
      el.classList.remove('is-active');
    }, ms);
    this.demoTimers.push(timer);
  }

  private stopDemo(): void {
    while (this.demoTimers.length > 0) {
      const t = this.demoTimers.pop();
      if (t !== undefined) window.clearTimeout(t);
    }
    for (const el of this.keyElements.values()) {
      el.classList.remove('is-active');
    }
  }

  private playDemo(song: DemoSong, allowClosed = false): void {
    this.stopDemo();
    this.ensureAudio();
    for (const step of song.steps) {
      const timer = window.setTimeout(() => {
        if (!allowClosed && !this.openState) return;
        for (const note of step.notes) {
          const key = this.noteToKey.get(note);
          if (key) this.playNote(key, step.durationSec);
        }
      }, step.delayMs);
      this.demoTimers.push(timer);
    }
  }

  private readonly onKeyDownCapture = (e: KeyboardEvent): void => {
    if (!this.openState) return;
    e.preventDefault();
    e.stopImmediatePropagation();

    if (e.code === 'Escape') {
      this.close();
      return;
    }
    if (e.repeat || this.heldCodes.has(e.code)) return;

    const key = this.codeToKey.get(e.code);
    if (key) {
      this.heldCodes.add(e.code);
      this.playNote(key);
    }
  };

  private readonly onKeyUpCapture = (e: KeyboardEvent): void => {
    if (!this.openState) return;
    e.stopImmediatePropagation();
    this.heldCodes.delete(e.code);
  };

  private ensureUi(): void {
    if (this.backdrop) return;
    ensurePianoStyles();

    const backdrop = document.createElement('div');
    backdrop.className = 'georgian-piano-backdrop';

    const card = document.createElement('div');
    card.className = 'georgian-piano-card';

    const header = document.createElement('div');
    header.className = 'georgian-piano-header';

    const titleWrap = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'georgian-piano-title';
    title.textContent = 'the GEORGIAN — Konzertflügel';
    const sub = document.createElement('div');
    sub.className = 'georgian-piano-sub';
    sub.textContent = 'Spiele per Mausklick oder Tastatur (A–L, W/E/T/Y/U/O/P, 1–7) · [Esc] zum Aufstehen';
    titleWrap.append(title, sub);

    const readout = document.createElement('div');
    readout.className = 'georgian-piano-note-readout';
    readout.textContent = '♪ Bereit';
    this.noteReadoutEl = readout;

    header.append(titleWrap, readout);

    const toolbar = document.createElement('div');
    toolbar.className = 'georgian-piano-toolbar';

    for (const song of DEMO_SONGS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'georgian-piano-btn';
      btn.textContent = song.label;
      btn.addEventListener('click', () => this.playDemo(song));
      toolbar.appendChild(btn);
    }

    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'georgian-piano-btn';
    stopBtn.textContent = '■ Stopp';
    stopBtn.addEventListener('click', () => this.stopDemo());
    toolbar.appendChild(stopBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'georgian-piano-btn is-close';
    closeBtn.textContent = 'Aufstehen [Esc]';
    closeBtn.addEventListener('click', () => this.close());
    toolbar.appendChild(closeBtn);

    const keysWrap = document.createElement('div');
    keysWrap.className = 'georgian-piano-keys';

    const whiteKeys = PIANO_KEYS.filter((k) => !k.isBlack);
    const whiteCount = whiteKeys.length; // 15 white keys (C4..C6)
    let whiteIdx = 0;

    for (const key of PIANO_KEYS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = key.isBlack ? 'georgian-key-black' : 'georgian-key-white';

      if (key.isBlack) {
        const leftPct = (whiteIdx / whiteCount) * 100 - 2.05;
        btn.style.left = `${leftPct.toFixed(2)}%`;
        btn.textContent = key.keyHint;
      } else {
        whiteIdx++;
        const hintSpan = document.createElement('span');
        hintSpan.textContent = key.keyHint;
        const noteSpan = document.createElement('span');
        noteSpan.className = 'georgian-key-note';
        noteSpan.textContent = key.note;
        btn.append(hintSpan, noteSpan);
      }

      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        this.playNote(key);
      });

      this.keyElements.set(key.note, btn);
      keysWrap.appendChild(btn);
    }

    card.append(header, toolbar, keysWrap);
    backdrop.appendChild(card);

    backdrop.addEventListener('pointerdown', (ev) => {
      if (ev.target === backdrop) {
        this.close();
      }
    });

    document.body.appendChild(backdrop);
    this.backdrop = backdrop;
  }
}
