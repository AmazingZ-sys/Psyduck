"use client";

import { type MutableRefObject, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  createAppleEmblemGeometries,
  createExtrudedSlabGeometry,
  createRoundedPlaneGeometry,
} from "./apple-geometry";
import type { DeviceStoryState } from "./story-state";

export type PhoneFinish = "burgundy" | "black" | "glacier";

const PHONE_FINISH_PALETTE: Record<
  PhoneFinish,
  {
    frame: string;
    plateau: string;
    backGlass: string;
    buttons: string;
    emblem: string;
    antenna: string;
  }
> = {
  // Official September 2026 iPhone 18 Pro Max hero color: Deep Burgundy anodized aluminum
  burgundy: {
    frame: "#6d2a3b",
    plateau: "#5b2231",
    backGlass: "#491b28",
    buttons: "#86374b",
    emblem: "#2a0e16",
    antenna: "#4b1b28",
  },
  // Classic Pro Black finish
  black: {
    frame: "#313641",
    plateau: "#252933",
    backGlass: "#1b1f27",
    buttons: "#464d5c",
    emblem: "#0b0d12",
    antenna: "#1b1e25",
  },
  // 2026 Glacier pale icy blue finish
  glacier: {
    frame: "#9ab4cb",
    plateau: "#88a3bc",
    backGlass: "#b2c8dc",
    buttons: "#c5d8ea",
    emblem: "#66829c",
    antenna: "#738ea7",
  },
};

interface PhoneModelProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  screenTexture: THREE.CanvasTexture;
  floatEnabled: boolean;
  finish?: PhoneFinish;
}

export function PhoneModel({
  storyRef,
  screenTexture,
  floatEnabled,
  finish = "burgundy",
}: PhoneModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const screenMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const palette = PHONE_FINISH_PALETTE[finish];

  const geometries = useMemo(() => {
    // True 6.9" iPhone 18 Pro Max proportions (163 x 77.6 x 8.3 mm scaled)
    const unibodyFrame = createExtrudedSlabGeometry(0.94, 1.98, 0.092, 0.155, 0.014, 0.014, 24);
    // Signature 2026 full-width horizontal Pro Fusion Camera Plateau across upper rear
    const cameraPlateau = createExtrudedSlabGeometry(0.82, 0.37, 0.032, 0.115, 0.008, 0.008, 20);
    // Color-matched satin Ceramic Shield lower back glass window (MagSafe wireless charging)
    const lowerBackGlass = createRoundedPlaneGeometry(0.81, 1.08, 0.105, 18);
    // Front Ceramic Shield 2 full-bleed glass + razor-thin bezel OLED display
    const frontGlass = createRoundedPlaneGeometry(0.895, 1.935, 0.132, 20);
    const oledScreen = createRoundedPlaneGeometry(0.855, 1.895, 0.114, 20);
    // Reduced-footprint iPhone 18 Pro Max Dynamic Island pill
    const dynamicIsland = createRoundedPlaneGeometry(0.185, 0.044, 0.022, 14);
    const appleEmblem = createAppleEmblemGeometries(0.165);
    const usbCPort = createRoundedPlaneGeometry(0.155, 0.032, 0.015, 10);

    return {
      unibodyFrame,
      cameraPlateau,
      lowerBackGlass,
      frontGlass,
      oledScreen,
      dynamicIsland,
      appleEmblem,
      usbCPort,
    };
  }, []);

  useEffect(() => {
    return () => {
      geometries.unibodyFrame.dispose();
      geometries.cameraPlateau.dispose();
      geometries.lowerBackGlass.dispose();
      geometries.frontGlass.dispose();
      geometries.oledScreen.dispose();
      geometries.dynamicIsland.dispose();
      geometries.appleEmblem.body.dispose();
      geometries.appleEmblem.leaf.dispose();
      geometries.usbCPort.dispose();
    };
  }, [geometries]);

  useFrame(({ clock }) => {
    const state = storyRef.current;
    const root = rootRef.current;
    if (!root) return;

    const visible = state.phoneVisible > 0.01;
    root.visible = visible;
    if (!visible) return;

    const t = clock.getElapsedTime();
    const floatY = floatEnabled ? Math.sin(t * 1.25 + 1.2) * 0.028 : 0;
    const floatRotZ = floatEnabled ? Math.sin(t * 0.85 + 0.5) * 0.01 : 0;

    root.position.set(state.phonePosX, state.phonePosY + floatY, state.phonePosZ);
    root.rotation.set(
      state.phoneRotX + state.pointerY * 0.045,
      state.phoneRotY + state.pointerX * 0.075,
      floatRotZ,
    );
    root.scale.setScalar(state.phoneScale);

    if (screenMatRef.current) {
      screenMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(0.28, 0.98, state.phoneVisible);
    }
  });

  // Physically accurate rear camera placement:
  // When facing the BACK of the phone (rotY = PI), local +X is viewer's LEFT (triple lens cluster)
  // and local -X is viewer's RIGHT (Adaptive True Tone Flash, mic & LiDAR Scanner).
  const tripleLenses: Array<{ x: number; y: number; irisRadius: number }> = [
    { x: 0.245, y: 0.695, irisRadius: 0.031 }, // 48MP Variable-Aperture Main Fusion
    { x: 0.245, y: 0.535, irisRadius: 0.025 }, // 48MP Ultra Wide
    { x: 0.095, y: 0.615, irisRadius: 0.027 }, // 48MP Tetraprism Telephoto
  ];

  return (
    <group ref={rootRef} name="iphone-18-pro-max" visible={false}>
      {/* Precision Aluminum Unibody Frame (A20 Pro Vapor-Chamber Architecture) */}
      <mesh geometry={geometries.unibodyFrame}>
        <meshStandardMaterial color={palette.frame} metalness={0.88} roughness={0.22} />
      </mesh>

      {/* Right Rail: Side Power Button + Recessed Sapphire Camera Control Button */}
      <mesh position={[0.474, 0.21, 0]}>
        <boxGeometry args={[0.015, 0.24, 0.03]} />
        <meshStandardMaterial color={palette.buttons} metalness={0.92} roughness={0.18} />
      </mesh>
      <mesh position={[0.472, -0.34, 0]}>
        <boxGeometry args={[0.011, 0.19, 0.026]} />
        <meshStandardMaterial color="#141820" metalness={0.75} roughness={0.12} />
      </mesh>

      {/* Left Rail: Action Button + Volume Up + Volume Down */}
      <mesh position={[-0.474, 0.46, 0]}>
        <boxGeometry args={[0.015, 0.1, 0.03]} />
        <meshStandardMaterial color={palette.buttons} metalness={0.92} roughness={0.18} />
      </mesh>
      <mesh position={[-0.474, 0.26, 0]}>
        <boxGeometry args={[0.015, 0.165, 0.03]} />
        <meshStandardMaterial color={palette.buttons} metalness={0.92} roughness={0.18} />
      </mesh>
      <mesh position={[-0.474, 0.05, 0]}>
        <boxGeometry args={[0.015, 0.165, 0.03]} />
        <meshStandardMaterial color={palette.buttons} metalness={0.92} roughness={0.18} />
      </mesh>

      {/* Subtle Side Frame Antenna Break Bands */}
      {[0.74, -0.74].map((ay, idx) => (
        <group key={idx}>
          <mesh position={[0.471, ay, 0]}>
            <boxGeometry args={[0.004, 0.022, 0.052]} />
            <meshStandardMaterial color={palette.antenna} metalness={0.35} roughness={0.55} />
          </mesh>
          <mesh position={[-0.471, ay, 0]}>
            <boxGeometry args={[0.004, 0.022, 0.052]} />
            <meshStandardMaterial color={palette.antenna} metalness={0.35} roughness={0.55} />
          </mesh>
        </group>
      ))}

      {/* Bottom Edge: USB-C Port & Precision Speaker Perforations */}
      <group position={[0, -0.991, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh geometry={geometries.usbCPort}>
          <meshStandardMaterial color="#0b0d12" metalness={0.8} roughness={0.28} />
        </mesh>
        {[-0.22, -0.18, -0.14, 0.14, 0.18, 0.22, 0.26].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0, 0.001]}>
            <circleGeometry args={[0.009, 10]} />
            <meshStandardMaterial color="#0a0c10" metalness={0.5} roughness={0.5} />
          </mesh>
        ))}
      </group>

      {/* Front Ceramic Shield 2 Glass Bezel */}
      <mesh geometry={geometries.frontGlass} position={[0, 0, 0.0468]}>
        <meshStandardMaterial color="#05070b" metalness={0.22} roughness={0.08} />
      </mesh>

      {/* Front 6.9" Super Retina XDR ProMotion OLED Display */}
      <mesh name="phone-screen" geometry={geometries.oledScreen} position={[0, 0, 0.0482]}>
        <meshStandardMaterial
          ref={screenMatRef}
          map={screenTexture}
          emissiveMap={screenTexture}
          emissive="#ffffff"
          emissiveIntensity={0.94}
          roughness={0.14}
          metalness={0.04}
          toneMapped={false}
        />
      </mesh>

      {/* Compact iPhone 18 Pro Max Dynamic Island Pill */}
      <group position={[0, 0.875, 0.0498]}>
        <mesh geometry={geometries.dynamicIsland}>
          <meshStandardMaterial color="#030406" metalness={0.15} roughness={0.1} />
        </mesh>
        {/* Under-glass Front TrueDepth Camera Lens */}
        <mesh position={[0.045, 0, 0.001]}>
          <circleGeometry args={[0.012, 16]} />
          <meshStandardMaterial color="#132038" metalness={0.95} roughness={0.06} />
        </mesh>
      </group>

      {/* Rear Satin Ceramic Shield Wireless Charging Lower Back Glass */}
      <mesh
        geometry={geometries.lowerBackGlass}
        position={[0, -0.34, -0.0468]}
        rotation={[0, Math.PI, 0]}
      >
        <meshStandardMaterial color={palette.backGlass} metalness={0.2} roughness={0.38} />
      </mesh>

      {/* Centered Glossy Rear Apple Silhouette */}
      <group position={[0, -0.16, -0.0478]} rotation={[0, Math.PI, 0]}>
        <mesh geometry={geometries.appleEmblem.body}>
          <meshStandardMaterial color={palette.emblem} metalness={0.96} roughness={0.06} />
        </mesh>
        <mesh geometry={geometries.appleEmblem.leaf}>
          <meshStandardMaterial color={palette.emblem} metalness={0.96} roughness={0.06} />
        </mesh>
      </group>

      {/* Signature 2026 Full-Width Horizontal Camera Plateau */}
      <mesh geometry={geometries.cameraPlateau} position={[0, 0.615, -0.056]}>
        <meshStandardMaterial color={palette.plateau} metalness={0.85} roughness={0.23} />
      </mesh>

      {/* 48MP Pro Fusion Triple-Lens Camera Cluster (Multi-Layer Sapphire Optics) */}
      {tripleLenses.map((lens, idx) => (
        <group key={idx} position={[lens.x, lens.y, -0.078]}>
          {/* Machined Metallic Outer Lens Bezel */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.072, 0.075, 0.022, 28]} />
            <meshStandardMaterial color={palette.buttons} metalness={0.95} roughness={0.15} />
          </mesh>
          {/* Matte Obsidian Inner Optical Housing */}
          <mesh position={[0, 0, -0.004]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.061, 0.061, 0.018, 24]} />
            <meshStandardMaterial color="#0b0d12" metalness={0.5} roughness={0.4} />
          </mesh>
          {/* Multi-Coated Sapphire Glass Front Element */}
          <mesh position={[0, 0, -0.0138]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[0.055, 24]} />
            <meshStandardMaterial color="#0b1224" metalness={0.94} roughness={0.04} />
          </mesh>
          {/* Variable-Aperture Iris Ring & Optical Coating Highlight */}
          <mesh position={[0, 0, -0.0146]} rotation={[0, Math.PI, 0]}>
            <ringGeometry args={[lens.irisRadius * 0.55, lens.irisRadius, 24]} />
            <meshStandardMaterial color="#203b66" metalness={0.98} roughness={0.06} />
          </mesh>
          <mesh position={[0, 0, -0.015]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[lens.irisRadius * 0.52, 20]} />
            <meshStandardMaterial color="#04070d" metalness={0.9} roughness={0.05} />
          </mesh>
        </group>
      ))}

      {/* Right End of Full-Width Camera Plateau: Adaptive True Tone Flash, Studio Mic & LiDAR */}
      <group position={[-0.275, 0.695, -0.073]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.044, 0.008, 24]} />
          <meshStandardMaterial color={palette.buttons} metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, -0.005]} rotation={[0, Math.PI, 0]}>
          <circleGeometry args={[0.034, 24]} />
          <meshStandardMaterial
            color="#f5ecd8"
            emissive="#f5ecd8"
            emissiveIntensity={0.18}
            metalness={0.25}
            roughness={0.22}
          />
        </mesh>
      </group>

      {/* Rear Studio Microphone */}
      <mesh position={[-0.275, 0.615, -0.0728]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[0.011, 14]} />
        <meshStandardMaterial color="#090b0f" metalness={0.4} roughness={0.6} />
      </mesh>

      {/* LiDAR Scanner Sensor */}
      <group position={[-0.275, 0.535, -0.073]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.044, 0.008, 24]} />
          <meshStandardMaterial color="#181c24" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, -0.005]} rotation={[0, Math.PI, 0]}>
          <circleGeometry args={[0.034, 24]} />
          <meshStandardMaterial color="#0a0e17" metalness={0.92} roughness={0.06} />
        </mesh>
      </group>
    </group>
  );
}
