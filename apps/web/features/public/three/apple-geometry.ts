import * as THREE from "three";

/**
 * Centered rounded-rectangle 2D shape in XY plane: [-w/2, +w/2] x [-h/2, +h/2].
 */
export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.95, hh * 0.95);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

/**
 * Rounded-rectangle flat mesh with normalized [0..1] UV coordinates so canvas
 * textures map cleanly edge-to-edge without square corner bleed.
 */
export function createRoundedPlaneGeometry(
  width: number,
  height: number,
  radius: number,
  curveSegments = 10,
): THREE.ShapeGeometry {
  const shape = createRoundedRectShape(width, height, radius);
  const geometry = new THREE.ShapeGeometry(shape, curveSegments);
  const uv = geometry.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      const u = (uv.getX(i) + width / 2) / width;
      const v = (uv.getY(i) + height / 2) / height;
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }
  return geometry;
}

/**
 * Laptop display plane with rounded top corners and crisp bottom corners.
 */
export function createTopRoundedPlaneGeometry(
  width: number,
  height: number,
  topRadius: number,
  curveSegments = 10,
): THREE.ShapeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(topRadius, hw * 0.9, hh * 0.9);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh);

  const geometry = new THREE.ShapeGeometry(shape, curveSegments);
  const uv = geometry.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      const u = (uv.getX(i) + width / 2) / width;
      const v = (uv.getY(i) + height / 2) / height;
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }
  return geometry;
}

/**
 * Lightweight chamfered slab extruded along Z, centered at (0, 0, 0)
 * with reduced bevel/curve segment counts for smooth 60fps rendering.
 */
export function createExtrudedSlabGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius: number,
  bevelSize = 0.008,
  bevelThickness = 0.008,
  curveSegments = 10,
): THREE.ExtrudeGeometry {
  const clampedBevelSize = Math.min(bevelSize, width * 0.1, height * 0.1);
  const clampedBevelThickness = Math.min(bevelThickness, depth * 0.35);
  const innerWidth = Math.max(0.01, width - clampedBevelSize * 2);
  const innerHeight = Math.max(0.01, height - clampedBevelSize * 2);
  const innerRadius = Math.max(0.002, cornerRadius - clampedBevelSize);
  const coreDepth = Math.max(0.001, depth - clampedBevelThickness * 2);

  const shape = createRoundedRectShape(innerWidth, innerHeight, innerRadius);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: clampedBevelSize,
    bevelThickness: clampedBevelThickness,
    curveSegments,
  });
  geometry.translate(0, 0, -coreDepth / 2);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Top-center camera notch (flat top, smoothly rounded bottom corners).
 */
export function createNotchGeometry(
  width: number,
  height: number,
  bottomRadius: number,
): THREE.ShapeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(bottomRadius, hw * 0.6, height * 0.8);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, hh);
  shape.lineTo(hw, hh);
  shape.lineTo(hw, -hh + r);
  shape.quadraticCurveTo(hw, -hh, hw - r, -hh);
  shape.lineTo(-hw + r, -hh);
  shape.quadraticCurveTo(-hw, -hh, -hw, -hh + r);
  shape.closePath();

  return new THREE.ShapeGeometry(shape, 8);
}

/**
 * Single-pass opaque shader material that crossfades up to 3 screen textures with
 * zero transparent overdraw and zero PBR lighting overhead.
 */
export function createScreenCrossfadeMaterial(
  screens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture],
  initialBrightness = 1,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex0: { value: screens[0] },
      uTex1: { value: screens[1] },
      uTex2: { value: screens[2] },
      uPhase: { value: 0 },
      uBrightness: { value: initialBrightness },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex0;
      uniform sampler2D uTex1;
      uniform sampler2D uTex2;
      uniform float uPhase;
      uniform float uBrightness;
      varying vec2 vUv;

      void main() {
        float phase = clamp(uPhase, 0.0, 2.0);
        vec3 col;
        if (phase <= 1.0) {
          float t = smoothstep(0.18, 0.82, phase);
          vec3 c0 = texture2D(uTex0, vUv).rgb;
          vec3 c1 = texture2D(uTex1, vUv).rgb;
          col = mix(c0, c1, t);
        } else {
          float t = smoothstep(1.18, 1.82, phase);
          vec3 c1 = texture2D(uTex1, vUv).rgb;
          vec3 c2 = texture2D(uTex2, vUv).rgb;
          col = mix(c1, c2, t);
        }
        vec3 screenOff = vec3(0.02, 0.025, 0.035);
        gl_FragColor = vec4(mix(screenOff, col, clamp(uBrightness, 0.0, 1.0)), 1.0);
      }
    `,
    toneMapped: false,
  });
}

/**
 * Update crossfade shader uniforms via mesh reference (React Compiler immutability-safe).
 */
export function updateScreenCrossfadeMesh(
  mesh: THREE.Mesh | null,
  phase: number,
  brightness: number,
): void {
  if (!mesh) return;
  const mat = mesh.material;
  if (mat instanceof THREE.ShaderMaterial) {
    mat.uniforms.uPhase.value = phase;
    mat.uniforms.uBrightness.value = brightness;
  }
}

/**
 * Zero-cost baked radial ground shadow texture (replaces expensive ContactShadows render-target pass).
 */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.62)");
    grad.addColorStop(0.45, "rgba(0, 0, 0, 0.28)");
    grad.addColorStop(0.8, "rgba(0, 0, 0, 0.06)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
