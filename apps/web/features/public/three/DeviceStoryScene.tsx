"use client";

import { type MutableRefObject, useEffect, useMemo } from "react";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { LaptopModel } from "./LaptopModel";
import { type PhoneFinish, PhoneModel } from "./PhoneModel";
import { createScreenTextures } from "./screen-textures";
import type { DeviceStoryState } from "./story-state";

interface SceneRigProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  projects: PublicProjectListItem[];
  ownerName: string;
  activeInViewport: boolean;
  phoneFinish: PhoneFinish;
  onRegisterInvalidate: (fn: () => void) => void;
}

function StudioSceneContent({
  storyRef,
  projects,
  ownerName,
  activeInViewport,
  phoneFinish,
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

  useEffect(() => {
    invalidate();
  }, [phoneFinish, invalidate]);

  // Clean GPU render lists on unmount when navigating away
  useEffect(() => {
    return () => {
      gl.renderLists.dispose();
    };
  }, [gl]);

  const lookTarget = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const s = storyRef.current;
    camera.position.set(s.cameraX, s.cameraY, s.cameraZ);
    lookTarget.set(s.cameraLookX, s.cameraLookY, s.cameraLookZ);
    camera.lookAt(lookTarget);
  });

  return (
    <>
      {/* Apple Keynote Darkroom Sculpted Studio Rig (Neutral color-accurate softboxes) */}
      <ambientLight intensity={0.62} />
      <directionalLight position={[4.2, 7.2, 6.2]} intensity={2.4} color="#ffffff" />
      <directionalLight position={[-4.8, 4.4, 2.8]} intensity={1.45} color="#e6f0ff" />
      <directionalLight position={[3.8, -1.2, -4.6]} intensity={1.15} color="#ffe4ec" />
      <pointLight position={[0, 3.4, 4.8]} intensity={1.05} color="#ffffff" />

      {/* 100% procedural Apple Studio softbox reflections (neutral white + subtle champagne rim) */}
      <Environment resolution={128} frames={1}>
        {/* Primary overhead wide Apple commercial softbox */}
        <Lightformer
          form="rect"
          intensity={3.6}
          color="#ffffff"
          scale={[16, 5, 1]}
          position={[0, 6.4, 3.2]}
          rotation={[Math.PI / 2.6, 0, 0]}
        />
        {/* Clean studio silver-white left fill softbox (no green tint on Burgundy glass) */}
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#eef5ff"
          scale={[6, 10, 1]}
          position={[-7.2, 2.4, 3.2]}
          rotation={[0, Math.PI / 2.3, 0]}
        />
        {/* Warm champagne-white right specular rim to catch machined aluminum chamfers */}
        <Lightformer
          form="rect"
          intensity={2.3}
          color="#fff0f4"
          scale={[6, 10, 1]}
          position={[7.2, 2.2, 2.2]}
          rotation={[0, -Math.PI / 2.3, 0]}
        />
        {/* Rear horizon studio kicker for crisp dark-metal edge separation */}
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#dceaff"
          scale={[14, 3, 1]}
          position={[0, 1.8, -7.2]}
          rotation={[0, 0, 0]}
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
        finish={phoneFinish}
      />

      <ContactShadows
        position={[0, -1.16, 0]}
        opacity={0.5}
        scale={11}
        blur={2.6}
        far={4.2}
        frames={1}
        color="#000000"
      />
    </>
  );
}

export interface DeviceStoryCanvasProps {
  storyRef: MutableRefObject<DeviceStoryState>;
  projects: PublicProjectListItem[];
  ownerName: string;
  activeInViewport: boolean;
  phoneFinish: PhoneFinish;
  onContextLost: () => void;
  onReady: () => void;
  onRegisterInvalidate: (fn: () => void) => void;
}

export function DeviceStoryCanvas({
  storyRef,
  projects,
  ownerName,
  activeInViewport,
  phoneFinish,
  onContextLost,
  onReady,
  onRegisterInvalidate,
}: DeviceStoryCanvasProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={activeInViewport ? "always" : "demand"}
      camera={{ position: [0, 1.28, 6.1], fov: 34, near: 0.1, far: 45 }}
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
        phoneFinish={phoneFinish}
        onRegisterInvalidate={onRegisterInvalidate}
      />
    </Canvas>
  );
}
