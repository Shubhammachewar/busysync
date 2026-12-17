import React from 'react';

// Layout-preserving skeleton loader shown while lazy route chunks download
const PageLoader = () => (
  <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', minHeight: '65vh' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
      <div className="bs-skel" style={{ width: '220px', height: '28px', borderRadius: '8px' }} />
      <div className="bs-skel" style={{ width: '140px', height: '32px', borderRadius: '8px' }} />
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bs-skel" style={{ height: '92px', borderRadius: '14px' }} />
      ))}
    </div>
    <div className="bs-skel" style={{ flex: 1, minHeight: '260px', borderRadius: '16px' }} />
    <style>{`
      .bs-skel {
        background: linear-gradient(90deg, rgba(148,163,184,0.12) 25%, rgba(148,163,184,0.22) 50%, rgba(148,163,184,0.12) 75%);
        background-size: 200% 100%;
        animation: bsShimmer 1.3s ease-in-out infinite;
      }
      @keyframes bsShimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
    `}</style>
  </div>
);

export default PageLoader;
