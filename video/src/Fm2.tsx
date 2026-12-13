import React from 'react';
import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, Easing} from 'remotion';

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';
const Y = '#ffd23f', PK = '#ff2e88', DK = '#14001f';
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const rnd = (i: number) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
const COLORS = [Y, PK, '#ffffff', '#00e5ff', '#7cff6b'];

const Confetti: React.FC<{n?: number}> = ({n = 46}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{pointerEvents: 'none'}}>{Array.from({length: n}).map((_, i) => {
    const sp = 3 + rnd(i + 100) * 5, sz = 14 + rnd(i + 200) * 22;
    const y = (rnd(i + 50) * 2100 + f * sp) % 2200 - 150;
    return <div key={i} style={{position: 'absolute', left: rnd(i) * 1080, top: y, width: sz, height: sz * (i % 3 === 0 ? 1 : 0.45),
      background: COLORS[i % COLORS.length], borderRadius: i % 4 === 0 ? '50%' : 4, opacity: 0.85,
      transform: `rotate(${f * (2 + rnd(i + 300) * 6) * (i % 2 ? 1 : -1)}deg)`}} />;
  })}</AbsoluteFill>;
};

const pop = (f: number, at: number) => spring({frame: f - at, fps: 30, config: {damping: 9, stiffness: 140}, durationInFrames: 22});
const T: React.FC<{f: number; at: number; size: number; color?: string; rot?: number; children: React.ReactNode; style?: React.CSSProperties}> = ({f, at, size, color = '#fff', rot = 0, children, style}) => {
  const p = pop(f, at); const o = interpolate(f, [at, at + 3], [0, 1], clamp);
  return <div style={{fontSize: size, fontWeight: 900, lineHeight: 0.98, color, letterSpacing: -size * 0.03, textAlign: 'center',
    textShadow: '0 8px 0 rgba(0,0,0,.28)', opacity: o, transform: `scale(${0.3 + 0.7 * p}) rotate(${rot * p}deg)`, ...style}}>{children}</div>;
};

const Ico = {
  camera: <g fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round"><rect x="8" y="30" width="84" height="56" rx="12" /><path d="M32 30l7-12h22l7 12" /><circle cx="50" cy="58" r="18" /><circle cx="50" cy="58" r="7" fill="currentColor" /></g>,
  rings: <g fill="none" stroke="currentColor" strokeWidth="7"><circle cx="38" cy="62" r="25" /><circle cx="62" cy="62" r="25" /><path d="M50 28l-8-12h16z" fill="currentColor" /></g>,
  crown: <g fill="none" stroke="currentColor" strokeWidth="7" strokeLinejoin="round"><path d="M12 76L8 28l28 22 14-28 14 28 28-22-4 48z" /><path d="M12 88h76" /></g>,
  balloons: <g fill="none" stroke="currentColor" strokeWidth="6"><ellipse cx="30" cy="34" rx="18" ry="22" /><ellipse cx="68" cy="30" rx="18" ry="22" /><ellipse cx="50" cy="52" rx="16" ry="20" /><path d="M30 56q10 20 20 36M68 52q-8 20-18 40M50 72v22" /></g>,
  cap: <g fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round"><path d="M50 18L6 40l44 22 44-22z" /><path d="M24 52v18q26 16 52 0V52" /><path d="M94 40v28" /></g>,
  building: <g fill="none" stroke="currentColor" strokeWidth="6"><rect x="20" y="10" width="60" height="82" rx="4" /><path d="M34 28h8M58 28h8M34 46h8M58 46h8M34 64h8M58 64h8" strokeWidth="8" /><path d="M42 92V78h16v14" /></g>,
  check: <path d="M16 54l24 24 44-52" fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />,
};
const Icon: React.FC<{k: keyof typeof Ico; size: number; color?: string}> = ({k, size, color = '#fff'}) => <svg width={size} height={size} viewBox="0 0 100 100" style={{color}}>{Ico[k]}</svg>;

const Wrap: React.FC<{bg: string; children: React.ReactNode}> = ({bg, children}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{background: bg, fontFamily: FONT, overflow: 'hidden'}}>
    <Confetti />{children}
    <AbsoluteFill style={{background: '#fff', opacity: interpolate(f, [0, 6], [0.7, 0], clamp)}} />
  </AbsoluteFill>;
};
const Badge: React.FC<{style?: React.CSSProperties}> = ({style}) => <div style={{background: DK, color: '#fff', padding: '18px 38px', borderRadius: 60, fontSize: 40, fontWeight: 800, letterSpacing: 3, ...style}}>FM FOTOGRAFÍA Y VIDEO</div>;

const S0: React.FC = () => { const f = useCurrentFrame(); const sh = interpolate(f, [60, 62, 70], [0, 1, 0], clamp);
  return <Wrap bg="linear-gradient(160deg,#1b0033,#6a0a7a)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 230}}>
    <T f={f} at={4} size={200}>TU FIESTA</T><T f={f} at={16} size={200}>PASA UNA</T>
    <T f={f} at={28} size={185} color={Y} rot={-3}>SOLA VEZ</T>
    <div style={{marginTop: 70, opacity: interpolate(f, [48, 56], [0, 1], clamp), transform: `scale(${0.6 + 0.4 * pop(f, 48)})`}}><Icon k="camera" size={260} color={PK} /></div>
    <div style={{marginTop: 40, fontSize: 60, fontWeight: 700, color: '#fff', textAlign: 'center', padding: '0 80px', opacity: interpolate(f, [62, 72], [0, 1], clamp)}}>Que no se pierda ni un momento</div>
  </AbsoluteFill><AbsoluteFill style={{background: '#fff', opacity: sh}} /></Wrap>; };

const S1: React.FC = () => { const f = useCurrentFrame(); const icons: (keyof typeof Ico)[] = ['rings', 'crown', 'balloons', 'cap', 'building'];
  return <Wrap bg="linear-gradient(160deg,#ff2e88,#ff8a1a)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 200}}>
    <div style={{transform: `scale(${pop(f, 2)})`}}><Badge /></div>
    <T f={f} at={10} size={150} style={{marginTop: 80}}>NOSOTROS</T><T f={f} at={20} size={150}>LO</T>
    <T f={f} at={28} size={140} color={DK} style={{textShadow: 'none'}}>GUARDAMOS</T>
    <div style={{marginTop: 70, fontSize: 56, fontWeight: 700, color: '#fff', opacity: interpolate(f, [44, 54], [0, 1], clamp)}}>Fotografía y video de tu evento</div>
    <div style={{position: 'absolute', bottom: 130, left: 0, width: 4000, display: 'flex', gap: 24, background: DK, padding: '28px 0 28px 0', transform: `translateX(${-f * 8}px) rotate(-3deg)`}}>
      {Array.from({length: 14}).map((_, i) => <div key={i} style={{width: 260, height: 300, borderRadius: 14, background: [PK, Y, '#00e5ff', '#7cff6b', '#fff'][i % 5], display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'}}>
        <Icon k={icons[i % 5]} size={170} color={DK} /></div>)}
    </div></AbsoluteFill></Wrap>; };

const EV: {n: string[]; i: keyof typeof Ico; c: string}[] = [
  {n: ['CASAMIENTOS'], i: 'rings', c: PK}, {n: ['CUMPLEAÑOS', 'DE 15'], i: 'crown', c: Y}, {n: ['CUMPLES', 'INFANTILES'], i: 'balloons', c: '#00e5ff'},
  {n: ['EGRESADOS'], i: 'cap', c: '#7cff6b'}, {n: ['EVENTOS', 'DE EMPRESA'], i: 'building', c: '#fff'}];
const S2: React.FC = () => { const f = useCurrentFrame(); const k = Math.min(4, Math.floor(f / 40)); const lf = f - k * 40; const e = EV[k];
  return <Wrap bg="linear-gradient(170deg,#0b1d51,#1b6ef3)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 170}}>
    <div style={{fontSize: 62, fontWeight: 900, color: Y, letterSpacing: 2, textAlign: 'center'}}>CUBRIMOS TODO TIPO<br />DE EVENTO</div>
    <div key={k} style={{marginTop: 70, width: 520, height: 520, borderRadius: '50%', background: e.c, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${0.3 + 0.7 * pop(lf, 0)}) rotate(${(1 - pop(lf, 0)) * -20}deg)`, boxShadow: '0 20px 0 rgba(0,0,0,.25)'}}>
      <Icon k={e.i} size={330} color={DK} /></div>
    <div key={'t' + k} style={{marginTop: 50}}>{e.n.map((l, i) => <T key={i} f={lf} at={4 + i * 4} size={e.n.length > 1 || l.length > 10 ? 125 : 140}>{l}</T>)}</div>
    <div style={{position: 'absolute', bottom: 110, display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center', padding: '0 40px'}}>
      {EV.map((x, i) => <div key={i} style={{padding: '12px 26px', borderRadius: 40, fontSize: 32, fontWeight: 800, background: i === k ? Y : 'rgba(255,255,255,.15)', color: i === k ? DK : '#fff'}}>{x.n.join(' ')}</div>)}
    </div></AbsoluteFill></Wrap>; };

const Sticker: React.FC<{f: number; at: number; rot: number; bg: string; color?: string; children: React.ReactNode; from?: number}> = ({f, at, rot, bg, color = DK, children, from = 1}) => {
  const p = pop(f, at); return <div style={{width: 900, borderRadius: 40, background: bg, color, padding: '34px 48px', boxShadow: '0 14px 0 rgba(0,0,0,.28)', opacity: interpolate(f, [at, at + 3], [0, 1], clamp),
    transform: `translateX(${(1 - p) * 700 * from}px) rotate(${rot}deg)`}}>{children}</div>; };

const S3: React.FC = () => { const f = useCurrentFrame();
  const st = [['1', 'ANTES', 'Coordinamos los detalles y los momentos clave', PK], ['2', 'DURANTE', 'Fotos espontáneas, retratos y video del evento', '#fff'], ['3', 'DESPUÉS', 'Edición y entrega online', '#00e5ff']] as const;
  return <Wrap bg="linear-gradient(160deg,#ffd23f,#ff9f1c)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 180}}>
    <T f={f} at={2} size={140} color={DK} style={{textShadow: 'none'}}>ASÍ TRABAJAMOS</T>
    <div style={{marginTop: 70, display: 'flex', flexDirection: 'column', gap: 50}}>
      {st.map(([n, a, b, c], i) => <Sticker key={n} f={f} at={14 + i * 22} rot={[-3, 2, -2][i]} bg={c} from={i % 2 ? -1 : 1} color={c === PK ? '#fff' : DK}>
        <div style={{display: 'flex', alignItems: 'center', gap: 36}}><div style={{fontSize: 130, fontWeight: 900, lineHeight: 1}}>{n}</div>
          <div><div style={{fontSize: 70, fontWeight: 900, letterSpacing: 2}}>{a}</div><div style={{fontSize: 44, fontWeight: 600, lineHeight: 1.2, marginTop: 6}}>{b}</div></div></div></Sticker>)}
    </div></AbsoluteFill></Wrap>; };

const S4: React.FC = () => { const f = useCurrentFrame();
  const it = ['FOTOS EDITADAS', 'VIDEO RESUMEN DEL EVENTO', 'GALERÍA ONLINE PARA COMPARTIR'];
  return <Wrap bg="linear-gradient(160deg,#3a0ca3,#f72585)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 200}}>
    <T f={f} at={2} size={170}>VOS</T><T f={f} at={10} size={170} color={Y}>RECIBÍS</T>
    <div style={{marginTop: 90, display: 'flex', flexDirection: 'column', gap: 46}}>
      {it.map((t, i) => <Sticker key={t} f={f} at={22 + i * 20} rot={[-2, 2, -1.5][i]} bg="#fff" from={i % 2 ? -1 : 1}>
        <div style={{display: 'flex', alignItems: 'center', gap: 34}}><div style={{background: '#00c853', borderRadius: '50%', width: 110, height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none'}}><Icon k="check" size={80} color="#fff" /></div>
          <div style={{fontSize: 62, fontWeight: 900, lineHeight: 1.05}}>{t}</div></div></Sticker>)}
    </div></AbsoluteFill></Wrap>; };

const S5: React.FC = () => { const f = useCurrentFrame();
  return <Wrap bg="linear-gradient(160deg,#00c2a8,#0077b6)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 280}}>
    <T f={f} at={2} size={90} color={DK} style={{textShadow: 'none'}}>PENSADO PARA</T>
    <T f={f} at={12} size={190} style={{marginTop: 50}}>FAMILIAS</T><T f={f} at={24} size={190} color={Y}>PAREJAS</T><T f={f} at={36} size={190}>EMPRESAS</T>
    <div style={{marginTop: 80, fontSize: 58, fontWeight: 700, color: '#fff', textAlign: 'center', padding: '0 90px', opacity: interpolate(f, [52, 62], [0, 1], clamp)}}>que quieren recordar el día sin perderse nada</div>
  </AbsoluteFill></Wrap>; };

const S6: React.FC = () => { const f = useCurrentFrame(); const pulse = 1 + Math.sin(f / 4) * 0.04;
  return <Wrap bg="radial-gradient(circle at 50% 40%,#ff2e88,#14001f 75%)"><AbsoluteFill style={{alignItems: 'center', paddingTop: 220}}>
    <T f={f} at={2} size={190}>PEDÍ TU</T><T f={f} at={12} size={122} color={Y}>PRESUPUESTO</T>
    <div style={{marginTop: 50, transform: `scale(${pop(f, 26)}) rotate(-3deg)`}}><div style={{background: Y, color: DK, padding: '22px 60px', borderRadius: 60, fontSize: 70, fontWeight: 900}}>SIN COMPROMISO</div></div>
    <div style={{marginTop: 120, transform: `scale(${pop(f, 40) * pulse})`}}><div style={{background: '#fff', color: DK, padding: '40px 56px', borderRadius: 40, fontSize: 56, fontWeight: 900, textAlign: 'center', lineHeight: 1.15, boxShadow: '0 14px 0 rgba(0,0,0,.35)'}}>ESCRIBINOS POR<br />MENSAJE DIRECTO</div></div>
    <div style={{marginTop: 110, transform: `scale(${pop(f, 56)})`}}><Badge style={{background: '#fff', color: DK}} /></div>
  </AbsoluteFill></Wrap>; };

const SC = [[S0, 100], [S1, 130], [S2, 205], [S3, 150], [S4, 140], [S5, 100], [S6, 120]] as const;
export const FM2_TOTAL = SC.reduce((a, [, d]) => a + d, 0);
export const Fm2: React.FC = () => { let t = 0;
  return <AbsoluteFill style={{background: DK}}>{SC.map(([C, d], i) => { const a = t; t += d; return <Sequence key={i} from={a} durationInFrames={d}><C /></Sequence>; })}
    <div style={{position: 'absolute', bottom: 0, left: 0, height: 10, width: '100%', background: 'rgba(255,255,255,.2)'}} /></AbsoluteFill>; };
