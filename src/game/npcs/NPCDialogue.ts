export type DialogueEntry = {
  greeting: string;
  body: string;
  hint?: string;
  pinId?: string;
};

export const NPC_DIALOGUES: Record<string, DialogueEntry> = {
  eng_lead: {
    greeting: 'Welcome to the Engineering Campus!',
    body: 'Up on the terraced HQ roof is SweepSAR—Arisudan’s zero-dependency Python planner for offline search-and-rescue drone surveys.',
    hint: 'Inspect SweepSAR on the Engineering HQ',
    pinId: 'sweepsar',
  },
  uav_tech: {
    greeting: 'Watch the rotor wash near the helipad!',
    body: 'That’s Drone 1.5 on the pad—a GPS-denied indoor quadrotor with Jetson Orin NX, RealSense D435i, and LiDAR.',
    hint: 'Inspect Drone 1.5',
    pinId: 'drone15',
  },
  resident_park: {
    greeting: 'Lovely afternoon by the park hill, isn’t it?',
    body: 'If you climb the stepping stones toward the telemetry spire, you get a great view of the whole Engineering District.',
  },
  gardener: {
    greeting: 'Keeping the pocket park green and tidy!',
    body: 'The corner studio across the plaza houses Walle GCS—the ground control station for Betaflight & ELRS FPV drones.',
    hint: 'Inspect Walle GCS',
    pinId: 'walle',
  },
  harbour_worker: {
    greeting: 'Dock checks are looking clear today.',
    body: 'Soon, inter-island passenger ships will connect this waterfront to the Research, Open Source, Aviation, and Personal islands.',
  },
  student: {
    greeting: 'Hey! Heading over to the Robotics & UAV yard?',
    body: 'Check out the electronics workstation by the hangar—that’s where droneforge-toolkit analyses Betaflight blackbox CSV logs.',
    hint: 'Inspect droneforge-toolkit',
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
