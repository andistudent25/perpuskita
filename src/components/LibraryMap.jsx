// ============================================================
// components/LibraryMap.jsx — denah perpustakaan dari atas.
// Rak tujuan buku berdenyut menyala, jalur titik-titik animasi
// menunjukkan jalan dari pintu masuk ke rak tersebut.
// Digambar dengan SVG supaya tajam di semua ukuran layar.
// ============================================================
import { shelfLocation } from '../services/location.js';

const ZONES = ['A', 'B', 'C', 'D'];

export default function LibraryMap({ book }) {
  const loc = shelfLocation(book);

  // Posisi tiap rak pada denah (koordinat SVG 640x400)
  function rackPos(zone, rack) {
    const zi = ZONES.indexOf(zone);
    const col = (rack - 1) % 3;
    const row = Math.floor((rack - 1) / 3);
    return { x: 70 + zi * 140 + col * 42, y: 90 + row * 120 };
  }
  const target = rackPos(loc.zone, loc.rack);
  const door = { x: 320, y: 372 };
  const aisleY = target.y + 78;

  return (
    <figure className="library-map">
      <svg viewBox="0 0 640 400" role="img"
        aria-label={`Denah perpustakaan, buku berada di ${loc.label}`}>
        {/* Lantai & dinding */}
        <rect x="10" y="10" width="620" height="380" rx="14" className="map-floor" />
        {/* Meja baca */}
        {[150, 320, 490].map((x) => (
          <g key={x}>
            <rect x={x - 52} y="292" width="104" height="34" rx="8" className="map-table" />
            <text x={x} y="314" textAnchor="middle" className="map-label">Meja Baca</text>
          </g>
        ))}
        {/* Jalur dari pintu ke rak tujuan */}
        <path
          d={`M ${door.x} ${door.y} L ${door.x} ${aisleY} L ${target.x + 17} ${aisleY} L ${target.x + 17} ${target.y + 62}`}
          className="map-path"
          fill="none"
        />
        {/* Semua rak */}
        {ZONES.map((zone) =>
          [1, 2, 3, 4, 5, 6].map((rack) => {
            const p = rackPos(zone, rack);
            const isTarget = zone === loc.zone && rack === loc.rack;
            return (
              <g key={`${zone}${rack}`}>
                {isTarget && (
                  <rect x={p.x - 7} y={p.y - 7} width="48" height="76" rx="10" className="map-target-pulse" />
                )}
                <rect x={p.x} y={p.y} width="34" height="62" rx="5"
                  className={isTarget ? 'map-rack map-rack-target' : 'map-rack'} />
                <text x={p.x + 17} y={p.y + 36} textAnchor="middle"
                  className={isTarget ? 'map-rack-label map-rack-label-target' : 'map-rack-label'}>
                  {zone}{rack}
                </text>
              </g>
            );
          }),
        )}
        {/* Label zona */}
        {ZONES.map((zone, zi) => (
          <text key={zone} x={70 + zi * 140 + 59} y="58" textAnchor="middle" className="map-zone">
            Zona {zone}
          </text>
        ))}
        {/* Pintu masuk & meja sirkulasi */}
        <rect x="268" y="362" width="104" height="20" rx="6" className="map-door" />
        <text x="320" y="376" textAnchor="middle" className="map-label-light">Pintu Masuk</text>
        <rect x="24" y="330" width="118" height="30" rx="8" className="map-desk" />
        <text x="83" y="349" textAnchor="middle" className="map-label">Sirkulasi</text>
        {/* Pin lokasi */}
        <g className="map-pin">
          <circle cx={target.x + 17} cy={target.y - 16} r="11" className="map-pin-dot" />
          <text x={target.x + 17} y={target.y - 11} textAnchor="middle" className="map-pin-icon"></text>
        </g>
      </svg>
      <figcaption>
        Buku ini ada di <strong>{loc.label}</strong>. Ikuti jalur titik-titik dari pintu masuk.
      </figcaption>
    </figure>
  );
}
