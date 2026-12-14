export function nextOccurrence(due, repeat, now = new Date()) {
  const old = new Date(due),
    current = new Date(now);
  if (!['daily', 'weekly', 'monthly'].includes(repeat) || !Number.isFinite(old.getTime())) {
    return null;
  }
  if (repeat === 'daily' || repeat === 'weekly') {
    const period = (repeat === 'daily' ? 1 : 7) * 86400000;
    return new Date(old.getTime() + period * Math.max(1, Math.floor((current - old) / period) + 1));
  }
  const day = old.getUTCDate();
  let y = old.getUTCFullYear(),
    m = old.getUTCMonth();
  for (let n = 0; n < 1200; n++) {
    m++;
    if (m === 12) {
      m = 0;
      y++;
    }
    const max = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(),
      d = new Date(
        Date.UTC(
          y,
          m,
          Math.min(day, max),
          old.getUTCHours(),
          old.getUTCMinutes(),
          old.getUTCSeconds()
        )
      );
    if (d > current) {
      return d;
    }
  }
  return null;
}
