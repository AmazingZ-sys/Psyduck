"use client";

import { type MutableRefObject, useRef } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { DeviceStoryState } from "./story-state";

interface PhoneModelProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  screenTexture: THREE.CanvasTexture;
  floatEnabled: boolean;
}

export function PhoneModel({ storyRef, screenTexture, floatEnabled }: PhoneModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const screenMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    const state = storyRef.current;
    const root = rootRef.current;
    if (!root) return;

    const visible = state.phoneVisible > 0.01;
    root.visible = visible;
    if (!visible) return;

    const floatY = floatEnabled ? Math.sin(clock.getElapsedTime() * 1.35 + 1.4) * 0.032 : 0;
    const floatRotZ = floatEnabled ? Math.sin(clock.getElapsedTime() * 0.9 + 0.6) * 0.015 : 0;

    root.position.set(state.phonePosX, state.phonePosY + floatY, state.phonePosZ);
    root.rotation.set(
      state.phoneRotX + state.pointerY * 0.055,
      state.phoneRotY + state.pointerX * 0.09,
      floatRotZ,
    );
    root.scale.setScalar(state.phoneScale);

    if (screenMatRef.current) {
      screenMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(0.25, 0.95, state.phoneVisible);
    }
  });

  return (
    <group ref={rootRef} name="psyduck-phone" visible={false}>
      {/* Brushed Titanium Chamfered Unibody Frame */}
      <RoundedBox args={[0.88, 1.8, 0.082]} radius={0.11} smoothness={5}>
        <meshStandardMaterial color="#384352" metalness={0.9} roughness={0.22} />
      </RoundedBox>

      {/* Side Power / Action Buttons */}
      <mesh position={[0.445, 0.24, 0]}>
        <boxGeometry args={[0.014, 0.22, 0.026]} />
        <meshStandardMaterial color="#515f72" metalness={0.92} roughness={0.2} />
      </mesh>
      <mesh position={[-0.445, 0.32, 0]}>
        <boxGeometry args={[0.014, 0.14, 0.026]} />
        <meshStandardMaterial color="#515f72" metalness={0.92} roughness={0.2} />
      </mesh>
      <mesh position={[-0.445, 0.12, 0]}>
        <boxGeometry args={[0.014, 0.14, 0.026]} />
        <meshStandardMaterial color="#515f72" metalness={0.92} roughness={0.2} />
      </mesh>

      {/* Front Obsidian Glass Bezel */}
      <RoundedBox args={[0.82, 1.74, 0.012]} radius={0.088} smoothness={4} position={[0, 0, 0.038]}>
        <meshStandardMaterial color="#070a0e" metalness={0.2} roughness={0.12} />
      </RoundedBox>

      {/* Front OLED Screen */}
      <mesh name="phone-screen" position={[0, 0, 0.045]}>
        <planeGeometry args={[0.76, 1.66]} />
        <meshStandardMaterial
          ref={screenMatRef}
          map={screenTexture}
          emissiveMap={screenTexture}
          emissive="#ffffff"
          emissiveIntensity={0.9}
          roughness={0.16}
          metalness={0.04}
          toneMapped={false}
        />
      </mesh>

      {/* Rear Camera Plateau & Triple Lenses */}
      <RoundedBox
        args={[0.34, 0.34, 0.025]}
        radius={0.06}
        smoothness={3}
        position={[-0.19, 0.62, -0.046]}
      >
        <meshStandardMaterial color="#1d2430" metalness={0.75} roughness={0.28} />
      </RoundedBox>
      {[
        [-0.26, 0.69],
        [-0.26, 0.55],
        [-0.12, 0.62],
      ].map(([cx, cy], idx) => (
        <mesh key={idx} position={[cx, cy, -0.061]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.052, 0.056, 0.016, 20]} />
          <meshStandardMaterial color="#0b0f16" metalness={0.95} roughness={0.12} />
        </mesh>
      ))}
    </group>
  );
}
