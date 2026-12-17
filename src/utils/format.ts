const pad = (value: number) => String(value).padStart(2, '0');

/** Zaman damgasını "18.12.2026 14:05" biçiminde yazar. */
export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  return (
    `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** ISO tarihini "18.12.2026" biçiminde yazar; çözümlenemezse girdiyi döndürür. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function formatLatency(ms: number | undefined): string {
  return ms === undefined ? '—' : `${ms} ms`;
}
