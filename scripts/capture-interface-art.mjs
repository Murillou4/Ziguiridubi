// Draw at native resolution. The hotspots match --vale-world-cursor and --vale-menu-cursor.
import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const files = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const path = (d, fill, stroke = '#392b27', width = 1.4) => {
      const shape = new Path2D(d);
      ctx.lineJoin = 'round';
      ctx.fillStyle = fill;
      ctx.fill(shape);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(shape);
    };
    const png = () => canvas.toDataURL().split(',')[1];
    canvas.width = canvas.height = 32;
    path('M3 2L26 15L16 17L21 26L16 29L11 19L5 25Z', '#d99853');
    path('M5 5L21 14L12 15L6 21Z', '#fff1bb', '#714528', 1);
    path('M8 10L14 13L9 16Z', '#39736e', '#364945', 0.9);
    const menu = png();
    ctx.clearRect(0, 0, 32, 32);
    path('M15.5 4A11.5 11.5 0 1 1 15.4 4L15.5 7A8.5 8.5 0 1 0 15.6 7Z', '#f4c675');
    for (let i = 0; i < 4; i++) {
      ctx.translate(15.5, 15.5);
      ctx.rotate(Math.PI / 2);
      ctx.translate(-15.5, -15.5);
      path('M15.5 1L18 7L15.5 10L13 7Z', '#fff2bd', '#533525', 1.1);
    }
    path('M15.5 13L18 15.5L15.5 18L13 15.5Z', '#fff6ce');
    const world = png();
    canvas.width = canvas.height = 52;
    for (let side = 0; side < 4; side++) {
      ctx.translate(52, 0);
      ctx.rotate(Math.PI / 2);
      path('M0 0H52L40 12H12Z', '#815032', '#412d24', 1.5);
      path('M3 2H47L44 5H7Z', '#c08b54', '#9f6d42', 1);
      path('M10 7Q22 4 31 8L43 7M13 10L24 9', 'transparent', '#523122', 0.85);
    }
    for (let i = 0; i < 4; i++) {
      ctx.translate(52, 0);
      ctx.rotate(Math.PI / 2);
      path('M1 1H12L10 5V10H5L1 12Z', '#e2ae64', '#412e25', 1.1);
      path('M5 3L8 6L5 8L3 6Z', '#8c582c', '#fff2af', 0.9);
    }
    return { 'cursor-menu': menu, 'cursor-world': world, 'timber-frame': png() };
  });
  for (const [name, data] of Object.entries(files)) {
    await writeFile(new URL('../src/ui/assets/' + name + '.png', import.meta.url), Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
}
