// Renews src/data/rightOfWay.ts after a change to the roads or the traffic on them:
//   node --experimental-transform-types scripts/store_right_of_way.mjs
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { TrafficManager } = await import('../src/game/vehicles/TrafficManager.ts');
const { planKey, planRightOfWay } = await import('../src/game/vehicles/rightOfWay.ts');
const traffic = new TrafficManager();
traffic.init({ syncKinematicVehicle() {} });
const lanes = traffic.laneSizes();
const file = new URL('../src/data/rightOfWay.ts', import.meta.url);
const plan = [...planRightOfWay(lanes).values()].map((stretches) => `    ${JSON.stringify(stretches)},\n`).join('');
writeFileSync(file, `// Made by scripts/store_right_of_way.mjs from the roads and the cars on them.\nexport default {\n  key: '${planKey(lanes)}',\n  plan: [\n${plan}  ],\n};\n`);
console.log(`Stored in ${file.pathname}`);
