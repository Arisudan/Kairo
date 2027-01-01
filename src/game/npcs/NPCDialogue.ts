export type DialogueEntry = {
  greeting: string;
  body: string;
  hint?: string;
  pinId?: string;
};

export const NPC_DIALOGUES: Record<string, DialogueEntry> = {
  air_agent: { greeting: 'Welcome to KAIRO Airport!', body: 'Press E at the counter to check in for the island flight, then go through security to gate C.' },
  air_guard: { greeting: 'Security this way.', body: 'Walk through the arch. The gates and the departure lounge are on the other side.' },
  air_passenger: { greeting: 'Off somewhere?', body: 'The island flight boards at gate C, at the far end of the lounge.' },
  air_island: { greeting: 'Welcome to the island strip.', body: 'When you want to fly home, board beside the aircraft.' },
  town_walker: { greeting: 'Busy road these days!', body: 'Wait for the white walk lamp before you cross. The drivers stop for the red.' },
  survivor: {
    greeting: 'Good to see another face out here.',
    body: 'Keep to the paths near the campus. The ground past the fences is still being surveyed.',
  },
  eng_lead: {
    greeting: 'Welcome to the Engineering Campus!',
    body: 'Up on the terraced HQ roof is the Survey Planning Deck, where we plan search patterns over the coast.',
    hint: 'Inspect the Survey Planning Deck',
    pinId: 'sweepsar',
  },
  depot_tech: {
    greeting: 'Mind your step around the yard!',
    body: 'The depot keeps the township’s vehicles running. Most repairs start at the field workbench.',
    hint: 'Inspect the Field Workbench',
    pinId: 'toolkit',
  },
  resident_park: {
    greeting: 'Lovely afternoon by the park hill, isn’t it?',
    body: 'If you climb the stepping stones toward the telemetry spire, you get a great view of the whole Engineering District.',
  },
  gardener: {
    greeting: 'Keeping the pocket park green and tidy!',
    body: 'The corner studio across the plaza is Ground Control. They keep an eye on the whole township from there.',
    hint: 'Inspect the Ground Control Studio',
    pinId: 'walle',
  },
  harbour_worker: {
    greeting: 'Dock checks are looking clear today.',
    body: 'Soon, inter-island passenger ships will connect this waterfront to the Research, Open Source, and Innovation islands.',
  },
  student: {
    greeting: 'Hey! Heading over to the Robotics yard?',
    body: 'Check out the electronics workstation by the depot—that’s the Field Workbench, where repairs get sorted.',
    hint: 'Inspect the Field Workbench',
    pinId: 'toolkit',
  },
  commuter: {
    greeting: 'Waiting at the Robotics District transit stop.',
    body: 'You can switch between Town View and Adventure Mode anytime from the top bar without losing your spot.',
  },
  maintenance: {
    greeting: 'All streetlights are calibrated.',
    body: 'If a lamp is out near the depot, that one is on my list.',
  },
};
