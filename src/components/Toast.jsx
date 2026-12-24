// ============================================================
// components/Toast.jsx — notifikasi kecil di bawah layar.
// Muncul dengan animasi geser-naik, hilang sendiri setelah
// beberapa detik (diatur App.jsx dengan setTimeout).
// ============================================================

export default function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>
  );
}
