/** Return queue wait time in milliseconds from scheduledAt to startedAt, or null if unavailable. */
export function getQueueDelayMs(check) {
  if (!check?.scheduledAt || !check?.startedAt) return null;
  const delayMs = new Date(check.startedAt).getTime() - new Date(check.scheduledAt).getTime();
  return Number.isFinite(delayMs) ? delayMs : null;
}
