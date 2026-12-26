export async function loadAisles(aisles, fetchSubject, { signal, timeoutMs = 8000 } = {}) {
  return Promise.all(aisles.map(async aisle => {
    if (signal?.aborted) return { ...aisle, books: [], unavailable: true };
    const controller = new AbortController();
    let timer;
    let cancel;
    const interrupted = new Promise((_, reject) => {
      cancel = () => { reject(new Error('Dibatalkan')); controller.abort(); };
      signal?.addEventListener('abort', cancel, { once: true });
      timer = setTimeout(() => { reject(new Error('Waktu habis')); controller.abort(); }, timeoutMs);
    });
    try {
      const books = await Promise.race([
        fetchSubject(aisle.subject, 96, { signal: controller.signal }), interrupted,
      ]);
      return { ...aisle, books };
    } catch {
      return { ...aisle, books: [], unavailable: true };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }));
}
