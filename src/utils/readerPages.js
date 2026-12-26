export function splitIntoPages(raw, size = 260) {
  const words = String(raw || '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean);
  const pages = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length > size && current) {
      pages.push(current.trim());
      current = word;
    } else {
      current += ' ' + word;
    }
  }
  if (current.trim()) pages.push(current.trim());
  return pages;
}
