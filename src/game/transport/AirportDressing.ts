/**
 * What makes the airfield read as an airport: name boards and signs, the live departures
 * board, runway numbers, the service vehicles and the baggage carousel's bags.
 */
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { CARGO_DESK, CAROUSEL, CREW_BASE, DESK, RAMP_POST, RUNWAY, SECURITY, STANDS, STAND_Z, TERMINAL } from '../../data/airportPlan.ts';
import type { FlightState } from './AirportOps.ts';
import type { CrewKind, CrewPose } from './Dispatch.ts';
import type { Row } from './FlightBoard.ts';
import { JOBS, serviceAt, walkerAt, WALKERS, type ServiceKind } from './Turnaround.ts';

const GROUND = 0.17;

/** Lines of lettering on a panel `width` by `height` metres. Without a DOM it is a plain panel. */
export function board(width: number, height: number, lines: string[], background = '#16323a', colour = '#ffffff') {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const material = new MeshBasicMaterial({ color: canvas ? 0xffffff : 0x16323a, toneMapped: false });
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  if (!canvas) return { mesh, write: (_: string[]) => {} };
  const perMetre = Math.min(128, 1024 / width);
  canvas.width = Math.round(width * perMetre);
  canvas.height = Math.round(height * perMetre);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  material.map = texture;
  const write = (text: string[]) => {
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = background;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = colour;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    const row = canvas.height / text.length;
    text.forEach((line, i) => {
      let size = row * 0.72;
      pen.font = `700 ${size}px sans-serif`;
      const wide = pen.measureText(line).width;
      if (wide > canvas.width * 0.92) pen.font = `700 ${(size *= (canvas.width * 0.92) / wide)}px sans-serif`;
      pen.fillText(line, canvas.width / 2, row * (i + 0.5));
    });
    texture.needsUpdate = true;
  };
  write(lines);
  return { mesh, write };
}

const paint = (color: number) => new MeshStandardMaterial({ color, roughness: 0.6 });
function block(to: Group, material: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  to.add(mesh);
  return mesh;
}

/** Bodies, or heads, for the people crossing the apron: eight at each scheduled stand. */
function figures(colour: number) {
  const head = colour === 0xc98d6b;
  const geometry = head ? new BoxGeometry(0.3, 0.3, 0.3).translate(0, 1.6, 0) : new BoxGeometry(0.46, 1.4, 0.3).translate(0, 0.72, 0);
  const mesh = new InstancedMesh(geometry, paint(colour), WALKERS * 2);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

/** A small airside vehicle, nose towards +Z. */
function serviceVehicle(body: number, length: number, load?: number) {
  const g = new Group();
  g.userData.length = length;
  const dark = paint(0x23262a);
  block(g, paint(body), 0, 0.75, 0, 2, 0.7, length);
  block(g, paint(0x35586b), 0, 1.5, length / 2 - 0.8, 1.7, 0.8, 1.2);
  if (load !== undefined) block(g, paint(load), 0, 1.45, -0.6, 1.8, 0.7, length - 2);
  const wheel = new CylinderGeometry(0.38, 0.38, 0.3, 10).rotateZ(Math.PI / 2);
  for (const x of [-1, 1]) for (const z of [-length / 2 + 0.6, length / 2 - 0.6]) {
    const w = new Mesh(wheel, dark);
    w.position.set(x, 0.4, z);
    g.add(w);
  }
  return g;
}

export class AirportDressing {
  readonly group = new Group();
  /** Hidden with the terminal roof when the player is inside. */
  readonly roofSigns = new Group();
  private readonly departures;
  private readonly tug = serviceVehicle(0xf0b429, 3.4);
  private readonly bags = new Group();
  private shown = '';
  private time = 0;
  private readonly crews = { fire: serviceVehicle(0xc4261d, 6, 0xc4261d), ambulance: serviceVehicle(0xf5f5f0, 4.4, 0xf5f5f0), security: serviceVehicle(0x1f3a63, 3.4) };
  private readonly beacons: Record<CrewKind, Mesh[]> = { fire: [], ambulance: [], security: [] };
  private readonly crates = new Group();
  private readonly walkers = [figures(0x3b729c), figures(0xc98d6b)];
  private readonly marks = new Group();

  constructor() {
    this.group.name = 'AirportDressing';
    const hang = (to: Group, sign: ReturnType<typeof board>, x: number, y: number, z: number, turn = 0) => {
      sign.mesh.position.set(x, y, z);
      sign.mesh.rotation.y = turn;
      to.add(sign.mesh);
    };
    const post = paint(0x33373d);
    const mid = (TERMINAL.minX + TERMINAL.maxX) / 2;
    // The name, on the terminal front, on its airside face and on a tall board by the road.
    hang(this.roofSigns, board(34, 4, ['✈  KAIRO AIRPORT']), mid, 6.8, TERMINAL.maxZ + 0.05);
    hang(this.roofSigns, board(34, 4, ['✈  KAIRO AIRPORT']), mid, 6.8, TERMINAL.minZ - 0.05, Math.PI);
    block(this.roofSigns, post, mid, 6.8, TERMINAL.maxZ - 0.1, 34.4, 4.4, 0.2);
    block(this.roofSigns, post, mid, 6.8, TERMINAL.minZ + 0.1, 34.4, 4.4, 0.2);
    for (const x of [24.5, 37.5]) block(this.group, post, x, 2.7, -135.6, 0.3, 5.2, 0.3);
    for (const [z, turn] of [[-135.75, Math.PI], [-135.45, 0]]) {
      hang(this.group, board(14, 3, ['✈ KAIRO AIRPORT', 'Departures · Arrivals']), 31, 4.6, z, turn);
    }
    block(this.group, post, 31, 4.6, -135.6, 14.2, 3.2, 0.2);
    // Way-finding inside.
    const inside = (text: string, width: number, x: number, z: number) => {
      hang(this.group, board(width, 0.55, [text], '#f0b429', '#16323a'), x, 2.45, z);
      for (const dx of [-width / 2 + 0.1, width / 2 - 0.1]) block(this.group, post, x + dx, 1.2, z - 0.03, 0.06, 2, 0.06);
    };
    inside('CHECK-IN', 3.4, DESK.maxX + 2.6, DESK.maxZ + 0.2);
    inside('SECURITY  →  GATE C', 5, 11, SECURITY.z + 0.3);
    inside('BAGGAGE CLAIM', 4.4, CAROUSEL.x, CAROUSEL.z + 3.6);
    hang(this.group, board(3.2, 0.7, ['GATE C'], '#2c6e7a'), STANDS[2] + 4.3, 2.55, TERMINAL.minZ + 0.62);
    hang(this.group, board(3.2, 0.7, ['GATE B'], '#2c6e7a'), STANDS[1] + 4.3, 2.55, TERMINAL.minZ + 0.62);
    // Gate letters that pilots and passengers see from the apron.
    STANDS.forEach((x, i) => {
      block(this.group, post, x - 9, 1.6, STAND_Z + 17, 0.2, 3, 0.2);
      hang(this.group, board(2.2, 2.2, ['ABC'[i]], '#16323a', '#ffc53d'), x - 9, 3.9, STAND_Z + 17.02);
    });
    this.departures = board(11, 3.4, ['DEPARTURES']);
    hang(this.group, this.departures, (DESK.minX + DESK.maxX) / 2, 3.9, DESK.minZ - 2.4);
    // Runway numbers.
    const runwayMid = (RUNWAY.minZ + RUNWAY.maxZ) / 2;
    for (const [text, x, turn] of [['09', RUNWAY.minX + 36, -Math.PI / 2], ['27', RUNWAY.maxX - 36, Math.PI / 2]] as const) {
      const number = board(12, 8, [text], '#3c3f44', '#f0e9d6');
      number.mesh.position.set(x, 0.192, runwayMid);
      number.mesh.rotation.set(-Math.PI / 2, 0, turn);
      this.group.add(number.mesh);
    }
    // The turnaround vehicles for gate B, and the pushback tug.
    const park = (vehicle: Group, x: number, z: number, turn = 0) => {
      vehicle.position.set(x, GROUND, z);
      vehicle.rotation.y = turn;
      this.group.add(vehicle);
    };
    for (const stand of [STANDS[1]!, STANDS[0]!]) {
    const steps = serviceVehicle(0xf0e9d6, 4);
    for (let i = 0; i < 6; i++) block(steps, paint(0xc9ced1), 0, 1.1 + i * 0.35, -1.8 + i * 0.55, 1.4, 0.12, 0.55);
    const baggage = serviceVehicle(0x2c6e7a, 3);
    [0xc4452f, 0xd99b26, 0x6b8f4e].forEach((load, i) => {
      const cart = serviceVehicle(0x7a8699, 2.4, load);
      cart.position.z = -3 * (i + 1);
      baggage.add(cart);
    });
    const vehicles: Record<ServiceKind, Group> = {
      steps, baggage, fuel: serviceVehicle(0xf5f5f0, 6, 0xc9ced1), catering: serviceVehicle(0xd96b43, 4, 0xf5f5f0),
    };
    for (const job of JOBS) {
      this.jobs.push({ job, vehicle: vehicles[job.kind], stand });
      park(vehicles[job.kind], stand + job.home[0], STAND_Z + job.home[1]);
    }
    }
    this.addLights();
    // The rescue crews, their station board and their beacons.
    for (const kind of Object.keys(this.crews) as CrewKind[]) {
      const vehicle = this.crews[kind];
      this.group.add(vehicle);
      const front = vehicle.userData.length / 2 - 0.8;
      for (const x of [-0.45, 0.45]) {
        const colour = x < 0 ? 0xff3b30 : kind === 'fire' ? 0xffb020 : 0x2f7bff;
        const beacon = new Mesh(new BoxGeometry(0.4, 0.25, 0.4), new MeshBasicMaterial({ color: colour, toneMapped: false }));
        beacon.position.set(x, 2.05, front);
        vehicle.add(beacon);
        this.beacons[kind].push(beacon);
      }
    }
    block(this.crews.fire, paint(0xc9ced1), 0, 2, -0.6, 0.9, 0.2, 4);
    block(this.crews.ambulance, paint(0xd33a2f), 0, 1.5, -0.6, 1.84, 0.2, 2.2);
    block(this.group, post, CREW_BASE.x + 5, 1.6, CREW_BASE.z + 6, 0.2, 3, 0.2);
    hang(this.group, board(6, 1.4, ['AIR RESCUE']), CREW_BASE.x + 5, 3.6, CREW_BASE.z + 6, -Math.PI / 2);
    // The cargo desk, with its freight stacked beside it.
    block(this.group, paint(0x8a5a33), CARGO_DESK.x, 0.65, CARGO_DESK.z - 1.6, 3, 1, 0.8);
    for (const dx of [-1.6, 1.6]) block(this.group, post, CARGO_DESK.x + dx, 1.5, CARGO_DESK.z - 2.1, 0.15, 3, 0.15);
    hang(this.group, board(3.6, 0.8, ['AIR CARGO'], '#f0b429', '#16323a'), CARGO_DESK.x, 2.8, CARGO_DESK.z - 2);
    [[2.6, 0.45, -1.6], [3.7, 0.45, -1.2], [3.1, 1.35, -1.5]].forEach(([dx, y, dz]) =>
      block(this.crates, paint(0xb98a4e), CARGO_DESK.x + dx!, y!, CARGO_DESK.z + dz!, 0.9, 0.9, 0.9));
    this.group.add(this.crates, ...this.walkers, this.marks);
    // The ramp duty post, and the markers for the jobs still to do.
    block(this.group, post, RAMP_POST.x, 1.2, RAMP_POST.z - 1.4, 0.15, 2.4, 0.15);
    hang(this.group, board(3.4, 0.9, ['RAMP DUTY'], '#f0b429', '#16323a'), RAMP_POST.x, 2.6, RAMP_POST.z - 1.3);
    const ring = new MeshBasicMaterial({ color: 0xffc53d, toneMapped: false });
    for (let i = 0; i < 3; i++) this.marks.add(new Mesh(new CylinderGeometry(1.2, 1.2, 0.1, 24, 1, true), ring));
    park(this.tug, STANDS[2] - 7, STAND_Z + 20, Math.PI);
    // Bags on the carousel, shown once a flight has landed.
    for (let i = 0; i < 5; i++) block(this.bags, paint([0xc4452f, 0x2c6e7a, 0xd99b26, 0x33373d, 0x6b8f4e][i]), 0, 0.95, 0, 0.7, 0.4, 0.45);
    this.group.add(this.bags);
    this.bags.visible = false;
  }

  private jobs: { job: (typeof JOBS)[number]; vehicle: Group; stand: number }[] = [];
  private readonly approach: MeshBasicMaterial[] = [];

  /** Runway edge lights, red at the ends, and the chain that leads an aircraft in from the east. */
  private addLights() {
    const bulb = new BoxGeometry(0.5, 0.3, 0.5);
    const glow = (color: number) => new MeshBasicMaterial({ color, toneMapped: false });
    const lights: [number, number, MeshBasicMaterial][] = [];
    const white = glow(0xfff3c4);
    const red = glow(0xff3b30);
    for (let x = RUNWAY.minX; x <= RUNWAY.maxX; x += 20) {
      for (const z of [RUNWAY.minZ - 0.8, RUNWAY.maxZ + 0.8]) lights.push([x, z, white]);
    }
    for (let z = RUNWAY.minZ + 2; z < RUNWAY.maxZ; z += 4) lights.push([RUNWAY.minX - 1, z, red], [RUNWAY.maxX + 1, z, red]);
    const mid = (RUNWAY.minZ + RUNWAY.maxZ) / 2;
    for (let i = 0; i < 5; i++) {
      const material = glow(0x444444);
      this.approach.push(material);
      for (const z of [mid - 3, mid, mid + 3]) lights.push([RUNWAY.maxX + 6 + i * 4.5, z, material]);
    }
    const byMaterial = new Map<MeshBasicMaterial, [number, number][]>();
    for (const [x, z, material] of lights) byMaterial.set(material, [...(byMaterial.get(material) ?? []), [x, z]]);
    const at = new Matrix4();
    for (const [material, spots] of byMaterial) {
      const mesh = new InstancedMesh(bulb, material, spots.length);
      spots.forEach(([x, z], i) => mesh.setMatrixAt(i, at.makeTranslation(x, 0.3, z)));
      this.group.add(mesh);
    }
  }

  showCrews(poses: Record<CrewKind, CrewPose>, emergency: boolean) {
    for (const kind of Object.keys(this.crews) as CrewKind[]) {
      const { x, z, yaw, moving } = poses[kind];
      this.crews[kind].position.set(x, GROUND, z);
      this.crews[kind].rotation.y = yaw;
      // Beacons flash on the way to a call, and stay flashing at an emergency.
      const on = moving || (emergency && kind !== 'security');
      const phase = Math.floor(this.time * 6) % 2;
      this.beacons[kind].forEach((beacon, i) => (beacon.visible = !on || i === phase));
    }
  }

  showFreight(waiting: boolean) {
    this.crates.visible = waiting;
  }

  /** Rings round the ramp jobs still to do. */
  showMarks(spots: { x: number; z: number }[]) {
    this.marks.children.forEach((mark, i) => {
      const spot = spots[i];
      mark.visible = !!spot;
      if (spot) mark.position.set(spot.x, GROUND + 0.15, spot.z);
    });
  }

  private walk(stands: [number, number | null][]) {
    let used = 0;
    for (const [x, atGate] of stands) {
      for (let i = 0; i < WALKERS; i++) {
        const at = walkerAt(i, { x, z: STAND_Z }, atGate);
        if (!at) continue;
        const to = new Matrix4().makeRotationY(at.yaw).setPosition(at.x, GROUND, at.z);
        for (const mesh of this.walkers) mesh.setMatrixAt(used, to);
        used++;
      }
    }
    for (const mesh of this.walkers) {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  showBoard(rows: Row[]) {
    const lines = ['DEPARTURES', ...rows.map((r) => `${r.time}  ${r.code}  ${r.to}  ${r.gate}  ${r.status}`)];
    const key = lines.join('|');
    if (key === this.shown) return;
    this.shown = key;
    this.departures.write(lines);
  }

  /** `service` is the passenger flight while there is one; the others are the scheduled aircraft. */
  update(dt: number, scheduled: FlightState, service: FlightState | null, bagWaiting: boolean, second: FlightState) {
    this.time += dt;
    // The tug pushes whichever aircraft is leaving its stand, then drives back.
    const pushing = [service, scheduled, second].find((f) => f?.phase === 'pushback' && !f.queued) ?? null;
    if (pushing) {
      this.tug.position.set(pushing.x + Math.sin(pushing.yaw) * 18, GROUND, pushing.z + Math.cos(pushing.yaw) * 18);
      this.tug.rotation.y = pushing.yaw + Math.PI;
    } else this.tug.position.set(STANDS[2] - 7, GROUND, STAND_Z + 20);
    // Gates A and B: each vehicle drives up, does its work and backs away.
    for (const { job, vehicle, stand } of this.jobs) {
      const pose = serviceAt(job, { x: stand, z: STAND_Z }, stand === STANDS[1] ? scheduled.atGate : second.atGate);
      vehicle.position.set(pose.x, GROUND, pose.z);
      vehicle.rotation.y = pose.yaw;
    }
    // The approach lights run towards the runway while something is coming in.
    const landing = [service, scheduled, second].some((f) => f?.phase === 'landing' && !f.queued);
    this.approach.forEach((m, i) => m.color.setHex(landing && Math.floor(this.time * 8) % 5 === 4 - i ? 0xffffff : 0x5a5540));
    this.walk([[STANDS[1]!, scheduled.atGate], [STANDS[0]!, second.atGate]]);
    this.bags.visible = bagWaiting;
    if (bagWaiting) {
      this.bags.children.forEach((bag, i) => {
        const a = this.time * 0.5 + (i * Math.PI * 2) / 5;
        bag.position.set(CAROUSEL.x + Math.cos(a) * 3, 0.95, CAROUSEL.z + Math.sin(a) * 1.6);
        bag.rotation.y = -a;
      });
    }
  }
}
