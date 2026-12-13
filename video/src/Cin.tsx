import React, {Suspense, useEffect, useMemo, useState} from 'react';
import {AbsoluteFill, delayRender, continueRender, staticFile, useCurrentFrame, interpolate, Easing} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useGLTF, Environment, MeshReflectorMaterial} from '@react-three/drei';
import {EffectComposer, Bloom, Vignette, Noise, DepthOfField} from '@react-three/postprocessing';
import * as THREE from 'three';

const Loader: React.FC = () => { useEffect(() => { const h = delayRender('3d assets'); return () => continueRender(h); }, []); return null; };
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

const Model: React.FC<{url: string; size: number}> = ({url, size}) => {
  const {scene} = useGLTF(staticFile(url));
  const {obj, k} = useMemo(() => {
    const o = scene.clone(true); const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(new THREE.Vector3()); const s = b.getSize(new THREE.Vector3());
    o.position.sub(c); return {obj: o, k: size / Math.max(s.x, s.y, s.z)};
  }, [scene, size]);
  return <group scale={k}><primitive object={obj} /></group>;
};

export const CIN_TOTAL = 150;
export const Cin: React.FC = () => {
  const f = useCurrentFrame();
  const orbit = interpolate(f, [0, 150], [-0.9, 0.5], {...clamp, easing: Easing.inOut(Easing.sin)});
  const dolly = interpolate(f, [0, 150], [1.15, 0.9], clamp);
  return <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 35%, #2a2118 0%, #0b0907 60%, #000 100%)'}}>
    <ThreeCanvas width={1080} height={1920} camera={{fov: 28, position: [0, 0.4, 9]}} gl={{antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15}}>
      <Suspense fallback={<Loader />}>
        <fog attach="fog" args={['#050403', 9, 17]} />
        <Environment files={staticFile('assets/studio.hdr')} />
        <directionalLight position={[-4, 3, -3]} intensity={3} color="#ffd9a0" />
        <directionalLight position={[4, 2, 4]} intensity={1.2} color="#cfe0ff" />
        <group position={[0, 0.55, 0]} rotation={[0.04, orbit, 0]} scale={dolly}>
          <Model url="assets/AntiqueCamera.glb" size={3.3} />
        </group>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.1, 0]}>
          <planeGeometry args={[30, 30]} />
          <MeshReflectorMaterial blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={6} roughness={0.9} depthScale={0.8} color="#050505" metalness={0.5} mirror={0.4} />
        </mesh>
        <EffectComposer>
          <DepthOfField focusDistance={0.012} focalLength={0.05} bokehScale={4} height={480} />
          <Bloom intensity={0.5} luminanceThreshold={0.85} mipmapBlur />
          <Noise opacity={0.07} />
          <Vignette eskil={false} offset={0.2} darkness={0.9} />
        </EffectComposer>
      </Suspense>
    </ThreeCanvas>
  </AbsoluteFill>;
};
