export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  if (Number.isNaN(then)) return '';
  const diffSec = Math.floor((now - then) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return formatDate(dateStr);
}

export function getStatusMeta(status) {
  const map = {
    approved: { label: 'Approved', variant: 'success' },
    submitted: { label: 'Submitted', variant: 'info' },
    under_review: { label: 'Under Review', variant: 'warning' },
    in_progress: { label: 'In Progress', variant: 'info' },
    revision_requested: { label: 'Revision Requested', variant: 'danger' },
    not_started: { label: 'Not Started', variant: 'neutral' },
  };
  return map[status] || { label: status || 'Pending', variant: 'neutral' };
}

export function getPriorityMeta(priority) {
  const map = {
    critical: { label: 'Critical', variant: 'danger' },
    high: { label: 'High', variant: 'warning' },
    medium: { label: 'Medium', variant: 'info' },
    low: { label: 'Low', variant: 'neutral' },
    urgent: { label: 'Urgent', variant: 'danger' },
    important: { label: 'Important', variant: 'warning' },
    normal: { label: 'Normal', variant: 'neutral' },
  };
  return map[priority] || { label: priority || 'Normal', variant: 'neutral' };
}

export function computeGradeFromPct(pct) {
  if (pct >= 90) return 'O';
  if (pct >= 80) return 'A+';
  if (pct >= 70) return 'A';
  if (pct >= 60) return 'B+';
  if (pct >= 50) return 'B';
  if (pct >= 40) return 'C';
  return 'F';
}

export function parseTechTags(techStr) {
  if (!techStr) return [];
  return techStr
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 5);
}
