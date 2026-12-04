"use client";

import { type MutableRefObject, useEffect, useMemo } from "react";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { LaptopModel } from "./LaptopModel";
import { PhoneModel } from "./PhoneModel";
import { createScreenTextures } from "./screen-textures";
import type { DeviceStoryState } from "./story-state";

interface SceneRigProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  projects: PublicProjectListItem[];
  ownerName: string;
  activeInViewport: boolean;
  onRegisterInvalidate: (fn: () => void) => void;
}

function StudioSceneContent({
  storyRef,
  projects,
  ownerName,
  activeInViewport,
  onRegisterInvalidate,
}: SceneRigProps) {
  const { camera, invalidate, gl } = useThree();

  useEffect(() => {
    onRegisterInvalidate(invalidate);
  }, [invalidate, onRegisterInvalidate]);

  const textures = useMemo(
    () => createScreenTextures(projects, ownerName, () => invalidate()),
    [projects, ownerName, invalidate],
  );

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  // Clean GPU context on unmount when navigating away
  useEffect(() => {
    return () => {
      gl.renderLists.dispose();
    };
  }, [gl]);

  const lookTarget = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const s = storyRef.current;
    camera.position.set(s.cameraX, s.cameraY, s.cameraZ);
    lookTarget.set(s.cameraLookX, s.cameraLookY, 0);
    camera.lookAt(lookTarget);
  });

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[4.5, 6.2, 5.4]} intensity={1.75} color="#f5f9ff" />
      <directionalLight position={[-4.5, 3.2, -3.5]} intensity={1.1} color="#53e7c3" />
      <pointLight position={[0, 2.5, 3.4]} intensity={0.7} color="#9cc2ff" />

      {/* 100% procedural studio Environment (zero external HDRI CDN dependency) */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#f8fbff"
          scale={[10, 4, 1]}
          position={[0, 6, 3]}
          rotation={[Math.PI / 2.6, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#53e7c3"
          scale={[6, 8, 1]}
          position={[-7, 2, 2]}
          rotation={[0, Math.PI / 2.2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.5}
          color="#7aa2ff"
          scale={[6, 8, 1]}
          position={[7, 2, 1]}
          rotation={[0, -Math.PI / 2.2, 0]}
        />
      </Environment>

      <LaptopModel
        storyRef={storyRef}
        screens={textures.laptopScreens}
        keyboardTexture={textures.keyboardTexture}
        floatEnabled={activeInViewport}
      />

      <PhoneModel
        storyRef={storyRef}
        screenTexture={textures.phoneScreen}
        floatEnabled={activeInViewport}
      />

      <ContactShadows
        position={[0, -0.96, 0]}
        opacity={0.45}
        scale={10}
        blur={2.4}
        far={3.5}
        frames={1}
        color="#04070c"
      />
    </>
  );
}

export interface DeviceStoryCanvasProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  projects: PublicProjectListItem[];
  ownerName: string;
  activeInViewport: boolean;
  onContextLost: () => void;
  onReady: () => void;
  onRegisterInvalidate: (fn: () => void) => void;
}

export function DeviceStoryCanvas({
  storyRef,
  projects,
  ownerName,
  activeInViewport,
  onContextLost,
  onReady,
  onRegisterInvalidate,
}: DeviceStoryCanvasProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={activeInViewport ? "always" : "demand"}
      camera={{ position: [0, 1.35, 6.35], fov: 36, near: 0.1, far: 40 }}
      gl={{
        antialias: true,
        alpha: true,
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
        storyRef={storyRef}
        projects={projects}
        ownerName={ownerName}
        activeInViewport={activeInViewport}
        onRegisterInvalidate={onRegisterInvalidate}
      />
    </Canvas>
  );
}
