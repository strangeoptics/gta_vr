import * as THREE from 'three';
import { getEarthTextures, getMoonSurfaceTexture, getTetherCableTexture } from './SpaceTextures';
import { SPACE_TETHER_RADIUS } from './SpaceElevatorLayout';

export interface SpaceBackdropHandle {
  readonly group: THREE.Group;
  update(elapsed: number, dt: number, playerPos: THREE.Vector3): void;
}

/**
 * Procedural 360° Geostationary Orbit backdrop:
 * - Deep-space GLSL starfield dome with multi-scale stars & subtle Milky Way band
 * - Giant curved Earth below/east of the Panorama Deck with rotating surface + Fresnel atmosphere
 * - Cratered Moon in the distance
 * - Circular Space Elevator tether descending from beneath the station down toward Earth
 */
export function buildSpaceBackdrop(parent: THREE.Group): SpaceBackdropHandle {
  const group = new THREE.Group();
  group.name = 'SpaceOrbitBackdrop';
  parent.add(group);

  // 1. Deep-space procedural starfield dome (centered on player so stars are infinitely distant)
  const starSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float starLayer(vec3 dir, float scale, float threshold) {
        vec3 grid = floor(dir * scale);
        vec3 f = fract(dir * scale) - 0.5;
        float r = hash31(grid);
        if (r < threshold) return 0.0;
        vec3 offset = vec3(hash31(grid + 1.1), hash31(grid + 2.3), hash31(grid + 3.7)) - 0.5;
        float d = length(f - offset * 0.55);
        float core = smoothstep(0.22, 0.02, d);
        float twinkle = 0.82 + 0.18 * sin(uTime * (1.5 + r * 3.0) + r * 62.8);
        return core * twinkle * ((r - threshold) / (1.0 - threshold));
      }

      void main() {
        vec3 d = normalize(vDir);

        // Pitch-black deep space with ultra-subtle Milky Way band
        float galacticPlane = exp(-abs(d.y * 0.72 + d.z * 0.52 - d.x * 0.44) * 5.2);
        vec3 col = vec3(0.004, 0.006, 0.014) + vec3(0.028, 0.036, 0.068) * galacticPlane;

        // 3 star density layers (crisp bright & faint stars, capped below bloom washout)
        float s1 = starLayer(d, 95.0, 0.968);
        float s2 = starLayer(d, 190.0, 0.982);
        float s3 = starLayer(d, 310.0, 0.988);

        // Star color temperature variation (warm amber to cool blue-white)
        float tint = hash31(floor(d * 95.0) + 7.4);
        vec3 starCol = mix(vec3(0.74, 0.86, 1.0), vec3(1.0, 0.91, 0.76), tint);
        col += starCol * (s1 * 1.15 + s2 * 0.85 + s3 * 0.55);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const starDome = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 20), starSkyMat);
  starDome.name = 'OrbitStarDome';
  starDome.frustumCulled = false;
  group.add(starDome);

  // 2. Planet Earth — centered directly beneath the station at (0, -285, 0) so the station
  //    is strictly perpendicular (90°) to Earth and the tether connects straight into the surface!
  const earthGroup = new THREE.Group();
  earthGroup.name = 'OrbitEarthGroup';
  const earthRadius = 210;
  const earthSurfaceY = -75;
  earthGroup.position.set(0, earthSurfaceY - earthRadius, 0);
  group.add(earthGroup);

  const earthTex = getEarthTextures();
  const earthMat = new THREE.MeshStandardMaterial({
    map: earthTex.map,
    roughnessMap: earthTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
    emissive: 0x0a1e3a,
    emissiveIntensity: 0.22, // <= 0.35 bloom discipline
  });
  const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadius, 56, 36), earthMat);
  earthMesh.name = 'OrbitEarth';
  // Rotate +PI/2 around X so the equatorial anchor continent (0, 0, -1) sits directly at (0, +r, 0)
  // right beneath the Space Elevator tether with zero polar UV pinching!
  earthMesh.rotation.x = Math.PI * 0.5;
  earthGroup.add(earthMesh);

  // Separate translucent high-altitude cloud layer floating above the surface
  const cloudMat = new THREE.MeshStandardMaterial({
    map: earthTex.cloudMap,
    transparent: true,
    depthWrite: false,
    roughness: 0.92,
    metalness: 0.0,
    emissive: 0x1b2b44,
    emissiveIntensity: 0.16,
  });
  const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadius * 1.009, 48, 32), cloudMat);
  cloudMesh.name = 'OrbitEarthClouds';
  cloudMesh.rotation.x = Math.PI * 0.5;
  earthGroup.add(cloudMesh);

  // Fresnel atmospheric blue glow halo around Earth
  const atmoMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uGlowColor: { value: new THREE.Color('#4ab6ff') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGlowColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = pow(clamp(1.0 - abs(dot(vNormal, vViewDir)), 0.0, 1.0), 3.4);
        gl_FragColor = vec4(uGlowColor * rim * 0.78, rim * 0.78);
      }
    `,
  });
  const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(earthRadius * 1.045, 42, 28), atmoMat);
  atmoMesh.name = 'OrbitEarthAtmosphere';
  earthGroup.add(atmoMesh);

  // 3. The Moon — visible above Earth's curved horizon from the Panorama Deck & EVA spacewalk
  const moonMat = new THREE.MeshStandardMaterial({
    map: getMoonSurfaceTexture(),
    roughness: 0.92,
    metalness: 0.02,
    emissive: 0x2a2d33,
    emissiveIntensity: 0.22,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(18, 32, 20), moonMat);
  moonMesh.name = 'OrbitMoon';
  moonMesh.position.set(195, 52, -95);
  group.add(moonMesh);

  // 4. Space Elevator Tether descending straight down from beneath the counterweight station
  //    directly into Earth's surface at (0, earthSurfaceY, 0) with realistic forced-perspective
  //    hyperbolic tapering (full 2.2m radius at station -> hairline 0.08m thread at Earth's surface!)
  const tetherTopY = -3.2;
  const tetherBottomY = earthSurfaceY - 2.0; // Anchored cleanly into the planetary surface
  const tetherLen = tetherTopY - tetherBottomY;
  const tetherMat = new THREE.MeshStandardMaterial({
    map: getTetherCableTexture(4, 28),
    roughness: 0.45,
    metalness: 0.55,
  });

  const profilePoints: THREE.Vector2[] = [];
  const plasmaPoints: THREE.Vector2[] = [];
  const profileSteps = 28;
  for (let i = 0; i <= profileSteps; i++) {
    const t = i / profileSteps; // 0 = at Earth's surface (bottom), 1 = at Station hub (top)
    const distFromStation = 1 - t;
    // Perspective foreshortening: r ~ 1 / (1 + k * d) mimics 35,786 km drop down to Earth
    const radius = Math.max(0.06, SPACE_TETHER_RADIUS / (1 + 26.0 * Math.pow(distFromStation, 1.35)));
    const y = tetherBottomY + t * tetherLen;
    profilePoints.push(new THREE.Vector2(radius, y));
    plasmaPoints.push(new THREE.Vector2(radius * 1.62, y));
  }
  const tetherGeo = new THREE.LatheGeometry(profilePoints, 18);
  const tetherMesh = new THREE.Mesh(tetherGeo, tetherMat);
  tetherMesh.name = 'OrbitDownwardTether';
  group.add(tetherMesh);

  // Matching translucent additive cyan plasma energy sheath tapering down to Earth
  const plasmaMat = new THREE.MeshBasicMaterial({
    color: 0x38f6ff,
    transparent: true,
    opacity: 0.30,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const plasmaMesh = new THREE.Mesh(new THREE.LatheGeometry(plasmaPoints, 16), plasmaMat);
  plasmaMesh.name = 'OrbitTetherPlasmaSheath';
  group.add(plasmaMesh);

  // Two bright glowing cyan magnetic energy rails hugging the tapered tether down to Earth
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x2cf6ff,
    emissive: 0x2cf6ff,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  for (const side of [-1, 1]) {
    const railCurvePts: THREE.Vector3[] = [];
    for (let i = 0; i <= profileSteps; i++) {
      const p = profilePoints[i];
      railCurvePts.push(new THREE.Vector3(0, p.y, side * (p.x * 1.32)));
    }
    const railCurve = new THREE.CatmullRomCurve3(railCurvePts);
    const railGeo = new THREE.TubeGeometry(railCurve, 28, 0.14, 6, false);
    // Taper tube radius along its length so it shrinks perspectively toward Earth
    const rPos = railGeo.attributes.position;
    for (let v = 0; v < rPos.count; v++) {
      const vy = rPos.getY(v);
      const t = THREE.MathUtils.clamp((vy - tetherBottomY) / tetherLen, 0, 1);
      const scale = 0.16 + 0.84 * Math.pow(t, 1.2);
      const centerZ = side * Math.max(0.06, SPACE_TETHER_RADIUS / (1 + 26.0 * Math.pow(1 - t, 1.35))) * 1.32;
      rPos.setX(v, rPos.getX(v) * scale);
      rPos.setZ(v, centerZ + (rPos.getZ(v) - centerZ) * scale);
    }
    rPos.needsUpdate = true;
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.name = side > 0 ? 'OrbitTetherRailPos' : 'OrbitTetherRailNeg';
    group.add(railMesh);
  }

  // Tiny distant cyan anchor beacon on Earth's continent marking Palm City's ground base
  const surfaceBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x2cf6ff,
    emissive: 0x2cf6ff,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const surfaceRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.12, 8, 18),
    surfaceBeaconMat
  );
  surfaceRing.name = 'OrbitEarthAnchorRing';
  surfaceRing.rotation.x = Math.PI * 0.5;
  surfaceRing.position.set(0, earthSurfaceY + 0.15, 0);
  group.add(surfaceRing);

  return {
    group,
    update(elapsed: number, dt: number, playerPos: THREE.Vector3): void {
      starSkyMat.uniforms.uTime.value = elapsed;
      starDome.position.copy(playerPos);
      // Geostationary orbit: Earth stays tidally locked beneath the tether while clouds drift gently
      cloudMesh.rotation.y += dt * 0.0025;
      moonMesh.rotation.y += dt * 0.003;
      railMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.8) * 0.18;
      plasmaMat.opacity = 0.26 + Math.sin(elapsed * 3.4) * 0.05;
    },
  };
}
