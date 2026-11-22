export type WarehouseArt = 'illustrated' | 'classic';

const PREFERENCE_KEY = 'oficina-do-vale:warehouse-art-override';
const warehouseImage = typeof Image === 'undefined' ? undefined : new Image();
if (warehouseImage) {
  warehouseImage.src = new URL('./assets/valley-warehouse-illustrated.webp', import.meta.url).href;
}

function initialArt(): WarehouseArt {
  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(PREFERENCE_KEY) === 'illustrated') return 'illustrated';
  } catch {
    // O seletor ainda funciona durante a sessão sem armazenamento local.
  }
  return 'classic';
}

let art = initialArt();

export function getWarehouseArt(): WarehouseArt {
  return art;
}

export function setWarehouseArt(next: WarehouseArt): void {
  art = next;
  try {
    window.localStorage.setItem(PREFERENCE_KEY, next);
  } catch {
    // O visual já foi atualizado para a sessão atual.
  }
}

export function onWarehouseIllustrationLoad(redraw: () => void): void {
  if (warehouseImage && !warehouseImage.complete) {
    warehouseImage.addEventListener('load', redraw, { once: true });
  }
}

const WAREHOUSE_SCALE = .232;
const SHELL = { x: 2, y: 2, width: 409, height: 371, doorCenterX: 184 };
const LEAF = { x: 414, y: 2, width: 110, height: 193 };
const ENTRANCE = { left: -15.55, top: -37.6, width: 31.1, height: 29.2 };
const LEAF_WIDTH = LEAF.width * ENTRANCE.height / LEAF.height;

/** Usa a entrada do atlas como máscara para as duas folhas deslizantes. */
export function drawIllustratedWarehouse(ctx: CanvasRenderingContext2D, opening: number): boolean {
  if (!warehouseImage?.complete || !warehouseImage.naturalWidth) return false;

  ctx.drawImage(warehouseImage, SHELL.x, SHELL.y, SHELL.width, SHELL.height,
    -SHELL.doorCenterX * WAREHOUSE_SCALE, -SHELL.height * WAREHOUSE_SCALE,
    SHELL.width * WAREHOUSE_SCALE, SHELL.height * WAREHOUSE_SCALE);

  if (opening >= 1) return true;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ENTRANCE.left, ENTRANCE.top, ENTRANCE.width, ENTRANCE.height);
  ctx.clip();
  const leafX = -LEAF_WIDTH - opening * ENTRANCE.width / 2;
  ctx.drawImage(warehouseImage, LEAF.x, LEAF.y, LEAF.width, LEAF.height,
    leafX, ENTRANCE.top, LEAF_WIDTH, ENTRANCE.height);
  ctx.scale(-1, 1);
  ctx.drawImage(warehouseImage, LEAF.x, LEAF.y, LEAF.width, LEAF.height,
    leafX, ENTRANCE.top, LEAF_WIDTH, ENTRANCE.height);
  ctx.restore();
  return true;
}
