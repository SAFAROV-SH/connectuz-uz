/** Yuklanayotgan paytdagi kulrang plashkalar — bo'sh ekran ko'rinmasin */

export function CardSkeleton() {
  return (
    <div className="skel-card">
      <div className="skeleton skel-img" />
      <div className="skel-body">
        <div className="skeleton skel-line" />
        <div className="skeleton skel-line w70" />
        <div className="skeleton skel-line w50" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 6, className = 'products-grid padded' }) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, i) => <CardSkeleton key={i} />)}
    </div>
  );
}

/** Savat qatorlari uchun */
export function RowSkeleton({ count = 3 }) {
  return (
    <div style={{ padding: '14px 16px' }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{
          background: '#fff', borderRadius: 16, padding: 14, marginBottom: 12,
          display: 'flex', gap: 12, boxShadow: 'var(--sh)',
        }}>
          <div className="skeleton" style={{ width: 90, height: 90, borderRadius: 12, flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton" style={{ height: 12, marginBottom: 8 }} />
            <div className="skeleton" style={{ height: 12, width: '70%', marginBottom: 12 }} />
            <div className="skeleton" style={{ height: 30, width: '55%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}
