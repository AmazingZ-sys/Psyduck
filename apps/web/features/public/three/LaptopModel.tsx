"use client";

import { type MutableRefObject, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createExtrudedSlabGeometry,
  createNotchGeometry,
  createRoundedPlaneGeometry,
  createScreenCrossfadeMaterial,
  createTopRoundedPlaneGeometry,
  updateScreenCrossfadeMesh,
} from "./apple-geometry";
import type { DeviceStoryState } from "./story-state";

interface LaptopModelProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  screens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  keyboardTexture: THREE.CanvasTexture;
}

export function LaptopModel({ storyRef, screens, keyboardTexture }: LaptopModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const lidPivotRef = useRef<THREE.Group>(null);
  const screenMeshRef = useRef<THREE.Mesh>(null);
  const notchMeshRef = useRef<THREE.Mesh>(null);

  const geometries = useMemo(() => {
    const baseChassis = createExtrudedSlabGeometry(2.86, 1.98, 0.092, 0.098, 0.011, 0.011, 10);
    const deckPlane = createRoundedPlaneGeometry(2.74, 1.86, 0.068, 10);
    const lidShell = createExtrudedSlabGeometry(2.84, 1.88, 0.042, 0.088, 0.007, 0.007, 10);
    const bezelGlass = createRoundedPlaneGeometry(2.78, 1.82, 0.066, 10);
    const displayPanel = createTopRoundedPlaneGeometry(2.68, 1.72, 0.042, 10);
    const cameraNotch = createNotchGeometry(0.32, 0.056, 0.02);
    const thumbNotch = createRoundedPlaneGeometry(0.42, 0.022, 0.01, 6);
    const hingeBarrel = new THREE.CylinderGeometry(0.028, 0.028, 2.04, 12);

    return {
      baseChassis,
      deckPlane,
      lidShell,
      bezelGlass,
      displayPanel,
      cameraNotch,
      thumbNotch,
      hingeBarrel,
    };
  }, []);

  const materials = useMemo(() => {
    const chassis = new THREE.MeshStandardMaterial({
      color: "#3c4350",
      metalness: 0.82,
      roughness: 0.26,
    });
    const deck = new THREE.MeshStandardMaterial({
      map: keyboardTexture,
      metalness: 0.35,
      roughness: 0.48,
    });
    const darkTrim = new THREE.MeshStandardMaterial({
      color: "#11151c",
      metalness: 0.65,
      roughness: 0.34,
    });
    const bezel = new THREE.MeshStandardMaterial({
      color: "#05070a",
      metalness: 0.18,
      roughness: 0.12,
    });
    const screen = createScreenCrossfadeMaterial(screens, 0.1);

    return { chassis, deck, darkTrim, bezel, screen };
  }, [keyboardTexture, screens]);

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
    const lidPivot = lidPivotRef.current;
    if (!root || !lidPivot) return;

    // Dampen pointer parallax completely as the screen fills the viewport
    const zoomDamp = THREE.MathUtils.clamp((state.cameraZ - 2.4) / 2.2, 0.15, 1);
    const parallaxDamp = zoomDamp * (1 - THREE.MathUtils.clamp(state.fullscreenBlend, 0, 1));

    root.position.set(state.laptopPosX, state.laptopPosY, state.laptopPosZ);
    root.rotation.set(
      state.laptopRotX + state.smoothPointerY * 0.032 * parallaxDamp,
      state.laptopRotY + state.smoothPointerX * 0.055 * parallaxDamp,
      0,
    );
    root.scale.setScalar(state.laptopScale);

    lidPivot.rotation.x = state.laptopLidAngle;

    // Retract camera notch cleanly as viewport transitions to full-bleed screen immersion
    const notch = notchMeshRef.current;
    if (notch) {
      const notchVis = 1 - THREE.MathUtils.smoothstep(state.fullscreenBlend, 0.55, 0.88);
      notch.scale.set(1, Math.max(0.001, notchVis), 1);
      notch.visible = notchVis > 0.01;
    }

    const openFactor = THREE.MathUtils.clamp(
      1 - (state.laptopLidAngle + 0.18) / (Math.PI * 0.48 + 0.18),
      0,
      1,
    );
    const brightness = THREE.MathUtils.lerp(
      0.04,
      1.0,
      THREE.MathUtils.smoothstep(openFactor, 0.12, 0.58),
    );
    updateScreenCrossfadeMesh(screenMeshRef.current, state.screenPhase, brightness);
  });

  return (
    <group ref={rootRef} name="desktop-laptop">
      {/* Unibody Aluminum Base */}
      <mesh
        geometry={geometries.baseChassis}
        material={materials.chassis}
        rotation={[-Math.PI / 2, 0, 0]}
      />

      {/* Keyboard & Trackpad Deck */}
      <mesh
        geometry={geometries.deckPlane}
        material={materials.deck}
        position={[0, 0.0468, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />

      {/* Front Thumb Scoop */}
      <mesh
        geometry={geometries.thumbNotch}
        material={materials.darkTrim}
        position={[0, 0.032, 0.991]}
      />

      {/* Rear Hinge Barrel */}
      <mesh
        geometry={geometries.hingeBarrel}
        material={materials.darkTrim}
        position={[0, 0.044, -0.942]}
        rotation={[0, 0, Math.PI / 2]}
      />

      {/* Display Lid Hinge Pivot */}
      <group ref={lidPivotRef} name="laptop-lid-hinge" position={[0, 0.047, -0.946]}>
        <mesh
          geometry={geometries.lidShell}
          material={materials.chassis}
          position={[0, 0.945, 0]}
        />
        <mesh
          geometry={geometries.bezelGlass}
          material={materials.bezel}
          position={[0, 0.945, 0.0218]}
        />
        <mesh
          ref={screenMeshRef}
          name="laptop-screen"
          geometry={geometries.displayPanel}
          material={materials.screen}
          position={[0, 0.955, 0.0242]}
        />
        <mesh
          ref={notchMeshRef}
          geometry={geometries.cameraNotch}
          material={materials.bezel}
          position={[0, 1.785, 0.026]}
        />
      </group>
    </group>
  );
}
