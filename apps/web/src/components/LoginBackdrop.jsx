// Decorative background for the sign-in page: a faint dot grid, two slowly drifting glows, and a wireframe
// building that draws itself floor by floor while a camera scan line sweeps over it. Hidden from assistive
// technology; static when the user asks for reduced motion.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { gsap, reducedMotion } from '../motion.js';

const W = 5; const D = 4; const FLOORS = 7; const S = 34; // footprint (bays), storeys, scale
const C30 = Math.cos(Math.PI / 6); const S30 = 0.5;
const iso = (x, y, z) => [300 + (x - y) * C30 * S, 250 + (x + y) * S30 * S - z * S * 1.05];
const pt = (p) => p.map((n) => n.toFixed(1)).join(' ');

function buildGeometry() {
  const columns = []; const slabs = []; const braces = [];
  // columns on the two visible faces and the near corner
  const posts = [];
  for (let x = 0; x <= W; x += 1) posts.push([x, D]);
  for (let y = 0; y < D; y += 1) posts.push([W, y]);
  posts.push([0, 0]);
  for (const [x, y] of posts) columns.push(`M${pt(iso(x, y, 0))} L${pt(iso(x, y, FLOORS))}`);
  for (let z = 0; z <= FLOORS; z += 1) {
    const a = iso(0, 0, z); const b = iso(W, 0, z); const c = iso(W, D, z); const d = iso(0, D, z);
    slabs.push({ z, d: `M${pt(a)} L${pt(b)} L${pt(c)} L${pt(d)} Z` });
  }
  for (let z = 0; z < FLOORS; z += 2) braces.push(`M${pt(iso(W, 0, z))} L${pt(iso(W, D, z + 1))}`, `M${pt(iso(0, D, z + 1))} L${pt(iso(W, D, z))}`);
  const top = iso(W / 2, D / 2, FLOORS);
  const cams = [iso(0, D, FLOORS), iso(W, 0, FLOORS), iso(W, D, 0)];
  return { columns, slabs, braces, top, cams };
}

export default function LoginBackdrop() {
  const root = useRef(null);
  const g = useMemo(buildGeometry, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const lines = [...el.querySelectorAll('.lb-draw')];
    if (reducedMotion()) return undefined;
    const ctx = gsap.context(() => {
      for (const l of lines) { const n = l.getTotalLength(); gsap.set(l, { strokeDasharray: n, strokeDashoffset: n }); }
      const tl = gsap.timeline({ delay: 0.3 });
      tl.to('.lb-col', { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', stagger: 0.04 })
        .to('.lb-slab', { strokeDashoffset: 0, duration: 0.9, ease: 'power1.out', stagger: 0.18 }, 0.35)
        .to('.lb-brace', { strokeDashoffset: 0, duration: 0.8, ease: 'power1.out', stagger: 0.1 }, 1.2)
        .fromTo('.lb-cam', { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.5, ease: 'back.out(3)', stagger: 0.15 }, 2.1);
      gsap.fromTo('.lb-scan', { attr: { y: 470 } }, { attr: { y: -10 }, duration: 5.5, ease: 'sine.inOut', repeat: -1, yoyo: true, delay: 2.4 });
      gsap.to('.lb-cam', { opacity: 0.35, duration: 1.1, ease: 'sine.inOut', repeat: -1, yoyo: true, stagger: 0.4, delay: 3 });
      gsap.to('.lb-orb-a', { x: 60, y: -40, duration: 14, ease: 'sine.inOut', repeat: -1, yoyo: true });
      gsap.to('.lb-orb-b', { x: -50, y: 50, duration: 17, ease: 'sine.inOut', repeat: -1, yoyo: true });
      gsap.to('.lb-building', { y: -8, duration: 6, ease: 'sine.inOut', repeat: -1, yoyo: true });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <div className="login-backdrop" ref={root} aria-hidden="true">
      <div className="lb-orb lb-orb-a" />
      <div className="lb-orb lb-orb-b" />
      <div className="lb-dots" />
      <svg className="lb-svg" viewBox="0 0 600 480" preserveAspectRatio="xMidYMid meet" focusable="false">
        <defs>
          <linearGradient id="lb-scan-grad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--lb-accent)" stopOpacity="0" />
            <stop offset="0.5" stopColor="var(--lb-accent)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--lb-accent)" stopOpacity="0" />
          </linearGradient>
          <clipPath id="lb-clip"><rect x="0" y="0" width="600" height="480" /></clipPath>
        </defs>
        <g className="lb-building" clipPath="url(#lb-clip)">
          {g.slabs.map((s) => <path key={`s${s.z}`} className="lb-draw lb-slab" d={s.d} />)}
          {g.columns.map((d, i) => <path key={`c${i}`} className="lb-draw lb-col" d={d} />)}
          {g.braces.map((d, i) => <path key={`b${i}`} className="lb-draw lb-brace" d={d} />)}
          {g.cams.map(([x, y], i) => <circle key={`k${i}`} className="lb-cam" cx={x} cy={y} r="4" />)}
          <rect className="lb-scan" x="110" y="470" width="380" height="22" fill="url(#lb-scan-grad)" />
        </g>
      </svg>
    </div>
  );
}
