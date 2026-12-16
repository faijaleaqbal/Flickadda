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
let writes = Promise.resolve();
let failed = false;

export function initializeAccount(id: string, initial: Record<string, string>, isGuest = false) {
  account = id;
  guest = isGuest;
  values = isGuest ? {} : { ...initial };
  failed = false;
  for (const listener of listeners) listener();
}
export function accountRead(key: string) {
  if (!account || guest) return null;
  return values[key] ?? null;
}
export function selectionKey() { return 'moviedekho:selection:' + account; }
function enqueue(body: object) {
  if (guest) return;
  const owner = account;
  writes = writes.then(async () => {
    if (failed || !owner || account !== owner || guest) return;
    const payload = JSON.stringify(body);
    const result = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Account': owner },
      body: payload,
      keepalive: payload.length < 32000,
    });
    if (!result.ok) throw Error();
  }).catch(() => {
    failed = true;
    window.dispatchEvent(new Event('account-save-failed'));
  });
}
export function accountWrite(key: string, value: string) {
  if (!account || guest) return;
  const previous = values[key] ?? null;
  if (previous === value) return;
  values[key] = value;
  enqueue({ key, value, previous });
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
