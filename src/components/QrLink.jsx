import { useState } from 'react';

export default function QrLink({ url, imageUrl }) {
  const [failed, setFailed] = useState(false);
  return <>
    <p className="center">
      {failed ? <span role="status">QR belum tersedia. Buka tautan di bawah.</span> : <img
        className="demo-qr"
        src={imageUrl || `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(url)}`}
        alt="QR code menuju website PerpusKita"
        width="200"
        height="200"
        loading="lazy"
        onError={() => setFailed(true)}
      />}
    </p>
    <p className="center book-meta"><a href={url}>{url}</a></p>
  </>;
}
