export async function withRequestTimeout(run, { signal, timeoutMs = 12000 } = {}) {
  if (signal?.aborted) throw new Error('Permintaan dibatalkan');
  const controller = new AbortController();
  let timer;
  let cancel;
  const interruption = new Promise((_, reject) => {
    cancel = () => { reject(new Error('Permintaan dibatalkan')); controller.abort(); };
    signal?.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => { reject(new Error('Waktu pemuatan habis. Silakan coba lagi.')); controller.abort(); }, timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve().then(() => run(controller.signal)), interruption]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
