"use client";

import { type MutableRefObject, useEffect, useMemo } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { createSoftShadowTexture } from "./apple-geometry";
import { LaptopModel } from "./LaptopModel";
import { PhoneModel } from "./PhoneModel";
import { createScreenTextures } from "./screen-textures";
import type { DeviceStoryState, ShowcaseDeviceMode } from "./story-state";

interface SceneRigProps {
  deviceMode: ShowcaseDeviceMode;
  storyRef: MutableRefObject<DeviceStoryState>;
  projects: PublicProjectListItem[];
  ownerName: string;
  onRegisterInvalidate: (fn: () => void) => void;
}

function StudioSceneContent({
  deviceMode,
  storyRef,
  projects,
  ownerName,
  onRegisterInvalidate,
}: SceneRigProps) {
  const { camera, invalidate, gl } = useThree();

  useEffect(() => {
    onRegisterInvalidate(invalidate);
  }, [invalidate, onRegisterInvalidate]);

  const textures = useMemo(
    () => createScreenTextures(deviceMode, projects, ownerName, () => invalidate()),
    [deviceMode, projects, ownerName, invalidate],
  );

  const shadowTexture = useMemo(() => createSoftShadowTexture(), []);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      shadowTexture.dispose();
    };
  }, [shadowTexture]);

  // Trigger an initial render when switching between desktop and mobile models
  useEffect(() => {
    invalidate();
  }, [deviceMode, invalidate]);

  useEffect(() => {
    return () => {
      gl.renderLists.dispose();
    };
  }, [gl]);

  const lookTarget = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const s = storyRef.current;

    // Smoothly damp pointer parallax and automatically stop invalidating once settled
    const lerpAlpha = 1 - Math.exp(-Math.min(delta, 0.05) * 9);
    const dx = s.pointerX - s.smoothPointerX;
    const dy = s.pointerY - s.smoothPointerY;
    if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
      s.smoothPointerX += dx * lerpAlpha;
      s.smoothPointerY += dy * lerpAlpha;
      invalidate();
    } else if (dx !== 0 || dy !== 0) {
      s.smoothPointerX = s.pointerX;
      s.smoothPointerY = s.pointerY;
    }

    camera.position.set(s.cameraX, s.cameraY, s.cameraZ);
    lookTarget.set(s.cameraLookX, s.cameraLookY, s.cameraLookZ);
    camera.lookAt(lookTarget);
  });

  return (
    <>
      <ambientLight intensity={0.72} />
      <directionalLight position={[4.2, 7.0, 6.0]} intensity={2.2} color="#ffffff" />
      <directionalLight position={[-4.6, 3.8, 2.4]} intensity={1.25} color="#e6f0ff" />

      {/* Lightweight procedural softbox reflections (64px cubemap baked once) */}
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="rect"
          intensity={3.2}
          color="#ffffff"
          scale={[14, 5, 1]}
          position={[0, 6.0, 3.0]}
          rotation={[Math.PI / 2.6, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.1}
          color="#eef5ff"
          scale={[6, 9, 1]}
          position={[-7.0, 2.2, 3.0]}
          rotation={[0, Math.PI / 2.3, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#e4f2ff"
          scale={[6, 9, 1]}
          position={[7.0, 2.2, 2.2]}
          rotation={[0, -Math.PI / 2.3, 0]}
        />
      </Environment>

      {textures.kind === "desktop" ? (
        <LaptopModel
          storyRef={storyRef}
          screens={textures.laptopScreens}
          keyboardTexture={textures.keyboardTexture}
        />
      ) : (
        <PhoneModel storyRef={storyRef} screens={textures.phoneScreens} />
      )}

      {/* Zero-cost baked soft radial ground shadow */}
      <mesh
        position={[0, deviceMode === "mobile" ? -1.24 : -1.14, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={deviceMode === "mobile" ? [3.2, 3.2] : [6.2, 4.6]} />
        <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} opacity={0.75} />
      </mesh>
    </>
  );
}

export interface DeviceStoryCanvasProps {
  deviceMode: ShowcaseDeviceMode;
  storyRef: MutableRefObject<DeviceStoryState>;
  projects: PublicProjectListItem[];
  ownerName: string;
  onContextLost: () => void;
  onReady: () => void;
  onRegisterInvalidate: (fn: () => void) => void;
}

export function DeviceStoryCanvas({
  deviceMode,
  storyRef,
  projects,
  ownerName,
  onContextLost,
  onReady,
  onRegisterInvalidate,
}: DeviceStoryCanvasProps) {
  const initialCameraPos: [number, number, number] =
    deviceMode === "mobile" ? [0, 0.02, 5.15] : [0, 1.05, 5.5];

  return (
    <Canvas
      dpr={[1, 1.25]}
      frameloop="demand"
      camera={{ position: initialCameraPos, fov: 35, near: 0.1, far: 30 }}
      gl={{
        antialias: true,
        alpha: true,
        depth: true,
        stencil: false,
        powerPreference: "high-performance",
      }}
      onCreated={({ gl }) => {
        const canvas = gl.domElement;
        canvas.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            onContextLost();
          },
          { once: true },
        );
        onReady();
      }}
      style={{ width: "100%", height: "100%" }}
    >
      <StudioSceneContent
        deviceMode={deviceMode}
        storyRef={storyRef}
        projects={projects}
        ownerName={ownerName}
        onRegisterInvalidate={onRegisterInvalidate}
      />
    </Canvas>
  );
}
