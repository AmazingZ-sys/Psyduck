"use client";

import { type MutableRefObject, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { DeviceStoryState } from "./story-state";

interface LaptopModelProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  screens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  keyboardTexture: THREE.CanvasTexture;
  floatEnabled: boolean;
}

export function LaptopModel({
  storyRef,
  screens,
  keyboardTexture,
  floatEnabled,
}: LaptopModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const lidPivotRef = useRef<THREE.Group>(null);
  const screenMat0Ref = useRef<THREE.MeshStandardMaterial>(null);
  const screenMat1Ref = useRef<THREE.MeshStandardMaterial>(null);
  const screenMat2Ref = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    const state = storyRef.current;
    const root = rootRef.current;
    const lidPivot = lidPivotRef.current;
    if (!root || !lidPivot) return;

    const floatY = floatEnabled ? Math.sin(clock.getElapsedTime() * 1.15) * 0.036 : 0;
    const floatRotZ = floatEnabled ? Math.cos(clock.getElapsedTime() * 0.85) * 0.012 : 0;

    root.position.set(state.laptopPosX, state.laptopPosY + floatY, state.laptopPosZ);
    root.rotation.set(
      state.laptopRotX + state.pointerY * 0.045,
      state.laptopRotY + state.pointerX * 0.075,
      floatRotZ,
    );
    root.scale.setScalar(state.laptopScale);

    // Precision hinge rotation: +88deg (closed) -> -10deg (open studio angle)
    lidPivot.rotation.x = state.laptopLidAngle;

    // Wake display brightness cleanly as lid opens
    const openFactor = THREE.MathUtils.clamp(
      1 - (state.laptopLidAngle + 0.16) / (Math.PI * 0.485 + 0.16),
      0,
      1,
    );
    const screenGlow = THREE.MathUtils.lerp(
      0.08,
      0.92,
      THREE.MathUtils.smoothstep(openFactor, 0.15, 0.72),
    );

    // Crisp smoothstep crossfade across 3 distinct screen surfaces with zero ghosting overlap
    const phase = THREE.MathUtils.clamp(state.screenPhase, 0, 2);
    const toScreen1 = THREE.MathUtils.smoothstep(phase, 0.28, 0.7);
    const toScreen2 = THREE.MathUtils.smoothstep(phase, 1.28, 1.7);
    const w0 = 1 - toScreen1;
    const w1 = toScreen1 * (1 - toScreen2);
    const w2 = toScreen2;

    if (screenMat0Ref.current) {
      screenMat0Ref.current.opacity = w0;
      screenMat0Ref.current.emissiveIntensity = screenGlow;
    }
    if (screenMat1Ref.current) {
      screenMat1Ref.current.opacity = w1;
      screenMat1Ref.current.emissiveIntensity = screenGlow;
    }
    if (screenMat2Ref.current) {
      screenMat2Ref.current.opacity = w2;
      screenMat2Ref.current.emissiveIntensity = screenGlow;
    }
  });

  return (
    <group ref={rootRef} name="psyduck-laptop">
      {/* Anodized Space-Titanium Aluminum Unibody Base */}
      <RoundedBox args={[2.68, 0.085, 1.74]} radius={0.038} smoothness={4} position={[0, 0, 0]}>
        <meshStandardMaterial color="#3c4758" metalness={0.84} roughness={0.22} />
      </RoundedBox>

      {/* Top Keyboard & Trackpad Deck */}
      <mesh position={[0, 0.0435, 0.01]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.56, 1.62]} />
        <meshStandardMaterial map={keyboardTexture} metalness={0.32} roughness={0.48} />
      </mesh>

      {/* Subtle Front Thumb Notch */}
      <mesh position={[0, 0.02, 0.868]}>
        <boxGeometry args={[0.38, 0.025, 0.015]} />
        <meshStandardMaterial color="#161d28" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Precision Rear Hinge Clutch Barrel */}
      <mesh position={[0, 0.042, -0.82]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.034, 0.034, 2.02, 20]} />
        <meshStandardMaterial color="#1a222f" metalness={0.75} roughness={0.32} />
      </mesh>

      {/* Named Lid Hinge Pivot Group */}
      <group ref={lidPivotRef} name="laptop-lid-hinge" position={[0, 0.045, -0.82]}>
        {/* Aluminum Display Shell */}
        <RoundedBox
          args={[2.66, 1.68, 0.052]}
          radius={0.024}
          smoothness={4}
          position={[0, 0.84, 0]}
        >
          <meshStandardMaterial color="#374252" metalness={0.86} roughness={0.2} />
        </RoundedBox>

        {/* Minimalist Illuminated Emblem on Outer Lid Back */}
        <mesh position={[0, 0.88, -0.028]} rotation={[0, Math.PI, 0]}>
          <ringGeometry args={[0.09, 0.13, 32]} />
          <meshStandardMaterial
            color="#53e7c3"
            emissive="#53e7c3"
            emissiveIntensity={0.6}
            metalness={0.3}
            roughness={0.2}
          />
        </mesh>

        {/* Glossy Obsidian Glass Bezel */}
        <mesh position={[0, 0.84, 0.027]}>
          <planeGeometry args={[2.56, 1.59]} />
          <meshStandardMaterial color="#090c11" metalness={0.25} roughness={0.14} />
        </mesh>

        {/* Camera Dot */}
        <mesh position={[0, 1.59, 0.029]}>
          <circleGeometry args={[0.016, 16]} />
          <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.2} />
        </mesh>

        {/* Screen Layer 0 (Featured Project Overview) */}
        <mesh name="laptop-screen-0" position={[0, 0.835, 0.03]}>
          <planeGeometry args={[2.44, 1.5]} />
          <meshStandardMaterial
            ref={screenMat0Ref}
            map={screens[0]}
            emissiveMap={screens[0]}
            emissive="#ffffff"
            emissiveIntensity={0.85}
            transparent
            opacity={1}
            depthWrite={false}
            roughness={0.18}
            metalness={0.05}
            toneMapped={false}
          />
        </mesh>

        {/* Screen Layer 1 (Architecture Blueprint Crossfade) */}
        <mesh name="laptop-screen-1" position={[0, 0.835, 0.0315]}>
          <planeGeometry args={[2.44, 1.5]} />
          <meshStandardMaterial
            ref={screenMat1Ref}
            map={screens[1]}
            emissiveMap={screens[1]}
            emissive="#ffffff"
            emissiveIntensity={0.85}
            transparent
            opacity={0}
            depthWrite={false}
            roughness={0.18}
            metalness={0.05}
            toneMapped={false}
          />
        </mesh>

        {/* Screen Layer 2 (Secondary Case Crossfade) */}
        <mesh name="laptop-screen-2" position={[0, 0.835, 0.033]}>
          <planeGeometry args={[2.44, 1.5]} />
          <meshStandardMaterial
            ref={screenMat2Ref}
            map={screens[2]}
            emissiveMap={screens[2]}
            emissive="#ffffff"
            emissiveIntensity={0.85}
            transparent
            opacity={0}
            depthWrite={false}
            roughness={0.18}
            metalness={0.05}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
