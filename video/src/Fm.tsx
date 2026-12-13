import React from 'react';
import timings from './fm-timings.json';
import durs from './fm-durs.json';
import {AbsoluteFill, Audio, staticFile, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig, Easing} from 'remotion';

const G = '#d4a24c', BG = '#0f1115', CARD = '#1a1d24', TXT = '#eef0f3', MUTED = '#8b93a1', RED = '#e5484d', AMB = '#f59e0b';
const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';

type S = {dur: number; caption: string; hi: number[]; tag: string; body: React.FC<{p: number}>};

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ease = Easing.out(Easing.cubic);

type W = {w: string; s: number; e: number; scene: number};
const words = timings as W[];
const chunks: W[][] = [];
{ let cur: W[] = [];
  words.forEach((w, i) => { cur.push(w);
    const end = /[.:,]$/.test(w.w) || cur.length >= 3 || (words[i + 1] && words[i + 1].scene !== w.scene);
    if (end) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur); }

const Caption: React.FC = () => {
  const t = useCurrentFrame() / 30;
  let ci = -1;
  chunks.forEach((c, i) => { if (t >= c[0].s - 0.05) ci = i; });
  const c = chunks[ci];
  if (!c) return null;
  const last = c[c.length - 1];
  const next = chunks[ci + 1];
  if (t > last.e + 0.5 && (!next || next.scene !== last.scene || t > last.e + 0.5)) return null;
  const pop = interpolate(t - c[0].s, [0, 0.12], [0.9, 1], clamp);
  return (
    <div style={{position: 'absolute', top: 230, left: 0, right: 0, height: 420, display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexWrap: 'nowrap', gap: '0 12px', padding: '0 50px', textAlign: 'center', transform: `scale(${pop})`}}>
      {c.map((w, i) => { const on = t >= w.s && t < w.e + 0.08; const done = t >= w.e;
        return <span key={i} style={{fontSize: Math.min(120, Math.floor((960 - 48 * c.length) / (c.reduce((a, x) => a + x.w.length, 0) * 0.56))), whiteSpace: 'nowrap', fontWeight: 800, letterSpacing: -3, padding: '0 16px', borderRadius: 14,
          color: on ? '#fff' : done ? '#cfd4dc' : '#6b7280', border: `4px solid ${on ? G : 'transparent'}`,
          background: on ? 'rgba(212,162,76,.22)' : 'none'}}>{w.w.replace(/[.:,]$/, '')}</span>; })}
    </div>
  );
};

const Card: React.FC<{tag: string; p: number; children: React.ReactNode}> = ({tag, p, children}) => (
  <div style={{margin: '0 50px', background: CARD, border: '2px solid #2a2f3a', borderRadius: 40, padding: 56, flex: 1, marginBottom: 150,
    transform: `translateY(${(1 - p) * 120}px)`, opacity: p}}>
    <div style={{fontSize: 34, letterSpacing: 6, color: G, fontWeight: 700, marginBottom: 36}}>{tag}</div>
    {children}
  </div>
);

const Title: React.FC<{t: string; s?: string}> = ({t, s}) => (
  <>
    <div style={{fontSize: 80, fontWeight: 800, color: TXT, lineHeight: 1.05, letterSpacing: -2}}>{t}</div>
    {s && <div style={{fontSize: 42, color: MUTED, marginTop: 20, lineHeight: 1.3}}>{s}</div>}
  </>
);

const Bar: React.FC<{label: string; pct: number; color: string; v: number; right?: string}> = ({label, pct, color, v, right}) => (
  <div style={{marginTop: 34}}>
    <div style={{display: 'flex', justifyContent: 'space-between', fontSize: 44, fontWeight: 700, color: TXT, marginBottom: 12}}>
      <span>{label}</span><span style={{color}}>{right ?? `${Math.round(pct * v)}%`}</span>
    </div>
    <div style={{height: 46, background: '#262b35', borderRadius: 23, overflow: 'hidden'}}>
      <div style={{width: `${pct * v}%`, height: '100%', background: color, borderRadius: 23}} />
    </div>
  </div>
);

const fv = (r: number, from: number, to: number) => interpolate(r, [from, to], [0, 1], {...clamp, easing: ease});

const fut = (m: number, years: number) => { let t = 0; const r = 0.07 / 12; for (let i = 0; i < years * 12; i++) t = (t + m) * (1 + r); return t; };
const money = (n: number) => '$' + Math.round(n).toLocaleString('es-AR');

const Chip: React.FC<{t: string; p: number; big?: boolean}> = ({t, p, big}) => (
  <div style={{display: 'inline-block', margin: '0 18px 18px 0', padding: big ? '26px 44px' : '18px 34px', borderRadius: 60, border: `3px solid ${G}`,
    background: 'rgba(212,162,76,.12)', color: TXT, fontSize: big ? 56 : 46, fontWeight: 700, opacity: p, transform: `translateY(${(1 - p) * 40}px)`}}>{t}</div>
);
const Row: React.FC<{k: string; t: string; p: number}> = ({k, t, p}) => (
  <div style={{marginTop: 34, opacity: p, transform: `translateX(${(1 - p) * 60}px)`}}>
    <div style={{fontSize: 44, fontWeight: 800, color: G, letterSpacing: 4}}>{k}</div>
    <div style={{fontSize: 46, color: TXT, marginTop: 8, lineHeight: 1.25}}>{t}</div>
  </div>
);
const TAG = 'FM FOTOGRAFÍA Y VIDEO';
const scenes: S[] = [
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag={TAG} p={p}><Title t="Tu fiesta pasa una sola vez" s="Que no se pierda ni un momento." />
      <svg width="100%" height="420" viewBox="0 0 200 120" style={{marginTop: 30}}>{[50, 36, 22, 9].map((r, i) => <circle key={i} cx="100" cy="60" r={r * fv(p, 0.1 + i * 0.1, 0.5 + i * 0.1)} fill="none" stroke={G} strokeWidth={i === 3 ? 6 : 2.5} opacity={0.4 + i * 0.2} />)}</svg></Card>},
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag={TAG} p={p}><Title t="Cobertura de principio a fin" s="Foto y video de tu evento, con un solo equipo." />
      <div style={{marginTop: 70}}><Chip big t="Fotografía" p={fv(p, 0.2, 0.5)} /><Chip big t="Video" p={fv(p, 0.4, 0.7)} /></div></Card>},
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag="EVENTOS QUE CUBRIMOS" p={p}><Title t="Tu celebración, la que sea" />
      <div style={{marginTop: 50}}>{['Casamientos', 'Cumpleaños de 15', 'Cumples infantiles', 'Egresados', 'Eventos de empresa'].map((t, i) => <Chip key={t} t={t} p={fv(p, 0.15 + i * 0.12, 0.4 + i * 0.12)} />)}</div></Card>},
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag="CÓMO TRABAJAMOS" p={p}>
      <Row k="ANTES" t="Coordinamos los detalles y los momentos clave." p={fv(p, 0.15, 0.4)} />
      <Row k="DURANTE" t="Fotos espontáneas, retratos y video de lo importante." p={fv(p, 0.4, 0.65)} />
      <Row k="DESPUÉS" t="Edición y entrega online." p={fv(p, 0.65, 0.9)} /></Card>},
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag="LO QUE RECIBÍS" p={p}><Title t="Todo listo para revivirlo" />
      {['Fotos editadas', 'Video resumen del evento', 'Galería online para compartir'].map((t, i) =>
        <div key={t} style={{fontSize: 56, fontWeight: 700, color: TXT, marginTop: 44, opacity: fv(p, 0.2 + i * 0.2, 0.4 + i * 0.2), transform: `translateX(${(1 - fv(p, 0.2 + i * 0.2, 0.4 + i * 0.2)) * 60}px)`}}><span style={{color: G}}>✓</span> {t}</div>)}</Card>},
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag="PARA QUIÉN" p={p}><Title t="Para quienes quieren recordar el día" s="Sin perderse nada por estar atentos a la cámara." />
      <div style={{marginTop: 60}}>{['Familias', 'Parejas', 'Empresas'].map((t, i) => <Chip key={t} big t={t} p={fv(p, 0.25 + i * 0.15, 0.5 + i * 0.15)} />)}</div></Card>},
  {dur: 120, caption: '', hi: [], tag: TAG,
    body: ({p}) => <Card tag="CONTACTO" p={p}><Title t="Pedí tu presupuesto" s="Sin compromiso." />
      <div style={{marginTop: 70}}><Chip big t="Escribinos por mensaje directo" p={fv(p, 0.3, 0.6)} /></div></Card>},
];

scenes.forEach((s, i) => { s.dur = durs[i]; });

export const FM_TOTAL = scenes.reduce((a, s) => a + s.dur, 0);

const SceneView: React.FC<{s: S}> = ({s}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 18}, durationInFrames: 24});
  const out = interpolate(f, [s.dur - 8, s.dur], [1, 0], clamp);
  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{height: 230}} />
      <div style={{height: 420}} />
      <div style={{height: 70}} />
      <s.body p={p} />
    </AbsoluteFill>
  );
};

export const FmMain: React.FC = () => {
  const f = useCurrentFrame();
  let from = 0;
  return (
    <AbsoluteFill style={{background: BG, fontFamily: FONT}}>
      <AbsoluteFill style={{background: `radial-gradient(circle at 50% ${30 + Math.sin(f / 60) * 5}%, rgba(212,162,76,.16), transparent 55%)`}} />
      <Audio src={staticFile('vozfm.wav')} />
      {scenes.map((s, i) => { const a = from; from += s.dur; return <Sequence key={i} from={a} durationInFrames={s.dur}><SceneView s={s} /></Sequence>; })}
      <Caption />
      <div style={{position: 'absolute', top: 90, width: '100%', textAlign: 'center', fontSize: 34, letterSpacing: 8, color: '#4b5361', fontWeight: 700}}>FM FOTOGRAFÍA Y VIDEO</div>
      <div style={{position: 'absolute', bottom: 0, left: 0, height: 10, width: `${f / FM_TOTAL * 100}%`, background: G}} />
    </AbsoluteFill>
  );
};
