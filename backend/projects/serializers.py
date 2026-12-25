"""Serializers for projects, assignments, GitHub submissions, evaluations, and analytics."""
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from accounts.models import User
from accounts.validators import validate_github_url
from .models import (
    ActivityLog,
    Announcement,
    Evaluation,
    FeedbackComment,
    MilestoneCompletion,
    Notification,
    Project,
    ProjectAssignment,
    ProjectMilestone,
    Submission,
)


class UserBriefSerializer(serializers.ModelSerializer):
    initials = serializers.ReadOnlyField()

    class Meta:
        model = User
        fields = ['id', 'full_name', 'initials', 'email', 'university_id', 'role', 'department', 'github_username']


class MilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectMilestone
        fields = ['id', 'title', 'description', 'due_date', 'order', 'weight_pct']


class EvaluationSerializer(serializers.ModelSerializer):
    evaluated_by_info = UserBriefSerializer(source='evaluated_by', read_only=True)

    class Meta:
        model = Evaluation
        fields = [
            'id',
            'submission',
            'evaluated_by',
            'evaluated_by_info',
            'code_quality',
            'architecture',
            'documentation',
            'innovation',
            'timeliness',
            'percentage',
            'total_score',
            'grade_letter',
            'verdict',
            'feedback',
            'evaluated_at',
        ]
        read_only_fields = ['id', 'submission', 'evaluated_by', 'percentage', 'total_score', 'grade_letter', 'evaluated_at']


class SubmissionSerializer(serializers.ModelSerializer):
    evaluation = EvaluationSerializer(read_only=True)
    student_info = UserBriefSerializer(source='assignment.student', read_only=True)
    project_title = serializers.CharField(source='assignment.project.title', read_only=True)
    project_code = serializers.CharField(source='assignment.project.code', read_only=True)
    project_due_date = serializers.DateField(source='assignment.project.due_date', read_only=True)
    project_max_score = serializers.IntegerField(source='assignment.project.max_score', read_only=True)

    class Meta:
        model = Submission
        fields = [
            'id',
            'assignment',
            'version',
            'github_url',
            'branch_name',
            'commit_hash',
            'live_demo_url',
            'summary',
            'challenges',
            'self_rating',
            'status',
            'submitted_at',
            'evaluation',
            'student_info',
            'project_title',
            'project_code',
            'project_due_date',
            'project_max_score',
        ]
        read_only_fields = ['id', 'version', 'status', 'submitted_at']

    def validate_github_url(self, value):
        try:
            return validate_github_url(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message)


class SubmissionCreateSerializer(serializers.Serializer):
    github_url = serializers.URLField(max_length=500)
    branch_name = serializers.CharField(max_length=100, required=False, default='main')
    commit_hash = serializers.CharField(max_length=64, required=False, allow_blank=True, default='')
    live_demo_url = serializers.URLField(max_length=500, required=False, allow_blank=True, default='')
    summary = serializers.CharField()
    challenges = serializers.CharField(required=False, allow_blank=True, default='')
    self_rating = serializers.IntegerField(required=False, min_value=1, max_value=10, default=8)

    def validate_github_url(self, value):
        try:
            return validate_github_url(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message)


class FeedbackCommentSerializer(serializers.ModelSerializer):
    author_info = UserBriefSerializer(source='author', read_only=True)

    class Meta:
        model = FeedbackComment
        fields = ['id', 'assignment', 'author', 'author_info', 'body', 'created_at']
        read_only_fields = ['id', 'assignment', 'author', 'created_at']


class ProjectSerializer(serializers.ModelSerializer):
    milestones = MilestoneSerializer(many=True, read_only=True)
    created_by_info = UserBriefSerializer(source='created_by', read_only=True)
    assigned_count = serializers.SerializerMethodField()
    approved_count = serializers.SerializerMethodField()
    pending_review_count = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            'id',
            'code',
            'title',
            'description',
            'objectives',
            'category',
            'priority',
            'department',
            'tech_stack',
            'due_date',
            'max_score',
            'created_by',
            'created_by_info',
            'is_active',
            'milestones',
            'assigned_count',
            'approved_count',
            'pending_review_count',
            'created_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at']

    def get_assigned_count(self, obj):
        return obj.assignments.count()

    def get_approved_count(self, obj):
        return obj.assignments.filter(status='approved').count()

    def get_pending_review_count(self, obj):
        return obj.assignments.filter(status__in=['submitted', 'under_review']).count()


class ProjectAssignmentSerializer(serializers.ModelSerializer):
    project_info = ProjectSerializer(source='project', read_only=True)
    student_info = UserBriefSerializer(source='student', read_only=True)
    assigned_by_info = UserBriefSerializer(source='assigned_by', read_only=True)
    is_overdue = serializers.ReadOnlyField()
    submissions = SubmissionSerializer(many=True, read_only=True)
    comments = FeedbackCommentSerializer(many=True, read_only=True)
    milestone_states = serializers.SerializerMethodField()

    class Meta:
        model = ProjectAssignment
        fields = [
            'id',
            'project',
            'project_info',
            'student',
            'student_info',
            'assigned_by',
            'assigned_by_info',
            'status',
            'progress_pct',
            'github_url',
            'live_demo_url',
            'branch_name',
            'latest_score',
            'latest_percentage',
            'grade_letter',
            'is_overdue',
            'milestone_states',
            'submissions',
            'comments',
            'assigned_at',
            'updated_at',
            'completed_at',
        ]

    def get_milestone_states(self, obj):
        completions = {
            c.milestone_id: c
            for c in obj.milestone_completions.all()
        }
        items = []
        for ms in obj.project.milestones.all():
            comp = completions.get(ms.id)
            items.append({
                'id': ms.id,
                'title': ms.title,
                'description': ms.description,
                'due_date': ms.due_date.isoformat() if ms.due_date else None,
                'order': ms.order,
                'weight_pct': ms.weight_pct,
                'is_completed': comp.is_completed if comp else False,
                'completed_at': comp.completed_at.isoformat() if (comp and comp.completed_at) else None,
            })
        return items


class ProjectCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField()
    objectives = serializers.CharField(required=False, allow_blank=True, default='')
    category = serializers.ChoiceField(choices=Project.Category.choices, default=Project.Category.FULL_STACK)
    priority = serializers.ChoiceField(choices=Project.Priority.choices, default=Project.Priority.MEDIUM)
    department = serializers.CharField(max_length=20, required=False, default='CSE')
    tech_stack = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    due_date = serializers.DateField()
    max_score = serializers.IntegerField(required=False, min_value=10, max_value=500, default=100)
    student_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        default=list,
    )
    assign_all = serializers.BooleanField(required=False, default=False)
    milestones = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        default=list,
    )


class AnnouncementSerializer(serializers.ModelSerializer):
    author_info = UserBriefSerializer(source='author', read_only=True)

    class Meta:
        model = Announcement
        fields = ['id', 'title', 'message', 'priority', 'department', 'author', 'author_info', 'created_at']
        read_only_fields = ['id', 'author', 'created_at']


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'kind', 'title', 'message', 'is_read', 'created_at']
        read_only_fields = ['id', 'kind', 'title', 'message', 'created_at']


class ActivityLogSerializer(serializers.ModelSerializer):
    actor_info = UserBriefSerializer(source='actor', read_only=True)

    class Meta:
        model = ActivityLog
        fields = ['id', 'actor', 'actor_info', 'action', 'target', 'metadata', 'created_at']
