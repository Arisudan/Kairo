import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const BANNED = /SweepSAR|Walle|Drone 1\.5|\bASTER\b|QuickSplit|droneforge|ORB-SLAM|IEEE|Jayem|HTIC|PSG|St\. Joseph|linkedin|mailto:|\bJourney\b|\bStack\b|id="(projects|contact|about|open-source)"/i;
const SHIPPED = ['src/pages/index.astro', 'src/data/world.ts', 'src/data/kairoRegistry.ts', 'src/game/npcs/NPCDialogue.ts'];

for (const file of SHIPPED) {
  test(`${file} carries no portfolio content`, () => {
    // Marker ids and the stack field name are code, not text a player sees.
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
      .replace(/'(sweepsar|walle|stack|ieee)'|ex_(sweepsar|walle)|\bstack\??:/g, '');
    assert.equal(text.match(BANNED)?.[0], undefined);
  });
}
