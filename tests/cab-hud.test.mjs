import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// Source imports omit the .ts extension, as the bundler allows.
register('data:text/javascript,export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(s.startsWith("."))return n(s+".ts",c);throw e}}');

/** Just enough DOM: any use of innerHTML fails, so only text nodes can carry strings. */
class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.style = {}; }
  append(...parts) { this.children.push(...parts); }
  replaceChildren(...parts) { this.children = parts; }
  remove() {}
  set innerHTML(_) { throw new Error('innerHTML used'); }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  tags() { return [this.tag, ...this.children.flatMap((c) => (typeof c === 'string' ? [] : c.tags()))]; }
}

test('a stop name holding markup is shown as text in the cab HUD', async () => {
  const body = new Node('body');
  globalThis.document = { body, createElement: (tag) => new Node(tag) };
  const { CabHUD } = await import('../src/game/ui/CabHUD.ts');

  const name = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
  const drive = {
    train: { speed: 10 }, limit: 20, signal: null, aspect: 'green', emergency: false, notch: 1,
    target: { name }, distance: 120, due: 90, elapsed: 30, doorsOpen: false, warning: null,
  };
  const hud = new CabHUD();
  hud.update(drive);

  const root = body.children[0];
  assert.ok(root.textContent.includes(name));
  assert.ok(!root.tags().some((tag) => tag === 'img' || tag === 'script'));

  const first = root.children[0];
  hud.update(drive);
  assert.equal(root.children[0], first, 'an unchanged desk is not rebuilt');
  hud.update({ ...drive, warning: 1 });
  assert.ok(root.textContent.includes('PRESS Q'));
  delete globalThis.document;
});
