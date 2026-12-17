/**
 * Sınırlı eşzamanlılıkla iş kuyruğu çalıştırır.
 *
 * Yüzlerce soketi aynı anda açmak mobil işletim sistemlerinde dosya
 * tanımlayıcı sınırına takılır; bu yüzden işler `limit` kadar "işçi"
 * tarafından sırayla tüketilir. `signal` iptal edilirse kuyrukta bekleyen
 * işler başlatılmaz.
 */
export async function runPool<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
  options: { signal?: AbortSignal; onResult?: (result: R, index: number) => void } = {},
): Promise<R[]> {
  const { signal, onResult } = options;
  const results: R[] = [];
  let next = 0;

  const runWorker = async () => {
    while (next < items.length && !signal?.aborted) {
      const index = next++;
      const result = await worker(items[index], index);
      results[index] = result;
      if (!signal?.aborted) onResult?.(result, index);
    }
  };

  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, runWorker);
  await Promise.all(workers);
  return results.filter((result) => result !== undefined);
}
