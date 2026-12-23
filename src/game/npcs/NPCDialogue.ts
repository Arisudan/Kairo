export type DialogueEntry = {
  greeting: string;
  body: string;
  hint?: string;
  pinId?: string;
};

export const NPC_DIALOGUES: Record<string, DialogueEntry> = {
  eng_lead: {
    greeting: 'Welcome to the Engineering Campus!',
    body: 'Up on the terraced HQ roof is the Survey Planning Deck, where we plan search patterns over the coast.',
    hint: 'Inspect the Survey Planning Deck',
    pinId: 'sweepsar',
  },
  uav_tech: {
    greeting: 'Watch the rotor wash near the helipad!',
    body: 'That’s the town quadrotor on the pad. It tests its wings inside the netted cage.',
    hint: 'Inspect the Quadrotor Pad',
    pinId: 'drone15',
  },
  resident_park: {
    greeting: 'Lovely afternoon by the park hill, isn’t it?',
    body: 'If you climb the stepping stones toward the telemetry spire, you get a great view of the whole Engineering District.',
  },
  gardener: {
    greeting: 'Keeping the pocket park green and tidy!',
    body: 'The corner studio across the plaza is Ground Control. They watch every flight from there.',
    hint: 'Inspect the Ground Control Studio',
    pinId: 'walle',
  },
  harbour_worker: {
    greeting: 'Dock checks are looking clear today.',
    body: 'Soon, inter-island passenger ships will connect this waterfront to the Research, Open Source, Aviation, and Innovation islands.',
  },
  student: {
    greeting: 'Hey! Heading over to the Robotics & UAV yard?',
    body: 'Check out the electronics workstation by the hangar—that’s the Flight Log Bench, where flights get picked apart.',
    hint: 'Inspect the Flight Log Bench',
    pinId: 'toolkit',
  },
  commuter: {
    greeting: 'Waiting at the Robotics District transit stop.',
    body: 'You can switch between Town View and Adventure Mode anytime from the top bar without losing your spot.',
  },
  maintenance: {
    greeting: 'All streetlights and safety cages are calibrated.',
    body: 'Notice the netted UAV test cage? That’s where indoor-style flight tests run safely.',
  },
};
