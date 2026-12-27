/** The freight foreman's post and the yellow ring on the next task. */
import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, BoxGeometry, TorusGeometry } from 'three';
import { PORT_POST, PORT_SPOTS } from '../../data/portPlan.ts';
import { board } from './AirportDressing.ts';

export class PortDressing {
  readonly group = new Group();
  private readonly ring = new Mesh(new TorusGeometry(1.4, 0.12, 6, 32), new MeshBasicMaterial({ color: 0xf2c318, toneMapped: false }));

  constructor() {
    this.group.name = 'PortDuty';
    const post = new MeshStandardMaterial({ color: 0x33373d, roughness: 0.7 });
    const sign = (at: { x: number; z: number }, text: string, width: number) => {
      // Set back from the spot, so that the player does not stand inside it.
      const pole = new Mesh(new BoxGeometry(0.18, 2.6, 0.18), post);
      pole.position.set(at.x, 1.3, at.z + 1.6);
      pole.castShadow = true;
      const face = board(width, 0.8, [text], '#f2c318', '#16323a').mesh;
      face.position.set(at.x, 3, at.z + 1.6);
      face.rotation.y = Math.PI;
      const back = face.clone();
      back.rotation.y = 0;
      back.position.z += 0.02;
      face.position.z -= 0.02;
      this.group.add(pole, face, back);
    };
    sign(PORT_POST, 'FREIGHT DUTY', 4);
    sign(PORT_SPOTS.manifest, 'MANIFEST', 2.6);
    sign(PORT_SPOTS.tally, 'TALLY', 2);
    sign(PORT_SPOTS.clearance, 'DEPARTURE', 2.8);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.ring);
  }

  mark(at: { x: number; z: number } | null) {
    this.ring.visible = at !== null;
    if (at) this.ring.position.set(at.x, 0.3, at.z);
  }
}
