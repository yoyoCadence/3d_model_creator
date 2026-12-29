// P&ID symbols (after ISA-5.1) for the engineering assets, as inline SVG in the current text colour.
const LINE = '<path d="M8 96H232" stroke-width="3"/>';                                                    // the process pipe
const bubble = (x, y, a, b, r = 25) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--bg,#fff)"/><text x="${x}" y="${y - 2}">${a}</text><text x="${x}" y="${y + 15}" class="n">${b}</text>`;
const bow = (x, y, w = 20, h = 13) => `<path d="M${x - w} ${y - h}V${y + h}L${x + w} ${y - h}V${y + h}Z" fill="var(--bg,#fff)"/>`;
const SYMBOLS = {
  PT: (a, n) => `${LINE}<path d="M120 96V63"/><path d="M114 82h12"/>${bubble(120, 38, a, n)}`,
  TT: (a, n) => `${LINE}<path d="M120 112V63"/><path d="M113 96V112H127V96"/>${bubble(120, 38, a, n)}`,
  TW: (a, n) => `${LINE}<path d="M120 84V63"/><path d="M112 84h16M114 84V116H126V84"/>${bubble(120, 38, a, n)}`,
  FE: (a, n) => `${LINE}<path d="M116 80V112M124 80V112" stroke-width="2.4"/><path d="M120 80V63"/>${bubble(120, 38, a, n)}`,
  FT: (a, n) => `${LINE}<rect x="88" y="84" width="64" height="24" fill="var(--bg,#fff)"/><path d="M98 104L142 88M136 87.500L142 88L139 93M104 104.500L98 104L101 99" stroke-width="1.6"/><path d="M120 84V63" />${bubble(120, 38, a, n)}`,
  // diaphragm actuator on a globe body, arrow = way it moves on air failure
  CV: (a, n) => `${LINE}${bow(120, 96)}<path d="M120 96V62M98 62A22 18 0 0 1 142 62Z"/><path d="M120 76l-5-7h10z" fill="currentColor"/><path d="M142 54H166" stroke-dasharray="5 4"/>${bubble(192, 54, a, n)}<text x="120" y="126" class="n">FC</text>`,
  // piston actuator with spring on a ball valve, solenoid on top
  XV: (a, n) => `${LINE}${bow(120, 96)}<circle cx="120" cy="96" r="7" fill="var(--bg,#fff)"/><path d="M120 89V66"/><rect x="100" y="42" width="40" height="24" fill="var(--bg,#fff)"/><path d="M112 42V66M112 54H100M118 48l5 12 5-12 5 12"/><rect x="112" y="22" width="16" height="16" fill="var(--bg,#fff)"/><path d="M120 38V42"/><text x="120" y="35" class="n">S</text><path d="M140 54H166" stroke-dasharray="5 4"/>${bubble(192, 54, a, n)}<text x="120" y="126" class="n">FC</text>`,
  // external cage on the side of a vessel, two block valves, transmitter on top
  LT: (a, n) => `<path d="M58 12V118" stroke-width="3"/><path d="M58 36H104M58 100H104"/>${bow(80, 36, 10, 7)}${bow(80, 100, 10, 7)}<rect x="104" y="24" width="18" height="88" rx="8" fill="var(--bg,#fff)"/><path d="M104 74H122" stroke-dasharray="4 3"/><path d="M122 68H164"/>${bubble(190, 68, a, n)}`,
  // in-line meter with the pair of bent tubes
  CMF: (a, n) => `${LINE}<rect x="86" y="82" width="68" height="28" fill="var(--bg,#fff)"/><path d="M96 88V94A8 8 0 0 0 112 94V88M128 88V94A8 8 0 0 0 144 94V88" transform="translate(0 2)"/><path d="M120 82V63"/>${bubble(120, 38, a, n)}`,
  // angle body, spring loaded: inlet from below, outlet to the right
  PSV: (a, n) => `<path d="M96 128V104M118 84H232" stroke-width="3"/><path d="M84 106H108L96 84ZM118 72V96L96 84Z" fill="var(--bg,#fff)"/><path d="M96 84V34"/><path d="M86 70L106 62M86 60L106 52M86 50L106 42"/><path d="M160 84l-9-5v10z" fill="currentColor"/>${bubble(190, 38, a, n)}<path d="M106 56L166 44" stroke-width="1.4"/>`,
  // centrifugal pump: suction in the centre, discharge at the tangent, motor beside it
  P: (a, n) => `<path d="M8 84H96" stroke-width="3"/><path d="M96 58H232" stroke-width="3"/><path d="M82 104L72 118H120L110 104" fill="var(--bg,#fff)"/><circle cx="96" cy="84" r="26" fill="var(--bg,#fff)"/><path d="M78 84H96" /><path d="M96 84l-9-5v10z" fill="currentColor"/><path d="M168 58l-9-5v10z" fill="currentColor"/><path d="M122 84H140"/><circle cx="153" cy="84" r="13" fill="var(--bg,#fff)"/><text x="153" y="89">M</text><text x="96" y="132" class="n">${a}-${n}</text>`,
};
/** code: PT TT TW CV XV FE FT LT CMF (Coriolis) PSV P (pump); tag: 'FCV-101' */
export function pidSymbol(code, tag = '') { const [a, ...n] = String(tag || code).split('-'); return SYMBOLS[code] ? `<svg class="pid" viewBox="0 0 240 134" role="img" aria-label="P&amp;ID 符號 ${code}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${SYMBOLS[code](a.replace(/[^\w]/g, ''), n.join('-').replace(/[^\w-]/g, '')).replace(/<text /g, '<text stroke="none" fill="currentColor" text-anchor="middle" ')}</svg>` : ''; }
