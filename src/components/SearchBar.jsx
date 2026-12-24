// ============================================================
// components/SearchBar.jsx — kolom pencarian terkendali
// (controlled input, materi M9). Submit form memicu onSearch.
// ============================================================
import { useState } from 'react';

export default function SearchBar({ onSearch }) {
  const [keyword, setKeyword] = useState('');

  function handleSubmit(e) {
    e.preventDefault(); // cegah halaman reload
    onSearch(keyword.trim());
  }

  return (
    <form className="search-bar" onSubmit={handleSubmit} role="search">
      <label className="sr-only" htmlFor="search-input">
        Cari judul atau penulis buku
      </label>
      <input
        id="search-input"
        type="search"
        placeholder="Cari judul atau penulis… mis. javascript"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
      />
      <button type="submit" className="btn btn-primary">
        Cari
      </button>
    </form>
  );
}
