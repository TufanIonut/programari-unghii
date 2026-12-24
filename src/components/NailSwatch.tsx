/** O unghie vopsită în culoarea serviciului. Doar decor: numele e mereu scris lângă. */
export function NailSwatch({ color }: { color: string }) {
  return (
    <svg className="nail-swatch" viewBox="0 0 40 64" aria-hidden="true">
      <path d="M4 26C4 11 11 2 20 2s16 9 16 24v26c0 7-7 10-16 10S4 59 4 52Z" fill={color} />
      <path d="M11 25c0-8 3-13 7-15" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
