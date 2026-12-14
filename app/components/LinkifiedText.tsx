/** 純文字，http(s) 網址變成可點的連結（比照 App 的 LinkifiedText）。 */
const URL_RE = /(https?:\/\/[^\s<>"'，。、）)】]+)/g

export default function LinkifiedText({ text, style }: { text: string; style?: React.CSSProperties }) {
  const parts = text.split(URL_RE)
  return (
    <p style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', ...style }}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noopener noreferrer"
             style={{ color: '#FF9500', textDecoration: 'underline' }}>
            {part}
          </a>
        ) : (
          part
        )
      )}
    </p>
  )
}
