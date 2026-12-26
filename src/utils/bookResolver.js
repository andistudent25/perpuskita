export function isCatalogBookId(id) {
  return typeof id === 'string' && /^\/works\/OL\d+W$/.test(id);
}

export function readCachedBook(id, selectedBook, session, local) {
  if (!id) return null;
  if (selectedBook?.id === id) return selectedBook;
  try {
    const cached = JSON.parse(session?.getItem('perpuskita-book:' + id) || 'null');
    if (cached?.id === id) return cached;
  } catch { /* Fall back to the local collection. */ }
  try {
    const books = JSON.parse(local?.getItem('perpuskita-custom-books') || '[]');
    return Array.isArray(books) ? books.find(item => String(item?.id) === id) || null : null;
  } catch { return null; }
}

export async function resolveBookDetail(id, fetchDetail, { signal, timeoutMs = 12000 } = {}) {
  if (!isCatalogBookId(id)) return { status: 'missing' };
  if (signal?.aborted) throw new Error('Permintaan dibatalkan');
  const controller = new AbortController();
  let timer;
  let cancel;
  const interruption = new Promise((_, reject) => {
    cancel = () => {
      reject(new Error('Permintaan dibatalkan'));
      controller.abort();
    };
    signal?.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => {
      reject(new Error('Waktu pemuatan habis'));
      controller.abort();
    }, timeoutMs);
  });
  try {
    const book = await Promise.race([fetchDetail(id, { signal: controller.signal }), interruption]);
    return { status: 'ready', book };
  } catch (error) {
    if (error.status === 404) return { status: 'missing' };
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
