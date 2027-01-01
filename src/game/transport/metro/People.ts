/** Draws the metro's passengers with the townspeople's own shapes, on whatever level they are. */
import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { PARTS, pose, SHIRTS, SKINS, TROUSERS } from '../../crowd/figure.ts';
import { ANIM } from '../../crowd/CrowdSim.ts';
import { PEOPLE, type Passengers } from './Passengers.ts';

const RANGE = 160;

export class People {
  readonly group = new Group();
  private readonly meshes: InstancedMesh[];
  private readonly matrix = new Matrix4();
  private readonly body = new Matrix4();
  private readonly joint = new Matrix4();
  private readonly posed = { legs: [0, 0] as [number, number], arms: [0, 0] as [number, number], drop: 0, lean: 0 };
  private time = 0;

  constructor(private readonly passengers: Passengers) {
    this.group.name = 'MetroPassengers';
    this.meshes = PARTS.map((part) => {
      const mesh = new InstancedMesh(part.geometry, new MeshStandardMaterial({ roughness: 0.85 }), PEOPLE);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    });
  }

  update(dt: number, eye: { x: number; z: number }) {
    this.time += dt;
    const colour = new Color();
    let drawn = 0;
    for (const p of this.passengers.people) {
      const at = this.passengers.place(p);
      if (!at || Math.hypot(at.x - eye.x, at.z - eye.z) > RANGE) continue;
      pose(p.moving ? ANIM.WALK : at.sitting ? ANIM.SIT : ANIM.IDLE, this.time + p.id * 0.37, this.posed);
      // The seat is a little lower than the bench the townspeople's pose was made for.
      const drop = at.sitting ? 0.38 : this.posed.drop;
      this.body.makeRotationY(at.yaw).setPosition(at.x, at.y - drop, at.z);
      const shirt = SHIRTS[p.id % SHIRTS.length]!, trousers = TROUSERS[(p.id * 3) % TROUSERS.length]!, skin = SKINS[(p.id * 5) % SKINS.length]!;
      PARTS.forEach((part, i) => {
        const swing = i === 2 || i === 3 ? this.posed.legs[i - 2]! : i > 3 ? this.posed.arms[i - 4]! : this.posed.lean;
        this.joint.makeRotationX(i < 2 ? swing : -swing).setPosition(part.x, part.y, i === 1 ? this.posed.lean * 0.6 : 0);
        this.matrix.multiplyMatrices(this.body, this.joint);
        this.meshes[i]!.setMatrixAt(drawn, this.matrix);
        this.meshes[i]!.setColorAt(drawn, colour.setHex(part.paint === 'shirt' ? shirt : part.paint === 'skin' ? skin : trousers));
      });
      drawn++;
    }
    for (const mesh of this.meshes) {
      mesh.count = drawn;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
