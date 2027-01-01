/** The icons of the touch screens, drawn here so that nothing is fetched. */
const stroke = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
/** A figure: a head and thick, round-ended limbs. */
const person = (x: number, y: number, limbs: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="${x}" cy="${y}" r="2.3" fill="currentColor" stroke="none"/><path d="${limbs}"/></svg>`;
const solid = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${body}</svg>`;
const slots = (xs: number[], ys: number[], w: number, h: number) => xs.flatMap((x) => ys.map((y) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/>`)).join('');

export const ICONS = {
  menu: stroke('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  sprint: person(15.6, 4, 'M13 8.3L10.4 13.8M13 8.3L16.3 11L19.4 10M12.6 8.3L8.3 8.3L6.2 11.3M10.4 13.8L14.2 16.3L13.5 21M10.4 13.8L8.6 17.8L4.2 18.3'),
  jump: person(16, 3.8, 'M13.4 7.9L10.5 12.7M13.6 7.9L17.6 9.2L20.4 6.8M12.8 7.9L8.3 7.2L5.6 9.6M10.6 12.7L15.4 13.6L17.3 17.8M10.5 12.7L8 16.7L3.7 19.8'),
  crouch: person(13.8, 4.8, 'M11.8 9L9 14.2M11.8 9L14.6 12.6L18.2 12M9.2 14.3L15.2 14.9L14.7 20.7L17.6 20.7M9 14.3L6.3 20.7L10.2 20.7'),
  hand: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path fill="none" d="M8.3 12V5.4M11.3 11V3.3M14.3 11V3.9M17.3 12V6.3M7.4 16.6L4.2 12.6"/><path stroke-width="1.4" d="M7.8 11.2H18.1V15.6C18.1 19.2 16 21.4 12.8 21.4C10.2 21.4 8.5 20 7.2 17.4Z"/></svg>`,
  eye: stroke('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  bag: stroke('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18M12 11v3"/>'),
  map: stroke('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>'),
  camera: stroke('<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>'),
  gear: stroke('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="7"/>'),
  target: stroke('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>'),
  chevron: stroke('<path d="M9 5l7 7-7 7"/>'),
  left: stroke('<path d="M15 4l-8 8 8 8" stroke-width="3"/>'),
  right: stroke('<path d="M9 4l8 8-8 8" stroke-width="3"/>'),
  up: stroke('<path d="M6 12l6-6 6 6M6 18l6-6 6 6"/>'),
  down: stroke('<path d="M6 6l6 6 6-6M6 12l6 6 6-6"/>'),
  horn: solid('<path d="M2.5 9.5h4L17 4.5v15L6.5 14.5h-4z"/><path d="M7 15.5l1.2 4.2h2.6L9.6 16.6z"/><rect x="18.3" y="4" width="2.2" height="16" rx="1.1"/>'),
  brakePedal: solid(slots([2.6, 7.7, 12.8, 17.9], [4.5], 3.3, 15)),
  gasPedal: solid(slots([4.5, 13.5], [0.6, 8.7, 16.8], 6, 6.6)),
  handbrake: stroke('<circle cx="12" cy="12" r="6"/><path d="M12 9v4M12 15v.5M4 6a10 10 0 000 12M20 6a10 10 0 010 12"/>'),
  bolt: stroke('<path d="M13 2L4 14h6l-1 8 9-12h-6z" fill="currentColor"/>'),
  pin: stroke('<path d="M12 22s7-7 7-13a7 7 0 10-14 0c0 6 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>'),
  brake: stroke('<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="9"/>'),
  doors: stroke('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M9 12h.5M15 12h-.5"/>'),
  signal: stroke('<rect x="8" y="2" width="8" height="17" rx="4"/><path d="M12 19v3"/><circle cx="12" cy="7" r="1.5" fill="currentColor"/><circle cx="12" cy="13" r="1.5"/>'),
  pantograph: stroke('<path d="M4 3h16M7 3l5 7 5-7M12 10l-6 6h12l-6-6M5 20h14"/>'),
  view: stroke('<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3"/><path d="M8 6l1-2h6l1 2"/>'),
  stop: stroke('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
  exit: stroke('<path d="M14 4h5v16h-5M3 12h11M10 8l4 4-4 4"/>'),
  power: stroke('<path d="M12 3v9M7 6a8 8 0 1010 0"/>'),
  headlight: stroke('<path d="M10 5C4 5 4 19 10 19zM14 8h7M14 12h7M14 16h7"/>'),
  video: stroke('<rect x="3" y="7" width="12" height="10" rx="2" fill="currentColor"/><path d="M15 11l6-3v8l-6-3z" fill="currentColor"/>'),
  radio: stroke('<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M6 8l11-5"/><circle cx="8.500" cy="14" r="2.500"/><path d="M14 12h4M14 16h4"/>'),
  train: stroke('<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14M8 21l2-4M16 21l-2-4"/>'),
};

export const LOGO = '<svg viewBox="0 0 130 46" role="img" aria-label="KAIRO"><path d="M62 9c20-10 45-9 62 3-18-5-38-6-62-3z" fill="#f7941d"/><text x="4" y="37" font-family="system-ui,sans-serif" font-size="32" font-weight="900" font-style="italic" fill="#fff" textLength="118" lengthAdjust="spacingAndGlyphs">KAIRO</text></svg>';
