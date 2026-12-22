import { memo, useId, type CSSProperties } from 'react';

// Preserve the static horizon as the fallback. Matching Bézier commands let
// the browser interpolate the two crests without a per-frame React render.
function ribbonCurve(i: number, phase: number) {
  return `M200 ${185 + i * 2} C440 ${255 - i * 5} ${535 + phase * 45} ${-10 + i * 3 - phase * 42} ${713 + phase * 35} ${99 + i * 3 + phase * 9} S${945 - phase * 72} ${-130 + i * 10 + phase * 55} 1260 ${62 + i * 6 - phase * 20}`;
}

const backgrounds = {
  panel: 'gs-auth-wave gs-auth-wave-panel',
  mobile: 'gs-auth-wave gs-auth-wave-mobile',
  page: 'gs-auth-wave gs-auth-wave-page',
} as const;

type RibbonPlacement = 'workspace' | keyof typeof backgrounds;

export const HorizonRibbon = memo(function HorizonRibbon({ placement = 'workspace' }: { placement?: RibbonPlacement }) {
  const gradient = useId();
  // Render real paths so SVG <use> shadow trees cannot drop the CSS morph.
  const lines = Array.from({ length: 24 }, (_, i) => (
    <path
      key={i}
      pathLength={1000}
      d={ribbonCurve(i, 0)}
      style={{
        '--crest': `path("${ribbonCurve(i, 1)}")`,
        '--trough': `path("${ribbonCurve(i, -1)}")`,
        animationDelay: `${-2 - i * 0.09}s`,
      } as CSSProperties}
    />
  ));
  const ribbon = (
    <svg data-ribbon="" strokeWidth=".85" aria-hidden="true" viewBox="0 0 1200 204" preserveAspectRatio="none" fill="none">
      <defs>
        <linearGradient id={gradient}>
          <stop offset=".14" stopColor="#9eace8" stopOpacity="0" />
          <stop offset=".53" stopColor="#8a92df" />
          <stop offset="1" stopColor="#4052b3" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${gradient})`} opacity=".7">
        {lines}
        <g className="gs-ribbon-light" stroke="#fff" strokeLinecap="round">
          {[3, 10, 17].map(i => <g key={i}>{lines[i]}</g>)}
        </g>
      </g>
      <g stroke="#fff" opacity=".85">
        <g transform="translate(0 68) scale(1 .81)">{lines}</g>
      </g>
      <g stroke={`url(#${gradient})`} opacity=".55">
        <g transform="translate(0 15) scale(1 1.22)">{lines}</g>
      </g>
    </svg>
  );

  if (placement === 'workspace') return ribbon;
  return (
    <div className={backgrounds[placement]} aria-hidden="true">
      {ribbon}
    </div>
  );
});
