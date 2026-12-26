export function validateProposal(form) {
  if (![form.judul, form.penulis, form.namaPengusul].every(value => String(value || '').trim())) {
    return 'Judul, penulis, dan nama pengusul wajib diisi.';
  }
  return '';
}

export function createProposalSubmitter(send) {
  let pending = false;
  return async form => {
    const error = validateProposal(form);
    if (error) throw new Error(error);
    if (pending) return { ignored: true };
    pending = true;
    try {
      const result = await send({ type: 'usulan-buku', ...form });
      if (result?.id == null) throw new Error('Konfirmasi usulan belum diterima.');
      return result;
    } finally {
      pending = false;
    }
  };
}

// Local updates happen after confirmation and must not change the send result.
export function updateProposalLocally(updates) {
  let complete = true;
  for (const update of updates) {
    try { update(); } catch { complete = false; }
  }
  return complete;
}
