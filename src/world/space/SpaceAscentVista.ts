import * as THREE from 'three';
import { createSeededRandom } from '../CityLayout';
import { createCanvas, getCachedTexture, makeCanvasTexture } from '../kit/MaterialLibrary';
import { SPACE_BASE_CENTER_X, SPACE_BASE_CENTER_Z } from './SpaceElevatorLayout';

function getAscentEarthVistaTexture(): THREE.CanvasTexture {
  return getCachedTexture('space-ascent-earth-vista', () => {
    const size = 1024;
    const [c, ctx] = createCanvas(size, size);
    const rand = createSeededRandom(19860919);
    const half = size * 0.5;

    // 1. Deep Atlantic Ocean base (fills east +X side & outer planetary rim)
    const oceanGrad = ctx.createLinearGradient(half - 40, 0, size, 0);
    oceanGrad.addColorStop(0, '#165a78');
    oceanGrad.addColorStop(0.18, '#0c3562');
    oceanGrad.addColorStop(0.65, '#071d3d');
    oceanGrad.addColorStop(1, '#041026');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, size, size);

    // 2. Continental landmass on the West (-X) half with an organic N-S coastline
    //    matching Palm City's exact orientation (+X = East Ocean, -X = West Continent)
    const coastX = new Float32Array(size);
    for (let y = 0; y < size; y++) {
      const ny = (y - half) / half;
      const wave =
        Math.sin(ny * 5.2) * 28 +
        Math.cos(ny * 11.4 + 0.8) * 14 +
        Math.sin(ny * 23.0) * 6;
      // Keep coastline neatly aligned just east of the city center (x ≈ half + 92)
      const localPin = Math.exp(-ny * ny * 18.0);
      coastX[y] = half + 92 + wave * (1 - localPin * 0.72);
    }

    // Turquoise shallow coastal shelf strip east of the coastline
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y < size; y += 4) {
      ctx.lineTo(coastX[y] + 24, y);
    }
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fillStyle = 'rgba(34, 138, 168, 0.42)';
    ctx.fill();

    // Main continental landmass (lush coastal Florida/subtropical greens & interior)
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y < size; y += 2) {
      ctx.lineTo(coastX[y], y);
    }
    ctx.lineTo(0, size);
    ctx.closePath();
    const landGrad = ctx.createLinearGradient(0, 0, half + 110, 0);
    landGrad.addColorStop(0, '#1b3528');
    landGrad.addColorStop(0.45, '#254832');
    landGrad.addColorStop(0.85, '#34583c');
    landGrad.addColorStop(1, '#c6b188'); // Sandy golden coastline strip
    ctx.fillStyle = landGrad;
    ctx.fill();

    // Natural biome variation: wetlands, forests, interior lakes & sandy ridges
    for (let i = 0; i < 420; i++) {
      const py = Math.floor(rand() * size);
      const maxX = coastX[py] - 18;
      if (maxX <= 12) continue;
      const px = rand() * maxX;
      const rw = 10 + rand() * 44;
      const rh = 8 + rand() * 32;
      const roll = rand();
      if (roll < 0.14) {
        // Inland lakes & rivers
        ctx.fillStyle = 'rgba(14, 52, 92, 0.65)';
      } else if (roll < 0.58) {
        // Dense dark-green Everglades / forests
        ctx.fillStyle = 'rgba(24, 56, 36, 0.42)';
      } else {
        // Warm sun-baked plains / suburban districts
        ctx.fillStyle = 'rgba(84, 96, 62, 0.30)';
      }
      ctx.beginPath();
      ctx.ellipse(px, py, rw, rh, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Sprawling 1986 coastal metropolitan road grid & glowing dusk city lights
    //    radiating West, North, and South around Palm City so there is no abrupt city edge!
    ctx.strokeStyle = 'rgba(255, 186, 108, 0.24)';
    ctx.lineWidth = 1.6;
    const cityCenterY = half;
    const cityMaxR = 230;
    for (let y = cityCenterY - cityMaxR; y <= cityCenterY + cityMaxR; y += 11) {
      const dy = Math.abs(y - cityCenterY);
      const span = Math.sqrt(Math.max(0, cityMaxR * cityMaxR - dy * dy));
      const x1 = coastX[Math.max(0, Math.min(size - 1, Math.floor(y)))] - 6;
      const x0 = Math.max(24, x1 - span * 1.15);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    for (let x = half - 180; x <= half + 95; x += 13) {
      ctx.beginPath();
      ctx.moveTo(x, cityCenterY - 190);
      ctx.lineTo(x, cityCenterY + 190);
      ctx.stroke();
    }

    // Warm golden-hour / dusk city light clusters & coastal highway arteries
    for (let i = 0; i < 650; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.7) * 240;
      const px = half + 20 + Math.cos(ang) * dist;
      const py = half + Math.sin(ang) * dist;
      const iy = Math.max(0, Math.min(size - 1, Math.floor(py)));
      if (px > coastX[iy] - 5 || px < 10) continue;
      ctx.fillStyle =
        rand() > 0.28 ? 'rgba(255, 202, 128, 0.58)' : 'rgba(66, 232, 255, 0.45)';
      ctx.fillRect(px, py, 2.2, 2.2);
    }

    // 4. Outer atmospheric blue-horizon rim fade toward the circular edge of the planetary cap
    const rimGrad = ctx.createRadialGradient(half, half, half * 0.72, half, half, half);
    rimGrad.addColorStop(0, 'rgba(72, 168, 255, 0.0)');
    rimGrad.addColorStop(0.75, 'rgba(68, 152, 235, 0.32)');
    rimGrad.addColorStop(1, 'rgba(110, 196, 255, 0.72)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, size, size);

    return makeCanvasTexture(c);
  });
}

function getAscentCloudDeckTexture(): THREE.CanvasTexture {
  return getCachedTexture('space-ascent-clouds', () => {
    const size = 512;
    const [c, ctx] = createCanvas(size, size);
    const rand = createSeededRandom(19861126);
    const half = size * 0.5;

    ctx.clearRect(0, 0, size, size);

    // Soft sunlit stratospheric cloud puffs with an open center hole around the tether
    for (let i = 0; i < 190; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 48 + rand() * (half - 64);
      const px = half + Math.cos(ang) * dist;
      const py = half + Math.sin(ang) * dist;
      const rx = 18 + rand() * 44;
      const ry = 12 + rand() * 28;
      const grad = ctx.createRadialGradient(px, py, 2, px, py, rx);
      grad.addColorStop(0, 'rgba(255, 234, 218, 0.52)');
      grad.addColorStop(0.55, 'rgba(232, 224, 242, 0.22)');
      grad.addColorStop(1, 'rgba(220, 215, 240, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    return makeCanvasTexture(c);
  });
}

export interface SpaceAscentVistaHandle {
  readonly group: THREE.Group;
  setActive(active: boolean): void;
  update(heightRatio: number, cabinY: number): void;
}

/**
 * Ride-only curved Earth horizon, sprawling coastal hinterland, stratospheric cloud deck,
 * and high-altitude starfield dome. Hidden (`visible = false`) whenever not riding the Space
 * Elevator so it adds zero triangles to normal 1986 city gameplay & VR perf audits.
 */
export function buildSpaceAscentVista(scene: THREE.Scene): SpaceAscentVistaHandle {
  const group = new THREE.Group();
  group.name = 'SpaceAscentEarthVista';
  group.visible = false;
  scene.add(group);

  // 1. Gently curved planetary Earth spherical cap centered under Palm City (x=0, z=0)
  //    so the curved ocean takes over seamlessly from the flat city ocean without piercing!
  const planetRadius = 6800;
  const capAngle = 0.23; // ~1550 m radius across the curved horizon
  const capRadius = planetRadius * Math.sin(capAngle);
  const earthGeo = new THREE.SphereGeometry(planetRadius, 48, 20, 0, Math.PI * 2, 0, capAngle);
  earthGeo.translate(0, -planetRadius, 0);
  // Top-down planar UV projection so coastline, hinterland & ocean align seamlessly with Palm City
  const posAttr = earthGeo.attributes.position;
  const uvAttr = earthGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const pz = posAttr.getZ(i);
    uvAttr.setXY(i, px / (capRadius * 2) + 0.5, 0.5 - pz / (capRadius * 2));
  }
  uvAttr.needsUpdate = true;

  const earthMat = new THREE.MeshStandardMaterial({
    map: getAscentEarthVistaTexture(),
    roughness: 0.85,
    metalness: 0.04,
    emissive: 0x1a2844,
    emissiveIntensity: 0.28, // <= 0.35 bloom discipline
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.name = 'SpaceAscentCurvedEarth';
  earthMesh.position.set(0, -1.65, 0);
  earthMesh.receiveShadow = false;
  group.add(earthMesh);

  // 2. Stratospheric cloud deck at y = 215m (the capsule punches straight through it during ascent!)
  const cloudMat = new THREE.MeshBasicMaterial({
    map: getAscentCloudDeckTexture(),
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cloudPlane = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), cloudMat);
  cloudPlane.name = 'SpaceAscentCloudDeck';
  cloudPlane.rotation.x = -Math.PI * 0.5;
  cloudPlane.position.set(SPACE_BASE_CENTER_X, 215, SPACE_BASE_CENTER_Z);
  group.add(cloudPlane);

  // 3. Upper-atmosphere darkening / deep-space starfield shell fading in as altitude climbs
  const upperSpaceMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uAlpha: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 d = normalize(vDir);
        // Only darken upper sky & horizon rim (keep clear view straight down at Earth!)
        float skyMask = smoothstep(-0.18, 0.25, d.y);
        float atmoBand = exp(-abs(d.y + 0.04) * 10.0) * 0.55;

        // Crisp high-altitude stars appearing in the upper hemisphere
        vec3 g = floor(d * 130.0);
        vec3 f = fract(d * 130.0) - 0.5;
        float r = hash31(g);
        float star = r > 0.976 ? smoothstep(0.22, 0.02, length(f)) * smoothstep(0.02, 0.35, d.y) : 0.0;

        vec3 col = vec3(0.01, 0.015, 0.035) + vec3(0.26, 0.62, 1.0) * atmoBand + vec3(0.92, 0.96, 1.0) * star;
        float alpha = clamp((skyMask * 0.92 + atmoBand * 0.5) * uAlpha, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const upperSpaceDome = new THREE.Mesh(new THREE.SphereGeometry(720, 28, 18), upperSpaceMat);
  upperSpaceDome.name = 'SpaceAscentUpperSky';
  upperSpaceDome.frustumCulled = false;
  group.add(upperSpaceDome);

  return {
    group,
    setActive(active: boolean): void {
      group.visible = active;
      if (!active) {
        upperSpaceMat.uniforms.uAlpha.value = 0;
      }
    },
    update(heightRatio: number, cabinY: number): void {
      // Keep the upper-space transition dome centered on the ascending capsule
      upperSpaceDome.position.set(SPACE_BASE_CENTER_X, cabinY, SPACE_BASE_CENTER_Z);
      // Fade in deep-space upper sky & blue atmospheric horizon rim smoothly above ~25% climb
      upperSpaceMat.uniforms.uAlpha.value = THREE.MathUtils.smoothstep(heightRatio, 0.18, 0.95);
      // Gently fade clouds slightly right as we pass through them for clean visibility
      const distToClouds = Math.abs(cabinY - 215);
      cloudMat.opacity = distToClouds < 25 ? 0.35 + (distToClouds / 25) * 0.47 : 0.82;
    },
  };
}
