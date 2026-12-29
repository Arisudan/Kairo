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
  pin('walle', 0, 'KAIRO Central', 'Ground Control Studio', 'The corner studio that watches over the township.', ['Radio desk', 'Screens']),
  pin('slam', 1, 'Research District', 'Mapping Lab', 'Where explorers will learn how a robot maps the streets around it.', ['Planned district']),
  pin('toolkit', 1, 'Robotics Yard', 'Field Workbench', 'A workbench by the depot for repairs and fitting work.', ['Depot', 'Workbench']),
  pin('ieee', 2, 'Community', 'Town Hall', 'Where residents meet and new townships are announced.', ['Community']),
  pin('embedded', 3, 'Innovation District', 'Electronics Bench', 'Boards and wires for the gadgets that keep the town running.', ['Electronics']),
  pin('stack', 4, 'Industrial District', 'Production Yard', 'Sawmill output turns into planks, orders and new buildings.', ['Sawmill', 'Orders']),
  pin('more', 4, 'Innovation District', 'Inventors Studio', 'A space for experiments that are not ready for the streets yet.', ['Planned district']),
  pin('oss', 5, 'Community', 'Open Workshop', 'KAIRO is open source: bring a house, a fix or an idea.', ['Contributors', 'Opt-in']),
  pin('hello', 5, 'Harbour District', 'Harbour Post', 'The gateway between KAIRO Central and Contributor Island.', ['Ferry', 'Harbour']),
  pin('hospital', 6, 'Hospital District', 'KAIRO General Hospital', 'Four floors, an ambulance bay, a pharmacy and a recovery garden. Interiors are not built yet.', ['Healthcare']),
  pin('station', 6, 'Railway District', 'Railway Station', 'A platform, a clock tower and a train in from the coast line. Trains do not run yet.', ['Transport']),
  pin('airport', 6, 'Airport District', 'KAIRO Airport', 'Terminal, control tower, hangar and runway north of town. Watch the flights come and go; boarding them comes later.', ['Transport']),
  pin('beach', 6, 'Beach District', 'South Beach', 'Sand, palms, huts and a lifeguard tower along the south shore.', ['Coast']),
  pin('harbourfront', 6, 'Harbour District', 'Harbour & Ferry', 'Piers and moorings. The ferry to Contributor Island leaves from the end of the first pier.', ['Ferry', 'Boats']),
  pin('port', 6, 'Harbour District', 'Cargo Port', 'Containers, gantry cranes, a warehouse and a lighthouse.', ['Freight']),
  pin('business', 6, 'Business District', 'Ring Plaza', 'Towers of glass and stone round the great ring, with the convention centre and a grand hotel close by.', ['Offices', 'Hotel']),
  pin('market', 6, 'Market District', 'Market Square & Galleria', 'A mall, a café row, flats over shops, a cinema and covered parking.', ['Shops', 'Cafés']),
  pin('uptown', 6, 'Uptown', 'Garden Court', 'Flats with balconies round a garden, a primary school, a playground and the community hall.', ['Homes']),
  pin('civic', 6, 'Civic Quarter', 'Government House', 'The domed hall and its gardens, the university, the arena, and the police and fire stations.', ['Civic', 'University']),
  pin('marina', 6, 'Marina', 'Marina Bay', 'A promenade above the rocks, yachts at their pontoons, a resort and places to eat by the water.', ['Coast', 'Boats']),
];

export const intro = {
  name: 'KAIRO',
  role: 'Explore. Build. Live.',
  line: 'An open-world coastal township and interactive engineering island.',
};

export const about = { name: 'Arisudan TH', github: REPO_URL };
