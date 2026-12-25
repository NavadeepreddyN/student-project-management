import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import AppLayout from '../components/AppLayout';
import Drawer from '../components/Drawer';
import EmptyState from '../components/EmptyState';
import Modal from '../components/Modal';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import { GradeChip, PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { PerformanceLineChart, RubricBarChart } from '../components/DataChart';
import { formatDate, formatRelativeTime, parseTechTags } from '../utils/formatters';
import { CATEGORIES, evaluatePasswordStrength, isValidGithubUrl } from '../utils/validators';
import {
  IconAlertCircle,
  IconAward,
  IconBarChart,
  IconCalendar,
  IconCheck,
  IconClock,
  IconExternalLink,
  IconFolder,
  IconGitBranch,
  IconGithub,
  IconGrid,
  IconMegaphone,
  IconMessage,
  IconSearch,
  IconSend,
  IconUpload,
  IconUser,
} from '../components/Icons';

export default function StudentDashboard() {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dashboard, setDashboard] = useState(null);

  // Filters
  const [projectSearch, setProjectSearch] = useState('');
  const [projectStatus, setProjectStatus] = useState('all');

  // Active drawer / modals
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(null);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitTarget, setSubmitTarget] = useState(null);
  const [commentText, setCommentText] = useState('');
  const [busy, setBusy] = useState(false);

  // GitHub submission form
  const [submitMode, setSubmitMode] = useState('new'); // 'assigned' | 'new'
  const [subForm, setSubForm] = useState({
    title: '',
    category: 'Full Stack',
    tech_stack: '',
    github_url: '',
    branch_name: 'main',
    commit_hash: '',
    live_demo_url: '',
    summary: '',
    challenges: '',
    self_rating: 8,
  });
  const [subError, setSubError] = useState('');

  // Profile form
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    github_username: '',
    specialization: '',
    linkedin_url: '',
    portfolio_url: '',
    bio: '',
  });

  // Change password form
  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwdError, setPwdError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/student/dashboard/');
      setDashboard(data);
    } catch (err) {
      setError(err.message || 'Could not load student dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || '',
        phone: user.phone || '',
        github_username: user.github_username || '',
        specialization: user.student_profile?.specialization || '',
        linkedin_url: user.student_profile?.linkedin_url || '',
        portfolio_url: user.student_profile?.portfolio_url || '',
        bio: user.bio || '',
      });
    }
  }, [user]);

  const assignments = dashboard?.assignments || [];
  const metrics = dashboard?.metrics || {};
  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) || null,
    [assignments, selectedAssignmentId]
  );

  const allSubmissions = useMemo(() => {
    const list = [];
    assignments.forEach((a) => {
      (a.submissions || []).forEach((s) => {
        list.push({
          ...s,
          assignment_id: a.id,
          project_title: a.project_info?.title,
          project_code: a.project_info?.code,
        });
      });
    });
    return list.sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));
  }, [assignments]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      const matchStatus = projectStatus === 'all' || a.status === projectStatus;
      const q = projectSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        a.project_info?.title?.toLowerCase().includes(q) ||
        a.project_info?.code?.toLowerCase().includes(q) ||
        a.project_info?.category?.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [assignments, projectStatus, projectSearch]);

  const navItems = [
    { id: 'overview', label: 'Overview', icon: IconGrid },
    { id: 'projects', label: 'My Projects', icon: IconFolder, badge: metrics.revision_requested || 0 },
    { id: 'submissions', label: 'GitHub Submissions', icon: IconGithub },
    { id: 'performance', label: 'Performance', icon: IconBarChart },
    { id: 'announcements', label: 'Announcements', icon: IconMegaphone },
    { id: 'profile', label: 'Profile & Security', icon: IconUser },
  ];

  const openSubmitModal = (assignment = null) => {
    const mode = assignment ? 'assigned' : assignments.length > 0 ? 'assigned' : 'new';
    const target = assignment || (assignments.length > 0 ? assignments[0] : null);
    setSubmitMode(mode);
    setSubmitTarget(target);
    setSubError('');
    setSubForm({
      title: '',
      category: 'Full Stack',
      tech_stack: '',
      github_url: mode === 'assigned' ? (target?.github_url || '') : '',
      branch_name: mode === 'assigned' ? (target?.branch_name || 'main') : 'main',
      commit_hash: '',
      live_demo_url: mode === 'assigned' ? (target?.live_demo_url || '') : '',
      summary: '',
      challenges: '',
      self_rating: 8,
    });
    setSubmitModalOpen(true);
  };

  const handleSubmitGithub = async (e) => {
    e.preventDefault();
    setSubError('');

    if (submitMode === 'new' && subForm.title.trim().length < 3) {
      setSubError('Enter a project title (at least 3 characters).');
      return;
    }
    if (submitMode === 'assigned' && !submitTarget) {
      setSubError('Choose a project or switch to New Project.');
      return;
    }
    if (!isValidGithubUrl(subForm.github_url)) {
      setSubError('Enter a valid GitHub repository URL (https://github.com/username/repository).');
      return;
    }
    if (!subForm.summary.trim()) {
      setSubError('Provide a concise summary of what this submission implements.');
      return;
    }

    setBusy(true);
    try {
      const endpoint =
        submitMode === 'new'
          ? '/student/submissions/self-submit/'
          : `/assignments/${submitTarget.id}/submit/`;
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: subForm,
      });
      showToast(res.message || 'GitHub submission uploaded.', 'success');
      setSubmitModalOpen(false);
      await fetchDashboard();
    } catch (err) {
      setSubError(err.message || 'Submission failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMilestone = async (assignmentId, milestoneId) => {
    try {
      await apiRequest(`/assignments/${assignmentId}/milestones/${milestoneId}/toggle/`, {
        method: 'POST',
      });
      await fetchDashboard();
    } catch (err) {
      showToast(err.message || 'Could not update milestone.', 'error');
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!selectedAssignment || !commentText.trim()) return;
    try {
      await apiRequest(`/assignments/${selectedAssignment.id}/comments/`, {
        method: 'POST',
        body: { body: commentText.trim() },
      });
      setCommentText('');
      showToast('Comment posted.', 'success');
      await fetchDashboard();
    } catch (err) {
      showToast(err.message || 'Failed to post comment.', 'error');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile(profileForm);
      showToast('Profile updated successfully.', 'success');
      await fetchDashboard();
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdError('');
    if (!evaluatePasswordStrength(pwdForm.new_password).is_acceptable) {
      setPwdError('New password must be 8+ characters with uppercase, lowercase, number, and symbol.');
      return;
    }
    if (pwdForm.new_password !== pwdForm.confirm_password) {
      setPwdError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/auth/change-password/', { method: 'POST', body: pwdForm });
      setPwdForm({ current_password: '', new_password: '', confirm_password: '' });
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setPwdError(err.message || 'Password update failed.');
    } finally {
      setBusy(false);
    }
  };

  const renderOverview = () => (
    <>
      <div className="campus-banner">
        <div>
          <h1>Welcome back, {user?.full_name?.split(' ')[0]}</h1>
          <p>
            <span className="mono">ID {user?.university_id}</span> · {user?.department} · Year{' '}
            {user?.student_profile?.year_of_study || 3} · Track your assigned projects, GitHub
            deliverables, and rubric performance.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-banner-white"
            onClick={() => openSubmitModal(assignments.find((a) => a.status !== 'approved') || assignments[0] || null)}
          >
            <IconUpload size={15} />
            <span>Upload GitHub Link</span>
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Average Performance</span>
            <span className="kpi-icon"><IconAward size={14} /></span>
          </div>
          <div className="kpi-value">{metrics.avg_percentage || 0}%</div>
          <div className="kpi-meta">
            <GradeChip grade={metrics.overall_grade} />
            <span>Across evaluated projects</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Assigned Projects</span>
            <span className="kpi-icon"><IconFolder size={14} /></span>
          </div>
          <div className="kpi-value">{metrics.total_projects || 0}</div>
          <div className="kpi-meta">
            <span className="text-success">{metrics.approved || 0} approved</span>
            <span>·</span>
            <span>{metrics.in_progress || 0} active</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>GitHub Submissions</span>
            <span className="kpi-icon"><IconGithub size={14} /></span>
          </div>
          <div className="kpi-value">{metrics.submissions_count || 0}</div>
          <div className="kpi-meta">
            <span>{metrics.submitted || 0} awaiting review</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Overall Completion</span>
            <span className="kpi-icon"><IconClock size={14} /></span>
          </div>
          <div className="kpi-value">{metrics.avg_progress || 0}%</div>
          <div className="progress-track sm">
            <div className="progress-fill success" style={{ width: `${metrics.avg_progress || 0}%` }} />
          </div>
        </div>
      </div>

      <div className="grid-2-1">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Performance Trend</h3>
              <p className="card-description">Evaluation percentage across graded projects</p>
            </div>
            <GradeChip grade={metrics.overall_grade} />
          </div>
          <div className="card-body">
            <PerformanceLineChart data={metrics.performance_trend} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Rubric Breakdown</h3>
              <p className="card-description">Average across 5 faculty criteria (out of 20)</p>
            </div>
          </div>
          <div className="card-body">
            <RubricBarChart rubric={metrics.rubric_averages} />
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Active & Upcoming Deadlines</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab('projects')}>
              View all
            </button>
          </div>
          <div className="card-body compact">
            {(dashboard?.upcoming_deadlines || []).length === 0 ? (
              <EmptyState title="All caught up" description="No pending project deadlines at the moment." />
            ) : (
              dashboard.upcoming_deadlines.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '12px 6px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    cursor: 'pointer',
                  }}
                  onClick={() => setSelectedAssignmentId(a.id)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="project-code">{a.project_info?.code}</div>
                    <div className="truncate" style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: 1 }}>
                      {a.project_info?.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: a.is_overdue ? 'var(--status-danger-text)' : 'var(--text-muted)', marginTop: 2 }}>
                      Due {formatDate(a.project_info?.due_date)} {a.is_overdue ? '· Overdue' : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Faculty Feedback</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab('performance')}>
              All grades
            </button>
          </div>
          <div className="card-body compact">
            {(dashboard?.recent_feedback || []).length === 0 ? (
              <EmptyState title="No evaluations yet" description="Submit your GitHub link to receive rubric feedback." />
            ) : (
              dashboard.recent_feedback.map((ev) => (
                <div key={ev.id} style={{ padding: '12px 4px', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 500, color: 'var(--text-primary)', fontSize: 13 }}>
                      {ev.evaluated_by_info?.full_name || 'Faculty Reviewer'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-primary)' }}>
                        {Number(ev.percentage).toFixed(1)}%
                      </span>
                      <GradeChip grade={ev.grade_letter} />
                    </div>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {ev.feedback || 'Evaluation published.'}
                  </p>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    {formatRelativeTime(ev.evaluated_at)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Recent Activity</h3>
        </div>
        <div className="card-body">
          {(dashboard?.activities || []).length === 0 ? (
            <div className="text-muted" style={{ fontSize: 12.5 }}>No recent activity recorded.</div>
          ) : (
            <div className="feed-list">
              {dashboard.activities.map((act) => (
                <div key={act.id} className="feed-item">
                  <span className="feed-dot" />
                  <div>
                    <div className="feed-text">
                      <strong>{act.action}</strong> {act.target ? `· ${act.target}` : ''}
                    </div>
                    <div className="feed-time">{formatRelativeTime(act.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );

  const renderProjects = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Projects</h1>
          <p className="page-subtitle">
            Inspect milestones, review faculty instructions, and submit versioned GitHub repositories.
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="filter-tabs">
          {[
            { id: 'all', label: 'All' },
            { id: 'in_progress', label: 'In Progress' },
            { id: 'submitted', label: 'Submitted' },
            { id: 'revision_requested', label: 'Needs Revision' },
            { id: 'approved', label: 'Approved' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-tab ${projectStatus === f.id ? 'active' : ''}`}
              onClick={() => setProjectStatus(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="search-bar">
          <IconSearch size={14} />
          <input
            type="text"
            className="input"
            placeholder="Search by code, title, category…"
            value={projectSearch}
            onChange={(e) => setProjectSearch(e.target.value)}
          />
        </div>
      </div>

      {filteredAssignments.length === 0 ? (
        <div className="card">
          <EmptyState
            title="No matching projects"
            description="Submit your own project directly or wait for your faculty mentor to assign one."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openSubmitModal(null)}>
                <IconUpload size={14} /> Submit New Project
              </button>
            }
          />
        </div>
      ) : (
        <div className="projects-grid">
          {filteredAssignments.map((a) => {
            const p = a.project_info;
            const tags = parseTechTags(p?.tech_stack);
            return (
              <div key={a.id} className="project-card">
                <div className="project-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="project-code">{p?.code} · {p?.category}</div>
                    <h3 className="project-card-title">{p?.title}</h3>
                  </div>
                  <StatusBadge status={a.status} />
                </div>

                <p className="project-card-desc">{p?.description}</p>

                {tags.length > 0 && (
                  <div className="tag-row">
                    {tags.map((t) => (
                      <span key={t} className="tech-tag">{t}</span>
                    ))}
                  </div>
                )}

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 6 }}>
                    <span className="text-muted">Milestone progress</span>
                    <span className="mono" style={{ color: 'var(--text-primary)' }}>{a.progress_pct}%</span>
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill ${a.status === 'approved' ? 'success' : ''}`}
                      style={{ width: `${a.progress_pct}%` }}
                    />
                  </div>
                </div>

                <div className="project-card-meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <IconCalendar size={13} />
                    Due {formatDate(p?.due_date)}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {a.latest_percentage !== null && a.latest_percentage !== undefined ? (
                      <>
                        <span className="mono" style={{ color: 'var(--text-primary)' }}>
                          {Number(a.latest_percentage).toFixed(0)}%
                        </span>
                        <GradeChip grade={a.grade_letter} />
                      </>
                    ) : (
                      <PriorityBadge priority={p?.priority} />
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => setSelectedAssignmentId(a.id)}
                  >
                    Inspect details
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => openSubmitModal(a)}
                  >
                    <IconGithub size={13} />
                    <span>{a.github_url ? 'Update' : 'Submit'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const renderSubmissions = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">GitHub Submissions</h1>
          <p className="page-subtitle">
            Complete version history of your uploaded GitHub repositories and faculty verdicts.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openSubmitModal(assignments[0] || null)}
        >
          <IconUpload size={15} />
          <span>New Submission</span>
        </button>
      </div>

      <div className="card">
        {allSubmissions.length === 0 ? (
          <EmptyState
            icon={<IconGithub size={20} />}
            title="No GitHub links uploaded yet"
            description="Upload your repository URL directly to submit your project for faculty evaluation."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openSubmitModal(assignments[0] || null)}>
                <IconUpload size={14} /> Upload GitHub Link
              </button>
            }
          />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Version</th>
                  <th>GitHub Repository</th>
                  <th>Branch</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {allSubmissions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {s.project_code}
                      </div>
                      <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{s.project_title}</div>
                    </td>
                    <td>
                      <span className="grade-chip">v{s.version}</span>
                    </td>
                    <td>
                      <a
                        href={s.github_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                        className="mono"
                      >
                        <IconGithub size={13} />
                        {s.github_url.replace('https://github.com/', '')}
                        <IconExternalLink size={11} />
                      </a>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <IconGitBranch size={12} />
                        {s.branch_name || 'main'}
                      </span>
                    </td>
                    <td><StatusBadge status={s.status} /></td>
                    <td>
                      {s.evaluation ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="mono" style={{ color: 'var(--text-primary)' }}>
                            {Number(s.evaluation.percentage).toFixed(1)}%
                          </span>
                          <GradeChip grade={s.evaluation.grade_letter} />
                        </div>
                      ) : (
                        <span className="text-muted">Pending</span>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{formatDate(s.submitted_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );

  const renderPerformance = () => {
    const graded = assignments.filter((a) => a.latest_percentage !== null && a.latest_percentage !== undefined);
    return (
      <>
        <div className="page-header">
          <div>
            <h1 className="page-title">Academic Performance</h1>
            <p className="page-subtitle">
              Every rubric score, grade breakdown, and evaluation record mirrored on your faculty advisor’s dashboard.
            </p>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-top"><span>Cumulative Average</span></div>
            <div className="kpi-value">{metrics.avg_percentage || 0}%</div>
            <div className="kpi-meta"><GradeChip grade={metrics.overall_grade} /><span>Overall Grade</span></div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top"><span>Current CGPA</span></div>
            <div className="kpi-value">{user?.student_profile?.cgpa || '0.00'}</div>
            <div className="kpi-meta">Semester {user?.student_profile?.semester || 6}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top"><span>Evaluated Projects</span></div>
            <div className="kpi-value">{graded.length}</div>
            <div className="kpi-meta">Of {metrics.total_projects || 0} assigned</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-top"><span>Approved Deliverables</span></div>
            <div className="kpi-value">{metrics.approved || 0}</div>
            <div className="kpi-meta">{metrics.revision_requested || 0} requiring revision</div>
          </div>
        </div>

        <div className="grid-2-1">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Score Trajectory</h3>
            </div>
            <div className="card-body">
              <PerformanceLineChart data={metrics.performance_trend} />
            </div>
          </div>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Rubric Mastery</h3>
            </div>
            <div className="card-body">
              <RubricBarChart rubric={metrics.rubric_averages} />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Evaluation Ledger</h3>
          </div>
          {allSubmissions.filter((s) => s.evaluation).length === 0 ? (
            <EmptyState title="No graded evaluations yet" description="Grades appear here immediately after faculty evaluation." />
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Code Quality</th>
                    <th>Architecture</th>
                    <th>Docs</th>
                    <th>Innovation</th>
                    <th>Timeliness</th>
                    <th>Total</th>
                    <th>Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {allSubmissions
                    .filter((s) => s.evaluation)
                    .map((s) => {
                      const ev = s.evaluation;
                      return (
                        <tr key={ev.id}>
                          <td>
                            <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {s.project_code} · v{s.version}
                            </div>
                            <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{s.project_title}</div>
                          </td>
                          <td className="mono">{ev.code_quality}/20</td>
                          <td className="mono">{ev.architecture}/20</td>
                          <td className="mono">{ev.documentation}/20</td>
                          <td className="mono">{ev.innovation}/20</td>
                          <td className="mono">{ev.timeliness}/20</td>
                          <td className="mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                            {Number(ev.percentage).toFixed(1)}%
                          </td>
                          <td><GradeChip grade={ev.grade_letter} /></td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </>
    );
  };

  const renderAnnouncements = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Faculty Announcements</h1>
          <p className="page-subtitle">Official notices, code-freeze deadlines, and evaluation reminders.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {(dashboard?.announcements || []).length === 0 ? (
            <EmptyState title="No announcements" description="Notices posted by faculty will appear here." />
          ) : (
            dashboard.announcements.map((ann) => (
              <div key={ann.id} className="announcement-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                  <h4 style={{ fontSize: 14.5, color: 'var(--text-primary)' }}>{ann.title}</h4>
                  <PriorityBadge priority={ann.priority} />
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{ann.message}</p>
                <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
                  {ann.author_info?.full_name} · {ann.department} · {formatDate(ann.created_at)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );

  const renderProfile = () => {
    const advisor = user?.student_profile?.advisor_info;
    return (
      <>
        <div className="page-header">
          <div>
            <h1 className="page-title">Profile & Security</h1>
            <p className="page-subtitle">Manage your institutional dossier, GitHub handle, and account password.</p>
          </div>
        </div>

        <div className="profile-hero">
          <div className="user-avatar lg">{user?.initials}</div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <h2 style={{ fontSize: 19 }}>{user?.full_name}</h2>
            <p className="mono text-secondary" style={{ fontSize: 12.5, marginTop: 2 }}>
              ID {user?.university_id} · {user?.email}
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-info">{user?.department_display}</span>
              <span className="badge badge-neutral">
                Year {user?.student_profile?.year_of_study} · Sem {user?.student_profile?.semester} · {user?.student_profile?.section}
              </span>
            </div>
          </div>
          {advisor && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)' }}>
                Faculty Advisor
              </div>
              <div style={{ fontWeight: 600, marginTop: 2 }}>{advisor.full_name}</div>
              <div className="mono text-muted" style={{ fontSize: 11 }}>
                ID {advisor.university_id} · {advisor.email}
              </div>
            </div>
          )}
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Student Details</h3>
            </div>
            <div className="card-body">
              <form className="auth-form" onSubmit={handleSaveProfile}>
                <div className="form-grid">
                  <div className="field full">
                    <label className="field-label">Full Name</label>
                    <input
                      className="input"
                      value={profileForm.full_name}
                      onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Phone</label>
                    <input
                      className="input"
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">GitHub Username</label>
                    <input
                      className="input mono"
                      value={profileForm.github_username}
                      onChange={(e) => setProfileForm({ ...profileForm, github_username: e.target.value })}
                    />
                  </div>
                  <div className="field full">
                    <label className="field-label">Specialization</label>
                    <input
                      className="input"
                      value={profileForm.specialization}
                      onChange={(e) => setProfileForm({ ...profileForm, specialization: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">LinkedIn URL</label>
                    <input
                      className="input"
                      value={profileForm.linkedin_url}
                      onChange={(e) => setProfileForm({ ...profileForm, linkedin_url: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Portfolio URL</label>
                    <input
                      className="input"
                      value={profileForm.portfolio_url}
                      onChange={(e) => setProfileForm({ ...profileForm, portfolio_url: e.target.value })}
                    />
                  </div>
                  <div className="field full">
                    <label className="field-label">Bio</label>
                    <textarea
                      className="textarea"
                      value={profileForm.bio}
                      onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Save Profile Changes
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Security & Password</h3>
            </div>
            <div className="card-body">
              {pwdError && (
                <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                  <IconAlertCircle size={15} />
                  <span>{pwdError}</span>
                </div>
              )}
              <form className="auth-form" onSubmit={handleChangePassword}>
                <div className="field">
                  <label className="field-label">Current Password</label>
                  <input
                    type="password"
                    className="input"
                    value={pwdForm.current_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field-label">New Password</label>
                  <input
                    type="password"
                    className="input"
                    value={pwdForm.new_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                  />
                  <PasswordStrengthMeter password={pwdForm.new_password} />
                </div>
                <div className="field">
                  <label className="field-label">Confirm New Password</label>
                  <input
                    type="password"
                    className="input"
                    value={pwdForm.confirm_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn btn-secondary" disabled={busy}>
                  Update Password
                </button>
              </form>
            </div>
          </div>
        </div>
      </>
    );
  };

  return (
    <AppLayout navItems={navItems} activeTab={tab} onSelectTab={setTab} onRefresh={fetchDashboard}>
      {loading && !dashboard ? (
        <div className="app-loading-screen" style={{ minHeight: '60vh' }}>
          <div className="spinner" />
          <span style={{ fontSize: 13 }}>Loading student workspace…</span>
        </div>
      ) : error ? (
        <div className="alert alert-danger">
          <IconAlertCircle size={16} />
          <span>{error}</span>
        </div>
      ) : (
        <>
          {tab === 'overview' && renderOverview()}
          {tab === 'projects' && renderProjects()}
          {tab === 'submissions' && renderSubmissions()}
          {tab === 'performance' && renderPerformance()}
          {tab === 'announcements' && renderAnnouncements()}
          {tab === 'profile' && renderProfile()}
        </>
      )}

      {/* Project Detail Drawer */}
      <Drawer
        open={Boolean(selectedAssignment)}
        onClose={() => setSelectedAssignmentId(null)}
        title={selectedAssignment?.project_info?.title || 'Project Details'}
        subtitle={
          selectedAssignment
            ? `${selectedAssignment.project_info?.code} · Assigned by ${selectedAssignment.assigned_by_info?.full_name || 'Faculty'}`
            : ''
        }
      >
        {selectedAssignment && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <StatusBadge status={selectedAssignment.status} />
                <PriorityBadge priority={selectedAssignment.project_info?.priority} />
                <GradeChip grade={selectedAssignment.grade_letter} />
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openSubmitModal(selectedAssignment)}
              >
                <IconUpload size={13} />
                <span>{selectedAssignment.github_url ? 'Upload New Version' : 'Submit GitHub Link'}</span>
              </button>
            </div>

            <div className="detail-kv-grid">
              <div className="detail-kv">
                <div className="detail-kv-label">Due Date</div>
                <div className="detail-kv-value">{formatDate(selectedAssignment.project_info?.due_date)}</div>
              </div>
              <div className="detail-kv">
                <div className="detail-kv-label">Latest Score</div>
                <div className="detail-kv-value mono">
                  {selectedAssignment.latest_score !== null && selectedAssignment.latest_score !== undefined
                    ? `${selectedAssignment.latest_score} / ${selectedAssignment.project_info?.max_score} (${selectedAssignment.latest_percentage}%)`
                    : 'Not evaluated yet'}
                </div>
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: 13, marginBottom: 6 }}>Brief & Objectives</h4>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                {selectedAssignment.project_info?.description}
              </p>
              {selectedAssignment.project_info?.objectives && (
                <pre
                  style={{
                    marginTop: 10,
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-inset)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'var(--font-sans)',
                  }}
                >
                  {selectedAssignment.project_info.objectives}
                </pre>
              )}
            </div>

            {/* Interactive Milestones */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h4 style={{ fontSize: 13 }}>Milestones Checklist</h4>
                <span className="mono text-muted" style={{ fontSize: 11.5 }}>{selectedAssignment.progress_pct}% complete</span>
              </div>
              <div className="milestone-list">
                {(selectedAssignment.milestone_states || []).map((ms) => (
                  <div
                    key={ms.id}
                    className={`milestone-item clickable ${ms.is_completed ? 'done' : ''}`}
                    onClick={() => handleToggleMilestone(selectedAssignment.id, ms.id)}
                  >
                    <span className="milestone-checkbox">
                      {ms.is_completed && <IconCheck size={11} />}
                    </span>
                    <div style={{ flex: 1 }}>
                      <div className="milestone-title">{ms.title}</div>
                      {ms.due_date && (
                        <div className="mono text-muted" style={{ fontSize: 10.5, marginTop: 2 }}>
                          Target: {formatDate(ms.due_date)} · Weight {ms.weight_pct}%
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Latest GitHub Link */}
            {selectedAssignment.github_url && (
              <div>
                <h4 style={{ fontSize: 13, marginBottom: 8 }}>Latest Submitted Repository</h4>
                <a
                  href={selectedAssignment.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="github-link-box"
                >
                  <IconGithub size={15} />
                  <span style={{ flex: 1 }}>{selectedAssignment.github_url}</span>
                  <IconExternalLink size={13} />
                </a>
              </div>
            )}

            {/* Rubric Evaluation if graded */}
            {selectedAssignment.submissions?.[0]?.evaluation && (
              <div>
                <h4 style={{ fontSize: 13, marginBottom: 10 }}>Faculty Rubric Evaluation</h4>
                <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)' }}>
                  <RubricBarChart rubric={selectedAssignment.submissions[0].evaluation} />
                  {selectedAssignment.submissions[0].evaluation.feedback && (
                    <p style={{ marginTop: 12, fontSize: 12.5, color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Faculty note:</strong>{' '}
                      {selectedAssignment.submissions[0].evaluation.feedback}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Discussion Comments */}
            <div>
              <h4 style={{ fontSize: 13, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <IconMessage size={14} /> Project Discussion
              </h4>
              {(selectedAssignment.comments || []).map((c) => (
                <div key={c.id} className="comment-bubble">
                  <div className="comment-head">
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {c.author_info?.full_name}{' '}
                      <span className="mono text-muted" style={{ fontWeight: 400 }}>
                        ({c.author_info?.role === 'teacher' ? 'Faculty' : 'Student'})
                      </span>
                    </strong>
                    <span className="mono text-muted" style={{ fontSize: 10.5 }}>
                      {formatRelativeTime(c.created_at)}
                    </span>
                  </div>
                  <p className="comment-body">{c.body}</p>
                </div>
              ))}
              <form onSubmit={handleAddComment} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Write a note or question for faculty…"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <button type="submit" className="btn btn-secondary">
                  <IconSend size={14} />
                </button>
              </form>
            </div>
          </div>
        )}
      </Drawer>

      {/* GitHub Submission Modal */}
      <Modal
        open={submitModalOpen}
        onClose={() => setSubmitModalOpen(false)}
        title="Upload GitHub Submission"
        subtitle={
          submitMode === 'new'
            ? 'Submit your own project directly to your Faculty Advisor for review'
            : submitTarget
              ? `${submitTarget.project_info?.code} · ${submitTarget.project_info?.title}`
              : 'Submit repository for review'
        }
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setSubmitModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="github-submit-form" className="btn btn-primary" disabled={busy}>
              {busy ? 'Submitting…' : 'Submit to Faculty'}
            </button>
          </>
        }
      >
        {subError && (
          <div className="alert alert-danger" style={{ marginBottom: 14 }}>
            <IconAlertCircle size={15} />
            <span>{subError}</span>
          </div>
        )}
        <form id="github-submit-form" className="auth-form" onSubmit={handleSubmitGithub}>
          {assignments.length > 0 && (
            <div className="auth-tabs" style={{ marginBottom: 4 }}>
              <button
                type="button"
                className={`auth-tab ${submitMode === 'assigned' ? 'active' : ''}`}
                onClick={() => setSubmitMode('assigned')}
              >
                Assigned Project
              </button>
              <button
                type="button"
                className={`auth-tab ${submitMode === 'new' ? 'active' : ''}`}
                onClick={() => setSubmitMode('new')}
              >
                New Project
              </button>
            </div>
          )}

          {submitMode === 'assigned' && assignments.length > 0 ? (
            <div className="field">
              <label className="field-label">
                <span>Project</span>
              </label>
              <select
                className="select"
                value={submitTarget?.id || ''}
                onChange={(e) => {
                  const found = assignments.find((a) => String(a.id) === e.target.value);
                  if (found) setSubmitTarget(found);
                }}
              >
                {assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.project_info?.code} — {a.project_info?.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              <div className="field">
                <label className="field-label">
                  <span>Project Title</span>
                  <span className="mono field-hint">Required</span>
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g., Smart Campus Attendance Portal"
                  value={subForm.title}
                  onChange={(e) => setSubForm({ ...subForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">Category</label>
                  <select
                    className="select"
                    value={subForm.category}
                    onChange={(e) => setSubForm({ ...subForm, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Tech Stack (Optional)</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="React, Django, PostgreSQL"
                    value={subForm.tech_stack}
                    onChange={(e) => setSubForm({ ...subForm, tech_stack: e.target.value })}
                  />
                </div>
              </div>
            </>
          )}

          <div className="field">
            <label className="field-label">
              <span>GitHub Repository URL</span>
              <span className="mono field-hint">Required</span>
            </label>
            <div className="input-wrap">
              <span className="input-icon"><IconGithub size={15} /></span>
              <input
                type="url"
                className="input mono has-icon"
                placeholder="https://github.com/username/repository"
                value={subForm.github_url}
                onChange={(e) => setSubForm({ ...subForm, github_url: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label className="field-label">Branch Name</label>
              <input
                type="text"
                className="input mono"
                placeholder="main"
                value={subForm.branch_name}
                onChange={(e) => setSubForm({ ...subForm, branch_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">Commit Hash (Optional)</label>
              <input
                type="text"
                className="input mono"
                placeholder="e.g., 7a9f2d4"
                value={subForm.commit_hash}
                onChange={(e) => setSubForm({ ...subForm, commit_hash: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label">Live Deployment URL (Optional)</label>
            <input
              type="url"
              className="input mono"
              placeholder="https://your-project.example.com"
              value={subForm.live_demo_url}
              onChange={(e) => setSubForm({ ...subForm, live_demo_url: e.target.value })}
            />
          </div>

          <div className="field">
            <label className="field-label">Implementation Summary</label>
            <textarea
              className="textarea"
              placeholder="Describe key features delivered, database schema, tests, and setup steps…"
              value={subForm.summary}
              onChange={(e) => setSubForm({ ...subForm, summary: e.target.value })}
              required
            />
          </div>

          <div className="field">
            <label className="field-label">
              <span>Self-Assessment Rating</span>
              <span className="mono">{subForm.self_rating}/10</span>
            </label>
            <input
              type="range"
              min="1"
              max="10"
              className="rubric-slider"
              value={subForm.self_rating}
              onChange={(e) => setSubForm({ ...subForm, self_rating: Number(e.target.value) })}
            />
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
