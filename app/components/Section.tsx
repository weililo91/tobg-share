const SEC_LABEL = 'rgb(128,128,128)'

/** App 的全大寫小標（DS.secLabel）＋內容 */
export default function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ padding: '24px 16px 0' }}>
      <h2 style={{
        fontSize: 12, fontWeight: 600, color: SEC_LABEL,
        letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 8,
      }}>
        {title}
      </h2>
      {children}
    </section>
  )
}
