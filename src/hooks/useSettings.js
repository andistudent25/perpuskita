// hooks/useSettings.js — pengaturan perpustakaan yang selalu segar:
// mulai dari cache, lalu fetch tabel settings database saat mount
// dan dengarkan event perubahan, supaya UI tidak memakai cache basi
// (mis. masa pinjam lama) sesudah admin mengubah pengaturan.
import { useEffect, useState } from 'react';
import { cachedSettings, fetchSettings } from '../services/db.js';

export default function useSettings() {
  const [settings, setSettings] = useState(() => cachedSettings());
  useEffect(() => {
    let alive = true;
    fetchSettings()
      .then((fresh) => { if (alive && fresh) setSettings(fresh); })
      .catch(() => {});
    const onSettings = (event) => {
      if (event.detail) setSettings((prev) => ({ ...prev, ...event.detail }));
    };
    window.addEventListener('perpuskita-settings', onSettings);
    return () => {
      alive = false;
      window.removeEventListener('perpuskita-settings', onSettings);
    };
  }, []);
  return settings;
}
