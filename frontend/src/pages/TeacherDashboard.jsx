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
import {
  GradeDistributionChart,
  PerformanceLineChart,
  RubricBarChart,
  StatusDonutChart,
} from '../components/DataChart';
import {
  computeGradeFromPct,
  formatDate,
  formatRelativeTime,
  parseTechTags,
} from '../utils/formatters';
import { CATEGORIES, DEPARTMENTS, evaluatePasswordStrength } from '../utils/validators';
import {
  IconAlertCircle,
  IconAward,
  IconClipboard,
  IconExternalLink,
  IconFolder,
  IconGithub,
  IconGrid,
  IconMegaphone,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUser,
  IconUsers,
} from '../components/Icons';

export default function TeacherDashboard() {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState(null);
  const [students, setStudents] = useState([]);
  const [projects, setProjects] = useState([]);
  const [submissions, setSubmissions] = useState([]);

  // Filters
  const [studentQuery, setStudentQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState('all');
  const [subQuery, setSubQuery] = useState('');

  // Drawers & Modals
  const [studentDetail, setStudentDetail] = useState(null);
  const [studentDrawerOpen, setStudentDrawerOpen] = useState(false);
  const [studentDrawerLoading, setStudentDrawerLoading] = useState(false);

  const [reviewSubmission, setReviewSubmission] = useState(null);
  const [evalForm, setEvalForm] = useState({
    code_quality: 17,
    architecture: 17,
    documentation: 16,
    innovation: 17,
    timeliness: 18,
    verdict: 'approved',
    feedback: '',
  });

  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [projectForm, setProjectForm] = useState({
    title: '',
    description: '',
    objectives: '',
    category: 'Full Stack',
    priority: 'high',
    department: 'CSE',
    tech_stack: 'React, Django, PostgreSQL',
    due_date: '',
    max_score: 100,
    assign_all: false,
    student_ids: [],
    milestonesText: 'Architecture & Schema Setup\nCore Implementation\nTesting & Documentation\nFinal GitHub Delivery',
  });

  const [assignMoreProject, setAssignMoreProject] = useState(null);
  const [assignMoreIds, setAssignMoreIds] = useState([]);

  const [annForm, setAnnForm] = useState({
    title: '',
    message: '',
    priority: 'normal',
    department: 'ALL',
  });

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    github_username: '',
    designation: '',
    office_room: '',
    research_area: '',
    cabin_hours: '',
    bio: '',
  });

  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwdError, setPwdError] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ovData, stData, prData, sbData] = await Promise.all([
        apiRequest('/teacher/dashboard/'),
        apiRequest('/teacher/students/'),
        apiRequest('/teacher/projects/'),
        apiRequest('/teacher/submissions/'),
      ]);
      setOverview(ovData);
      setStudents(stData.students || []);
      setProjects(prData.projects || []);
      setSubmissions(sbData.submissions || []);
    } catch (err) {
      setError(err.message || 'Could not load faculty workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || '',
        phone: user.phone || '',
        github_username: user.github_username || '',
        designation: user.teacher_profile?.designation || '',
        office_room: user.teacher_profile?.office_room || '',
        research_area: user.teacher_profile?.research_area || '',
        cabin_hours: user.teacher_profile?.cabin_hours || '',
        bio: user.bio || '',
      });
    }
  }, [user]);

  const kpis = overview?.kpis || {};

  const navItems = [
    { id: 'overview', label: 'Overview', icon: IconGrid },
    { id: 'students', label: 'Students Monitor', icon: IconUsers },
    { id: 'projects', label: 'Assign Projects', icon: IconFolder },
    { id: 'reviews', label: 'Review Queue', icon: IconClipboard, badge: kpis.pending_reviews || 0 },
    { id: 'announcements', label: 'Announcements', icon: IconMegaphone },
    { id: 'profile', label: 'Profile & Security', icon: IconUser },
  ];

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const q = studentQuery.trim().toLowerCase();
      const matchQ =
        !q ||
        s.full_name?.toLowerCase().includes(q) ||
        s.university_id?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.github_username?.toLowerCase().includes(q);
      const matchDept = deptFilter === 'ALL' || s.department === deptFilter;
      const matchYear = !yearFilter || String(s.student_profile?.year_of_study) === yearFilter;
      return matchQ && matchDept && matchYear;
    });
  }, [students, studentQuery, deptFilter, yearFilter]);

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      const matchStatus = subStatusFilter === 'all' || s.status === subStatusFilter;
      const q = subQuery.trim().toLowerCase();
      const matchQ =
        !q ||
        s.student_info?.full_name?.toLowerCase().includes(q) ||
        s.student_info?.university_id?.toLowerCase().includes(q) ||
        s.project_code?.toLowerCase().includes(q) ||
        s.project_title?.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [submissions, subStatusFilter, subQuery]);

  const openStudent360 = async (studentId) => {
    setStudentDrawerOpen(true);
    setStudentDrawerLoading(true);
    try {
      const data = await apiRequest(`/teacher/students/${studentId}/`);
      setStudentDetail(data);
    } catch (err) {
      showToast(err.message || 'Could not load student record.', 'error');
      setStudentDrawerOpen(false);
    } finally {
      setStudentDrawerLoading(false);
    }
  };

  const openReviewDrawer = (submission) => {
    setReviewSubmission(submission);
    const ev = submission.evaluation;
    if (ev) {
      setEvalForm({
        code_quality: ev.code_quality,
        architecture: ev.architecture,
        documentation: ev.documentation,
        innovation: ev.innovation,
        timeliness: ev.timeliness,
        verdict: ev.verdict || 'approved',
        feedback: ev.feedback || '',
      });
    } else {
      setEvalForm({
        code_quality: 17,
        architecture: 17,
        documentation: 16,
        innovation: 17,
        timeliness: 18,
        verdict: 'approved',
        feedback: '',
      });
    }
  };

  const rubricTotal =
    Number(evalForm.code_quality) +
    Number(evalForm.architecture) +
    Number(evalForm.documentation) +
    Number(evalForm.innovation) +
    Number(evalForm.timeliness);

  const handleSaveEvaluation = async (e) => {
    e.preventDefault();
    if (!reviewSubmission) return;
    setBusy(true);
    try {
      const res = await apiRequest(`/teacher/submissions/${reviewSubmission.id}/evaluate/`, {
        method: 'POST',
        body: evalForm,
      });
      showToast(res.message || 'Evaluation published.', 'success');
      setReviewSubmission(null);
      await fetchAll();
      if (studentDrawerOpen && studentDetail?.student?.id) {
        openStudent360(studentDetail.student.id);
      }
    } catch (err) {
      showToast(err.message || 'Could not save evaluation.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!projectForm.title.trim() || !projectForm.due_date || !projectForm.description.trim()) {
      showToast('Fill in project title, description, and due date.', 'error');
      return;
    }
    if (!projectForm.assign_all && projectForm.student_ids.length === 0) {
      showToast('Select at least one student or choose "Assign to all students".', 'error');
      return;
    }

    const milestones = projectForm.milestonesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((title, idx, arr) => ({
        title,
        weight_pct: Math.round(100 / arr.length),
      }));

    setBusy(true);
    try {
      const res = await apiRequest('/teacher/projects/', {
        method: 'POST',
        body: {
          title: projectForm.title.trim(),
          description: projectForm.description.trim(),
          objectives: projectForm.objectives.trim(),
          category: projectForm.category,
          priority: projectForm.priority,
          department: projectForm.department,
          tech_stack: projectForm.tech_stack.trim(),
          due_date: projectForm.due_date,
          max_score: Number(projectForm.max_score) || 100,
          assign_all: projectForm.assign_all,
          student_ids: projectForm.student_ids,
          milestones,
        },
      });
      showToast(res.message || 'Project created and assigned.', 'success');
      setCreateProjectOpen(false);
      setProjectForm({
        title: '',
        description: '',
        objectives: '',
        category: 'Full Stack',
        priority: 'high',
        department: 'CSE',
        tech_stack: 'React, Django, PostgreSQL',
        due_date: '',
        max_score: 100,
        assign_all: false,
        student_ids: [],
        milestonesText: 'Architecture & Schema Setup\nCore Implementation\nTesting & Documentation\nFinal GitHub Delivery',
      });
      await fetchAll();
    } catch (err) {
      showToast(err.message || 'Project creation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProject = async (proj) => {
    if (!window.confirm(`Delete ${proj.code} ("${proj.title}") and its assignments?`)) return;
    try {
      await apiRequest(`/teacher/projects/${proj.id}/`, { method: 'DELETE' });
      showToast(`Deleted ${proj.code}.`, 'success');
      await fetchAll();
    } catch (err) {
      showToast(err.message || 'Could not delete project.', 'error');
    }
  };

  const handleAssignMore = async () => {
    if (!assignMoreProject || assignMoreIds.length === 0) return;
    setBusy(true);
    try {
      const res = await apiRequest(`/teacher/projects/${assignMoreProject.id}/assign/`, {
        method: 'POST',
        body: { student_ids: assignMoreIds },
      });
      showToast(res.message, 'success');
      setAssignMoreProject(null);
      setAssignMoreIds([]);
      await fetchAll();
    } catch (err) {
      showToast(err.message || 'Could not assign students.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAnnouncement = async (e) => {
    e.preventDefault();
    if (!annForm.title.trim() || !annForm.message.trim()) {
      showToast('Enter title and announcement message.', 'error');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/announcements/', { method: 'POST', body: annForm });
      setAnnForm({ title: '', message: '', priority: 'normal', department: 'ALL' });
      showToast('Announcement published to students.', 'success');
      await fetchAll();
    } catch (err) {
      showToast(err.message || 'Could not publish announcement.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile(profileForm);
      showToast('Faculty profile updated.', 'success');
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
          <h1>Faculty Command Center</h1>
          <p>
            <span className="mono">Faculty ID {user?.university_id}</span> · {user?.department} ·
            Assign projects, inspect GitHub submissions, and monitor student performance in real time.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-banner-outline" onClick={() => setTab('reviews')}>
            <IconClipboard size={15} />
            <span>Review Queue ({kpis.pending_reviews || 0})</span>
          </button>
          <button type="button" className="btn btn-banner-white" onClick={() => setCreateProjectOpen(true)}>
            <IconPlus size={15} />
            <span>Assign Project</span>
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Students Monitored</span>
            <span className="kpi-icon"><IconUsers size={14} /></span>
          </div>
          <div className="kpi-value">{kpis.total_students || 0}</div>
          <div className="kpi-meta">{kpis.total_projects || 0} active projects</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Pending Reviews</span>
            <span className="kpi-icon"><IconClipboard size={14} /></span>
          </div>
          <div className="kpi-value">{kpis.pending_reviews || 0}</div>
          <div className="kpi-meta">
            <span className={kpis.overdue_count ? 'text-danger' : 'text-muted'}>
              {kpis.overdue_count || 0} overdue assignments
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Cohort Average</span>
            <span className="kpi-icon"><IconAward size={14} /></span>
          </div>
          <div className="kpi-value">{kpis.cohort_avg_score || 0}%</div>
          <div className="kpi-meta">
            <GradeChip grade={kpis.cohort_grade} />
            <span>Mean rubric score</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Completion Rate</span>
            <span className="kpi-icon"><IconFolder size={14} /></span>
          </div>
          <div className="kpi-value">{kpis.completion_rate || 0}%</div>
          <div className="progress-track sm">
            <div className="progress-fill success" style={{ width: `${kpis.completion_rate || 0}%` }} />
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Assignment Status Breakdown</h3>
              <p className="card-description">Live distribution across all enrolled students</p>
            </div>
          </div>
          <div className="card-body">
            <StatusDonutChart breakdown={overview?.status_breakdown} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Grade Distribution</h3>
              <p className="card-description">Published evaluations across cohort grade bands</p>
            </div>
          </div>
          <div className="card-body">
            <GradeDistributionChart distribution={overview?.grade_distribution} />
          </div>
        </div>
      </div>

      <div className="grid-2-1">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Pending GitHub Submissions</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab('reviews')}>
              Open queue
            </button>
          </div>
          {(overview?.pending_submissions || []).length === 0 ? (
            <EmptyState title="Queue is clear" description="All student GitHub submissions have been reviewed." />
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Project</th>
                    <th>GitHub</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.pending_submissions.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{s.student_info?.full_name}</div>
                        <div className="mono text-muted" style={{ fontSize: 11 }}>{s.student_info?.university_id}</div>
                      </td>
                      <td>
                        <div className="mono text-muted" style={{ fontSize: 11 }}>{s.project_code} · v{s.version}</div>
                        <div className="truncate" style={{ maxWidth: 200 }}>{s.project_title}</div>
                      </td>
                      <td>
                        <a href={s.github_url} target="_blank" rel="noopener noreferrer" className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <IconGithub size={12} /> Repo <IconExternalLink size={10} />
                        </a>
                      </td>
                      <td>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openReviewDrawer(s)}>
                          Evaluate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Top Performers</h3>
          </div>
          <div className="card-body compact">
            {(overview?.top_students || []).length === 0 ? (
              <div className="text-muted" style={{ fontSize: 12.5 }}>No evaluated students yet.</div>
            ) : (
              overview.top_students.map((st) => (
                <div
                  key={st.id}
                  style={{
                    padding: '10px 4px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    cursor: 'pointer',
                  }}
                  onClick={() => openStudent360(st.id)}
                >
                  <div className="user-avatar">{st.initials}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="truncate" style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                      {st.full_name}
                    </div>
                    <div className="mono text-muted" style={{ fontSize: 11 }}>
                      {st.university_id} · {st.department}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                      {st.avg_percentage}%
                    </span>
                    <GradeChip grade={st.grade} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Cohort Rubric Averages</h3>
          </div>
          <div className="card-body">
            <RubricBarChart rubric={overview?.rubric_averages} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Portal Activity</h3>
          </div>
          <div className="card-body">
            <div className="feed-list">
              {(overview?.activities || []).slice(0, 6).map((act) => (
                <div key={act.id} className="feed-item">
                  <span className="feed-dot" />
                  <div>
                    <div className="feed-text">
                      <strong>{act.actor_info?.full_name || 'System'}</strong> — {act.action}{' '}
                      {act.target ? `(${act.target})` : ''}
                    </div>
                    <div className="feed-time">{formatRelativeTime(act.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );

  const renderStudents = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Students Monitor</h1>
          <p className="page-subtitle">
            Complete roster of enrolled KL University students. Click any student for their 360° profile, GitHub links, and performance analytics.
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <div className="search-bar">
            <IconSearch size={14} />
            <input
              type="text"
              className="input"
              placeholder="Search name, 10-digit ID, email…"
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
            />
          </div>
          <select className="select" style={{ width: 140 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="ALL">All Depts</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.value} value={d.value}>{d.value}</option>
            ))}
          </select>
          <select className="select" style={{ width: 120 }} value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="">All Years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
          </select>
        </div>
        <span className="mono text-muted" style={{ fontSize: 12 }}>
          {filteredStudents.length} student(s)
        </span>
      </div>

      <div className="card">
        {filteredStudents.length === 0 ? (
          <EmptyState icon={<IconUsers size={20} />} title="No students found" description="Adjust your filters or wait for students to register." />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>10-Digit ID</th>
                  <th>Dept / Year</th>
                  <th>Projects</th>
                  <th>Latest GitHub</th>
                  <th>Performance</th>
                  <th>Grade</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((st) => (
                  <tr key={st.id} className="clickable" onClick={() => openStudent360(st.id)}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="user-avatar">{st.initials}</div>
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{st.full_name}</div>
                          <div className="mono text-muted" style={{ fontSize: 11 }}>{st.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono" style={{ color: 'var(--text-primary)' }}>{st.university_id}</td>
                    <td>
                      <span>{st.department}</span>
                      <span className="text-muted"> · Y{st.student_profile?.year_of_study || 3}</span>
                    </td>
                    <td className="mono">
                      <span className="text-success">{st.metrics?.approved || 0}</span> / {st.metrics?.total_projects || 0}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      {st.latest_submission?.github_url ? (
                        <a
                          href={st.latest_submission.github_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mono"
                          style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <IconGithub size={12} />
                          {st.latest_submission.project_code}
                          <IconExternalLink size={10} />
                        </a>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 110 }}>
                        <div className="progress-track sm" style={{ width: 64 }}>
                          <div
                            className={`progress-fill ${(st.metrics?.avg_percentage || 0) >= 75 ? 'success' : ''}`}
                            style={{ width: `${st.metrics?.avg_percentage || 0}%` }}
                          />
                        </div>
                        <span className="mono" style={{ fontSize: 12, color: 'var(--text-primary)' }}>
                          {st.metrics?.avg_percentage || 0}%
                        </span>
                      </div>
                    </td>
                    <td><GradeChip grade={st.metrics?.overall_grade} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );

  const renderProjects = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects & Assignments</h1>
          <p className="page-subtitle">
            Create projects with structured milestones and assign them directly to individual students or the entire cohort.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreateProjectOpen(true)}>
          <IconPlus size={15} />
          <span>New Project Assignment</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="card">
          <EmptyState
            title="No projects assigned yet"
            description="Create your first project brief to start tracking GitHub submissions."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setCreateProjectOpen(true)}>
                <IconPlus size={14} /> Create project
              </button>
            }
          />
        </div>
      ) : (
        <div className="projects-grid">
          {projects.map((p) => {
            const tags = parseTechTags(p.tech_stack);
            const pct = p.assigned_count ? Math.round((p.approved_count / p.assigned_count) * 100) : 0;
            return (
              <div key={p.id} className="project-card">
                <div className="project-card-head">
                  <div style={{ minWidth: 0 }}>
                    <div className="project-code">{p.code} · {p.category} · {p.department}</div>
                    <h3 className="project-card-title">{p.title}</h3>
                  </div>
                  <PriorityBadge priority={p.priority} />
                </div>

                <p className="project-card-desc">{p.description}</p>

                {tags.length > 0 && (
                  <div className="tag-row">
                    {tags.map((t) => <span key={t} className="tech-tag">{t}</span>)}
                  </div>
                )}

                <div className="detail-kv-grid">
                  <div className="detail-kv" style={{ padding: '9px 11px' }}>
                    <div className="detail-kv-label">Assigned</div>
                    <div className="detail-kv-value mono">{p.assigned_count} students</div>
                  </div>
                  <div className="detail-kv" style={{ padding: '9px 11px' }}>
                    <div className="detail-kv-label">Pending Review</div>
                    <div className="detail-kv-value mono">{p.pending_review_count}</div>
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 6 }}>
                    <span className="text-muted">Approval rate</span>
                    <span className="mono">{p.approved_count}/{p.assigned_count} ({pct}%)</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill success" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="project-card-meta">
                  <span>Due {formatDate(p.due_date)}</span>
                  <span className="mono">Max {p.max_score} pts</span>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      setAssignMoreProject(p);
                      setAssignMoreIds([]);
                    }}
                  >
                    <IconUsers size={13} /> Assign more
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteProject(p)}
                    aria-label={`Delete ${p.code}`}
                  >
                    <IconTrash size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const renderReviews = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Submission Review Queue</h1>
          <p className="page-subtitle">
            Inspect student GitHub repositories, evaluate against the 5-criteria rubric, and publish grades instantly.
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="filter-tabs">
          {[
            { id: 'all', label: 'All' },
            { id: 'submitted', label: 'Pending Review' },
            { id: 'approved', label: 'Approved' },
            { id: 'revision_requested', label: 'Needs Revision' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-tab ${subStatusFilter === f.id ? 'active' : ''}`}
              onClick={() => setSubStatusFilter(f.id)}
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
            placeholder="Search student, ID, project…"
            value={subQuery}
            onChange={(e) => setSubQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="card">
        {filteredSubmissions.length === 0 ? (
          <EmptyState icon={<IconClipboard size={20} />} title="No submissions found" description="Try switching status filters." />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Project</th>
                  <th>GitHub Repository</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Submitted</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSubmissions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <button
                        type="button"
                        style={{ textAlign: 'left', color: 'var(--text-primary)' }}
                        onClick={() => openStudent360(s.student_info?.id)}
                      >
                        <div style={{ fontWeight: 500 }}>{s.student_info?.full_name}</div>
                        <div className="mono text-muted" style={{ fontSize: 11 }}>{s.student_info?.university_id}</div>
                      </button>
                    </td>
                    <td>
                      <div className="mono text-muted" style={{ fontSize: 11 }}>{s.project_code} · v{s.version}</div>
                      <div className="truncate" style={{ maxWidth: 210 }}>{s.project_title}</div>
                    </td>
                    <td>
                      <a href={s.github_url} target="_blank" rel="noopener noreferrer" className="mono" style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <IconGithub size={13} />
                        {s.github_url.replace('https://github.com/', '')}
                        <IconExternalLink size={10} />
                      </a>
                    </td>
                    <td><StatusBadge status={s.status} /></td>
                    <td>
                      {s.evaluation ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span className="mono" style={{ color: 'var(--text-primary)' }}>
                            {Number(s.evaluation.percentage).toFixed(1)}%
                          </span>
                          <GradeChip grade={s.evaluation.grade_letter} />
                        </div>
                      ) : (
                        <span className="text-muted">Ungraded</span>
                      )}
                    </td>
                    <td className="mono" style={{ fontSize: 11.5 }}>{formatDate(s.submitted_at)}</td>
                    <td>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openReviewDrawer(s)}>
                        {s.evaluation ? 'Re-grade' : 'Review'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );

  const renderAnnouncements = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Announcements</h1>
          <p className="page-subtitle">Broadcast deadlines, rubric updates, and review schedules directly to student portals.</p>
        </div>
      </div>

      <div className="grid-1-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Broadcast Notice</h3>
          </div>
          <div className="card-body">
            <form className="auth-form" onSubmit={handlePublishAnnouncement}>
              <div className="field">
                <label className="field-label">Title</label>
                <input
                  className="input"
                  placeholder="e.g., Phase-2 Code Freeze Reminder"
                  value={annForm.title}
                  onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                />
              </div>
              <div className="form-grid">
                <div className="field">
                  <label className="field-label">Priority</label>
                  <select className="select" value={annForm.priority} onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}>
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Audience</label>
                  <select className="select" value={annForm.department} onChange={(e) => setAnnForm({ ...annForm, department: e.target.value })}>
                    <option value="ALL">All Departments</option>
                    {DEPARTMENTS.map((d) => <option key={d.value} value={d.value}>{d.value}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="field-label">Message</label>
                <textarea
                  className="textarea"
                  placeholder="Write clear instructions for students…"
                  value={annForm.message}
                  onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Publish Announcement
              </button>
            </form>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Published Notices</h3>
          </div>
          <div className="card-body">
            {(overview?.announcements || []).map((ann) => (
              <div key={ann.id} className="announcement-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <h4 style={{ fontSize: 14, color: 'var(--text-primary)' }}>{ann.title}</h4>
                  <PriorityBadge priority={ann.priority} />
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{ann.message}</p>
                <div className="mono text-muted" style={{ fontSize: 11, marginTop: 8 }}>
                  {ann.author_info?.full_name} · {ann.department} · {formatDate(ann.created_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );

  const renderProfile = () => (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Faculty Profile & Security</h1>
          <p className="page-subtitle">Manage your institutional faculty record and account password.</p>
        </div>
      </div>

      <div className="profile-hero">
        <div className="user-avatar lg">{user?.initials}</div>
        <div>
          <h2 style={{ fontSize: 19 }}>{user?.full_name}</h2>
          <p className="mono text-secondary" style={{ fontSize: 12.5, marginTop: 2 }}>
            Faculty ID {user?.university_id} · {user?.email}
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-info">{user?.teacher_profile?.designation || 'Faculty'}</span>
            <span className="badge badge-neutral">{user?.department_display}</span>
            {user?.teacher_profile?.office_room && (
              <span className="badge badge-neutral">{user.teacher_profile.office_room}</span>
            )}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header"><h3 className="card-title">Faculty Details</h3></div>
          <div className="card-body">
            <form className="auth-form" onSubmit={handleSaveProfile}>
              <div className="form-grid">
                <div className="field full">
                  <label className="field-label">Full Name</label>
                  <input className="input" value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">Designation</label>
                  <input className="input" value={profileForm.designation} onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">Office Room</label>
                  <input className="input" value={profileForm.office_room} onChange={(e) => setProfileForm({ ...profileForm, office_room: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">Phone</label>
                  <input className="input" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
                </div>
                <div className="field">
                  <label className="field-label">GitHub Handle</label>
                  <input className="input mono" value={profileForm.github_username} onChange={(e) => setProfileForm({ ...profileForm, github_username: e.target.value })} />
                </div>
                <div className="field full">
                  <label className="field-label">Research Area</label>
                  <input className="input" value={profileForm.research_area} onChange={(e) => setProfileForm({ ...profileForm, research_area: e.target.value })} />
                </div>
                <div className="field full">
                  <label className="field-label">Cabin / Office Hours</label>
                  <input className="input" value={profileForm.cabin_hours} onChange={(e) => setProfileForm({ ...profileForm, cabin_hours: e.target.value })} />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>Save Profile</button>
            </form>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3 className="card-title">Security & Password</h3></div>
          <div className="card-body">
            {pwdError && (
              <div className="alert alert-danger" style={{ marginBottom: 14 }}>
                <IconAlertCircle size={15} /><span>{pwdError}</span>
              </div>
            )}
            <form className="auth-form" onSubmit={handleChangePassword}>
              <div className="field">
                <label className="field-label">Current Password</label>
                <input type="password" className="input" value={pwdForm.current_password} onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })} />
              </div>
              <div className="field">
                <label className="field-label">New Password</label>
                <input type="password" className="input" value={pwdForm.new_password} onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })} />
                <PasswordStrengthMeter password={pwdForm.new_password} />
              </div>
              <div className="field">
                <label className="field-label">Confirm New Password</label>
                <input type="password" className="input" value={pwdForm.confirm_password} onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-secondary" disabled={busy}>Update Password</button>
            </form>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <AppLayout navItems={navItems} activeTab={tab} onSelectTab={setTab} onRefresh={fetchAll}>
      {loading && !overview ? (
        <div className="app-loading-screen" style={{ minHeight: '60vh' }}>
          <div className="spinner" />
          <span style={{ fontSize: 13 }}>Loading faculty command center…</span>
        </div>
      ) : error ? (
        <div className="alert alert-danger">
          <IconAlertCircle size={16} /><span>{error}</span>
        </div>
      ) : (
        <>
          {tab === 'overview' && renderOverview()}
          {tab === 'students' && renderStudents()}
          {tab === 'projects' && renderProjects()}
          {tab === 'reviews' && renderReviews()}
          {tab === 'announcements' && renderAnnouncements()}
          {tab === 'profile' && renderProfile()}
        </>
      )}

      {/* 360° Student Monitor Drawer */}
      <Drawer
        open={studentDrawerOpen}
        onClose={() => setStudentDrawerOpen(false)}
        title={studentDetail?.student?.full_name || 'Student Profile'}
        subtitle={
          studentDetail?.student
            ? `ID ${studentDetail.student.university_id} · ${studentDetail.student.email}`
            : 'Loading student telemetry…'
        }
      >
        {studentDrawerLoading || !studentDetail ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
            <div className="spinner" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="profile-hero" style={{ marginBottom: 0 }}>
              <div className="user-avatar lg">{studentDetail.student.initials}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 16 }}>{studentDetail.student.full_name}</div>
                <div className="mono text-muted" style={{ fontSize: 12 }}>
                  {studentDetail.student.department} · Year {studentDetail.student.student_profile?.year_of_study} · CGPA{' '}
                  {studentDetail.student.student_profile?.cgpa || '0.00'}
                </div>
                {studentDetail.student.github_username && (
                  <a
                    href={`https://github.com/${studentDetail.student.github_username}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mono"
                    style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 4 }}
                  >
                    <IconGithub size={12} /> github.com/{studentDetail.student.github_username}
                  </a>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="mono" style={{ fontSize: 22, fontWeight: 600 }}>
                  {studentDetail.metrics?.avg_percentage || 0}%
                </div>
                <GradeChip grade={studentDetail.metrics?.overall_grade} />
              </div>
            </div>

            <div className="detail-kv-grid">
              <div className="detail-kv">
                <div className="detail-kv-label">Assigned / Approved</div>
                <div className="detail-kv-value mono">
                  {studentDetail.metrics?.approved || 0} / {studentDetail.metrics?.total_projects || 0}
                </div>
              </div>
              <div className="detail-kv">
                <div className="detail-kv-label">GitHub Submissions</div>
                <div className="detail-kv-value mono">{studentDetail.metrics?.submissions_count || 0}</div>
              </div>
              <div className="detail-kv">
                <div className="detail-kv-label">Phone</div>
                <div className="detail-kv-value mono">{studentDetail.student.phone || '—'}</div>
              </div>
              <div className="detail-kv">
                <div className="detail-kv-label">Specialization</div>
                <div className="detail-kv-value">{studentDetail.student.student_profile?.specialization || '—'}</div>
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h4 className="card-title">Performance Trajectory</h4></div>
              <div className="card-body compact">
                <PerformanceLineChart data={studentDetail.metrics?.performance_trend} />
              </div>
            </div>

            <div className="card">
              <div className="card-header"><h4 className="card-title">Rubric Averages</h4></div>
              <div className="card-body compact">
                <RubricBarChart rubric={studentDetail.metrics?.rubric_averages} />
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: 13.5, marginBottom: 10 }}>Assigned Projects & GitHub Links</h4>
              {(studentDetail.assignments || []).length === 0 ? (
                <div className="text-muted" style={{ fontSize: 12.5 }}>No projects assigned to this student yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {studentDetail.assignments.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        padding: 14,
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-inset)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div>
                          <div className="project-code">{a.project_info?.code}</div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{a.project_info?.title}</div>
                        </div>
                        <StatusBadge status={a.status} />
                      </div>
                      <div style={{ marginTop: 10 }}>
                        <div className="progress-track sm">
                          <div className={`progress-fill ${a.status === 'approved' ? 'success' : ''}`} style={{ width: `${a.progress_pct}%` }} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, gap: 10, flexWrap: 'wrap' }}>
                        {a.github_url ? (
                          <a href={a.github_url} target="_blank" rel="noopener noreferrer" className="mono" style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <IconGithub size={12} /> {a.github_url.replace('https://github.com/', '')} <IconExternalLink size={10} />
                          </a>
                        ) : (
                          <span className="text-muted" style={{ fontSize: 11.5 }}>No GitHub link submitted yet</span>
                        )}
                        {a.submissions?.[0] && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openReviewDrawer(a.submissions[0])}
                          >
                            {a.submissions[0].evaluation ? 'View / Re-grade' : 'Evaluate'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Faculty Rubric Evaluation Drawer */}
      <Drawer
        open={Boolean(reviewSubmission)}
        onClose={() => setReviewSubmission(null)}
        title="Rubric Evaluation"
        subtitle={
          reviewSubmission
            ? `${reviewSubmission.project_code} v${reviewSubmission.version} · ${reviewSubmission.student_info?.full_name} (${reviewSubmission.student_info?.university_id})`
            : ''
        }
      >
        {reviewSubmission && (
          <form onSubmit={handleSaveEvaluation} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div className="detail-kv-label" style={{ marginBottom: 6 }}>Submitted GitHub Repository</div>
              <a href={reviewSubmission.github_url} target="_blank" rel="noopener noreferrer" className="github-link-box">
                <IconGithub size={15} />
                <span style={{ flex: 1 }}>{reviewSubmission.github_url}</span>
                <IconExternalLink size={13} />
              </a>
              <div className="mono text-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                Branch: {reviewSubmission.branch_name || 'main'}
                {reviewSubmission.commit_hash ? ` · Commit: ${reviewSubmission.commit_hash}` : ''}
                {reviewSubmission.live_demo_url ? ' · Live demo attached' : ''}
              </div>
              {reviewSubmission.live_demo_url && (
                <a href={reviewSubmission.live_demo_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Open live demo <IconExternalLink size={11} />
                </a>
              )}
            </div>

            <div className="detail-kv">
              <div className="detail-kv-label">Student Submission Notes</div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                {reviewSubmission.summary}
              </p>
            </div>

            <div className="card">
              <div className="card-header"><h4 className="card-title">5-Criteria Rubric (0–20 each)</h4></div>
              <div className="card-body compact">
                {[
                  { key: 'code_quality', label: 'Code Quality' },
                  { key: 'architecture', label: 'Architecture' },
                  { key: 'documentation', label: 'Documentation' },
                  { key: 'innovation', label: 'Innovation' },
                  { key: 'timeliness', label: 'Timeliness' },
                ].map((c) => (
                  <div key={c.key} className="rubric-row">
                    <span className="rubric-label">{c.label}</span>
                    <input
                      type="range"
                      min="0"
                      max="20"
                      className="rubric-slider"
                      value={evalForm[c.key]}
                      onChange={(e) => setEvalForm({ ...evalForm, [c.key]: Number(e.target.value) })}
                    />
                    <span className="rubric-score">{evalForm[c.key]}/20</span>
                  </div>
                ))}

                <div className="rubric-total-bar">
                  <div>
                    <div className="text-muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Computed Total
                    </div>
                    <div className="mono" style={{ fontSize: 22, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {rubricTotal}%
                    </div>
                  </div>
                  <GradeChip grade={computeGradeFromPct(rubricTotal)} />
                </div>
              </div>
            </div>

            <div className="field">
              <label className="field-label">Verdict</label>
              <div className="auth-tabs" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className={`auth-tab ${evalForm.verdict === 'approved' ? 'active' : ''}`}
                  onClick={() => setEvalForm({ ...evalForm, verdict: 'approved' })}
                >
                  Approve Deliverable
                </button>
                <button
                  type="button"
                  className={`auth-tab ${evalForm.verdict === 'revision_requested' ? 'active' : ''}`}
                  onClick={() => setEvalForm({ ...evalForm, verdict: 'revision_requested' })}
                >
                  Request Revision
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label">Feedback Comments</label>
              <textarea
                className="textarea"
                placeholder="Provide constructive architectural and code-level feedback…"
                value={evalForm.feedback}
                onChange={(e) => setEvalForm({ ...evalForm, feedback: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setReviewSubmission(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={busy}>
                {busy ? 'Publishing…' : 'Publish Evaluation to Student'}
              </button>
            </div>
          </form>
        )}
      </Drawer>

      {/* Assign New Project Modal */}
      <Modal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        title="Assign New Project"
        subtitle="Create a structured project brief and assign it directly through the portal."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateProjectOpen(false)}>Cancel</button>
            <button type="submit" form="create-project-form" className="btn btn-primary" disabled={busy}>
              {busy ? 'Assigning…' : 'Create & Assign Project'}
            </button>
          </>
        }
      >
        <form id="create-project-form" className="auth-form" onSubmit={handleCreateProject}>
          <div className="form-grid">
            <div className="field full">
              <label className="field-label">Project Title</label>
              <input
                className="input"
                placeholder="e.g., Real-Time Distributed Log Aggregator"
                value={projectForm.title}
                onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label className="field-label">Category</label>
              <select className="select" value={projectForm.category} onChange={(e) => setProjectForm({ ...projectForm, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field-label">Priority</label>
              <select className="select" value={projectForm.priority} onChange={(e) => setProjectForm({ ...projectForm, priority: e.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="field">
              <label className="field-label">Due Date</label>
              <input
                type="date"
                className="input"
                value={projectForm.due_date}
                onChange={(e) => setProjectForm({ ...projectForm, due_date: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label className="field-label">Max Marks</label>
              <input
                type="number"
                className="input mono"
                min="10"
                max="500"
                value={projectForm.max_score}
                onChange={(e) => setProjectForm({ ...projectForm, max_score: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">Department</label>
              <select className="select" value={projectForm.department} onChange={(e) => setProjectForm({ ...projectForm, department: e.target.value })}>
                {DEPARTMENTS.map((d) => <option key={d.value} value={d.value}>{d.value}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field-label">Tech Stack (comma separated)</label>
              <input
                className="input"
                placeholder="React, Django, PostgreSQL"
                value={projectForm.tech_stack}
                onChange={(e) => setProjectForm({ ...projectForm, tech_stack: e.target.value })}
              />
            </div>
            <div className="field full">
              <label className="field-label">Description</label>
              <textarea
                className="textarea"
                placeholder="Provide clear problem statement and expectations…"
                value={projectForm.description}
                onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                required
              />
            </div>
            <div className="field full">
              <label className="field-label">Milestones (one per line)</label>
              <textarea
                className="textarea"
                value={projectForm.milestonesText}
                onChange={(e) => setProjectForm({ ...projectForm, milestonesText: e.target.value })}
              />
            </div>

            <div className="field full">
              <div className="field-label">
                <span>Assign Students</span>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={projectForm.assign_all}
                    onChange={(e) => setProjectForm({ ...projectForm, assign_all: e.target.checked })}
                  />
                  Assign to all students ({students.length})
                </label>
              </div>
              {!projectForm.assign_all && (
                <div className="student-picker">
                  {students.map((st) => {
                    const checked = projectForm.student_ids.includes(st.id);
                    return (
                      <label key={st.id} className="student-picker-item">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setProjectForm((prev) => ({
                              ...prev,
                              student_ids: checked
                                ? prev.student_ids.filter((id) => id !== st.id)
                                : [...prev.student_ids, st.id],
                            }));
                          }}
                        />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{st.full_name}</div>
                          <div className="mono text-muted" style={{ fontSize: 11 }}>
                            {st.university_id} · {st.department} · {st.email}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* Assign More Students Modal */}
      <Modal
        open={Boolean(assignMoreProject)}
        onClose={() => setAssignMoreProject(null)}
        title={`Assign Students · ${assignMoreProject?.code || ''}`}
        subtitle={assignMoreProject?.title}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAssignMoreProject(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={busy || assignMoreIds.length === 0} onClick={handleAssignMore}>
              Assign Selected ({assignMoreIds.length})
            </button>
          </>
        }
      >
        <div className="student-picker" style={{ maxHeight: 300 }}>
          {students.map((st) => {
            const checked = assignMoreIds.includes(st.id);
            return (
              <label key={st.id} className="student-picker-item">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setAssignMoreIds((prev) =>
                      checked ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                    )
                  }
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>{st.full_name}</div>
                  <div className="mono text-muted" style={{ fontSize: 11 }}>
                    {st.university_id} · {st.department}
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </Modal>
    </AppLayout>
  );
}
