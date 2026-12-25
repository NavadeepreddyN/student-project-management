/**
 * Client-side validators matching backend Django rules strictly:
 * - Official email must end with @kluniversity.in
 * - Student ID: exactly 10 digits
 * - Teacher ID: exactly 4 digits
 * - GitHub repository URL validation
 * - Real-time password strength analyzer
 */

export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@kluniversity\.in$/i;
export const STUDENT_ID_REGEX = /^\d{10}$/;
export const TEACHER_ID_REGEX = /^\d{4}$/;
export const GITHUB_URL_REGEX = /^https?:\/\/(www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(\.git)?(\/.*)?$/i;

export function isValidKluEmail(email) {
  return EMAIL_REGEX.test((email || '').trim());
}

export function isValidUniversityId(id, role) {
  const cleaned = (id || '').trim();
  if (role === 'student') return STUDENT_ID_REGEX.test(cleaned);
  if (role === 'teacher') return TEACHER_ID_REGEX.test(cleaned);
  return false;
}

export function isValidGithubUrl(url) {
  return GITHUB_URL_REGEX.test((url || '').trim());
}

export function evaluatePasswordStrength(password) {
  const pwd = password || '';
  const checks = {
    min_length: pwd.length >= 8,
    recommended_length: pwd.length >= 12,
    has_uppercase: /[A-Z]/.test(pwd),
    has_lowercase: /[a-z]/.test(pwd),
    has_number: /\d/.test(pwd),
    has_special: /[^A-Za-z0-9\s]/.test(pwd),
    no_spaces: pwd.length > 0 && !/\s/.test(pwd),
  };

  let score = 0;
  if (checks.min_length) score += 20;
  if (checks.recommended_length) score += 15;
  if (checks.has_uppercase) score += 15;
  if (checks.has_lowercase) score += 15;
  if (checks.has_number) score += 15;
  if (checks.has_special) score += 20;

  const lower = pwd.toLowerCase();
  const commonWeak = ['password', '123456', 'qwerty', 'admin', 'kluniversity', 'welcome'];
  if (pwd && commonWeak.some((token) => lower.includes(token))) {
    score = Math.max(0, score - 25);
  }
  if (/(.)\1{2,}/.test(pwd)) {
    score = Math.max(0, score - 10);
  }
  if (pwd && !checks.no_spaces) {
    score = Math.max(0, score - 10);
  }
  score = Math.min(100, score);

  let label = 'Empty';
  let level = 0;
  if (!pwd) {
    label = 'Enter password';
    level = 0;
  } else if (score < 30) {
    label = 'Very Weak';
    level = 1;
  } else if (score < 50) {
    label = 'Weak';
    level = 2;
  } else if (score < 70) {
    label = 'Fair';
    level = 3;
  } else if (score < 85) {
    label = 'Good';
    level = 4;
  } else {
    label = 'Strong';
    level = 5;
  }

  const is_acceptable =
    checks.min_length &&
    checks.has_uppercase &&
    checks.has_lowercase &&
    checks.has_number &&
    checks.has_special &&
    checks.no_spaces;

  return { score, level, label, checks, is_acceptable };
}

export const DEPARTMENTS = [
  { value: 'CSE', label: 'CSE — Computer Science & Engineering' },
  { value: 'AI&DS', label: 'AI&DS — AI & Data Science' },
  { value: 'CSIT', label: 'CSIT — CS & Information Technology' },
  { value: 'ECE', label: 'ECE — Electronics & Communication' },
  { value: 'IT', label: 'IT — Information Technology' },
  { value: 'EEE', label: 'EEE — Electrical & Electronics' },
  { value: 'ME', label: 'ME — Mechanical Engineering' },
  { value: 'CE', label: 'CE — Civil Engineering' },
];

export const CATEGORIES = [
  'Full Stack',
  'AI / ML',
  'Cloud & DevOps',
  'Cybersecurity',
  'Systems',
  'Data Engineering',
  'Mobile',
  'IoT',
];
