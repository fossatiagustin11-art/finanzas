import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, Easing} from 'remotion';
import {ThreeCanvas} from '@remotion/three';

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const BG = '#f4f1ea', INK = '#141414', MUT = '#8a857b', AC = '#b8895a', LINE = '#d8d3c8';
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ez = Easing.out(Easing.cubic);
const fade = (f: number, at: number, d = 14) => interpolate(f, [at, at + d], [0, 1], {...clamp, easing: ez});

// scenes: [start, duration, dark]
const SC: [number, number, boolean][] = [[0, 100, false], [100, 200, false], [300, 140, false], [440, 120, false], [560, 110, false], [670, 120, true]];
export const FM4_TOTAL = 790;
const sceneOf = (f: number) => SC.findIndex(([s, d]) => f >= s && f < s + d);

/* ---------- materials ---------- */
const Gold = () => <meshStandardMaterial color="#c99a5b" metalness={0.75} roughness={0.28} />;
const Ink = () => <meshStandardMaterial color="#34343a" metalness={0.35} roughness={0.3} />;
const White = () => <meshStandardMaterial color="#fbfaf7" metalness={0.05} roughness={0.4} />;
const Glass = () => <meshStandardMaterial color="#10304f" metalness={0.9} roughness={0.08} />;

/* ---------- objects ---------- */
const CameraObj: React.FC = () => (<group>
  <mesh><boxGeometry args={[3.2, 2, 1.3]} /><Ink /></mesh>
  <mesh position={[-0.7, 1.15, 0]}><boxGeometry args={[1.1, 0.4, 0.9]} /><Ink /></mesh>
  <mesh position={[1.1, 0.7, 0.67]}><boxGeometry args={[0.5, 0.3, 0.05]} /><White /></mesh>
  <mesh position={[0, -0.05, 0.9]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.8, 0.85, 0.7, 48]} /><Ink /></mesh>
  <mesh position={[0, -0.05, 1.27]}><torusGeometry args={[0.8, 0.07, 24, 64]} /><Gold /></mesh>
  <mesh position={[0, -0.05, 1.22]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.62, 0.62, 0.1, 48]} /><Glass /></mesh>
  <mesh position={[1.35, 0.95, 0.2]}><cylinderGeometry args={[0.13, 0.13, 0.12, 24]} /><Gold /></mesh>
</group>);
const RingsObj: React.FC = () => (<group>
  <mesh position={[-0.6, 0, 0]} rotation={[0.2, 0.9, 0]}><torusGeometry args={[0.95, 0.14, 32, 80]} /><Gold /></mesh>
  <mesh position={[0.6, 0, 0]} rotation={[-0.2, -0.9, 0]}><torusGeometry args={[0.95, 0.14, 32, 80]} /><Gold /></mesh>
  <mesh position={[0, 1.15, 0]}><octahedronGeometry args={[0.32]} /><White /></mesh>
</group>);
const CrownObj: React.FC = () => (<group>
  <mesh><cylinderGeometry args={[1.05, 0.95, 0.8, 48, 1, true]} /><meshStandardMaterial color="#c99a5b" metalness={0.75} roughness={0.28} side={2} /></mesh>
  {[0, 1, 2, 3, 4].map(i => { const a = i / 5 * Math.PI * 2; return <group key={i} position={[Math.sin(a) * 1, 0.4, Math.cos(a) * 1]}>
    <mesh position={[0, 0.35, 0]}><coneGeometry args={[0.2, 0.7, 24]} /><Gold /></mesh><mesh position={[0, 0.78, 0]}><sphereGeometry args={[0.12, 24, 24]} /><White /></mesh></group>; })}
  <mesh position={[0, -0.4, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1, 0.07, 16, 64]} /><Ink /></mesh>
</group>);
const BalloonsObj: React.FC = () => (<group>
  {([[-0.9, 0.3, 'gold'], [0.9, 0.5, 'ink'], [0, -0.1, 'white']] as const).map(([x, y, c], i) => <group key={i} position={[x, y, 0]}>
    <mesh scale={[1, 1.2, 1]}>{<sphereGeometry args={[0.7, 48, 48]} />}{c === 'gold' ? <Gold /> : c === 'ink' ? <Ink /> : <White />}</mesh>
    <mesh position={[0, -0.88, 0]}><coneGeometry args={[0.1, 0.16, 16]} /><Gold /></mesh>
    <mesh position={[0, -1.3, 0]}><cylinderGeometry args={[0.012, 0.012, 0.7, 6]} /><Ink /></mesh></group>)}
</group>);
const CapObj: React.FC = () => (<group rotation={[0.25, 0, 0]}>
  <mesh position={[0, 0.35, 0]} rotation={[0, Math.PI / 4, 0]}><boxGeometry args={[2.5, 0.12, 2.5]} /><Ink /></mesh>
  <mesh position={[0, -0.05, 0]}><cylinderGeometry args={[0.8, 0.85, 0.7, 40]} /><Ink /></mesh>
  <mesh position={[0, 0.43, 0]}><sphereGeometry args={[0.12, 16, 16]} /><Gold /></mesh>
  <mesh position={[0.9, 0.2, 0.9]}><cylinderGeometry args={[0.03, 0.03, 0.9, 8]} /><Gold /></mesh>
  <mesh position={[0.9, -0.3, 0.9]}><sphereGeometry args={[0.14, 16, 16]} /><Gold /></mesh>
</group>);
const BuildingObj: React.FC = () => (<group>
  <mesh position={[-0.7, 0, 0]}><boxGeometry args={[1.2, 3, 1.2]} /><White /></mesh>
  <mesh position={[0.5, -0.5, 0.2]}><boxGeometry args={[1, 2, 1]} /><Ink /></mesh>
  <mesh position={[1.4, -0.9, -0.1]}><boxGeometry args={[0.8, 1.2, 0.8]} /><Gold /></mesh>
  {[0.9, 0.3, -0.3, -0.9, -1.2].map((y, i) => <mesh key={i} position={[-0.7, y + 0.1, 0.61]}><boxGeometry args={[0.8, 0.12, 0.02]} /><Gold /></mesh>)}
</group>);
const ReelObj: React.FC<{f: number}> = ({f}) => (<group rotation={[0.25, -0.35, f * 0.03]}>
  <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[1.5, 1.5, 0.35, 64]} /><Ink /></mesh>
  {[0, 1, 2, 3, 4, 5].map(i => { const a = i / 6 * Math.PI * 2; return <mesh key={i} position={[Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0.01]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.3, 0.3, 0.4, 32]} /><meshStandardMaterial color={BG} /></mesh>; })}
  <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.22, 0.22, 0.45, 32]} /><Gold /></mesh>
</group>);
const PhotosObj: React.FC = () => (<group>
  {[-0.55, 0, 0.55].map((z, i) => <group key={i} position={[(i - 1) * 0.8, (1 - i) * 0.05, z * 0.6]} rotation={[0, 0, (1 - i) * 0.22]}>
    <mesh><boxGeometry args={[1.9, 2.4, 0.06]} /><White /></mesh>
    <mesh position={[0, 0.2, 0.04]}><boxGeometry args={[1.6, 1.6, 0.02]} /><meshStandardMaterial color={['#1c1c1e', '#c99a5b', '#10304f'][i]} metalness={0.4} roughness={0.4} /></mesh></group>)}
</group>);
const PeopleObj: React.FC = () => (<group>
  {([[-1.1, 1.0, 'gold'], [0, 1.25, 'ink'], [1.1, 0.8, 'white'], [0.55, 0.6, 'gold']] as const).map(([x, h, c], i) => <group key={i} position={[x, -0.6 + h * 0.3, i === 3 ? 0.7 : 0]}>
    <mesh><capsuleGeometry args={[0.36, h, 16, 32]} />{c === 'gold' ? <Gold /> : c === 'ink' ? <Ink /> : <White />}</mesh>
    <mesh position={[0, h / 2 + 0.75, 0]}><sphereGeometry args={[0.32, 32, 32]} />{c === 'gold' ? <Gold /> : c === 'ink' ? <Ink /> : <White />}</mesh></group>)}
</group>);
const RingBtn: React.FC<{f: number}> = ({f}) => (<group rotation={[0.6, f * 0.025, 0]}>
  <mesh><torusGeometry args={[1.3, 0.28, 48, 96]} /><Gold /></mesh>
  <mesh><sphereGeometry args={[0.55, 48, 48]} /><White /></mesh>
</group>);

/* ---------- 3D layer ---------- */
const OBJ_Y = 1.15;
const Stage: React.FC = () => {
  const f = useCurrentFrame();
  const si = sceneOf(f); if (si < 0) return null;
  const [s, d] = SC[si]; const lf = f - s;
  const intro = interpolate(lf, [0, 22], [0, 1], {...clamp, easing: Easing.out(Easing.back(1.6))});
  const outro = interpolate(lf, [d - 8, d], [1, 0], clamp);
  const sc = Math.max(0.03, intro * outro);
  const bob = Math.sin(f / 18) * 0.12;
  const spin = Math.sin(lf / 28) * 0.55 + 0.25;
  let obj: React.ReactNode = null; let scale = 0.85;
  if (si === 0) { obj = <CameraObj />; scale = 0.68; }
  if (si === 1) { const k = Math.min(4, Math.max(0, Math.floor((lf - 14) / 36))); obj = [<RingsObj />, <CrownObj />, <BalloonsObj />, <CapObj />, <BuildingObj />][k]; scale = 0.66; }
  if (si === 2) { obj = <ReelObj f={lf} />; scale = 0.72; }
  if (si === 3) { obj = <PhotosObj />; scale = 0.78; }
  if (si === 4) { obj = <PeopleObj />; scale = 0.8; }
  if (si === 5) { obj = <RingBtn f={lf} />; scale = 0.8; }
  const key = si === 1 ? Math.min(4, Math.max(0, Math.floor((lf - 14) / 36))) : si;
  const kl = si === 1 ? ((lf - 14) % 36 + 36) % 36 : lf;
  const swap = si === 1 ? interpolate(kl, [0, 10], [0, 1], {...clamp, easing: Easing.out(Easing.back(1.8))}) : 1;
  return <group position={[0, OBJ_Y + bob, 0]} scale={sc * scale * Math.max(0.05, swap)} rotation={[0, si === 5 ? 0 : spin, 0]} key={key}>{obj}</group>;
};

/* ---------- text layer ---------- */
const In: React.FC<{f: number; at: number; children: React.ReactNode; style?: React.CSSProperties}> = ({f, at, children, style}) =>
  <div style={{opacity: fade(f, at), transform: `translateY(${(1 - fade(f, at)) * 28}px)`, ...style}}>{children}</div>;
const Rule: React.FC<{f: number; at: number; color?: string}> = ({f, at, color = LINE}) => <div style={{height: 2, width: 920 * fade(f, at, 24), background: color}} />;
const Label: React.FC<{children: React.ReactNode; color?: string}> = ({children, color = AC}) => <div style={{fontSize: 30, fontWeight: 600, letterSpacing: 8, color}}>{children}</div>;
const EVS = ['Casamientos', 'Cumpleaños de 15', 'Cumples infantiles', 'Egresados', 'Eventos de empresa'];
const ST = [['ANTES', 'Coordinamos los detalles y los momentos clave.'], ['DURANTE', 'Fotos espontáneas, retratos y video del evento.'], ['DESPUÉS', 'Edición y entrega online.']];
const RC = ['Fotos editadas', 'Video resumen del evento', 'Galería online para compartir'];

const Copy: React.FC = () => {
  const F = useCurrentFrame(); const si = sceneOf(F); if (si < 0) return null; const [s, d] = SC[si]; const f = F - s;
  const out = interpolate(f, [d - 8, d], [1, 0], clamp);
  const dark = SC[si][2];
  let c: React.ReactNode = null;
  if (si === 0) c = <><div style={{fontSize: 112, fontWeight: 300, lineHeight: 1.04, letterSpacing: -3.5}}><In f={f} at={8}>Tu fiesta pasa</In><In f={f} at={16}>una sola vez.</In></div>
    <In f={f} at={46} style={{marginTop: 44, fontSize: 52, color: AC}}>Nosotros la guardamos.</In></>;
  if (si === 1) { const k = Math.min(4, Math.max(0, Math.floor((f - 14) / 36)));
    c = <><In f={f} at={2}><Label>EVENTOS QUE CUBRIMOS</Label></In><div style={{marginTop: 26}}>{EVS.map((t, i) => <div key={t}><Rule f={f} at={4 + i * 4} />
      <In f={f} at={6 + i * 4} style={{display: 'flex', gap: 36, alignItems: 'baseline', padding: '24px 0'}}><span style={{fontSize: 30, color: AC, fontWeight: 600, width: 54}}>0{i + 1}</span>
        <span style={{fontSize: 62, fontWeight: i === k ? 500 : 300, letterSpacing: -1.5, color: i === k ? INK : '#b3aea3'}}>{t}</span></In></div>)}<Rule f={f} at={26} /></div></>; }
  if (si === 2) c = <><In f={f} at={2}><Label>PROCESO</Label></In><In f={f} at={4} style={{fontSize: 88, fontWeight: 300, letterSpacing: -2.5, marginTop: 14}}>Así trabajamos.</In>
    <div style={{marginTop: 34}}>{ST.map(([a, b], i) => <div key={a}><Rule f={f} at={14 + i * 20} /><In f={f} at={18 + i * 20} style={{padding: '26px 0'}}><div style={{fontSize: 30, fontWeight: 600, letterSpacing: 8, color: AC}}>{a}</div>
      <div style={{fontSize: 46, fontWeight: 300, lineHeight: 1.2, marginTop: 10}}>{b}</div></In></div>)}</div></>;
  if (si === 3) c = <><In f={f} at={2}><Label>ENTREGA</Label></In><In f={f} at={4} style={{fontSize: 110, fontWeight: 300, letterSpacing: -3, marginTop: 14}}>Vos recibís.</In>
    <div style={{marginTop: 56}}>{RC.map((t, i) => <In key={t} f={f} at={16 + i * 16} style={{display: 'flex', alignItems: 'center', gap: 32, marginBottom: 44}}>
      <svg width="56" height="56" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="none" stroke={AC} strokeWidth="2" /><path d="M18 33l10 10 18-22" fill="none" stroke={AC} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span style={{fontSize: 54, fontWeight: 300, letterSpacing: -1}}>{t}</span></In>)}</div></>;
  if (si === 4) c = <><In f={f} at={2}><Label>PARA QUIÉN</Label></In><div style={{marginTop: 20, fontSize: 130, fontWeight: 300, letterSpacing: -4, lineHeight: 1.08}}>
    <In f={f} at={6}>Familias.</In><In f={f} at={16}>Parejas.</In><In f={f} at={26} style={{color: AC}}>Empresas.</In></div>
    <In f={f} at={44} style={{marginTop: 44, fontSize: 42, color: MUT, lineHeight: 1.3}}>Para quienes quieren recordar el día sin perderse nada.</In></>;
  if (si === 5) c = <><In f={f} at={2}><Label>CONTACTO</Label></In><div style={{marginTop: 24, fontSize: 118, fontWeight: 300, letterSpacing: -3.5, lineHeight: 1.05}}><In f={f} at={6}>Pedí tu</In><In f={f} at={12}>presupuesto.</In></div>
    <In f={f} at={26} style={{marginTop: 34, fontSize: 52, color: AC}}>Sin compromiso.</In>
    <div style={{marginTop: 60}}><Rule f={f} at={36} color="#3a3a3a" /><In f={f} at={40} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '36px 0', fontSize: 46}}>
      <span>Escribinos por mensaje directo</span><span style={{color: AC, fontSize: 60}}>→</span></In><Rule f={f} at={46} color="#3a3a3a" /></div></>;
  return <AbsoluteFill style={{padding: '1010px 80px 0', fontFamily: FONT, color: dark ? BG : INK, opacity: out}}>{c}</AbsoluteFill>;
};

export const Fm4: React.FC = () => {
  const F = useCurrentFrame(); const si = Math.max(0, sceneOf(F));
  return <AbsoluteFill style={{background: SC[si][2] ? INK : BG, fontFamily: FONT}}>
    <ThreeCanvas width={1080} height={1920} camera={{fov: 35, position: [0, 0, 10]}}>
      <ambientLight intensity={1.3} /><directionalLight position={[-4, 3, 6]} intensity={1.2} /><directionalLight position={[3, 5, 6]} intensity={2.2} /><pointLight position={[-5, -2, 5]} intensity={40} color="#ffd9a8" />
      <Stage />
    </ThreeCanvas>
    <div style={{position: 'absolute', top: 90, left: 80, fontSize: 26, fontWeight: 600, letterSpacing: 6, color: SC[si][2] ? '#7d786e' : MUT}}>FM FOTOGRAFÍA Y VIDEO</div>
    <Copy />
  </AbsoluteFill>;
};
