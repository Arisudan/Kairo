/** The driving desk: speed, limit, handle, signal, the next stop and the controls. */
import { NOTCHES, type CabDrive } from '../transport/CabDrive';

const kmh = (speed: number) => Math.round(speed * 3.6);
const clock = (seconds: number) => `${seconds < 0 ? '-' : ''}${Math.floor(Math.abs(seconds) / 60)}:${String(Math.floor(Math.abs(seconds) % 60)).padStart(2, '0')}`;

export class CabHUD {
  private root: HTMLDivElement | null = null;
  private shown = '';

  update(drive: CabDrive | null) {
    if (!drive) {
      this.root?.remove();
      this.root = null;
      this.shown = '';
      return;
    }
    if (!this.root) {
      this.root = document.createElement('div');
      this.root.id = 'w-cab';
      this.root.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:30;background:#16323aee;color:#fff;'
        + 'border-radius:14px;padding:10px 16px;font:600 13px/1.5 system-ui,sans-serif;text-align:center;pointer-events:none;width:min(92vw,620px)';
      document.body.append(this.root);
    }
    const speed = kmh(drive.train.speed);
    const limit = kmh(drive.limit);
    const signal = drive.signal;
    const handle = drive.emergency ? 'EMERGENCY' : drive.notch > 0 ? `POWER ${drive.notch}/${NOTCHES}` : drive.notch < 0 ? `BRAKE ${-drive.notch}/${NOTCHES}` : 'COAST';
    const html = `<div style="display:flex;justify-content:space-between;gap:12px;font-size:15px">
<span><b style="font-size:30px;color:${speed > limit ? '#ff6b5e' : '#fff'}">${speed}</b> km/h · limit ${limit}</span>
<span style="align-self:center">${handle}</span>
<span style="align-self:center"><b style="color:${drive.aspect === 'red' ? '#ff5a4a' : '#5fe07a'}">●</b> ${signal === null ? 'clear' : `${Math.round(signal)} m`}</span></div>
<div>${drive.target.name} · ${Math.round(drive.distance)} m · time ${clock(drive.due - drive.elapsed)} · doors ${drive.doorsOpen ? 'OPEN' : 'shut'}</div>
${drive.warning === null ? '' : '<div style="color:#ffc53d;font-size:16px">⚠ PRESS Q</div>'}
<div style="opacity:.7;font-weight:500">W power · S brake · Space emergency · T doors · Q acknowledge · C view · G leave at a station</div>`;
    if (html !== this.shown) this.root.innerHTML = this.shown = html;
  }
}
