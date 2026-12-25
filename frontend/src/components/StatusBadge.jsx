import React from 'react';
import { getPriorityMeta, getStatusMeta } from '../utils/formatters';

export function StatusBadge({ status }) {
  const meta = getStatusMeta(status);
  return (
    <span className={`badge badge-${meta.variant}`}>
      <span className="badge-dot" />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const meta = getPriorityMeta(priority);
  return (
    <span className={`badge badge-${meta.variant}`}>
      {meta.label}
    </span>
  );
}

export function GradeChip({ grade }) {
  if (!grade || grade === '—') {
    return <span className="text-muted mono" style={{ fontSize: 12 }}>—</span>;
  }
  return <span className="grade-chip">{grade}</span>;
}
