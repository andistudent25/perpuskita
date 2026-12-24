// ============================================================
// components/StatusViews.jsx — tiga tampilan status data:
// Loading (skeleton shimmer), Error (dengan retry), Empty.
// Syarat Tugas 3: state loading/error/empty wajib ada. (M11)
// ============================================================

// Skeleton: kartu bayangan berdenyut (shimmer) selama data dimuat,
// lebih enak dilihat daripada spinner saja.
export function LoadingSkeleton({ count = 8 }) {
  return (
    <div className="book-grid" aria-busy="true" aria-label="Memuat buku">
      {Array.from({ length: count }).map((_, i) => (
        <div className="skeleton-card" key={i} style={{ '--i': i }}>
          <div className="skeleton-cover shimmer" />
          <div className="skeleton-line shimmer" />
          <div className="skeleton-line short shimmer" />
          <div className="skeleton-button shimmer" />
        </div>
      ))}
    </div>
  );
}

// Error: pesan jelas + tombol "Coba Lagi" yang memanggil onRetry.
export function ErrorState({ message, onRetry }) {
  return (
    <div className="status-box status-error" role="alert">
      <p className="status-emoji" aria-hidden="true">!</p>
      <h2>Gagal memuat data</h2>
      <p>{message || 'Terjadi kesalahan jaringan.'}</p>
      <button type="button" className="btn btn-primary" onClick={onRetry}>
        Coba Lagi
      </button>
    </div>
  );
}

// Empty: data berhasil dimuat tapi hasilnya kosong.
export function EmptyState({ title, message }) {
  return (
    <div className="status-box">
      <p className="status-emoji" aria-hidden="true"></p>
      <h2>{title || 'Tidak ada hasil'}</h2>
      <p>{message || 'Coba kata kunci atau kategori lain.'}</p>
    </div>
  );
}
