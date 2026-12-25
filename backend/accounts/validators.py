"""Strict domain, university ID, GitHub URL, and password strength validators."""
import re
from django.conf import settings
from django.core.exceptions import ValidationError


EMAIL_PATTERN = re.compile(r'^[a-zA-Z0-9._%+-]+@kluniversity\.in$', re.IGNORECASE)
STUDENT_ID_PATTERN = re.compile(r'^\d{10}$')
TEACHER_ID_PATTERN = re.compile(r'^\d{4}$')
GITHUB_URL_PATTERN = re.compile(
    r'^https?://(www\.)?github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(\.git)?(/.*)?$',
    re.IGNORECASE,
)


def normalize_klu_email(email: str) -> str:
    return (email or '').strip().lower()


def validate_klu_email(email: str) -> str:
    """Only allow @kluniversity.in institutional email addresses."""
    cleaned = normalize_klu_email(email)
    if not cleaned:
        raise ValidationError('University email address is required.')
    if not EMAIL_PATTERN.match(cleaned):
        domain = getattr(settings, 'ALLOWED_EMAIL_DOMAIN', 'kluniversity.in')
        raise ValidationError(
            f'Only official @{domain} email addresses are permitted.'
        )
    return cleaned


def validate_university_id(university_id: str, role: str) -> str:
    """Students must have exactly 10 digits; teachers must have exactly 4 digits."""
    cleaned = (university_id or '').strip()
    if not cleaned:
        raise ValidationError('University ID is required.')

    if role == 'student':
        if not STUDENT_ID_PATTERN.match(cleaned):
            raise ValidationError(
                'Student University ID must be exactly 10 numeric digits (e.g., 2200030123).'
            )
    elif role == 'teacher':
        if not TEACHER_ID_PATTERN.match(cleaned):
            raise ValidationError(
                'Faculty University ID must be exactly 4 numeric digits (e.g., 1042).'
            )
    else:
        raise ValidationError('Invalid account role specified.')

    return cleaned


def validate_github_url(url: str) -> str:
    """Ensure submission links point to a valid GitHub repository."""
    cleaned = (url or '').strip()
    if not cleaned:
        raise ValidationError('GitHub repository URL is required.')
    if not GITHUB_URL_PATTERN.match(cleaned):
        raise ValidationError(
            'Enter a valid GitHub repository URL (e.g., https://github.com/username/repository).'
        )
    return cleaned


def evaluate_password_strength(password: str) -> dict:
    """
    Analyze password strength and return structured metrics suitable for
    both server-side enforcement and real-time UI feedback.
    """
    pwd = password or ''
    checks = {
        'min_length': len(pwd) >= 8,
        'recommended_length': len(pwd) >= 12,
        'has_uppercase': bool(re.search(r'[A-Z]', pwd)),
        'has_lowercase': bool(re.search(r'[a-z]', pwd)),
        'has_number': bool(re.search(r'\d', pwd)),
        'has_special': bool(re.search(r'[^A-Za-z0-9\s]', pwd)),
        'no_spaces': not bool(re.search(r'\s', pwd)) if pwd else False,
    }

    score = 0
    if checks['min_length']:
        score += 20
    if checks['recommended_length']:
        score += 15
    if checks['has_uppercase']:
        score += 15
    if checks['has_lowercase']:
        score += 15
    if checks['has_number']:
        score += 15
    if checks['has_special']:
        score += 20

    # Penalties for trivial patterns
    lower = pwd.lower()
    common_weak = ('password', '123456', 'qwerty', 'admin', 'kluniversity', 'welcome')
    if pwd and any(token in lower for token in common_weak):
        score = max(0, score - 25)
    if re.search(r'(.)\1{2,}', pwd):
        score = max(0, score - 10)
    if not checks['no_spaces'] and pwd:
        score = max(0, score - 10)

    score = min(100, score)

    if not pwd:
        label, level = 'Empty', 0
    elif score < 30:
        label, level = 'Very Weak', 1
    elif score < 50:
        label, level = 'Weak', 2
    elif score < 70:
        label, level = 'Fair', 3
    elif score < 85:
        label, level = 'Good', 4
    else:
        label, level = 'Strong', 5

    suggestions = []
    if not checks['min_length']:
        suggestions.append('Use at least 8 characters.')
    if not checks['has_uppercase']:
        suggestions.append('Add an uppercase letter (A–Z).')
    if not checks['has_lowercase']:
        suggestions.append('Add a lowercase letter (a–z).')
    if not checks['has_number']:
        suggestions.append('Include at least one number (0–9).')
    if not checks['has_special']:
        suggestions.append('Add a special symbol (!@#$%^&*).')
    if pwd and not checks['no_spaces']:
        suggestions.append('Remove spaces from your password.')

    # Minimum acceptable threshold for registration: 4 core rules + length >= 8
    is_acceptable = (
        checks['min_length']
        and checks['has_uppercase']
        and checks['has_lowercase']
        and checks['has_number']
        and checks['has_special']
        and checks['no_spaces']
    )

    return {
        'score': score,
        'level': level,
        'label': label,
        'is_acceptable': is_acceptable,
        'checks': checks,
        'suggestions': suggestions,
    }


def validate_strong_password(password: str) -> str:
    result = evaluate_password_strength(password)
    if not result['is_acceptable']:
        missing = ' '.join(result['suggestions'][:3]) or 'Choose a stronger password.'
        raise ValidationError(f'Password is too weak ({result["label"]}). {missing}')
    return password
