import React from 'react';
import timings from './timings.json';
import durs from './durs.json';
import {AbsoluteFill, Audio, staticFile, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig, Easing} from 'remotion';

const G = '#2ea36b', BG = '#0f1115', CARD = '#1a1d24', TXT = '#eef0f3', MUTED = '#8b93a1', RED = '#e5484d', AMB = '#f59e0b';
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
        return <span key={i} style={{fontSize: c.length > 2 ? 86 : 120, whiteSpace: 'nowrap', fontWeight: 800, letterSpacing: -3, padding: '0 16px', borderRadius: 14,
          color: on ? '#fff' : done ? '#cfd4dc' : '#6b7280', border: `4px solid ${on ? G : 'transparent'}`,
          background: on ? 'rgba(46,163,107,.22)' : 'none'}}>{w.w.replace(/[.:,]$/, '')}</span>; })}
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

const scenes: S[] = [
  {dur: 120, caption: 'Lo único que necesitás saber de finanzas', hi: [2, 3, 4], tag: 'FINANZAS · LO ESENCIAL',
    body: ({p}) => <Card tag="FINANZAS · LO ESENCIAL" p={p}><Title t="5 reglas que cambian tu plata" s="Si solo recordás esto, ya vas por delante de la mayoría." />
      <div style={{marginTop: 60, display: 'flex', gap: 20}}>{[1, 2, 3, 4, 5].map(i => <div key={i} style={{flex: 1, height: 18, borderRadius: 9, background: G, opacity: fv(p, i * 0.12, i * 0.12 + 0.3)}} />)}</div></Card>},
  {dur: 270, caption: '1. Pagate primero a vos', hi: [2, 3, 4], tag: 'REGLA 1 · AHORRO',
    body: ({p}) => <Card tag="REGLA 1 · AHORRO" p={p}><Title t="Ahorrá apenas cobrás" s="No lo que sobra: lo primero. Una guía simple: 50 / 30 / 20." />
      <Bar label="Necesidades" pct={50} color="#4c8dff" v={fv(p, 0.2, 0.55)} />
      <Bar label="Gustos" pct={30} color={AMB} v={fv(p, 0.35, 0.7)} />
      <Bar label="Ahorro e inversión" pct={20} color={G} v={fv(p, 0.5, 0.85)} /></Card>},
  {dur: 210, caption: '2. Armá un fondo de emergencia', hi: [3, 4], tag: 'REGLA 2 · COLCHÓN',
    body: ({p}) => <Card tag="REGLA 2 · COLCHÓN" p={p}><Title t="3 a 6 meses de gastos" s="Guardados y disponibles. Evitan que una urgencia te endeude." />
      <div style={{display: 'flex', gap: 16, marginTop: 70}}>{[1, 2, 3, 4, 5, 6].map(i => {
        const a = fv(p, 0.15 + i * 0.1, 0.3 + i * 0.1);
        return <div key={i} style={{flex: 1, textAlign: 'center'}}>
          <div style={{height: 260, background: '#262b35', borderRadius: 18, display: 'flex', alignItems: 'flex-end', overflow: 'hidden'}}>
            <div style={{width: '100%', height: `${a * 100}%`, background: i <= 3 ? G : '#1d6e49'}} /></div>
          <div style={{fontSize: 34, color: MUTED, marginTop: 14, fontWeight: 700}}>Mes {i}</div></div>;})}</div></Card>},
  {dur: 210, caption: '3. Primero las deudas caras', hi: [2, 3, 4], tag: 'REGLA 3 · DEUDAS',
    body: ({p}) => <Card tag="REGLA 3 · DEUDAS" p={p}><Title t="Matá la más cara" s="Pagá primero la deuda con mayor interés. Es la inversión más segura." />
      <Bar label="Tarjeta (financiación)" pct={90} color={RED} v={fv(p, 0.2, 0.6)} right="la más cara" />
      <Bar label="Préstamo personal" pct={55} color={AMB} v={fv(p, 0.3, 0.7)} right="media" />
      <Bar label="Crédito hipotecario" pct={25} color={G} v={fv(p, 0.4, 0.8)} right="baja" />
      <div style={{fontSize: 34, color: MUTED, marginTop: 30}}>Barras ilustrativas de costo relativo.</div></Card>},
  {dur: 240, caption: '4. El tiempo es tu mejor aliado', hi: [2, 3, 4], tag: 'REGLA 4 · INTERÉS COMPUESTO',
    body: ({p}) => {
      const rows = [10, 20, 30];
      const max = fut(100, 30);
      return <Card tag="REGLA 4 · INTERÉS COMPUESTO" p={p}><Title t="$100 por mes al 7% anual" s="Los intereses generan más intereses. Empezar temprano pesa más que ahorrar más." />
        {rows.map((y, i) => <Bar key={y} label={`${y} años`} pct={fut(100, y) / max * 100} color={G} v={fv(p, 0.25 + i * 0.15, 0.6 + i * 0.15)} right={money(fut(100, y) * fv(p, 0.25 + i * 0.15, 0.6 + i * 0.15))} />)}
        <div style={{fontSize: 34, color: MUTED, marginTop: 30}}>Ejemplo teórico con rendimiento constante, no garantizado.</div></Card>; }},
  {dur: 210, caption: '5. Invertí diversificado a largo plazo', hi: [1, 2, 3, 4], tag: 'REGLA 5 · INVERSIÓN',
    body: ({p}) => <Card tag="REGLA 5 · INVERSIÓN" p={p}><Title t="No pongas todo en un solo lugar" s="Repartí entre activos, mantené constante el aporte y no vendas por pánico." />
      <div style={{display: 'flex', alignItems: 'center', gap: 50, marginTop: 50}}>
        <svg width="360" height="360" viewBox="0 0 120 120"><g transform="rotate(-90 60 60)">
          {[[45, '#4c8dff'], [30, G], [15, AMB], [10, '#a06bff']].reduce<{els: React.ReactNode[]; off: number}>((a, [s, c], i) => {
            const len = (s as number) * 3.1416 * 0.9 * fv(p, 0.15 + i * 0.12, 0.5 + i * 0.12);
            a.els.push(<circle key={i} cx="60" cy="60" r="45" fill="none" stroke={c as string} strokeWidth="22" strokeDasharray={`${len} 400`} strokeDashoffset={-a.off} />);
            a.off += (s as number) * 3.1416 * 0.9; return a; }, {els: [], off: 0}).els}</g></svg>
        <div style={{fontSize: 40, color: TXT, fontWeight: 700, lineHeight: 1.9}}>
          <div><span style={{color: '#4c8dff'}}>●</span> Renta variable</div><div><span style={{color: G}}>●</span> Renta fija</div>
          <div><span style={{color: AMB}}>●</span> Liquidez</div><div><span style={{color: '#a06bff'}}>●</span> Otros</div></div></div></Card>},
  {dur: 210, caption: 'Gastá menos de lo que ganás', hi: [0, 1, 2, 3, 4, 5], tag: 'EN RESUMEN',
    body: ({p}) => <Card tag="EN RESUMEN" p={p}><Title t="Gastá menos de lo que ganás." />
      {['Invertí la diferencia.', 'Evitá deudas caras.', 'Dejá que el tiempo trabaje.'].map((t, i) =>
        <div key={t} style={{fontSize: 56, fontWeight: 700, color: i === 2 ? G : TXT, marginTop: 40, opacity: fv(p, 0.2 + i * 0.2, 0.4 + i * 0.2), transform: `translateX(${(1 - fv(p, 0.2 + i * 0.2, 0.4 + i * 0.2)) * 60}px)`}}>✓ {t}</div>)}
      <div style={{fontSize: 30, color: MUTED, marginTop: 60}}>Contenido educativo, no es asesoramiento financiero.</div></Card>},
];

scenes.forEach((s, i) => { s.dur = durs[i]; });

export const TOTAL = scenes.reduce((a, s) => a + s.dur, 0);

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

export const Main: React.FC = () => {
  const f = useCurrentFrame();
  let from = 0;
  return (
    <AbsoluteFill style={{background: BG, fontFamily: FONT}}>
      <AbsoluteFill style={{background: `radial-gradient(circle at 50% ${30 + Math.sin(f / 60) * 5}%, rgba(46,163,107,.16), transparent 55%)`}} />
      <Audio src={staticFile('voz.wav')} />
      {scenes.map((s, i) => { const a = from; from += s.dur; return <Sequence key={i} from={a} durationInFrames={s.dur}><SceneView s={s} /></Sequence>; })}
      <Caption />
      <div style={{position: 'absolute', top: 90, width: '100%', textAlign: 'center', fontSize: 34, letterSpacing: 8, color: '#4b5361', fontWeight: 700}}>FINANZAS</div>
      <div style={{position: 'absolute', bottom: 0, left: 0, height: 10, width: `${f / TOTAL * 100}%`, background: G}} />
    </AbsoluteFill>
  );
};
