/** The line icons of the touch screens, drawn here so that nothing is fetched. */
const stroke = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const person = (body: string) => stroke(`<circle cx="14" cy="4" r="2" fill="currentColor" stroke="none"/>${body}`);

export const ICONS = {
  menu: stroke('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  sprint: person('<path d="M5 9l4-2 4 1 2 4 4 1M12 9l-2 6 4 3-1 4M10 15l-3 3H3"/>'),
  jump: stroke('<circle cx="12" cy="7" r="2" fill="currentColor" stroke="none"/><path d="M5 8l5 3h4l5-3M12 11v4l-4 2v3M12 15l4 2v3M8 4l4-3 4 3"/>'),
  crouch: person('<path d="M13 8l-4 3 1 5h5l1 5M10 10l4 4h4M10 16l-3 5"/>'),
  hand: stroke('<path d="M7 12V6a1.5 1.5 0 013 0v5V4a1.5 1.5 0 013 0v7V5a1.500 1.500 0 013 0v7V8a1.5 1.5 0 013 0v7c0 4-2.5 6-6 6-3 0-4.500-1-6-4l-2.500-4a1.600 1.600 0 012.600-1.800z" fill="currentColor"/>'),
  eye: stroke('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  bag: stroke('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18M12 11v3"/>'),
  map: stroke('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>'),
  camera: stroke('<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.500"/>'),
  gear: stroke('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="7"/>'),
  target: stroke('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>'),
  chevron: stroke('<path d="M9 5l7 7-7 7"/>'),
  left: stroke('<path d="M15 4l-8 8 8 8" stroke-width="3"/>'),
  right: stroke('<path d="M9 4l8 8-8 8" stroke-width="3"/>'),
  up: stroke('<path d="M6 12l6-6 6 6M6 18l6-6 6 6"/>'),
  down: stroke('<path d="M6 6l6 6 6-6M6 12l6 6 6-6"/>'),
  horn: stroke('<path d="M3 10v4h4l9 5V5l-9 5zM19 9v6"/>'),
  pedal: stroke('<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 7v10M12 7v10M15 7v10"/>'),
  handbrake: stroke('<circle cx="12" cy="12" r="6"/><path d="M12 9v4M12 15v.500M4 6a10 10 0 000 12M20 6a10 10 0 010 12"/>'),
  bolt: stroke('<path d="M13 2L4 14h6l-1 8 9-12h-6z" fill="currentColor"/>'),
  pin: stroke('<path d="M12 22s7-7 7-13a7 7 0 10-14 0c0 6 7 13 7 13z"/><circle cx="12" cy="9" r="2.500"/>'),
  power: stroke('<path d="M12 3v9M7 6a8 8 0 1010 0"/>'),
  brake: stroke('<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="9"/>'),
  doors: stroke('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M9 12h.500M15 12h-.500"/>'),
  signal: stroke('<rect x="8" y="2" width="8" height="17" rx="4"/><path d="M12 19v3"/><circle cx="12" cy="7" r="1.500" fill="currentColor"/><circle cx="12" cy="13" r="1.500"/>'),
  pantograph: stroke('<path d="M5 4h14M7 4l10 8-10 8M17 4L7 12l10 8M5 20h14"/>'),
  view: stroke('<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.500" r="3"/><path d="M8 6l1-2h6l1 2"/>'),
  stop: stroke('<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>'),
  video: stroke('<rect x="3" y="7" width="12" height="10" rx="2" fill="currentColor"/><path d="M15 11l6-3v8l-6-3z" fill="currentColor"/>'),
  radio: stroke('<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M6 8l11-5"/><circle cx="8.500" cy="14" r="2.500"/><path d="M14 12h4M14 16h4"/>'),
  exit: stroke('<path d="M14 4h5v16h-5M3 12h11M10 8l4 4-4 4"/>'),
  train: stroke('<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14M8 21l2-4M16 21l-2-4"/>'),
  headlight: stroke('<path d="M10 5C4 5 4 19 10 19zM14 8h7M14 12h7M14 16h7"/>'),
};

export const LOGO = '<svg viewBox="0 0 130 46" role="img" aria-label="KAIRO"><path d="M62 9c20-10 45-9 62 3-18-5-38-6-62-3z" fill="#f7941d"/><text x="4" y="37" font-family="system-ui,sans-serif" font-size="32" font-weight="900" font-style="italic" fill="#fff" textLength="118" lengthAdjust="spacingAndGlyphs">KAIRO</text></svg>';
