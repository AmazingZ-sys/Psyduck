"use client";

import { type MutableRefObject, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createExtrudedSlabGeometry,
  createRoundedPlaneGeometry,
  createScreenCrossfadeMaterial,
  updateScreenCrossfadeMesh,
} from "./apple-geometry";
import type { DeviceStoryState } from "./story-state";

interface PhoneModelProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  screens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
}

export function PhoneModel({ storyRef, screens }: PhoneModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const screenMeshRef = useRef<THREE.Mesh>(null);
  const pillMeshRef = useRef<THREE.Mesh>(null);

  const geometries = useMemo(() => {
    const unibodyFrame = createExtrudedSlabGeometry(0.94, 1.98, 0.09, 0.15, 0.012, 0.012, 12);
    const cameraPlateau = createExtrudedSlabGeometry(0.8, 0.35, 0.028, 0.1, 0.007, 0.007, 10);
    const frontGlass = createRoundedPlaneGeometry(0.895, 1.935, 0.13, 10);
    const oledScreen = createRoundedPlaneGeometry(0.855, 1.895, 0.112, 10);
    const topPill = createRoundedPlaneGeometry(0.18, 0.042, 0.021, 8);
    const sideBtn = new THREE.BoxGeometry(0.014, 0.2, 0.028);
    const lensRing = new THREE.CylinderGeometry(0.068, 0.07, 0.02, 14);
    const lensGlass = new THREE.CircleGeometry(0.052, 14);

    return {
      unibodyFrame,
      cameraPlateau,
      frontGlass,
      oledScreen,
      topPill,
      sideBtn,
      lensRing,
      lensGlass,
    };
  }, []);

  const materials = useMemo(() => {
    const frame = new THREE.MeshStandardMaterial({
      color: "#363d4a",
      metalness: 0.85,
      roughness: 0.24,
    });
    const plateau = new THREE.MeshStandardMaterial({
      color: "#282e39",
      metalness: 0.82,
      roughness: 0.26,
    });
    const glass = new THREE.MeshStandardMaterial({
      color: "#05070b",
      metalness: 0.18,
      roughness: 0.1,
    });
    const lens = new THREE.MeshStandardMaterial({
      color: "#0d1629",
      metalness: 0.9,
      roughness: 0.08,
    });
    const screen = createScreenCrossfadeMaterial(screens, 1.0);

    return { frame, plateau, glass, lens, screen };
  }, [screens]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [geometries]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame(() => {
    const state = storyRef.current;
    const root = rootRef.current;
    if (!root) return;

    const parallaxDamp = 1 - THREE.MathUtils.clamp(state.fullscreenBlend, 0, 1);

    root.position.set(state.phonePosX, state.phonePosY, state.phonePosZ);
    root.rotation.set(
      state.phoneRotX + state.smoothPointerY * 0.035 * parallaxDamp,
      state.phoneRotY + state.smoothPointerX * 0.06 * parallaxDamp,
      0,
    );
    root.scale.setScalar(state.phoneScale);

    // Smoothly retract Dynamic Island pill when phone display expands to edge-to-edge fullscreen
    const pill = pillMeshRef.current;
    if (pill) {
      const pillVis = 1 - THREE.MathUtils.smoothstep(state.fullscreenBlend, 0.55, 0.88);
      pill.scale.set(Math.max(0.001, pillVis), Math.max(0.001, pillVis), 1);
      pill.visible = pillVis > 0.01;
    }

    updateScreenCrossfadeMesh(
      screenMeshRef.current,
      state.screenPhase,
      state.phoneScreenBrightness,
    );
  });

  const lensPositions: Array<[number, number]> = [
    [0.24, 0.69],
    [0.24, 0.535],
    [0.095, 0.612],
  ];

  return (
    <group ref={rootRef} name="mobile-phone">
      {/* Unibody Frame */}
      <mesh geometry={geometries.unibodyFrame} material={materials.frame} />

      {/* Minimal Side Buttons */}
      <mesh geometry={geometries.sideBtn} material={materials.frame} position={[0.473, 0.2, 0]} />
      <mesh geometry={geometries.sideBtn} material={materials.frame} position={[-0.473, 0.24, 0]} />

      {/* Front Glass & Single-Pass Crossfade OLED Screen */}
      <mesh geometry={geometries.frontGlass} material={materials.glass} position={[0, 0, 0.0462]} />
      <mesh
        ref={screenMeshRef}
        name="phone-screen"
        geometry={geometries.oledScreen}
        material={materials.screen}
        position={[0, 0, 0.0478]}
      />
      <mesh
        ref={pillMeshRef}
        geometry={geometries.topPill}
        material={materials.glass}
        position={[0, 0.872, 0.0494]}
      />

      {/* Rear Camera Housing */}
      <mesh
        geometry={geometries.cameraPlateau}
        material={materials.plateau}
        position={[0, 0.615, -0.052]}
      />
      {lensPositions.map(([lx, ly], idx) => (
        <group key={idx} position={[lx, ly, -0.07]}>
          <mesh
            geometry={geometries.lensRing}
            material={materials.frame}
            rotation={[Math.PI / 2, 0, 0]}
          />
          <mesh
            geometry={geometries.lensGlass}
            material={materials.lens}
            position={[0, 0, -0.011]}
            rotation={[0, Math.PI, 0]}
          />
        </group>
      ))}
    </group>
  );
}
