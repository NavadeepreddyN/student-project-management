import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import Logo from '../components/Logo';
import PasswordStrengthMeter from '../components/PasswordStrengthMeter';
import {
  DEPARTMENTS,
  evaluatePasswordStrength,
  isValidKluEmail,
} from '../utils/validators';
import {
  IconAlertCircle,
  IconBarChart,
  IconEye,
  IconEyeOff,
  IconGithub,
  IconHash,
  IconLock,
  IconMail,
  IconRefresh,
  IconShield,
  IconUser,
} from '../components/Icons';

export default function LandingAuthPage() {
  const { login, register } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Registered faculty list for student registration dropdown
  const [facultyList, setFacultyList] = useState([]);
  const [facultyLoading, setFacultyLoading] = useState(false);
  const [facultyError, setFacultyError] = useState('');

  // Unified login form (no role selector cards!)
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration form (role automatically detected from University ID: 10 digits = Student, 4 digits = Faculty)
  const [reg, setReg] = useState({
    full_name: '',
    email: '',
    university_id: '',
    department: 'CSE',
    advisor_id: '',
    github_username: '',
    year_of_study: 3,
    semester: 6,
    section: 'S1',
    designation: 'Assistant Professor',
    office_room: 'C-Block 402',
    password: '',
    confirm_password: '',
  });

  const cleanUid = reg.university_id.trim();
  const detectedRole =
    cleanUid.length === 4 ? 'teacher' : cleanUid.length === 10 ? 'student' : null;
  const isFacultyDetected = detectedRole === 'teacher';
  const emailValid = reg.email.length === 0 ? null : isValidKluEmail(reg.email);
  const idValid = cleanUid.length === 0 ? null : detectedRole !== null;

  const loadFacultyList = useCallback(async () => {
    setFacultyLoading(true);
    setFacultyError('');
    try {
      const data = await apiRequest('/auth/teachers/', { auth: false });
      const list = data.teachers || [];
      setFacultyList(list);
      setReg((prev) => {
        if (prev.advisor_id || list.length === 0) return prev;
        return { ...prev, advisor_id: String(list[0].id) };
      });
    } catch {
      setFacultyError('Could not load faculty directory. Ensure the Django server is running.');
    } finally {
      setFacultyLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'register') {
      loadFacultyList();
    }
  }, [mode, loadFacultyList]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setFormError('');
    setFieldErrors({});
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});

    const cleanedId = identifier.trim();
    if (!cleanedId) {
      setFieldErrors({ identifier: 'Enter your @kluniversity.in email or university ID.' });
      return;
    }

    let inferredRole;
    if (cleanedId.includes('@')) {
      if (!isValidKluEmail(cleanedId)) {
        setFieldErrors({ identifier: 'Only official @kluniversity.in email addresses are accepted.' });
        return;
      }
    } else if (/^\d{10}$/.test(cleanedId)) {
      inferredRole = 'student';
    } else if (/^\d{4}$/.test(cleanedId)) {
      inferredRole = 'teacher';
    } else {
      setFieldErrors({
        identifier: 'Enter a valid @kluniversity.in email, 10-digit Student ID, or 4-digit Faculty ID.',
      });
      return;
    }

    if (!loginPassword) {
      setFieldErrors({ password: 'Enter your password.' });
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(cleanedId, loginPassword, inferredRole);
      showToast(`Signed in as ${user.full_name}`, 'success');
    } catch (err) {
      setFormError(err.message || 'Sign in failed.');
      if (err.errors) setFieldErrors(err.errors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});

    const errs = {};
    if (reg.full_name.trim().length < 2) {
      errs.full_name = 'Enter your full name.';
    }
    if (!isValidKluEmail(reg.email)) {
      errs.email = 'Only official @kluniversity.in email addresses are permitted.';
    }
    if (!detectedRole) {
      errs.university_id = 'Enter exactly 10 digits for a Student ID or 4 digits for a Faculty ID.';
    }
    const pwdEval = evaluatePasswordStrength(reg.password);
    if (!pwdEval.is_acceptable) {
      errs.password = 'Use 8+ characters with uppercase, lowercase, number, and symbol.';
    }
    if (reg.password !== reg.confirm_password) {
      errs.confirm_password = 'Passwords do not match.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('Please resolve the highlighted validation issues.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        role: detectedRole,
        full_name: reg.full_name.trim(),
        email: reg.email.trim().toLowerCase(),
        university_id: cleanUid,
        department: reg.department,
        github_username: reg.github_username.trim(),
        password: reg.password,
        confirm_password: reg.confirm_password,
      };

      if (detectedRole === 'student') {
        payload.year_of_study = Number(reg.year_of_study);
        payload.semester = Number(reg.semester);
        payload.section = reg.section.trim() || 'S1';
        if (reg.advisor_id) {
          payload.advisor_id = Number(reg.advisor_id);
        }
      } else {
        payload.designation = reg.designation.trim() || 'Assistant Professor';
        payload.office_room = reg.office_room.trim() || 'C-Block 402';
      }

      const user = await register(payload);
      showToast(`Welcome to KLU ProjectHub, ${user.full_name}`, 'success');
    } catch (err) {
      setFormError(err.message || 'Registration failed.');
      if (err.errors) setFieldErrors(err.errors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Left Official KL University Campus Showcase Panel */}
      <aside className="auth-brand-panel">
        <div className="auth-grid-bg" />

        <div style={{ position: 'relative', zIndex: 1 }}>
          <Logo onDark />
        </div>

        <div className="auth-brand-content">
          <div className="auth-eyebrow">
            <IconShield size={13} />
            KL (Deemed to be University) · Project Portal
          </div>
          <h1 className="auth-headline">
            Engineering project oversight, built with precision.
          </h1>
          <p className="auth-lead">
            Koneru Lakshmaiah Education Foundation’s unified academic portal where students upload
            versioned GitHub repositories and track rubric scores while faculty assign, monitor,
            and evaluate every deliverable.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <IconShield size={16} />
              </div>
              <div>
                <h4>Verified Institutional Access</h4>
                <p>Strictly restricted to @kluniversity.in accounts with 10-digit student & 4-digit faculty IDs.</p>
              </div>
            </div>
            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <IconGithub size={16} />
              </div>
              <div>
                <h4>Versioned GitHub Submissions</h4>
                <p>Submit repository links, branches, commit references, and live demos with full revision history.</p>
              </div>
            </div>
            <div className="auth-feature-item">
              <div className="auth-feature-icon">
                <IconBarChart size={16} />
              </div>
              <div>
                <h4>360° Performance Telemetry</h4>
                <p>Five-criteria rubric evaluations, cohort analytics, and real-time progress synced to both dashboards.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-brand-footer">
          <span>© 2026 KL University, Vaddeswaram · ProjectHub</span>
          <div className="auth-stack-tags">
            <span className="auth-stack-tag">React.js</span>
            <span className="auth-stack-tag">Django</span>
            <span className="auth-stack-tag">PostgreSQL</span>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <section className="auth-form-panel">
        <div className="auth-card fade-in">
          <div className="auth-mobile-logo">
            <Logo />
          </div>

          <div className="auth-card-header">
            <h2 className="auth-card-title">
              {mode === 'login' ? 'Sign in to your portal' : 'Create institutional account'}
            </h2>
            <p className="auth-card-subtitle">
              {mode === 'login'
                ? 'Use your official @kluniversity.in email or University ID to continue.'
                : 'Register using your @kluniversity.in email and 10-digit Student or 4-digit Faculty ID.'}
            </p>
          </div>

          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
          </div>

          {formError && (
            <div className="alert alert-danger" style={{ marginBottom: 16 }}>
              <IconAlertCircle size={15} />
              <span>{formError}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form className="auth-form" onSubmit={handleLogin} noValidate>
              <div className="field">
                <label className="field-label" htmlFor="login-identifier">
                  <span>Email or University ID</span>
                  <span className="mono field-hint">@kluniversity.in</span>
                </label>
                <div className="input-wrap">
                  <span className="input-icon">
                    <IconMail size={15} />
                  </span>
                  <input
                    id="login-identifier"
                    type="text"
                    className={`input has-icon ${fieldErrors.identifier ? 'is-invalid' : ''}`}
                    placeholder="name@kluniversity.in or University ID"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                  />
                </div>
                {fieldErrors.identifier && <span className="field-error">{fieldErrors.identifier}</span>}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="login-password">
                  <span>Password</span>
                </label>
                <div className="input-wrap">
                  <span className="input-icon">
                    <IconLock size={15} />
                  </span>
                  <input
                    id="login-password"
                    type={showPwd ? 'text' : 'password'}
                    className={`input has-icon has-action ${fieldErrors.password ? 'is-invalid' : ''}`}
                    placeholder="Enter your password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                  </button>
                </div>
                {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
              </div>

              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting} style={{ marginTop: 4 }}>
                {submitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={handleRegister} noValidate>
              <div className="form-grid">
                <div className="field full">
                  <label className="field-label" htmlFor="reg-name">Full Name</label>
                  <div className="input-wrap">
                    <span className="input-icon"><IconUser size={15} /></span>
                    <input
                      id="reg-name"
                      type="text"
                      className={`input has-icon ${fieldErrors.full_name ? 'is-invalid' : ''}`}
                      placeholder="Enter your full name"
                      value={reg.full_name}
                      onChange={(e) => setReg({ ...reg, full_name: e.target.value })}
                    />
                  </div>
                  {fieldErrors.full_name && <span className="field-error">{fieldErrors.full_name}</span>}
                </div>

                <div className="field full">
                  <label className="field-label" htmlFor="reg-email">
                    <span>University Email</span>
                    <span className="mono field-hint">@kluniversity.in only</span>
                  </label>
                  <div className="input-wrap">
                    <span className="input-icon"><IconMail size={15} /></span>
                    <input
                      id="reg-email"
                      type="email"
                      className={`input has-icon ${
                        fieldErrors.email || emailValid === false
                          ? 'is-invalid'
                          : emailValid === true
                            ? 'is-valid'
                            : ''
                      }`}
                      placeholder="id@kluniversity.in"
                      value={reg.email}
                      onChange={(e) => setReg({ ...reg, email: e.target.value })}
                      autoComplete="email"
                    />
                  </div>
                  {fieldErrors.email ? (
                    <span className="field-error">{fieldErrors.email}</span>
                  ) : (
                    emailValid === false && (
                      <span className="field-error">Only @kluniversity.in email addresses are allowed.</span>
                    )
                  )}
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="reg-uid">
                    <span>University ID</span>
                    {detectedRole ? (
                      <span className="detected-role-pill">
                        {detectedRole === 'teacher' ? 'Faculty' : 'Student'}
                      </span>
                    ) : (
                      <span className="mono field-hint">10 or 4 digits</span>
                    )}
                  </label>
                  <div className="input-wrap">
                    <span className="input-icon"><IconHash size={15} /></span>
                    <input
                      id="reg-uid"
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      className={`input mono has-icon ${
                        fieldErrors.university_id || (cleanUid.length > 0 && !idValid)
                          ? 'is-invalid'
                          : idValid === true
                            ? 'is-valid'
                            : ''
                      }`}
                      placeholder="10-digit or 4-digit ID"
                      value={reg.university_id}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                        setReg({ ...reg, university_id: digitsOnly });
                      }}
                    />
                  </div>
                  {fieldErrors.university_id && <span className="field-error">{fieldErrors.university_id}</span>}
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="reg-dept">Department</label>
                  <select
                    id="reg-dept"
                    className="select"
                    value={reg.department}
                    onChange={(e) => setReg({ ...reg, department: e.target.value })}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d.value} value={d.value}>{d.value}</option>
                    ))}
                  </select>
                </div>

                {!isFacultyDetected ? (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor="reg-year">Year of Study</label>
                      <select
                        id="reg-year"
                        className="select"
                        value={reg.year_of_study}
                        onChange={(e) => setReg({ ...reg, year_of_study: Number(e.target.value) })}
                      >
                        <option value={1}>1st Year</option>
                        <option value={2}>2nd Year</option>
                        <option value={3}>3rd Year</option>
                        <option value={4}>4th Year</option>
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="reg-gh">GitHub Username</label>
                      <div className="input-wrap">
                        <span className="input-icon"><IconGithub size={15} /></span>
                        <input
                          id="reg-gh"
                          type="text"
                          className="input has-icon"
                          placeholder="username"
                          value={reg.github_username}
                          onChange={(e) => setReg({ ...reg, github_username: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Registered Faculty Advisor List */}
                    <div className="field full">
                      <label className="field-label" htmlFor="reg-advisor">
                        <span>Select Faculty Advisor</span>
                        <span className="mono field-hint">
                          {facultyLoading
                            ? 'Loading…'
                            : `${facultyList.length} registered`}
                        </span>
                      </label>
                      <div className="faculty-select-row">
                        <select
                          id="reg-advisor"
                          className="select"
                          style={{ flex: 1 }}
                          value={reg.advisor_id}
                          onChange={(e) => setReg({ ...reg, advisor_id: e.target.value })}
                          disabled={facultyLoading || facultyList.length === 0}
                        >
                          {facultyList.length === 0 ? (
                            <option value="">
                              {facultyLoading
                                ? 'Loading registered faculty…'
                                : 'No faculty registered yet'}
                            </option>
                          ) : (
                            <>
                              <option value="">Choose a faculty mentor…</option>
                              {facultyList.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.full_name} (ID {f.university_id}) · {f.department} — {f.designation}
                                </option>
                              ))}
                            </>
                          )}
                        </select>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={loadFacultyList}
                          title="Refresh faculty list"
                          aria-label="Refresh faculty list"
                        >
                          <IconRefresh size={14} />
                        </button>
                      </div>
                      {facultyError && <span className="field-error">{facultyError}</span>}
                      {fieldErrors.advisor_id && <span className="field-error">{fieldErrors.advisor_id}</span>}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor="reg-desig">Designation</label>
                      <input
                        id="reg-desig"
                        type="text"
                        className="input"
                        placeholder="Professor / Asst. Prof"
                        value={reg.designation}
                        onChange={(e) => setReg({ ...reg, designation: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="reg-office">Office / Cabin</label>
                      <input
                        id="reg-office"
                        type="text"
                        className="input"
                        placeholder="C-Block 402"
                        value={reg.office_room}
                        onChange={(e) => setReg({ ...reg, office_room: e.target.value })}
                      />
                    </div>
                  </>
                )}

                <div className="field full">
                  <label className="field-label" htmlFor="reg-password">Password</label>
                  <div className="input-wrap">
                    <span className="input-icon"><IconLock size={15} /></span>
                    <input
                      id="reg-password"
                      type={showPwd ? 'text' : 'password'}
                      className={`input has-icon has-action ${fieldErrors.password ? 'is-invalid' : ''}`}
                      placeholder="Create a strong password"
                      value={reg.password}
                      onChange={(e) => setReg({ ...reg, password: e.target.value })}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="input-action"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? 'Hide password' : 'Show password'}
                    >
                      {showPwd ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                    </button>
                  </div>
                  {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
                  <PasswordStrengthMeter password={reg.password} />
                </div>

                <div className="field full">
                  <label className="field-label" htmlFor="reg-confirm">Confirm Password</label>
                  <div className="input-wrap">
                    <span className="input-icon"><IconLock size={15} /></span>
                    <input
                      id="reg-confirm"
                      type={showPwd ? 'text' : 'password'}
                      className={`input has-icon ${fieldErrors.confirm_password ? 'is-invalid' : ''}`}
                      placeholder="Re-enter your password"
                      value={reg.confirm_password}
                      onChange={(e) => setReg({ ...reg, confirm_password: e.target.value })}
                      autoComplete="new-password"
                    />
                  </div>
                  {fieldErrors.confirm_password && (
                    <span className="field-error">{fieldErrors.confirm_password}</span>
                  )}
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting} style={{ marginTop: 6 }}>
                {submitting
                  ? 'Creating account…'
                  : detectedRole === 'teacher'
                    ? 'Register Faculty Account'
                    : 'Register Student Account'}
              </button>
            </form>
          )}

          <div className="auth-policy-note">
            <IconShield size={14} style={{ flexShrink: 0 }} />
            <span>
              Only official <code className="mono">@kluniversity.in</code> email addresses are
              permitted. Enter a 10-digit ID for Students or a 4-digit ID for Faculty.
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
