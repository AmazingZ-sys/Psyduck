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
  curveSegments = 16,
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
 * MacBook-style display plane with rounded top corners and crisp bottom corners.
 */
export function createTopRoundedPlaneGeometry(
  width: number,
  height: number,
  topRadius: number,
  curveSegments = 14,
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
 * Precision CNC-milled rounded slab extruded along Z, centered at (0, 0, 0)
 * with exact final bounding dimensions (width, height, depth).
 */
export function createExtrudedSlabGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius: number,
  bevelSize = 0.008,
  bevelThickness = 0.008,
  curveSegments = 18,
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
    bevelSegments: 4,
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
 * MacBook Pro display top-center camera notch (flat top, smoothly rounded bottom corners).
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

  return new THREE.ShapeGeometry(shape, 12);
}

/**
 * Iconic glossy mirror Apple silhouette (main contour + tilted leaf) for lid & rear glass.
 */
export function createAppleEmblemGeometries(scale = 1): {
  body: THREE.ShapeGeometry;
  leaf: THREE.ShapeGeometry;
} {
  const s = scale;
  const bodyShape = new THREE.Shape();
  // Top dip center
  bodyShape.moveTo(0, 0.42 * s);
  // Top-right shoulder down toward bite
  bodyShape.bezierCurveTo(0.18 * s, 0.56 * s, 0.46 * s, 0.54 * s, 0.56 * s, 0.34 * s);
  // Bite indentation on right side
  bodyShape.bezierCurveTo(0.42 * s, 0.24 * s, 0.42 * s, -0.02 * s, 0.58 * s, -0.14 * s);
  // Lower right curve down to bottom right lobe
  bodyShape.bezierCurveTo(0.52 * s, -0.44 * s, 0.34 * s, -0.68 * s, 0.16 * s, -0.66 * s);
  // Bottom center valley
  bodyShape.bezierCurveTo(0.07 * s, -0.65 * s, 0.04 * s, -0.59 * s, 0, -0.59 * s);
  bodyShape.bezierCurveTo(-0.04 * s, -0.59 * s, -0.07 * s, -0.65 * s, -0.16 * s, -0.66 * s);
  // Bottom left lobe up left flank
  bodyShape.bezierCurveTo(-0.38 * s, -0.68 * s, -0.62 * s, -0.34 * s, -0.6 * s, 0.08 * s);
  // Upper left shoulder back to top dip
  bodyShape.bezierCurveTo(-0.58 * s, 0.44 * s, -0.24 * s, 0.58 * s, 0, 0.42 * s);

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0.02 * s, 0.5 * s);
  leafShape.bezierCurveTo(0.02 * s, 0.72 * s, 0.18 * s, 0.88 * s, 0.34 * s, 0.92 * s);
  leafShape.bezierCurveTo(0.35 * s, 0.7 * s, 0.2 * s, 0.52 * s, 0.02 * s, 0.5 * s);

  return {
    body: new THREE.ShapeGeometry(bodyShape, 20),
    leaf: new THREE.ShapeGeometry(leafShape, 16),
  };
}
