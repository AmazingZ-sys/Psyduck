"use client";

import { type MutableRefObject, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createAppleEmblemGeometries,
  createExtrudedSlabGeometry,
  createNotchGeometry,
  createRoundedPlaneGeometry,
  createTopRoundedPlaneGeometry,
} from "./apple-geometry";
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
  const screenMesh0Ref = useRef<THREE.Mesh>(null);
  const screenMesh1Ref = useRef<THREE.Mesh>(null);
  const screenMesh2Ref = useRef<THREE.Mesh>(null);
  const screenMat0Ref = useRef<THREE.MeshStandardMaterial>(null);
  const screenMat1Ref = useRef<THREE.MeshStandardMaterial>(null);
  const screenMat2Ref = useRef<THREE.MeshStandardMaterial>(null);

  const geometries = useMemo(() => {
    // Authentic MacBook Pro 16" Space Black proportions (35.57 x 24.81 x 1.68 cm scaled)
    const baseChassis = createExtrudedSlabGeometry(2.86, 1.98, 0.092, 0.098, 0.011, 0.011, 20);
    const deckPlane = createRoundedPlaneGeometry(2.74, 1.86, 0.068, 16);
    const lidShell = createExtrudedSlabGeometry(2.84, 1.88, 0.042, 0.088, 0.007, 0.007, 20);
    const bezelGlass = createRoundedPlaneGeometry(2.78, 1.82, 0.066, 16);
    const displayPanel = createTopRoundedPlaneGeometry(2.68, 1.72, 0.042, 14);
    const cameraNotch = createNotchGeometry(0.32, 0.06, 0.022);
    const appleEmblem = createAppleEmblemGeometries(0.24);
    const thumbNotch = createRoundedPlaneGeometry(0.42, 0.022, 0.01, 10);
    const portPill = createRoundedPlaneGeometry(0.088, 0.026, 0.012, 10);
    const magsafeSlot = createRoundedPlaneGeometry(0.145, 0.036, 0.016, 10);
    const hdmiSlot = createRoundedPlaneGeometry(0.135, 0.034, 0.008, 8);
    const sdSlot = createRoundedPlaneGeometry(0.195, 0.022, 0.008, 8);

    return {
      baseChassis,
      deckPlane,
      lidShell,
      bezelGlass,
      displayPanel,
      cameraNotch,
      appleEmblem,
      thumbNotch,
      portPill,
      magsafeSlot,
      hdmiSlot,
      sdSlot,
    };
  }, []);

  useEffect(() => {
    return () => {
      geometries.baseChassis.dispose();
      geometries.deckPlane.dispose();
      geometries.lidShell.dispose();
      geometries.bezelGlass.dispose();
      geometries.displayPanel.dispose();
      geometries.cameraNotch.dispose();
      geometries.appleEmblem.body.dispose();
      geometries.appleEmblem.leaf.dispose();
      geometries.thumbNotch.dispose();
      geometries.portPill.dispose();
      geometries.magsafeSlot.dispose();
      geometries.hdmiSlot.dispose();
      geometries.sdSlot.dispose();
    };
  }, [geometries]);

  useFrame(({ clock }) => {
    const state = storyRef.current;
    const root = rootRef.current;
    const lidPivot = lidPivotRef.current;
    if (!root || !lidPivot) return;

    const t = clock.getElapsedTime();
    // Dampen floating amplitude when zooming closely into the display
    const zoomDamp = THREE.MathUtils.clamp((state.cameraZ - 2.4) / 2.2, 0.15, 1);
    const floatY = floatEnabled ? Math.sin(t * 1.05) * 0.028 * zoomDamp : 0;
    const floatRotZ = floatEnabled ? Math.cos(t * 0.78) * 0.008 * zoomDamp : 0;

    root.position.set(state.laptopPosX, state.laptopPosY + floatY, state.laptopPosZ);
    root.rotation.set(
      state.laptopRotX + state.pointerY * 0.035 * zoomDamp,
      state.laptopRotY + state.pointerX * 0.06 * zoomDamp,
      floatRotZ,
    );
    root.scale.setScalar(state.laptopScale);

    // Precision hinge rotation: +89deg (closed flush) -> -12deg (open 102deg studio viewing angle)
    lidPivot.rotation.x = state.laptopLidAngle;

    // Wake Liquid Retina XDR brightness cleanly as clamshell opens
    const openFactor = THREE.MathUtils.clamp(
      1 - (state.laptopLidAngle + 0.21) / (Math.PI * 0.494 + 0.21),
      0,
      1,
    );
    const screenGlow = THREE.MathUtils.lerp(
      0.04,
      0.98,
      THREE.MathUtils.smoothstep(openFactor, 0.12, 0.62),
    );

    const phase = THREE.MathUtils.clamp(state.screenPhase, 0, 2);
    const toScreen1 = THREE.MathUtils.smoothstep(phase, 0.28, 0.72);
    const toScreen2 = THREE.MathUtils.smoothstep(phase, 1.28, 1.72);
    const w0 = 1 - toScreen1;
    const w1 = toScreen1 * (1 - toScreen2);
    const w2 = toScreen2;

    if (screenMat0Ref.current && screenMesh0Ref.current) {
      screenMesh0Ref.current.visible = w0 > 0.004;
      screenMat0Ref.current.opacity = w0;
      screenMat0Ref.current.emissiveIntensity = screenGlow;
    }
    if (screenMat1Ref.current && screenMesh1Ref.current) {
      screenMesh1Ref.current.visible = w1 > 0.004;
      screenMat1Ref.current.opacity = w1;
      screenMat1Ref.current.emissiveIntensity = screenGlow;
    }
    if (screenMat2Ref.current && screenMesh2Ref.current) {
      screenMesh2Ref.current.visible = w2 > 0.004;
      screenMat2Ref.current.opacity = w2;
      screenMat2Ref.current.emissiveIntensity = screenGlow;
    }
  });

  const rubberFeetPositions: Array<[number, number]> = [
    [-1.16, -0.74],
    [1.16, -0.74],
    [-1.16, 0.74],
    [1.16, 0.74],
  ];

  return (
    <group ref={rootRef} name="macbook-pro-16">
      {/* CNC Space Black Anodized Aluminum Unibody Base */}
      <mesh geometry={geometries.baseChassis} rotation={[-Math.PI / 2, 0, 0]}>
        <meshStandardMaterial color="#3c4350" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Top Space Black Keyboard, Speaker Grilles & Force Touch Trackpad Deck */}
      <mesh
        geometry={geometries.deckPlane}
        position={[0, 0.0468, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <meshStandardMaterial map={keyboardTexture} metalness={0.38} roughness={0.44} />
      </mesh>

      {/* Subtle Physical Keyboard Well Shadow Trim */}
      <mesh position={[0, 0.0472, -0.18]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.001, 0.001, 4]} />
        <meshStandardMaterial visible={false} />
      </mesh>

      {/* Front Ergonomic Thumb Scoop Notch */}
      <mesh geometry={geometries.thumbNotch} position={[0, 0.032, 0.991]}>
        <meshStandardMaterial color="#12151b" metalness={0.65} roughness={0.35} />
      </mesh>

      {/* 4 Signature MacBook Pro Circular Bottom Rubber Feet with Aluminum Collar */}
      {rubberFeetPositions.map(([fx, fz], idx) => (
        <group key={idx} position={[fx, -0.049, fz]}>
          <mesh>
            <cylinderGeometry args={[0.082, 0.086, 0.008, 24]} />
            <meshStandardMaterial color="#1f232b" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh position={[0, -0.004, 0]}>
            <cylinderGeometry args={[0.072, 0.072, 0.008, 24]} />
            <meshStandardMaterial color="#0b0d11" metalness={0.1} roughness={0.88} />
          </mesh>
        </group>
      ))}

      {/* Left Edge I/O Ports: MagSafe 3 + 2x Thunderbolt + 3.5mm Audio Jack + Intake Vent */}
      <group position={[-1.431, -0.002, 0]} rotation={[0, -Math.PI / 2, 0]}>
        {/* MagSafe 3 recessed magnetic slot */}
        <mesh geometry={geometries.magsafeSlot} position={[-0.58, 0.004, 0]}>
          <meshStandardMaterial color="#11141a" metalness={0.7} roughness={0.3} />
        </mesh>
        {[-0.042, -0.021, 0, 0.021, 0.042].map((pinOffset, idx) => (
          <mesh key={idx} position={[-0.58 + pinOffset, 0.004, 0.001]}>
            <circleGeometry args={[0.0042, 8]} />
            <meshStandardMaterial color="#d4af62" metalness={0.95} roughness={0.2} />
          </mesh>
        ))}
        {/* Thunderbolt / USB-C #1 & #2 */}
        <mesh geometry={geometries.portPill} position={[-0.35, 0.004, 0]}>
          <meshStandardMaterial color="#0e1116" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh geometry={geometries.portPill} position={[-0.17, 0.004, 0]}>
          <meshStandardMaterial color="#0e1116" metalness={0.75} roughness={0.28} />
        </mesh>
        {/* 3.5mm High-Impedance Audio Jack */}
        <mesh position={[0.01, 0.004, 0]}>
          <circleGeometry args={[0.017, 16]} />
          <meshStandardMaterial color="#090b0f" metalness={0.6} roughness={0.35} />
        </mesh>
        {/* Cooling Air Intake Slit */}
        <mesh position={[0.42, -0.02, 0]}>
          <planeGeometry args={[0.42, 0.012]} />
          <meshStandardMaterial color="#080a0e" metalness={0.4} roughness={0.6} />
        </mesh>
      </group>

      {/* Right Edge I/O Ports: HDMI 2.1 + Thunderbolt + SDXC Card Slot + Intake Vent */}
      <group position={[1.431, -0.002, 0]} rotation={[0, Math.PI / 2, 0]}>
        {/* HDMI 2.1 */}
        <mesh geometry={geometries.hdmiSlot} position={[0.52, 0.004, 0]}>
          <meshStandardMaterial color="#0e1116" metalness={0.75} roughness={0.3} />
        </mesh>
        {/* Thunderbolt / USB-C #3 */}
        <mesh geometry={geometries.portPill} position={[0.26, 0.004, 0]}>
          <meshStandardMaterial color="#0e1116" metalness={0.75} roughness={0.28} />
        </mesh>
        {/* SDXC Card Slot */}
        <mesh geometry={geometries.sdSlot} position={[-0.02, 0.004, 0]}>
          <meshStandardMaterial color="#0d1015" metalness={0.7} roughness={0.32} />
        </mesh>
        {/* Cooling Air Intake Slit */}
        <mesh position={[-0.42, -0.02, 0]}>
          <planeGeometry args={[0.42, 0.012]} />
          <meshStandardMaterial color="#080a0e" metalness={0.4} roughness={0.6} />
        </mesh>
      </group>

      {/* Precision Concealed Rear Clutch Hinge Barrel & Thermal Exhaust */}
      <mesh position={[0, 0.044, -0.942]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.029, 0.029, 2.04, 24]} />
        <meshStandardMaterial color="#12151b" metalness={0.72} roughness={0.34} />
      </mesh>

      {/* Named Lid Hinge Pivot Group */}
      <group ref={lidPivotRef} name="laptop-lid-hinge" position={[0, 0.047, -0.946]}>
        {/* CNC Space Black Aluminum Display Lid Shell */}
        <mesh geometry={geometries.lidShell} position={[0, 0.945, 0]}>
          <meshStandardMaterial color="#3b4250" metalness={0.85} roughness={0.23} />
        </mesh>

        {/* Signature Space Black Glossy Obsidian Mirror Apple Silhouette on Outer Lid */}
        <group position={[0, 0.96, -0.0218]} rotation={[0, Math.PI, 0]}>
          <mesh geometry={geometries.appleEmblem.body}>
            <meshStandardMaterial color="#090b10" metalness={0.96} roughness={0.05} />
          </mesh>
          <mesh geometry={geometries.appleEmblem.leaf}>
            <meshStandardMaterial color="#090b10" metalness={0.96} roughness={0.05} />
          </mesh>
        </group>

        {/* Edge-to-Edge Obsidian Display Glass Bezel */}
        <mesh geometry={geometries.bezelGlass} position={[0, 0.945, 0.0218]}>
          <meshStandardMaterial color="#05070a" metalness={0.22} roughness={0.09} />
        </mesh>

        {/* Active 16.2" Liquid Retina XDR Screen Layer 0 (Featured Project Overview) */}
        <mesh
          ref={screenMesh0Ref}
          name="laptop-screen-0"
          geometry={geometries.displayPanel}
          position={[0, 0.955, 0.0242]}
        >
          <meshStandardMaterial
            ref={screenMat0Ref}
            map={screens[0]}
            emissiveMap={screens[0]}
            emissive="#ffffff"
            emissiveIntensity={0.92}
            transparent
            opacity={1}
            depthWrite={false}
            roughness={0.14}
            metalness={0.04}
            toneMapped={false}
          />
        </mesh>

        {/* Active 16.2" Liquid Retina XDR Screen Layer 1 (Architecture Fullscreen View) */}
        <mesh
          ref={screenMesh1Ref}
          name="laptop-screen-1"
          geometry={geometries.displayPanel}
          position={[0, 0.955, 0.0252]}
          visible={false}
        >
          <meshStandardMaterial
            ref={screenMat1Ref}
            map={screens[1]}
            emissiveMap={screens[1]}
            emissive="#ffffff"
            emissiveIntensity={0.92}
            transparent
            opacity={0}
            depthWrite={false}
            roughness={0.14}
            metalness={0.04}
            toneMapped={false}
          />
        </mesh>

        {/* Active 16.2" Liquid Retina XDR Screen Layer 2 (Secondary Project Showcase) */}
        <mesh
          ref={screenMesh2Ref}
          name="laptop-screen-2"
          geometry={geometries.displayPanel}
          position={[0, 0.955, 0.0262]}
          visible={false}
        >
          <meshStandardMaterial
            ref={screenMat2Ref}
            map={screens[2]}
            emissiveMap={screens[2]}
            emissive="#ffffff"
            emissiveIntensity={0.92}
            transparent
            opacity={0}
            depthWrite={false}
            roughness={0.14}
            metalness={0.04}
            toneMapped={false}
          />
        </mesh>

        {/* Authentic MacBook Pro Top Display Notch + 12MP Center Stage Camera */}
        <group position={[0, 1.785, 0.0282]}>
          <mesh geometry={geometries.cameraNotch}>
            <meshStandardMaterial color="#030406" metalness={0.18} roughness={0.12} />
          </mesh>
          {/* Optical Camera Lens Ring */}
          <mesh position={[0, -0.002, 0.0012]}>
            <circleGeometry args={[0.015, 20]} />
            <meshStandardMaterial color="#111a2c" metalness={0.9} roughness={0.08} />
          </mesh>
          <mesh position={[0, -0.002, 0.0018]}>
            <circleGeometry args={[0.007, 16]} />
            <meshStandardMaterial color="#25477a" metalness={0.95} roughness={0.05} />
          </mesh>
          {/* Subtle Green Camera Active Micro-Indicator */}
          <mesh position={[0.036, -0.002, 0.0015]}>
            <circleGeometry args={[0.0042, 12]} />
            <meshStandardMaterial
              color="#34d399"
              emissive="#34d399"
              emissiveIntensity={1.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
