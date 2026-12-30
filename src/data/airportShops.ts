/** What the terminal's shops sell. Every name is made up; prices are in town coins. */
import { MEZZANINE_BACK, mezzanineEdge, SHOPS } from './airportPlan.ts';

export type Item = { id: string; name: string; price: number };
export type Shop = { name: string; items: Item[] };

const item = (id: string, name: string, price: number): Item => ({ id, name, price });

export const RANGES: Record<string, Item[]> = {
  BOOKS: [item('paperback', 'Coast road paperback', 14), item('guide', 'Island field guide', 18)],
  FASHION: [item('cap', 'KAIRO cap', 22), item('scarf', 'Harbour scarf', 30)],
  'CAFÉ': [item('coffee', 'Filter coffee', 6), item('sandwich', 'Toasted sandwich', 11)],
  PHARMACY: [item('plasters', 'Plasters', 5), item('sunscreen', 'Sun cream', 12)],
  NEWS: [item('paper', 'The Township Daily', 3), item('postcard', 'Postcard', 2)],
  WATCHES: [item('watch', 'Tide watch', 140)],
  BAKERY: [item('bun', 'Cinnamon bun', 7), item('loaf', 'Sourdough loaf', 9)],
  GIFTS: [item('model', 'Model aircraft', 45), item('keyring', 'Lighthouse keyring', 8)],
  TECH: [item('charger', 'Travel charger', 25), item('headphones', 'Headphones', 60)],
  TRAVEL: [item('tag', 'Luggage tag', 6), item('pillow', 'Neck pillow', 20)],
  'DUTY FREE': [item('chocolate', 'Box of chocolates', 24), item('perfume', 'Sea-salt perfume', 75)],
  SUSHI: [item('maki', 'Maki box', 19)],
  'JUICE BAR': [item('juice', 'Mango juice', 8)],
  'FOOD HALL': [item('noodles', 'Bowl of noodles', 16), item('curry', 'Coconut curry', 18)],
  'SKY LOUNGE': [item('lounge', 'Lounge day pass', 90), item('tea', 'Pot of tea', 9)],
};

export const ITEMS: ReadonlyMap<string, Item> = new Map(Object.values(RANGES).flat().map((i) => [i.id, i]));

/** The shopfronts along the gate side, west block then east, as they are drawn. */
export const WEST_SHOPS = ['BOOKS', 'FASHION', 'CAFÉ', 'PHARMACY', 'NEWS', 'WATCHES', 'BAKERY', 'GIFTS', 'TECH', 'TRAVEL'];
export const EAST_SHOPS = ['DUTY FREE', 'DUTY FREE', 'WATCHES', 'FASHION', 'CAFÉ', 'SUSHI', 'BOOKS', 'JUICE BAR', 'GIFTS', 'NEWS', 'PHARMACY', 'TECH', 'BAKERY', 'TRAVEL', 'FASHION', 'CAFÉ'];
/** The two glazed rooms upstairs. */
export const UPSTAIRS = [{ name: 'FOOD HALL', minX: -110, maxX: -50 }, { name: 'SKY LOUNGE', minX: 84, maxX: 186 }];
export const UPSTAIRS_FRONT = -617.6;

/** The shop whose counter is in front of this spot, on either floor. */
export function shopAt(p: { x: number; y: number; z: number }): Shop | null {
  let name: string | undefined;
  if (p.y < 1) {
    SHOPS.forEach((shop, n) => {
      const names = n ? EAST_SHOPS : WEST_SHOPS;
      if (p.x < shop.minX || p.x > shop.maxX || p.z < shop.minZ - 2 || p.z > shop.minZ) return;
      name = names[Math.min(names.length - 1, Math.floor(((p.x - shop.minX) / (shop.maxX - shop.minX)) * names.length))];
    });
  } else if (p.z > mezzanineEdge(p.x) && p.z > UPSTAIRS_FRONT - 2.2 && p.z < MEZZANINE_BACK) {
    name = UPSTAIRS.find((r) => p.x >= r.minX && p.x <= r.maxX)?.name;
  }
  return name ? { name, items: RANGES[name]! } : null;
}
