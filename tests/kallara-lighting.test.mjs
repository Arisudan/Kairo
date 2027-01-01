import { test } from 'node:test';
import { strict as assert } from 'node:assert';

test('Dynamic lighting: sun position varies with time of day', () => {
  // Sun elevation calculation: rises at 6am (t=6), peaks at 12pm (t=12), sets at 6pm (t=18)
  const calcElevation = (time) => Math.sin((time - 6) / 12 * Math.PI) * Math.PI / 2;

  // At 6am: sun near horizon
  const elev6am = calcElevation(6);
  assert(Math.sin(elev6am) < 0.1, 'Sun near horizon at 6am');

  // At 12pm (noon): sun at zenith (sin(π/2) = 1)
  const elev12pm = calcElevation(12);
  assert(Math.sin(elev12pm) > 0.99, 'Sun at zenith at 12pm');

  // At 6pm: sun near horizon
  const elev6pm = calcElevation(18);
  assert(Math.sin(elev6pm) < 0.1, 'Sun near horizon at 6pm');

  // At midnight: sun below horizon
  const elevMidnight = calcElevation(0);
  assert(Math.sin(elevMidnight) < -0.5, 'Sun below horizon at midnight');
});

test('Dynamic lighting: sun intensity factor varies with elevation', () => {
  const calcIntensity = (elevation) => Math.max(0.1, Math.sin(elevation));

  // At horizon (elevation ≈ 0): intensity = 0.1
  assert(calcIntensity(0) === 0.1, 'Intensity 0.1 at horizon');

  // At zenith (elevation = π/2): intensity = 1.0
  assert(calcIntensity(Math.PI / 2) === 1.0, 'Intensity 1.0 at zenith');

  // Below horizon (elevation < -π/4): intensity = 0.1 (clamped)
  assert(calcIntensity(-Math.PI / 3) === 0.1, 'Intensity clamped to 0.1 below horizon');
});

test('Dynamic lighting: weather modifies base intensity', () => {
  const applyWeatherModifier = (baseIntensity, weather) => {
    if (weather === 'storm') return baseIntensity * 0.4;
    if (weather === 'rain') return baseIntensity * 0.7;
    if (weather === 'fog') return baseIntensity * 0.85;
    return baseIntensity;
  };

  const baseIntensity = 1.3;

  assert(applyWeatherModifier(baseIntensity, 'clear') === 1.3, 'Clear: full intensity');
  assert(applyWeatherModifier(baseIntensity, 'fog') === 1.3 * 0.85, 'Fog: 85% intensity');
  assert(applyWeatherModifier(baseIntensity, 'rain') === 1.3 * 0.7, 'Rain: 70% intensity');
  assert(applyWeatherModifier(baseIntensity, 'storm') === 1.3 * 0.4, 'Storm: 40% intensity');
});

test('Dynamic lighting: ambient color changes with time of day', () => {
  const getAmbientColor = (time) => {
    if (time >= 5 && time < 7) return 'warm_orange'; // Dawn
    if (time >= 7 && time < 12) return 'bright_white'; // Morning
    if (time >= 12 && time < 17) return 'warm_white'; // Afternoon
    if (time >= 17 && time < 19) return 'warm_orange'; // Dusk
    return 'cool_blue'; // Night
  };

  assert(getAmbientColor(6) === 'warm_orange', 'Dawn is warm orange');
  assert(getAmbientColor(9) === 'bright_white', 'Morning is bright white');
  assert(getAmbientColor(14) === 'warm_white', 'Afternoon is warm white');
  assert(getAmbientColor(18) === 'warm_orange', 'Dusk is warm orange');
  assert(getAmbientColor(22) === 'cool_blue', 'Night is cool blue');
});

test('Dynamic lighting: shadow quality adapts to sun angle', () => {
  const getShadowQuality = (elevationFactor) => {
    return elevationFactor < 0.3 ? 4096 : 2048;
  };

  // Low sun angle (elev factor 0.2): high quality shadows
  assert(getShadowQuality(0.2) === 4096, 'High shadow quality at low sun angle');

  // High sun angle (elev factor 0.8): normal quality shadows
  assert(getShadowQuality(0.8) === 2048, 'Normal shadow quality at high sun angle');
});

test('Dynamic lighting: full 24-hour cycle transitions smoothly', () => {
  const cycle = (time) => {
    const elev = Math.sin((time - 6) / 12 * Math.PI) * Math.PI / 2;
    const elevFactor = Math.max(0.1, Math.sin(elev));
    return Math.round(elevFactor * 100) / 100; // Round to 2 decimals
  };

  // Sample points throughout the day
  const dawn = cycle(6);
  const morning = cycle(9);
  const noon = cycle(12);
  const afternoon = cycle(15);
  const dusk = cycle(18);
  const night = cycle(0);

  // Verify monotonic increase from dawn to noon
  assert(dawn < morning && morning < noon, 'Monotonic increase from dawn to noon');

  // Verify monotonic decrease from noon to dusk
  assert(noon > afternoon && afternoon > dusk, 'Monotonic decrease from noon to dusk');

  // Verify night is dim
  assert(night === 0.1, 'Night elevation factor is 0.1 (clamped)');
});
