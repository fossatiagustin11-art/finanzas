import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame, Easing} from 'remotion';

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const BG = '#f4f1ea', INK = '#141414', MUT = '#8a857b', AC = '#b8895a', LINE = '#d8d3c8';
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const e = Easing.out(Easing.cubic);
const fade = (f: number, at: number, d = 14) => interpolate(f, [at, at + d], [0, 1], {...clamp, easing: e});

const In: React.FC<{f: number; at: number; children: React.ReactNode; style?: React.CSSProperties}> = ({f, at, children, style}) =>
  <div style={{opacity: fade(f, at), transform: `translateY(${(1 - fade(f, at)) * 28}px)`, ...style}}>{children}</div>;
const Rule: React.FC<{f: number; at: number; w?: number; color?: string}> = ({f, at, w = 920, color = LINE}) =>
  <div style={{height: 2, width: w * fade(f, at, 24), background: color}} />;
const Label: React.FC<{children: React.ReactNode; color?: string}> = ({children, color = MUT}) =>
  <div style={{fontSize: 30, fontWeight: 600, letterSpacing: 8, color}}>{children}</div>;

const Page: React.FC<{dark?: boolean; children: React.ReactNode}> = ({dark, children}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{background: dark ? INK : BG, fontFamily: FONT, color: dark ? BG : INK, padding: '170px 80px 260px', display: 'flex', flexDirection: 'column', justifyContent: 'center', opacity: fade(f, 0, 8)}}>
    <div style={{position: 'absolute', top: 90, left: 80, fontSize: 26, fontWeight: 600, letterSpacing: 6, color: dark ? '#7d786e' : MUT}}>FM FOTOGRAFÍA Y VIDEO</div>
    {children}</AbsoluteFill>;
};

const Aperture: React.FC<{f: number}> = ({f}) => {
  const p = fade(f, 30, 40);
  return <svg width="300" height="300" viewBox="0 0 100 100" style={{opacity: p}}>
    <circle cx="50" cy="50" r="44" fill="none" stroke={INK} strokeWidth="1.2" strokeDasharray={`${276 * p} 300`} transform="rotate(-90 50 50)" />
    <circle cx="50" cy="50" r="17" fill="none" stroke={AC} strokeWidth="1.2" />
    {[0, 60, 120, 180, 240, 300].map(a => <line key={a} x1="50" y1="33" x2="50" y2="6" stroke={INK} strokeWidth="1" transform={`rotate(${a + f * 0.3} 50 50)`} opacity={0.5} />)}
  </svg>;
};

const S0: React.FC = () => { const f = useCurrentFrame(); return <Page>
  <div style={{marginTop: 150}}><Aperture f={f} /></div>
  <div style={{marginTop: 120, fontSize: 138, fontWeight: 300, lineHeight: 1.04, letterSpacing: -4}}>
    <In f={f} at={6}>Tu fiesta</In><In f={f} at={14}>pasa una</In><In f={f} at={22}>sola vez.</In></div>
  <In f={f} at={52} style={{marginTop: 60, fontSize: 48, fontWeight: 400, color: AC}}>Nosotros la guardamos.</In>
</Page>; };

const EVS = ['Casamientos', 'Cumpleaños de 15', 'Cumples infantiles', 'Egresados', 'Eventos de empresa'];
const S1: React.FC = () => { const f = useCurrentFrame(); return <Page>
  <In f={f} at={2} style={{marginTop: 100}}><Label color={AC}>EVENTOS</Label></In>
  <In f={f} at={6} style={{fontSize: 104, fontWeight: 300, letterSpacing: -3, marginTop: 24, lineHeight: 1.05}}>Cubrimos<br />tu celebración.</In>
  <div style={{marginTop: 110}}>{EVS.map((t, i) => <div key={t}>
    <Rule f={f} at={18 + i * 12} />
    <In f={f} at={20 + i * 12} style={{display: 'flex', alignItems: 'baseline', gap: 40, padding: '34px 0'}}>
      <span style={{fontSize: 34, color: AC, fontWeight: 600, width: 60}}>0{i + 1}</span><span style={{fontSize: 68, fontWeight: 400, letterSpacing: -1.5}}>{t}</span></In></div>)}
    <Rule f={f} at={78} /></div>
</Page>; };

const ST = [['ANTES', 'Coordinamos los detalles y los momentos clave.'], ['DURANTE', 'Fotos espontáneas, retratos y video del evento.'], ['DESPUÉS', 'Edición y entrega online.']];
const S2: React.FC = () => { const f = useCurrentFrame(); return <Page>
  <In f={f} at={2} style={{marginTop: 100}}><Label color={AC}>PROCESO</Label></In>
  <In f={f} at={6} style={{fontSize: 104, fontWeight: 300, letterSpacing: -3, marginTop: 24, lineHeight: 1.05}}>Así<br />trabajamos.</In>
  <div style={{marginTop: 130}}>{ST.map(([a, b], i) => <div key={a}>
    <Rule f={f} at={20 + i * 26} />
    <In f={f} at={24 + i * 26} style={{padding: '48px 0'}}>
      <div style={{fontSize: 34, fontWeight: 600, letterSpacing: 8, color: AC}}>{a}</div>
      <div style={{fontSize: 58, fontWeight: 300, lineHeight: 1.2, marginTop: 18, letterSpacing: -1}}>{b}</div></In></div>)}
    <Rule f={f} at={100} /></div>
</Page>; };

const RC = ['Fotos editadas', 'Video resumen del evento', 'Galería online para compartir'];
const S3: React.FC = () => { const f = useCurrentFrame(); return <Page>
  <In f={f} at={2} style={{marginTop: 100}}><Label color={AC}>ENTREGA</Label></In>
  <In f={f} at={6} style={{fontSize: 104, fontWeight: 300, letterSpacing: -3, marginTop: 24, lineHeight: 1.05}}>Vos<br />recibís.</In>
  <div style={{marginTop: 150}}>{RC.map((t, i) => <In key={t} f={f} at={22 + i * 20} style={{display: 'flex', alignItems: 'center', gap: 40, marginBottom: 70}}>
    <svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="none" stroke={AC} strokeWidth="2" /><path d="M18 33l10 10 18-22" fill="none" stroke={AC} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
    <span style={{fontSize: 62, fontWeight: 300, letterSpacing: -1.5, lineHeight: 1.15}}>{t}</span></In>)}</div>
</Page>; };

const S4: React.FC = () => { const f = useCurrentFrame(); return <Page>
  <In f={f} at={2} style={{marginTop: 100}}><Label color={AC}>PARA QUIÉN</Label></In>
  <div style={{marginTop: 130, fontSize: 168, fontWeight: 300, letterSpacing: -5, lineHeight: 1.08}}>
    <In f={f} at={8}>Familias.</In><In f={f} at={20}>Parejas.</In><In f={f} at={32} style={{color: AC}}>Empresas.</In></div>
  <In f={f} at={50} style={{marginTop: 90, fontSize: 48, fontWeight: 400, color: MUT, lineHeight: 1.3}}>Para quienes quieren recordar el día sin perderse nada.</In>
</Page>; };

const S5: React.FC = () => { const f = useCurrentFrame(); return <Page dark>
  <In f={f} at={2} style={{marginTop: 100}}><Label color={AC}>CONTACTO</Label></In>
  <div style={{marginTop: 80, fontSize: 142, fontWeight: 300, letterSpacing: -4, lineHeight: 1.05}}>
    <In f={f} at={6}>Pedí tu</In><In f={f} at={14}>presupuesto.</In></div>
  <In f={f} at={30} style={{marginTop: 50, fontSize: 56, fontWeight: 400, color: AC}}>Sin compromiso.</In>
  <div style={{marginTop: 140}}><Rule f={f} at={44} color="#3a3a3a" />
    <In f={f} at={50} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '50px 0', fontSize: 54, fontWeight: 400}}>
      <span>Escribinos por mensaje directo</span><span style={{color: AC, fontSize: 70}}>→</span></In>
    <Rule f={f} at={56} color="#3a3a3a" /></div>
</Page>; };

const SC = [[S0, 100], [S1, 125], [S2, 140], [S3, 120], [S4, 100], [S5, 120]] as const;
export const FM3_TOTAL = SC.reduce((a, [, d]) => a + d, 0);
export const Fm3: React.FC = () => { let t = 0; return <AbsoluteFill style={{background: BG}}>
  {SC.map(([C, d], i) => { const a = t; t += d; return <Sequence key={i} from={a} durationInFrames={d}><C /></Sequence>; })}</AbsoluteFill>; };
