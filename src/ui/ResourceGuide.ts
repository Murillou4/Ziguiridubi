import { MACHINE_RECIPES } from '../config/machines.ts';
import { RESOURCES } from '../config/resources.ts';
import type { ResourceId } from '../domain/types.ts';
import { resourceIcon } from './resource-icon.ts';

const SOURCES = {
  wood: 'Corte carvalhos na Clareira do Vale.',
  stone: 'Quebre rochas de ardósia na Clareira do Vale.',
  ironOre: 'Minere veios na Colina de Ferro, do outro lado da ponte leste. A ferramenta precisa de poder 2.',
  steamCore: 'Complete a expedição Vila das Nuvens no Dirigível. O envio custa 12 tábuas e 6 pedras e rende 1 Núcleo de Vapor.',
  etherCryst: 'Minere cristais na Ilha de Cristal com uma ferramenta de poder 3 ou complete a expedição Arquipélago de Cristal no Dirigível.',
  skyOre: 'Minere veios de Minério Celeste na Fronteira Etérea com uma ferramenta de poder 3.',
  etherFiber: 'Colete nas Tramas Etéreas da Fronteira Etérea com uma ferramenta de poder 3.',
  relic: 'Complete a expedição Cidadela Celeste no Dirigível. O envio custa 6 engrenagens e 3 cristais etéreos.',
  blueprints: 'Entregue pedidos em Mercador → Contratos. Carpintaria da Vila pede 8 tábuas e 6 madeiras e dá 1 Planta Técnica. Muralha do Jardim pede 12 pedras e 6 tábuas e também dá 1.',
  coins: 'Venda materiais na banca do Mercador, entregue contratos ou complete expedições no Dirigível.'
} satisfies Record<Exclude<ResourceId, typeof MACHINE_RECIPES[keyof typeof MACHINE_RECIPES]['outputResource']>, string>;

function getSource(resource: ResourceId): string {
  const recipe = Object.values(MACHINE_RECIPES).find(entry => entry.outputResource === resource);
  if (recipe) {
    const ingredients = Object.entries(recipe.inputs)
      .map(([id, amount]) => `${amount} × ${RESOURCES[id as ResourceId].name}`)
      .join(' + ');
    return `Produza na máquina ${recipe.name} usando ${ingredients}.`;
  }

  return SOURCES[resource as keyof typeof SOURCES];
}

export function initResourceGuide(): void {
  if (document.getElementById('resourceGuide')) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'resourceGuide';
  dialog.className = 'resource-guide';
  dialog.setAttribute('aria-labelledby', 'resourceGuideTitle');
  dialog.innerHTML = `
    <h2 id="resourceGuideTitle">Como conseguir</h2>
    <div class="resource-guide-item"></div>
    <p></p>
    <form method="dialog"><button type="submit" autofocus>Fechar</button></form>
  `;
  const item = dialog.querySelector<HTMLDivElement>('.resource-guide-item')!;
  const description = dialog.querySelector<HTMLParagraphElement>('p')!;
  document.body.append(dialog);

  window.addEventListener('keydown', event => {
    if (dialog.open && event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      dialog.close();
    }
  }, true);

  document.addEventListener('click', event => {
    if (!event.ctrlKey || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>(
      '[data-resource-guide], [data-resource], .material-count, [data-fleet-cost], [data-project-material]'
    );
    const icon = target?.querySelector<HTMLElement>('[data-resource-guide]');
    const resource = (target?.dataset.resourceGuide ?? target?.dataset.resource ?? icon?.dataset.resourceGuide) as ResourceId;
    if (!Object.hasOwn(RESOURCES, resource)) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    item.innerHTML = resourceIcon(resource, true);
    item.append(RESOURCES[resource].name);
    description.textContent = getSource(resource);
    if (!dialog.open) dialog.showModal();
  }, true);
}
