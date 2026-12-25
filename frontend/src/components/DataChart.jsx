import React from 'react';

/**
 * Pure SVG executive charts styled strictly in the crisp white/slate palette.
 */

export function PerformanceLineChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
        No graded evaluations yet. Trend will appear once faculty evaluates a submission.
      </div>
    );
  }

  const width = 560;
  const height = 190;
  const padX = 36;
  const padY = 22;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = data.map((d, i) => {
    const x = data.length === 1 ? width / 2 : padX + (i / (data.length - 1)) * innerW;
    const clamped = Math.max(0, Math.min(100, Number(d.percentage) || 0));
    const y = padY + innerH - (clamped / 100) * innerH;
    return { ...d, x, y, value: clamped };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${padY + innerH} L ${points[0].x} ${padY + innerH} Z`
      : '';

  const gridLines = [0, 25, 50, 75, 100];

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="kluAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8e1b24" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#8e1b24" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {gridLines.map((val) => {
          const y = padY + innerH - (val / 100) * innerH;
          return (
            <g key={val}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#e7e4e0" strokeWidth="1" />
              <text x={padX - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#68707d" fontFamily="JetBrains Mono, monospace">
                {val}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#kluAreaGrad)" />}
        {points.length > 1 && (
          <path d={linePath} fill="none" stroke="#8e1b24" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        )}

        {points.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="4" fill="#ffffff" stroke="#8e1b24" strokeWidth="2" />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              fontSize="10"
              fill="#0f172a"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {p.value.toFixed(0)}%
            </text>
            <text
              x={p.x}
              y={height - 4}
              textAnchor="middle"
              fontSize="10"
              fill="#64748b"
              fontFamily="JetBrains Mono, monospace"
            >
              {p.project_code?.replace('PRJ-2026-', 'P') || p.date}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function RubricBarChart({ rubric = {} }) {
  const rows = [
    { key: 'code_quality', label: 'Code Quality', color: '#3b5b82' },
    { key: 'architecture', label: 'Architecture', color: '#2a7a54' },
    { key: 'documentation', label: 'Documentation', color: '#64748b' },
    { key: 'innovation', label: 'Innovation', color: '#9e6b1d' },
    { key: 'timeliness', label: 'Timeliness', color: '#456f68' },
  ];

  return (
    <div className="chart-box">
      {rows.map((r) => {
        const val = Number(rubric[r.key] || 0);
        const pct = Math.min(100, (val / 20) * 100);
        return (
          <div key={r.key} className="bar-row">
            <span className="text-secondary" style={{ fontWeight: 500 }}>
              {r.label}
            </span>
            <div className="bar-track">
              <div className="bar-fill" style={{ width: `${pct}%`, background: r.color }} />
            </div>
            <span className="mono" style={{ textAlign: 'right', fontSize: 12, color: 'var(--text-primary)' }}>
              {val.toFixed(1)}/20
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function StatusDonutChart({ breakdown = {} }) {
  const segments = [
    { key: 'approved', label: 'Approved', color: '#2a7a54' },
    { key: 'submitted', label: 'Submitted', color: '#3b5b82' },
    { key: 'in_progress', label: 'In Progress', color: '#7891b0' },
    { key: 'revision_requested', label: 'Needs Revision', color: '#a63a3a' },
    { key: 'not_started', label: 'Not Started', color: '#cbd5e1' },
  ].map((s) => ({
    ...s,
    value: Number(breakdown[s.key] || 0) + (s.key === 'submitted' ? Number(breakdown.under_review || 0) : 0),
  }));

  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-layout">
      <div style={{ position: 'relative', width: 136, height: 136, flexShrink: 0 }}>
        <svg viewBox="0 0 136 136" width="136" height="136">
          <circle cx="68" cy="68" r={radius} fill="none" stroke="#edf0f4" strokeWidth="14" />
          {total > 0 &&
            segments.map((s) => {
              if (s.value === 0) return null;
              const dash = (s.value / total) * circumference;
              const currOffset = offset;
              offset += dash;
              return (
                <circle
                  key={s.key}
                  cx="68"
                  cy="68"
                  r={radius}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-currOffset}
                  transform="rotate(-90 68 68)"
                />
              );
            })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span className="mono" style={{ fontSize: 22, fontWeight: 600, color: 'var(--text-primary)' }}>
            {total}
          </span>
          <span style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Assigned
          </span>
        </div>
      </div>

      <div className="donut-legend">
        {segments.map((s) => (
          <div key={s.key} className="legend-item">
            <span className="legend-left">
              <span className="legend-swatch" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="mono" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
              {s.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function GradeDistributionChart({ distribution = {} }) {
  const grades = ['O', 'A+', 'A', 'B+', 'B', 'C', 'F'];
  const maxVal = Math.max(1, ...grades.map((g) => Number(distribution[g] || 0)));

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, height: 160, paddingTop: 18 }}>
      {grades.map((g) => {
        const val = Number(distribution[g] || 0);
        const hPct = (val / maxVal) * 100;
        const barColor =
          g === 'O' || g === 'A+'
            ? '#2a7a54'
            : g === 'A' || g === 'B+'
              ? '#3b5b82'
              : g === 'B' || g === 'C'
                ? '#9e6b1d'
                : '#a63a3a';
        return (
          <div
            key={g}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              height: '100%',
              justifyContent: 'flex-end',
            }}
          >
            <span className="mono" style={{ fontSize: 11, color: val ? 'var(--text-primary)' : 'var(--text-subtle)' }}>
              {val}
            </span>
            <div style={{ width: '100%', maxWidth: 38, height: 104, display: 'flex', alignItems: 'flex-end', background: '#edf0f4', borderRadius: 4, overflow: 'hidden' }}>
              <div
                style={{
                  width: '100%',
                  height: `${val ? Math.max(8, hPct) : 0}%`,
                  background: barColor,
                  borderRadius: '4px 4px 0 0',
                  transition: 'height 320ms ease',
                }}
              />
            </div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
              {g}
            </span>
          </div>
        );
      })}
    </div>
  );
}
