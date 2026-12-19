import { person, featured, perception, contributions } from './site';

export type Stop = {
  id: string;
  label: string;
  kicker: string;
  title: string;
  text: string;
  tags: string[];
  links: { label: string; href: string }[];
};

const gh = (p: { name: string; href: string }) => ({ label: `${p.name} on GitHub`, href: p.href });

export const stops: Stop[] = [
  {
    id: 'hangar', label: 'Hangar', kicker: 'Home base', title: person.name,
    text: person.intro, tags: [person.role, person.location, person.status], links: [],
  },
  {
    id: 'sweepsar', label: 'SweepSAR', kicker: 'Search and rescue', title: featured[0].name,
    text: featured[0].text, tags: featured[0].stack, links: [gh(featured[0])],
  },
  {
    id: 'autonomy', label: 'Drone 1.5', kicker: 'Indoor autonomy', title: featured[1].name,
    text: featured[1].text, tags: featured[1].stack, links: [gh(featured[1])],
  },
  {
    id: 'station', label: 'Walle GCS', kicker: 'Ground station', title: featured[2].name,
    text: featured[2].text, tags: featured[2].stack, links: [gh(featured[2])],
  },
  {
    id: 'workshop', label: 'Toolkit', kicker: 'Flight logs', title: featured[3].name,
    text: featured[3].text, tags: featured[3].stack, links: [gh(featured[3])],
  },
  {
    id: 'slam', label: 'Visual SLAM', kicker: 'Perception', title: perception[0].name,
    text: perception[0].text, tags: perception[0].stack, links: [gh(perception[0])],
  },
  {
    id: 'dock', label: 'Open source', kicker: 'Open source and contact', title: 'Send a fix, say hello',
    text: 'Fixes and features sent to other flight-control projects, each tested before it was submitted. Open to work in robotics, autonomy, embedded and edge-AI roles.',
    tags: contributions.map((c) => `${c.repo} ${c.id} · ${c.status}`),
    links: [
      { label: 'Email', href: `mailto:${person.email}` },
      { label: 'LinkedIn', href: person.linkedin },
      { label: 'GitHub', href: person.github },
    ],
  },
];
