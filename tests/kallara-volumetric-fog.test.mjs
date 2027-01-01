import { test } from 'node:test';
import { strict as assert } from 'node:assert';

test('Volumetric fog density varies with weather', () => {
  const getFogDensity = (weather) => {
    let baseDensity = 0.05;
    if (weather === 'fog') baseDensity = 0.15;
    else if (weather === 'rain') baseDensity = 0.08;
    else if (weather === 'storm') baseDensity = 0.12;
    return baseDensity;
  };

  assert(getFogDensity('clear') === 0.05, 'Clear weather: 0.05 density');
  assert(getFogDensity('fog') === 0.15, 'Fog weather: 0.15 density');
  assert(getFogDensity('rain') === 0.08, 'Rain weather: 0.08 density');
  assert(getFogDensity('storm') === 0.12, 'Storm weather: 0.12 density');
});

test('Volumetric fog density varies with time of day', () => {
  const getFogDensity = (baseD, timeOfDay) => {
    let density = baseD;
    const isDusk = timeOfDay >= 17 && timeOfDay < 19.5;
    const isNight = timeOfDay < 6 || timeOfDay > 19.5;

    if (isDusk) density *= 1.3;
    if (isNight) density *= 0.6;

    return Math.round(density * 1000) / 1000; // More precision
  };

  const base = 0.05;
  const almostEqual = (a, b, epsilon = 0.001) => Math.abs(a - b) < epsilon;

  // Clear weather variations
  assert(getFogDensity(base, 12) === 0.05, 'Noon: normal density');
  assert(almostEqual(getFogDensity(base, 18), base * 1.3), 'Dusk: 30% increase');
  assert(almostEqual(getFogDensity(base, 2), base * 0.6), 'Night: 40% decrease');
});

test('God rays intensity responds to sun elevation', () => {
  const getGodRaysIntensity = (timeOfDay) => {
    const isDay = timeOfDay >= 6 && timeOfDay <= 18;
    return isDay ? 0.3 : 0;
  };

  assert(getGodRaysIntensity(6) === 0.3, 'Dawn (6am): god rays enabled');
  assert(getGodRaysIntensity(12) === 0.3, 'Noon (12pm): god rays enabled');
  assert(getGodRaysIntensity(18) === 0.3, 'Dusk (6pm): god rays enabled');
  assert(getGodRaysIntensity(22) === 0, 'Night (10pm): god rays disabled');
  assert(getGodRaysIntensity(3) === 0, 'Midnight (3am): god rays disabled');
});

test('God rays attenuate with weather', () => {
  const applyWeatherToGodRays = (baseIntensity, weather) => {
    let intensity = baseIntensity;
    if (weather === 'storm') intensity *= 0;
    else if (weather === 'rain') intensity *= 0.3;
    else if (weather === 'fog') intensity *= 0.5;
    return intensity;
  };

  const base = 0.3;

  assert(applyWeatherToGodRays(base, 'clear') === 0.3, 'Clear: full intensity');
  assert(applyWeatherToGodRays(base, 'fog') === 0.15, 'Fog: 50% intensity');
  assert(applyWeatherToGodRays(base, 'rain') === 0.09, 'Rain: 30% intensity');
  assert(applyWeatherToGodRays(base, 'storm') === 0, 'Storm: no god rays');
});

test('Fog color matches time of day', () => {
  const getFogColor = (timeOfDay) => {
    const isNight = timeOfDay < 6 || timeOfDay > 19.5;
    const isDusk = timeOfDay >= 17 && timeOfDay < 19.5;

    if (isDusk) return 'orange';
    if (isNight) return 'dark_blue';
    return 'light_blue';
  };

  assert(getFogColor(12) === 'light_blue', 'Day: light blue fog');
  assert(getFogColor(18) === 'orange', 'Dusk: orange fog');
  assert(getFogColor(22) === 'dark_blue', 'Night: dark blue fog');
  assert(getFogColor(4) === 'dark_blue', 'Early morning: dark blue fog');
});
