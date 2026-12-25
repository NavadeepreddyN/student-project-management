"""Custom User and Student/Teacher profile models."""
from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models

from .validators import validate_klu_email, validate_university_id


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, university_id, role, full_name, password=None, **extra_fields):
        email = validate_klu_email(email)
        university_id = validate_university_id(university_id, role)
        if not full_name:
            raise ValueError('Full name is required.')

        user = self.model(
            email=email,
            university_id=university_id,
            role=role,
            full_name=full_name.strip(),
            **extra_fields,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, university_id, full_name, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        return self.create_user(
            email=email,
            university_id=university_id,
            role=User.Role.TEACHER,
            full_name=full_name,
            password=password,
            **extra_fields,
        )


class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        STUDENT = 'student', 'Student'
        TEACHER = 'teacher', 'Faculty / Teacher'

    DEPARTMENTS = [
        ('CSE', 'Computer Science & Engineering'),
        ('ECE', 'Electronics & Communication Engineering'),
        ('AI&DS', 'Artificial Intelligence & Data Science'),
        ('CSIT', 'Computer Science & Information Technology'),
        ('IT', 'Information Technology'),
        ('ME', 'Mechanical Engineering'),
        ('CE', 'Civil Engineering'),
        ('EEE', 'Electrical & Electronics Engineering'),
    ]

    email = models.EmailField(unique=True, max_length=255, db_index=True)
    university_id = models.CharField(max_length=10, unique=True, db_index=True)
    role = models.CharField(max_length=16, choices=Role.choices, db_index=True)
    full_name = models.CharField(max_length=150)
    department = models.CharField(max_length=20, choices=DEPARTMENTS, default='CSE')
    phone = models.CharField(max_length=20, blank=True, default='')
    github_username = models.CharField(max_length=100, blank=True, default='')
    bio = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['university_id', 'full_name']

    class Meta:
        db_table = 'klu_users'
        ordering = ['full_name']

    def clean(self):
        super().clean()
        self.email = validate_klu_email(self.email)
        self.university_id = validate_university_id(self.university_id, self.role)

    def save(self, *args, **kwargs):
        self.email = (self.email or '').strip().lower()
        self.university_id = (self.university_id or '').strip()
        if not self.is_superuser:
            self.full_clean(exclude=['password'])
        super().save(*args, **kwargs)

    @property
    def is_student(self) -> bool:
        return self.role == self.Role.STUDENT

    @property
    def is_teacher(self) -> bool:
        return self.role == self.Role.TEACHER

    @property
    def initials(self) -> str:
        parts = [p for p in self.full_name.strip().split() if p]
        if len(parts) >= 2:
            return f'{parts[0][0]}{parts[-1][0]}'.upper()
        return self.full_name[:2].upper() if self.full_name else 'KL'

    def __str__(self):
        return f'{self.full_name} ({self.university_id}) — {self.role}'


class StudentProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student_profile')
    year_of_study = models.PositiveSmallIntegerField(default=3)
    semester = models.PositiveSmallIntegerField(default=6)
    section = models.CharField(max_length=10, default='S1')
    specialization = models.CharField(max_length=120, blank=True, default='Full Stack Engineering')
    cgpa = models.DecimalField(max_digits=4, decimal_places=2, default=0.00)
    linkedin_url = models.URLField(blank=True, default='')
    portfolio_url = models.URLField(blank=True, default='')
    advisor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='advised_students',
        limit_choices_to={'role': User.Role.TEACHER},
    )

    class Meta:
        db_table = 'klu_student_profiles'

    def clean(self):
        if self.user_id and self.user.role != User.Role.STUDENT:
            raise ValidationError('StudentProfile can only belong to a student user.')

    def __str__(self):
        return f'StudentProfile({self.user.university_id})'


class TeacherProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='teacher_profile')
    designation = models.CharField(max_length=120, default='Assistant Professor')
    office_room = models.CharField(max_length=60, blank=True, default='C-Block 402')
    research_area = models.CharField(max_length=180, blank=True, default='Software Engineering & Distributed Systems')
    cabin_hours = models.CharField(max_length=120, blank=True, default='Mon–Fri, 10:00 AM – 4:00 PM')

    class Meta:
        db_table = 'klu_teacher_profiles'

    def clean(self):
        if self.user_id and self.user.role != User.Role.TEACHER:
            raise ValidationError('TeacherProfile can only belong to a teacher user.')

    def __str__(self):
        return f'TeacherProfile({self.user.university_id})'
