import { RESOURCES } from '../config/resources.ts';
import { createDefaultAudioSettings } from '../audio/AudioSettings.ts';
import { EventBus } from '../core/EventBus.ts';
import { createDefaultPlayer } from '../domain/PlayerState.ts';
import type { ResourceId, SavePayload } from '../domain/types.ts';
import { ContractSystem } from '../gameplay/ContractSystem.ts';
import { InventorySystem } from '../gameplay/InventorySystem.ts';
import { MAX_CLOUD_PAYLOAD_BYTES, type CloudRecord } from '../persistence/CloudSaveSync.ts';
import { cloudConfigured, connectAccountGateway } from '../persistence/FirebaseAccount.ts';
import { SaveService } from '../persistence/SaveService.ts';
import { createJourneyState } from './createJourneyState.ts';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const access = element('adminAccess');
const accessStatus = element('adminAccessStatus');
const account = element('adminAccount');
const login = element<HTMLButtonElement>('adminLogin');
const logout = element<HTMLButtonElement>('adminExit');
const workspace = element('adminWorkspace');
const lookup = element<HTMLFormElement>('playerLookup');
const onlineList = element<HTMLUListElement>('onlineGoogleList');
const onlineStatus = element('onlineGoogleStatus');
const uidInput = element<HTMLInputElement>('playerUid');
const result = element('adminResult');
const editor = element<HTMLFormElement>('playerEditor');
const revision = element('loadedRevision');
const resources = element<HTMLFieldSetElement>('adminResources');
const json = element<HTMLTextAreaElement>('playerPayload');
const backup = element<HTMLInputElement>('playerBackupFile');
const confirmation = element<HTMLDialogElement>('confirmSave');
const saves = new SaveService();
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const fields = new Map<ResourceId, HTMLInputElement>();
const contracts = new ContractSystem(new InventorySystem(), new EventBus());

let loaded: { uid: string; record: CloudRecord } | undefined;
let session = 0;
let busy = false;
let originalDraft = '';

function report(message: string, error = false): void {
  result.textContent = message;
  result.toggleAttribute('data-error', error);
}

function setBusy(value: boolean): void {
  busy = value;
  workspace.querySelectorAll<HTMLButtonElement>('button').forEach(button => { button.disabled = value; });
  uidInput.readOnly = json.readOnly = value;
  resources.disabled = value || !parseDraft();
}

function parseDraft(raw = json.value): SavePayload | null {
  try {
    const payload = saves.importFromJsonString(raw);
    const { storage } = payload.state;
    return [...fields.keys()].every(id => Number.isSafeInteger(storage[id]) && storage[id] >= 0) ? payload : null;
  } catch { return null; }
}

function syncFields(): void {
  const payload = parseDraft();
  resources.disabled = !payload || busy;
  for (const [id, input] of fields) input.value = payload ? String(payload.state.storage[id]) : '';
}

function showRecord(uid: string, record: CloudRecord): void {
  loaded = { uid, record };
  element('loadedUid').textContent = uid;
  revision.textContent = record.updatedAt
    ? `Revisão ${record.revision} · ${dateFormat.format(record.updatedAt)}`
    : `Revisão ${record.revision}`;
  const payload = parseDraft(record.payloadJson);
  json.value = payload ? JSON.stringify(payload, null, 2) : record.payloadJson;
  originalDraft = json.value;
  editor.hidden = false;
  syncFields();
}

for (const { id, name } of Object.values(RESOURCES)) {
  const label = document.createElement('label');
  label.textContent = name;
  const field = document.createElement('input');
  field.type = 'number';
  field.min = '0';
  field.max = String(Number.MAX_SAFE_INTEGER);
  field.step = '1';
  field.required = true;
  field.addEventListener('change', () => {
    const payload = parseDraft();
    if (!payload || !field.checkValidity()) return;
    payload.state.storage[id] = field.valueAsNumber;
    json.value = JSON.stringify(payload, null, 2);
  });
  label.append(field);
  element('adminResourceGrid').append(label);
  fields.set(id, field);
}

json.addEventListener('change', syncFields);
element('downloadPlayerBackup').addEventListener('click', () => {
  if (loaded) saves.downloadRaw(loaded.record.payloadJson,
    `ziguiridubi-${loaded.uid}-rev-${loaded.record.revision}.json`);
});
element('importPlayerBackup').addEventListener('click', () => backup.click());
backup.addEventListener('change', async () => {
  const file = backup.files?.[0];
  backup.value = '';
  if (!file || !loaded || busy) return;
  const target = loaded;
  try {
    const payload = parseDraft(await file.text());
    if (target !== loaded || busy) return;
    if (!payload) throw new Error();
    json.value = JSON.stringify(payload, null, 2);
    syncFields();
    report('Backup carregado no editor. Salve as alterações para atualizar a partida.');
  } catch {
    if (target === loaded && !busy) report('O arquivo JSON não contém uma partida válida.', true);
  }
});

async function main(): Promise<void> {
  if (!cloudConfigured) {
    accessStatus.textContent = 'O salvamento na nuvem está indisponível neste endereço.';
    return;
  }
  const gateway = await connectAccountGateway();
  let onlineTimer: ReturnType<typeof setTimeout> | undefined;
  let onlineSignature = '';

  async function refreshOnline(current: number): Promise<void> {
    try {
      if (document.hidden) return;
      const players = await gateway.listOnlinePlayers();
      if (current !== session) return;
      players.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.uid.localeCompare(b.uid));
      const signature = JSON.stringify(players);
      if (signature !== onlineSignature) {
        onlineList.replaceChildren(...players.map(({ name, uid }) => {
          const item = document.createElement('li');
          const button = document.createElement('button');
          const id = document.createElement('span');
          button.type = 'button';
          button.textContent = name;
          button.disabled = busy;
          id.className = 'admin-uid admin-muted';
          id.textContent = uid;
          button.append(id);
          button.addEventListener('click', () => {
            uidInput.value = uid;
            lookup.requestSubmit();
          });
          item.append(button);
          return item;
        }));
        onlineSignature = signature;
      }
      const status = players.length === 0 ? 'Nenhum jogador conectado com Google está online.'
        : players.length === 1 ? '1 jogador online' : `${players.length} jogadores online`;
      if (onlineStatus.textContent !== status) onlineStatus.textContent = status;
    } catch {
      if (current !== session) return;
      onlineSignature = '';
      onlineList.replaceChildren();
      onlineStatus.textContent = 'Não foi possível consultar os jogadores online. Tentando novamente em instantes.';
    } finally {
      if (current === session) onlineTimer = setTimeout(() => void refreshOnline(current), 30_000);
    }
  }

  gateway.observe(async identity => {
    const current = ++session;
    clearTimeout(onlineTimer);
    onlineSignature = '';
    onlineList.replaceChildren();
    onlineStatus.textContent = 'Consultando jogadores online…';
    loaded = undefined;
    json.value = '';
    uidInput.value = '';
    workspace.hidden = editor.hidden = true;
    setBusy(false);
    report('');
    access.hidden = false;
    account.textContent = identity?.name ?? '';
    account.hidden = logout.hidden = !identity;
    login.hidden = Boolean(identity);
    if (!identity) {
      accessStatus.textContent = gateway.redirectError ? 'O login foi interrompido. Tente novamente.'
        : 'Entre com a conta Google autorizada.';
      return;
    }
    accessStatus.textContent = 'Verificando permissão de administrador…';
    try {
      const authorized = await gateway.isAdmin(identity.uid);
      if (current !== session) return;
      workspace.hidden = !authorized;
      access.hidden = authorized;
      accessStatus.textContent = 'Esta conta não tem acesso ao painel.';
      if (authorized) void refreshOnline(current);
    } catch {
      if (current === session) accessStatus.textContent = 'Não foi possível verificar o acesso. Recarregue a página para tentar novamente.';
    }
  });

  login.addEventListener('click', async () => {
    login.disabled = true;
    try { await gateway.signIn(); }
    catch { accessStatus.textContent = 'O login não foi concluído. Tente novamente.'; }
    finally { login.disabled = false; }
  });
  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try { await gateway.signOut(); }
    catch {
      const message = 'Não foi possível sair da conta. Tente novamente.';
      if (workspace.hidden) accessStatus.textContent = message;
      else report(message, true);
    } finally { logout.disabled = false; }
  });

  lookup.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || workspace.hidden) return;
    const uid = uidInput.value.trim();
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || /^__.*__$/.test(uid)) {
      report('Cole o ID que aparece no menu Salvar do jogador.', true);
      return;
    }
    if (loaded && json.value !== originalDraft && !window.confirm('Descartar as alterações que ainda não foram salvas?')) {
      uidInput.value = loaded.uid;
      return;
    }
    const current = session;
    loaded = undefined;
    editor.hidden = true;
    setBusy(true);
    report('Buscando partida…');
    try {
      const record = await gateway.read(uid);
      if (current !== session) return;
      if (record) showRecord(uid, record);
      report(record ? '' : 'Nenhuma partida na nuvem encontrada para esse ID.');
      if (record) element('loadedUid').focus();
      else result.focus();
    } catch {
      if (current === session) report('Não foi possível buscar a partida. Verifique a conexão e a permissão da sua conta.', true);
    } finally {
      if (current === session) setBusy(false);
    }
  });

  function confirmSave(reset: boolean): void {
    if (!loaded || busy || workspace.hidden) return;
    const payload = reset ? saves.buildSavePayload(createJourneyState(contracts), createDefaultPlayer(),
      parseDraft(loaded.record.payloadJson)?.audio ?? createDefaultAudioSettings()) : parseDraft();
    if (!payload) {
      report('Revise o JSON da partida. As quantidades do armazém devem ser inteiros a partir de zero.', true);
      return;
    }
    const payloadJson = JSON.stringify({ ...payload, timestamp: Date.now() });
    if (new TextEncoder().encode(payloadJson).length > MAX_CLOUD_PAYLOAD_BYTES) {
      report('A partida excede o limite de 128 KB.', true);
      return;
    }
    const target = loaded;
    const current = session;
    element('confirmPlayer').textContent = target.uid;
    element('confirmTitle').textContent = reset ? 'Zerar o progresso deste jogador?' : 'Atualizar partida na nuvem?';
    element('confirmReset').hidden = !reset;
    confirmation.returnValue = 'cancel';
    confirmation.addEventListener('close', async () => {
      if (confirmation.returnValue !== 'confirm' || current !== session || target !== loaded) return;
      setBusy(true);
      report('Salvando alterações…');
      try {
        const update = await gateway.writeAdmin(target.uid, target.record.revision, payloadJson, crypto.randomUUID());
        if (current !== session) return;
        if ('saved' in update) {
          showRecord(target.uid, update.saved);
          report(reset ? 'Progresso zerado na nuvem.' : 'Partida atualizada na nuvem.');
        } else {
          report('A partida mudou desde a consulta. Baixe o backup se precisar e busque o ID novamente antes de salvar.', true);
        }
      } catch {
        if (current === session) report('Não foi possível salvar. Verifique a conexão e a permissão da sua conta.', true);
      } finally {
        if (current === session) setBusy(false);
      }
    }, { once: true });
    confirmation.showModal();
  }
  element('resetPlayer').addEventListener('click', () => confirmSave(true));
  editor.addEventListener('submit', event => {
    event.preventDefault();
    confirmSave(false);
  });
}

void main().catch(() => {
  accessStatus.textContent = 'Não foi possível conectar ao painel. Recarregue a página para tentar novamente.';
});
