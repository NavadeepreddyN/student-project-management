import React from 'react';

export default function Logo({ compact = false, onDark = false }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div
        style={{
          background: onDark ? '#ffffff' : 'transparent',
          padding: onDark ? '5px 10px' : 0,
          borderRadius: onDark ? 8 : 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <img
          src="/images/klu-logo.png"
          alt="KL University"
          style={{
            height: compact ? 28 : 34,
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </div>
    </div>
  );
}
