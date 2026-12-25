"""PostgreSQL relational schema for KLU Student Project Management System."""
from decimal import Decimal
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

from accounts.validators import validate_github_url


def compute_grade_letter(percentage: float) -> str:
    if percentage >= 90:
        return 'O'
    if percentage >= 80:
        return 'A+'
    if percentage >= 70:
        return 'A'
    if percentage >= 60:
        return 'B+'
    if percentage >= 50:
        return 'B'
    if percentage >= 40:
        return 'C'
    return 'F'


class Project(models.Model):
    class Category(models.TextChoices):
        FULL_STACK = 'Full Stack', 'Full Stack Engineering'
        AI_ML = 'AI / ML', 'AI & Machine Learning'
        CLOUD = 'Cloud & DevOps', 'Cloud & DevOps'
        SECURITY = 'Cybersecurity', 'Cybersecurity'
        SYSTEMS = 'Systems', 'Systems & Networking'
        DATA = 'Data Engineering', 'Data Engineering'
        MOBILE = 'Mobile', 'Mobile Development'
        IOT = 'IoT', 'Embedded & IoT'

    class Priority(models.TextChoices):
        LOW = 'low', 'Low'
        MEDIUM = 'medium', 'Medium'
        HIGH = 'high', 'High'
        CRITICAL = 'critical', 'Critical'

    code = models.CharField(max_length=24, unique=True, db_index=True)
    title = models.CharField(max_length=200)
    description = models.TextField()
    objectives = models.TextField(blank=True, default='')
    category = models.CharField(max_length=40, choices=Category.choices, default=Category.FULL_STACK)
    priority = models.CharField(max_length=16, choices=Priority.choices, default=Priority.MEDIUM)
    department = models.CharField(max_length=20, default='CSE')
    tech_stack = models.CharField(max_length=255, blank=True, default='')
    due_date = models.DateField(db_index=True)
    max_score = models.PositiveSmallIntegerField(
        default=100,
        validators=[MinValueValidator(10), MaxValueValidator(500)],
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='created_projects',
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'klu_projects'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.code} — {self.title}'


class ProjectMilestone(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='milestones')
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True, default='')
    due_date = models.DateField(null=True, blank=True)
    order = models.PositiveSmallIntegerField(default=1)
    weight_pct = models.PositiveSmallIntegerField(
        default=25,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )

    class Meta:
        db_table = 'klu_project_milestones'
        ordering = ['order', 'id']

    def __str__(self):
        return f'{self.project.code} · {self.order}. {self.title}'


class ProjectAssignment(models.Model):
    class Status(models.TextChoices):
        NOT_STARTED = 'not_started', 'Not Started'
        IN_PROGRESS = 'in_progress', 'In Progress'
        SUBMITTED = 'submitted', 'Submitted'
        UNDER_REVIEW = 'under_review', 'Under Review'
        APPROVED = 'approved', 'Approved'
        REVISION_REQUESTED = 'revision_requested', 'Revision Requested'

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='assignments')
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='project_assignments',
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='assigned_tasks',
    )
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.NOT_STARTED, db_index=True)
    progress_pct = models.PositiveSmallIntegerField(
        default=0,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    github_url = models.URLField(max_length=500, blank=True, default='')
    live_demo_url = models.URLField(max_length=500, blank=True, default='')
    branch_name = models.CharField(max_length=100, blank=True, default='main')
    latest_score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    latest_percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    grade_letter = models.CharField(max_length=4, blank=True, default='')
    assigned_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'klu_project_assignments'
        unique_together = ('project', 'student')
        ordering = ['-updated_at']

    @property
    def is_overdue(self) -> bool:
        return (
            self.status not in (self.Status.APPROVED, self.Status.SUBMITTED, self.Status.UNDER_REVIEW)
            and self.project.due_date < timezone.localdate()
        )

    def recalculate_progress(self):
        total = self.project.milestones.count()
        if total == 0:
            return
        done = self.milestone_completions.filter(is_completed=True).count()
        pct = round((done / total) * 100)
        self.progress_pct = pct
        if self.status == self.Status.NOT_STARTED and pct > 0:
            self.status = self.Status.IN_PROGRESS
        self.save(update_fields=['progress_pct', 'status', 'updated_at'])

    def __str__(self):
        return f'{self.project.code} -> {self.student.university_id} ({self.status})'


class MilestoneCompletion(models.Model):
    assignment = models.ForeignKey(
        ProjectAssignment,
        on_delete=models.CASCADE,
        related_name='milestone_completions',
    )
    milestone = models.ForeignKey(
        ProjectMilestone,
        on_delete=models.CASCADE,
        related_name='completions',
    )
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'klu_milestone_completions'
        unique_together = ('assignment', 'milestone')

    def save(self, *args, **kwargs):
        if self.is_completed and not self.completed_at:
            self.completed_at = timezone.now()
        elif not self.is_completed:
            self.completed_at = None
        super().save(*args, **kwargs)


class Submission(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = 'submitted', 'Submitted'
        UNDER_REVIEW = 'under_review', 'Under Review'
        APPROVED = 'approved', 'Approved'
        REVISION_REQUESTED = 'revision_requested', 'Revision Requested'

    assignment = models.ForeignKey(
        ProjectAssignment,
        on_delete=models.CASCADE,
        related_name='submissions',
    )
    version = models.PositiveSmallIntegerField(default=1)
    github_url = models.URLField(max_length=500)
    branch_name = models.CharField(max_length=100, default='main')
    commit_hash = models.CharField(max_length=64, blank=True, default='')
    live_demo_url = models.URLField(max_length=500, blank=True, default='')
    summary = models.TextField()
    challenges = models.TextField(blank=True, default='')
    self_rating = models.PositiveSmallIntegerField(
        default=8,
        validators=[MinValueValidator(1), MaxValueValidator(10)],
    )
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.SUBMITTED, db_index=True)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'klu_submissions'
        ordering = ['-submitted_at', '-version']
        unique_together = ('assignment', 'version')

    def clean(self):
        super().clean()
        self.github_url = validate_github_url(self.github_url)

    def save(self, *args, **kwargs):
        if not self.pk and self.version == 1:
            last = Submission.objects.filter(assignment=self.assignment).order_by('-version').first()
            if last:
                self.version = last.version + 1
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.assignment.project.code} · {self.assignment.student.university_id} v{self.version}'


class Evaluation(models.Model):
    class Verdict(models.TextChoices):
        APPROVED = 'approved', 'Approved'
        REVISION_REQUESTED = 'revision_requested', 'Revision Requested'

    submission = models.OneToOneField(
        Submission,
        on_delete=models.CASCADE,
        related_name='evaluation',
    )
    evaluated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='evaluations_given',
    )
    # 5-criteria rubric (each 0-20 => total out of 100%, scaled to project.max_score)
    code_quality = models.PositiveSmallIntegerField(
        default=0, validators=[MinValueValidator(0), MaxValueValidator(20)]
    )
    architecture = models.PositiveSmallIntegerField(
        default=0, validators=[MinValueValidator(0), MaxValueValidator(20)]
    )
    documentation = models.PositiveSmallIntegerField(
        default=0, validators=[MinValueValidator(0), MaxValueValidator(20)]
    )
    innovation = models.PositiveSmallIntegerField(
        default=0, validators=[MinValueValidator(0), MaxValueValidator(20)]
    )
    timeliness = models.PositiveSmallIntegerField(
        default=0, validators=[MinValueValidator(0), MaxValueValidator(20)]
    )
    percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    total_score = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    grade_letter = models.CharField(max_length=4, default='F')
    verdict = models.CharField(max_length=24, choices=Verdict.choices, default=Verdict.APPROVED)
    feedback = models.TextField(blank=True, default='')
    evaluated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'klu_evaluations'
        ordering = ['-evaluated_at']

    def save(self, *args, **kwargs):
        raw_pct = float(
            self.code_quality
            + self.architecture
            + self.documentation
            + self.innovation
            + self.timeliness
        )
        max_score = float(self.submission.assignment.project.max_score or 100)
        self.percentage = Decimal(f'{raw_pct:.2f}')
        self.total_score = Decimal(f'{(raw_pct / 100.0) * max_score:.2f}')
        self.grade_letter = compute_grade_letter(raw_pct)
        super().save(*args, **kwargs)

        # Synchronize submission & assignment state
        sub = self.submission
        sub.status = self.verdict
        sub.save(update_fields=['status'])

        assignment = sub.assignment
        assignment.latest_score = self.total_score
        assignment.latest_percentage = self.percentage
        assignment.grade_letter = self.grade_letter
        assignment.status = self.verdict
        if self.verdict == self.Verdict.APPROVED:
            assignment.progress_pct = 100
            assignment.completed_at = timezone.now()
        assignment.save(
            update_fields=[
                'latest_score',
                'latest_percentage',
                'grade_letter',
                'status',
                'progress_pct',
                'completed_at',
                'updated_at',
            ]
        )

    def __str__(self):
        return f'Eval {self.submission} — {self.percentage}% ({self.grade_letter})'


class FeedbackComment(models.Model):
    assignment = models.ForeignKey(
        ProjectAssignment,
        on_delete=models.CASCADE,
        related_name='comments',
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='project_comments',
    )
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'klu_feedback_comments'
        ordering = ['created_at']


class Announcement(models.Model):
    class Priority(models.TextChoices):
        NORMAL = 'normal', 'Normal'
        IMPORTANT = 'important', 'Important'
        URGENT = 'urgent', 'Urgent'

    title = models.CharField(max_length=200)
    message = models.TextField()
    priority = models.CharField(max_length=16, choices=Priority.choices, default=Priority.NORMAL)
    department = models.CharField(max_length=20, blank=True, default='ALL')
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='announcements',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'klu_announcements'
        ordering = ['-created_at']


class Notification(models.Model):
    class Kind(models.TextChoices):
        PROJECT_ASSIGNED = 'project_assigned', 'Project Assigned'
        SUBMISSION = 'submission', 'GitHub Submission'
        EVALUATION = 'evaluation', 'Evaluation Published'
        REVISION = 'revision', 'Revision Requested'
        COMMENT = 'comment', 'New Comment'
        ANNOUNCEMENT = 'announcement', 'Announcement'

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    kind = models.CharField(max_length=24, choices=Kind.choices, default=Kind.PROJECT_ASSIGNED)
    title = models.CharField(max_length=180)
    message = models.TextField()
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'klu_notifications'
        ordering = ['-created_at']


class ActivityLog(models.Model):
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='activity_logs',
    )
    action = models.CharField(max_length=120)
    target = models.CharField(max_length=200, blank=True, default='')
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'klu_activity_logs'
        ordering = ['-created_at']
