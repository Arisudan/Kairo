import { PORT_JOBS, PORT_TASKS, type FreightDuty } from '../economy/FreightDuty';

/** The freight shift on screen: the train, the step it is at and how far the spot is. */
export class FreightTracker {
  private readonly root = document.createElement('div');
  private readonly text = document.createElement('span');

  constructor(parent: HTMLElement | null) {
    this.root.className = 'tile wdelivery wfreight';
    this.root.id = 'w-freight';
    this.root.hidden = true;
    this.text.setAttribute('role', 'status');
    this.root.append(this.text);
    parent?.append(this.root);
  }

  update(duty: FreightDuty, at: { x: number; z: number }) {
    this.root.hidden = !duty.onShift;
    if (!duty.onShift) return;
    const job = duty.current();
    const text = job
      ? `${job.train.plan.name} · ${job.step + 1} of ${PORT_TASKS.length}: ${PORT_JOBS[job.task]} · ${Math.round(Math.hypot(job.x - at.x, job.z - at.z) / 5) * 5} m`
      : 'Freight duty: waiting for a goods train at the quay';
    if (this.text.textContent !== text) this.text.textContent = text;
  }
}
