import { person, featured, perception, more, contributions, recognition, journey, stack, focus } from './site';

export type Place = {
  id: string;
  label: string;
  /** Small caps line on the postcard. */
  kicker: string;
  title: string;
  text: string;
  /** Short word printed in the passport stamp. */
  stamp: string;
};

export type Pin = {
  id: string;
  place: number;
  kicker: string;
  title: string;
  text: string;
  tags: string[];
  links: { label: string; href: string }[];
  facts?: [string, string][];
};

const gh = (p: { name: string; href: string }) => ({ label: `${p.name} on GitHub`, href: p.href });
const j = (i: number) => journey[i];

export const places: Place[] = [
  {
    id: 'hangar', label: 'Hangar', kicker: 'Home base', title: 'Where the drones live',
    text: 'Flight firmware, radio links and ground-station tools. The quad on the pad is ready: press E next to it to fly it yourself.',
    stamp: 'HANGAR',
  },
  {
    id: 'workshop', label: 'Workshop', kicker: 'On the bench', title: 'Boards, a Jetson and a LiDAR',
    text: 'Perception that runs on small onboard computers: Visual SLAM, depth cameras and flight-log analysis.',
    stamp: 'BENCH',
  },
  {
    id: 'sjce', label: "St. Joseph's", kicker: `${j(3).when} · Chennai`, title: j(3).what,
    text: `${j(3).where}. ${recognition[0]}. ${recognition[2]}; ${recognition[1].replace('Former ', 'former ')}.`,
    stamp: 'SJCE',
  },
  {
    id: 'jayem', label: 'Jayem', kicker: 'Industry · Coimbatore', title: j(1).what,
    text: `${j(1).where}.`,
    stamp: 'JAYEM',
  },
  {
    id: 'psg', label: 'PSG Tech', kicker: `${j(2).when} · Coimbatore`, title: j(2).what,
    text: `${j(2).where}.`,
    stamp: 'PSG',
  },
  {
    id: 'htic', label: 'HTIC', kicker: 'Now · Chennai', title: j(0).what,
    text: `${j(0).where}. ${person.status}.`,
    stamp: 'HTIC',
  },
];

const group = (name: string) => stack.find((s) => s.group === name)!.items;

export const pins: Pin[] = [
  {
    id: 'sweepsar', place: 0, kicker: featured[0].tag, title: featured[0].name,
    text: featured[0].text, tags: featured[0].stack, links: [gh(featured[0])],
    facts: [['Status', 'Released: v0.4.0 on PyPI, MIT'], ['Why it exists', 'Survey planning for search and rescue that works offline, with no dependencies.'], ['Limits', 'Planning only. It never connects to, arms or controls a vehicle.'], ['My part', 'Author and maintainer'], ['Last update', 'Dec 2026']],
  },
  {
    id: 'walle', place: 0, kicker: featured[2].tag, title: featured[2].name,
    text: featured[2].text, tags: featured[2].stack, links: [gh(featured[2])],
    facts: [['Status', 'Public repository, two editions (base and max)'], ['Why it exists', 'One application for telemetry, live video and AI engines on an FPV drone.'], ['My part', 'Author of the repository'], ['Last update', 'Oct 2026']],
  },
  {
    id: 'drone15', place: 1, kicker: featured[1].tag, title: featured[1].name,
    text: featured[1].text, tags: featured[1].stack, links: [gh(featured[1])],
    facts: [['Status', 'In progress: the repository is a setup and progress log'], ['Last update', 'Oct 2026']],
  },
  {
    id: 'slam', place: 1, kicker: 'Perception', title: perception[0].name,
    text: perception[0].text, tags: perception[0].stack, links: [gh(perception[0])],
    facts: [['Status', 'Published guide'], ['Why it exists', 'Takes a beginner from a fresh Ubuntu 24.04 install to a working ORB-SLAM3 system.'], ['My part', 'Author of the guide'], ['Last update', 'Aug 2026']],
  },
  {
    id: 'toolkit', place: 1, kicker: featured[3].tag, title: featured[3].name,
    text: featured[3].text, tags: featured[3].stack, links: [gh(featured[3])],
    facts: [['Status', 'Released: v0.1.1'], ['Why it exists', 'Analyse Betaflight Blackbox CSV logs with the Python standard library only.'], ['My part', 'Author and maintainer'], ['Last update', 'Dec 2026']],
  },
  {
    id: 'ieee', place: 2, kicker: 'Recognition', title: 'IEEE and leadership',
    text: recognition.join('. ') + '.', tags: ['IEEE EU-REKA 2023', 'IEEE SIGHT', 'IEEE Madras Section'], links: [],
  },
  {
    id: 'embedded', place: 3, kicker: 'Embedded', title: 'Automotive-grade embedded',
    text: 'Three months as an automotive intern. The embedded side of the stack I work with:', tags: group('Embedded'), links: [],
  },
  {
    id: 'stack', place: 4, kicker: 'Stack', title: 'What I build with',
    text: 'Flight, robotics, perception and embedded tooling.',
    tags: [...group('Languages'), ...group('Flight and robotics'), ...group('Perception and AI')], links: [],
  },
  {
    id: 'more', place: 4, kicker: 'More projects', title: 'Smaller builds and experiments',
    text: 'Perception notes, apps and datasets that sit beside the main projects.',
    tags: ['YOLOv8', 'OpenCV', 'Tesseract.js', 'Speech input'],
    facts: [['Walle FPV', 'Stage 1 (dataset preparation) completed; later stages are planned'], ['Lane Detection', 'Lane and object detection for driver assistance'], ['Optical Flow', 'Lucas-Kanade motion estimation notes and code'], ['ASTER', 'AI infotainment with voice assistant and emotion recognition'], ['QuickSplit Pro', 'Group bill splitting with voice input and receipt OCR'], ['Careers Hub', 'About 600 official company career portals, curated for embedded work']],
    links: [...perception.slice(1).map(gh), ...more.map((m) => ({ label: m.name, href: m.href }))],
  },
  {
    id: 'oss', place: 5, kicker: 'Open source', title: 'Fixes sent upstream',
    text: 'Fixes and features sent to other flight-control projects, each tested before it was submitted.',
    tags: contributions.map((c) => `${c.repo} ${c.id} · ${c.status}`),
    links: contributions.map((c) => ({ label: `${c.repo} ${c.id}`, href: c.href })),
  },
  {
    id: 'hello', place: 5, kicker: 'Contact', title: 'Say hello',
    text: 'Hiring for robotics, autonomy, embedded or edge-AI roles? Let\'s talk.',
    tags: [person.location],
    links: [
      { label: 'Email', href: `mailto:${person.email}` },
      { label: 'LinkedIn', href: person.linkedin },
      { label: 'GitHub', href: person.github },
    ],
  },
];

export const intro = {
  name: 'KAIRO',
  role: 'Explore. Build. Live.',
  line: 'An open-world coastal township & interactive engineering island by Arisudan.',
};

/** Content for the About me and Résumé panels. */
export const about = {
  name: person.name,
  intro: person.intro,
  about: person.about,
  focus: focus.map((f) => f.title),
  github: person.github,
  linkedin: person.linkedin,
  email: person.email,
  journey,
  recognition,
  skills: stack.flatMap((g) => g.items).slice(0, 14),
};
