/**
 * A real-looking string of Christmas lights for the top of the festive panel:
 * a dark green cable that sags in scallops between hooks, with small glass
 * bulbs (warm white, amber, red, green, blue) hanging from sockets on the
 * cable, each tilted with the wire. Each bulb breathes a little on its own
 * rhythm, like incandescent lights, instead of blinking in step.
 * Deterministic (no Math.random), so server and browser render the same.
 */

/** Small repeatable "random" numbers in [0, 1) */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const SWAGS = 4; // scallops across the panel
const PER_SWAG = 6; // bulbs per scallop
const TOP = 6; // where the cable hangs from (% of the strip height)
const SAG = 46; // how far it sags in the middle of a scallop (%)

/** Height of the cable (% of the strip) at x (0–1 across the panel) */
const cableY = (x: number) => TOP + SAG * Math.sin(Math.PI * ((x * SWAGS) % 1));
/** Slope of the cable at x, in degrees, so bulbs hang at the wire's angle */
const cableAngle = (x: number) => {
  const dx = 0.002;
  return (Math.atan2((cableY(x + dx) - cableY(x - dx)) * 0.12, dx * 2 * 100) * 180) / Math.PI;
};

// Glass colours of classic incandescent sets: [glass, glow]
const COLOURS: [string, string][] = [
  ["#FFE9B8", "rgba(255,214,140,0.75)"], // warm white
  ["#FF5A4E", "rgba(255,80,60,0.7)"], // red
  ["#FFB13B", "rgba(255,170,50,0.7)"], // amber
  ["#47C77A", "rgba(70,210,120,0.6)"], // green
  ["#5AA2FF", "rgba(80,150,255,0.65)"], // blue
];

const BULBS = Array.from({ length: SWAGS * PER_SWAG }, (_, i) => {
  const swag = Math.floor(i / PER_SWAG);
  const k = i % PER_SWAG;
  // Bulbs spread along each scallop, never right at the hooks
  const x = (swag + (k + 0.5) / PER_SWAG) / SWAGS;
  const [glass, glow] = COLOURS[(i * 3 + Math.floor(rand(i, 2) * 2)) % COLOURS.length];
  return {
    left: x * 100,
    top: cableY(x),
    tilt: cableAngle(x) + (rand(i, 3) - 0.5) * 14,
    glass,
    glow,
    size: 0.92 + rand(i, 4) * 0.16,
    duration: 2.6 + rand(i, 5) * 3.4,
    delay: -rand(i, 6) * 6,
  };
});

/** The cable as one smooth path (SVG, stretched to the strip's width) */
const CABLE = Array.from({ length: 241 }, (_, j) => {
  const x = j / 240;
  return `${j ? "L" : "M"}${(x * 1000).toFixed(1)} ${cableY(x).toFixed(2)}`;
}).join("");
const HOOKS = Array.from({ length: SWAGS + 1 }, (_, s) => (s / SWAGS) * 100);

export function FairyLights() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-4 top-0 h-14 sm:inset-x-8">
      {/* Warm light spilling onto the panel below the string */}
      <div className="absolute inset-x-0 -bottom-6 top-1 bg-[radial-gradient(ellipse_60%_80%_at_50%_0%,rgba(255,200,120,0.12),transparent_70%)]" />
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        {/* Twisted green cable: dark core plus a faint highlight */}
        <path d={CABLE} fill="none" stroke="#132117" strokeWidth={2.4} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
        <path d={CABLE} fill="none" stroke="rgba(160,200,160,0.25)" strokeWidth={0.8} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Hooks the cable hangs from */}
      {HOOKS.map((left) => (
        <span key={left} className="absolute size-1.5 -translate-x-1/2 rounded-full bg-[#2a352c] ring-1 ring-black/30" style={{ left: `${left}%`, top: `${TOP - 2}%` }} />
      ))}
      {BULBS.map((b, i) => (
        <span
          key={i}
          className="absolute"
          style={{ left: `${b.left}%`, top: `${b.top}%`, transform: `translateX(-50%) rotate(${b.tilt.toFixed(1)}deg) scale(${b.size.toFixed(2)})`, transformOrigin: "50% 0" }}
        >
          {/* Socket */}
          <span className="mx-auto block h-[5px] w-[6px] rounded-t-[2px] bg-[linear-gradient(90deg,#1b281e,#33452f,#1b281e)]" />
          {/* Glass bulb: a slightly pointed teardrop with a specular highlight, glowing in its own colour */}
          <span
            className="relative -mt-px block h-[13px] w-[9px] motion-safe:animate-shimmer"
            style={{
              borderRadius: "50% 50% 50% 50% / 38% 38% 62% 62%",
              background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.95) 0 12%, ${b.glass} 38%, ${b.glass} 70%, rgba(0,0,0,0.25) 100%)`,
              boxShadow: `0 0 6px 2px ${b.glow}, 0 3px 14px 3px ${b.glow.replace(/[\d.]+\)$/, "0.28)")}`,
              animationDuration: `${b.duration.toFixed(2)}s`,
              animationDelay: `${b.delay.toFixed(2)}s`,
            }}
          />
        </span>
      ))}
    </div>
  );
}
