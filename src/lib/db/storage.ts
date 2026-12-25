/**
 * Ask the browser to keep our data permanently (not evicted when the disk
 * fills up). Installed PWAs are usually granted this automatically.
 */
export async function requestPersistentStorage(): Promise<{ persisted: boolean; usageBytes?: number; quotaBytes?: number }> {
  if (typeof navigator === "undefined" || !navigator.storage) return { persisted: false };
  let persisted = false;
  try {
    persisted = (await navigator.storage.persisted?.()) ?? false;
    if (!persisted && navigator.storage.persist) persisted = await navigator.storage.persist();
  } catch {
    /* unsupported */
  }
  const est = await navigator.storage.estimate?.().catch(() => undefined);
  return { persisted, usageBytes: est?.usage, quotaBytes: est?.quota };
}
