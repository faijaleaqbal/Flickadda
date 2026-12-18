let account = '';
let guest = false;
const listeners = new Set<() => void>();
export function subscribeAccount(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function currentAccount() { return account; }
export function isGuestAccount() { return guest; }
let values: Record<string, string> = {};
let serverValues: Record<string, string> = {};
let generation = 0;
let writes = Promise.resolve();
let failed = false;

export function initializeAccount(id: string, initial: Record<string, string>, isGuest = false) {
  generation += 1;
  account = id;
  guest = isGuest;
  values = isGuest ? {} : { ...initial };
  serverValues = { ...values };
  failed = false;
  for (const listener of listeners) listener();
}
export function accountRead(key: string) {
  if (!account || guest) return null;
  return values[key] ?? null;
}
export function selectionKey() { return 'moviedekho:selection:' + account; }
function enqueue(body: { key: string; value?: string; profile?: string; item?: string; title?: string }) {
  if (guest) return;
  const owner = account;
  const version = generation;
  writes = writes.then(async () => {
    if (failed || !owner || account !== owner || guest || version !== generation) return;
    const payload = JSON.stringify(body.value === undefined ? body : { ...body, previous: serverValues[body.key] ?? null });
    const result = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Account': owner },
      body: payload,
      keepalive: payload.length < 32000,
    });
    if (!result.ok) throw Error();
    if (version !== generation || body.value === undefined) return;
    const canonical = result.status === 200 ? (await result.json()).value : body.value;
    if (version !== generation || typeof canonical !== 'string') return;
    serverValues[body.key] = canonical;
    if (values[body.key] === body.value) values[body.key] = canonical;
  }).catch(() => {
    if (version !== generation) return;
    failed = true;
    window.dispatchEvent(new Event('account-save-failed'));
  });
}
export function accountWrite(key: string, value: string) {
  if (!account || guest) return;
  const previous = values[key] ?? null;
  if (previous === value) return;
  values[key] = value;
  enqueue({ key, value });
}
export function recordOpening(profile: string, item: string, title: string) {
  if (!account || guest) return;
  enqueue({ key: 'history', profile, item, title });
}
export function pendingWrites() { return writes; }


export async function accountWritesSucceeded(owner: string) {
  await pendingWrites();
  return account === owner && !guest && !failed;
}
