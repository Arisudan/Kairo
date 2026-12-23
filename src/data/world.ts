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

export const REPO_URL = 'https://github.com/Arisudan/Kairo';

// Ids match the MARKER_ objects in the city models; place 3 is left out of the World menu.
const pin = (id: string, place: number, kicker: string, title: string, text: string, tags: string[]): Pin =>
  ({ id, place, kicker, title, text, tags, links: [] });

export const pins: Pin[] = [
  pin('sweepsar', 0, 'KAIRO Central', 'Survey Planning Deck', 'A rooftop table where the town plans search patterns over the coast.', ['Coast map', 'Planning only']),
  pin('walle', 0, 'KAIRO Central', 'Ground Control Studio', 'The corner studio that watches over the flights above the township.', ['Radio desk', 'Screens']),
  pin('drone15', 1, 'Aviation District', 'Quadrotor Pad', 'The town quadrotor rests here, beside the netted test cage.', ['Helipad', 'Test cage']),
  pin('slam', 1, 'Research District', 'Mapping Lab', 'Where explorers will learn how a robot maps the streets around it.', ['Planned district']),
  pin('toolkit', 1, 'Aviation District', 'Flight Log Bench', 'A workbench by the hangar for reading what happened on a flight.', ['Hangar', 'Workbench']),
  pin('ieee', 2, 'Community', 'Town Hall', 'Where residents meet and new townships are announced.', ['Community']),
  pin('embedded', 3, 'Innovation District', 'Electronics Bench', 'Boards and wires for the gadgets that keep the town running.', ['Electronics']),
  pin('stack', 4, 'Industrial District', 'Production Yard', 'Sawmill output turns into planks, orders and new buildings.', ['Sawmill', 'Orders']),
  pin('more', 4, 'Innovation District', 'Inventors Studio', 'A space for experiments that are not ready for the streets yet.', ['Planned district']),
  pin('oss', 5, 'Community', 'Open Workshop', 'KAIRO is open source: bring a house, a fix or an idea.', ['Contributors', 'Opt-in']),
  pin('hello', 5, 'Harbour District', 'Harbour Post', 'The gateway between KAIRO Central and Contributor Island.', ['Footbridge', 'Harbour']),
];

export const intro = {
  name: 'KAIRO',
  role: 'Explore. Build. Live.',
  line: 'An open-world coastal township and interactive engineering island.',
};

export const about = { name: 'Arisudan TH', github: REPO_URL };
