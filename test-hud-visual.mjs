import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1920, height: 1080 } });

try {
  console.log('Loading game...');
  await page.goto('http://localhost:3000/Kairo/kallara/', { waitUntil: 'networkidle', timeout: 30000 });
  
  await page.waitForSelector('#kallara-canvas', { timeout: 15000 });
  console.log('✓ Game loaded');
  
  // Wait for game to initialize
  await page.waitForTimeout(5000);
  
  // Take initial screenshot
  await page.screenshot({ path: '/tmp/hud-initial.png' });
  console.log('✓ Screenshot 1 (t=0s) saved');
  
  // Get stats at t=0
  const stats0 = await page.textContent('#kallara-stats');
  console.log('T=0s Stats:', stats0);
  
  // Wait 20 seconds
  await page.waitForTimeout(20000);
  
  // Take screenshot after depletion
  await page.screenshot({ path: '/tmp/hud-20s.png' });
  console.log('✓ Screenshot 2 (t=20s) saved');
  
  const stats20 = await page.textContent('#kallara-stats');
  console.log('T=20s Stats:', stats20);
  
  await browser.close();
  console.log('\n✓ Test complete');
} catch (e) {
  console.error('Error:', e.message);
  await browser.close();
  process.exit(1);
}
