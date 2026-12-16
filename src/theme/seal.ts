// Your surahs' gold (SEAL-2, SEAL-5; Revisely Dev): the colours of a sealed juz, a gold card and the Qur'an seal, the same in light
// and dark (the boards: ~/Documents/revisely-today-mocks/surah-map-dec3/round5). Text on gold is `ink`; gold text on the page is `lo`
// in light and `mid` in dark (each ≥ 4.5:1 on its ground).
export const SEAL_GOLD = {
  hi: '#FBE6AE',
  mid: '#E9BE62',
  lo: '#B98A34',
  top: '#F4D58C',
  ink: '#2A1A04',
  inkLine: 'rgba(42,26,4,0.35)',
  edge: '#7A5A1E',
  card: '#1A1103',
  frame: '#C99A45',
  frameSoft: 'rgba(233,190,98,0.5)',
  textSoft: 'rgba(244,213,140,0.8)',
  rowEdge: 'rgba(185,138,52,0.45)',
  quranInner: '#1A1003',
  nextOnLight: '#8F6200',
  face: { dark: '#0B0B0D', light: '#FAFAFB' },
} as const;
