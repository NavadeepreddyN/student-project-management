"""Complete REST API views for Student and Teacher Dashboards."""
from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsStudent, IsTeacher
from accounts.serializers import UserSerializer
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
    compute_grade_letter,
)
from .serializers import (
    ActivityLogSerializer,
    AnnouncementSerializer,
    EvaluationSerializer,
    FeedbackCommentSerializer,
    NotificationSerializer,
    ProjectAssignmentSerializer,
    ProjectCreateSerializer,
    ProjectSerializer,
    SubmissionCreateSerializer,
    SubmissionSerializer,
)


def log_activity(actor, action, target='', metadata=None):
    ActivityLog.objects.create(
        actor=actor,
        action=action,
        target=target,
        metadata=metadata or {},
    )


def notify(recipient, kind, title, message):
    Notification.objects.create(
        recipient=recipient,
        kind=kind,
        title=title,
        message=message,
    )


def compute_student_metrics(student: User) -> dict:
    assignments = (
        ProjectAssignment.objects.filter(student=student)
        .select_related('project')
        .prefetch_related('submissions__evaluation')
    )
    total = assignments.count()
    approved = assignments.filter(status='approved').count()
    submitted = assignments.filter(status__in=['submitted', 'under_review']).count()
    in_progress = assignments.filter(status='in_progress').count()
    revision = assignments.filter(status='revision_requested').count()
    not_started = assignments.filter(status='not_started').count()
    overdue = sum(1 for a in assignments if a.is_overdue)

    evals = Evaluation.objects.filter(submission__assignment__student=student)
    avg_pct = evals.aggregate(avg=Avg('percentage'))['avg']
    avg_pct = round(float(avg_pct), 1) if avg_pct is not None else 0.0

    rubric = evals.aggregate(
        code_quality=Avg('code_quality'),
        architecture=Avg('architecture'),
        documentation=Avg('documentation'),
        innovation=Avg('innovation'),
        timeliness=Avg('timeliness'),
    )
    rubric_avg = {
        k: round(float(v), 1) if v is not None else 0.0
        for k, v in rubric.items()
    }

    # Build chronological score trend
    trend = []
    for ev in evals.select_related('submission__assignment__project').order_by('evaluated_at')[:12]:
        trend.append({
            'project_code': ev.submission.assignment.project.code,
            'project_title': ev.submission.assignment.project.title,
            'percentage': float(ev.percentage),
            'grade': ev.grade_letter,
            'date': ev.evaluated_at.strftime('%b %d'),
        })

    # Average progress across assigned projects
    avg_progress = assignments.aggregate(avg=Avg('progress_pct'))['avg']
    avg_progress = round(float(avg_progress), 1) if avg_progress is not None else 0.0

    submissions_count = Submission.objects.filter(assignment__student=student).count()

    return {
        'total_projects': total,
        'approved': approved,
        'submitted': submitted,
        'in_progress': in_progress,
        'revision_requested': revision,
        'not_started': not_started,
        'overdue': overdue,
        'submissions_count': submissions_count,
        'avg_percentage': avg_pct,
        'overall_grade': compute_grade_letter(avg_pct) if evals.exists() else '—',
        'avg_progress': avg_progress,
        'rubric_averages': rubric_avg,
        'performance_trend': trend,
    }


def generate_project_code() -> str:
    year = timezone.now().year
    prefix = f'PRJ-{year}-'
    existing = Project.objects.filter(code__startswith=prefix).count()
    seq = existing + 1
    while Project.objects.filter(code=f'{prefix}{seq:02d}').exists():
        seq += 1
    return f'{prefix}{seq:02d}'


# ─────────────────────── STUDENT DASHBOARD ───────────────────────

class StudentDashboardOverviewView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        student = request.user
        metrics = compute_student_metrics(student)

        assignments = (
            ProjectAssignment.objects.filter(student=student)
            .select_related('project', 'project__created_by', 'student', 'assigned_by')
            .prefetch_related('project__milestones', 'milestone_completions', 'submissions__evaluation', 'comments__author')
        )

        upcoming = (
            assignments.exclude(status='approved')
            .order_by('project__due_date')[:5]
        )

        recent_feedback = (
            Evaluation.objects.filter(submission__assignment__student=student)
            .select_related('submission__assignment__project', 'evaluated_by')
            .order_by('-evaluated_at')[:5]
        )

        announcements = Announcement.objects.filter(
            Q(department='ALL') | Q(department=student.department)
        ).select_related('author')[:6]

        activities = ActivityLog.objects.filter(
            Q(actor=student) | Q(target__icontains=student.university_id)
        ).select_related('actor')[:10]

        return Response({
            'student': UserSerializer(student).data,
            'metrics': metrics,
            'assignments': ProjectAssignmentSerializer(assignments, many=True).data,
            'upcoming_deadlines': ProjectAssignmentSerializer(upcoming, many=True).data,
            'recent_feedback': EvaluationSerializer(recent_feedback, many=True).data,
            'announcements': AnnouncementSerializer(announcements, many=True).data,
            'activities': ActivityLogSerializer(activities, many=True).data,
        })


class StudentAssignmentListView(APIView):
    permission_classes = [IsStudent]

    def get(self, request):
        status_filter = request.query_params.get('status')
        search = request.query_params.get('q', '').strip()

        qs = (
            ProjectAssignment.objects.filter(student=request.user)
            .select_related('project', 'project__created_by', 'student', 'assigned_by')
            .prefetch_related('project__milestones', 'milestone_completions', 'submissions__evaluation', 'comments__author')
        )
        if status_filter and status_filter != 'all':
            qs = qs.filter(status=status_filter)
        if search:
            qs = qs.filter(
                Q(project__title__icontains=search)
                | Q(project__code__icontains=search)
                | Q(project__category__icontains=search)
            )
        return Response({'assignments': ProjectAssignmentSerializer(qs, many=True).data})


class AssignmentDetailView(APIView):
    """Accessible by owning student OR any teacher."""
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        assignment = get_object_or_404(
            ProjectAssignment.objects.select_related('project', 'student', 'assigned_by')
            .prefetch_related('project__milestones', 'milestone_completions', 'submissions__evaluation', 'comments__author'),
            pk=pk,
        )
        if request.user.is_student and assignment.student_id != request.user.id:
            return Response({'message': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)
        return Response({'assignment': ProjectAssignmentSerializer(assignment).data})


class AssignmentStatusUpdateView(APIView):
    permission_classes = [IsStudent]

    def patch(self, request, pk):
        assignment = get_object_or_404(ProjectAssignment, pk=pk, student=request.user)
        new_status = request.data.get('status')
        progress_pct = request.data.get('progress_pct')
        allowed_student_statuses = {'not_started', 'in_progress'}

        if new_status in allowed_student_statuses and assignment.status not in ('approved', 'under_review'):
            assignment.status = new_status
        if progress_pct is not None:
            try:
                pct = max(0, min(100, int(progress_pct)))
                assignment.progress_pct = pct
                if pct > 0 and assignment.status == 'not_started':
                    assignment.status = 'in_progress'
            except (ValueError, TypeError):
                pass

        assignment.save(update_fields=['status', 'progress_pct', 'updated_at'])
        return Response({
            'status': 'success',
            'assignment': ProjectAssignmentSerializer(assignment).data,
        })


class MilestoneToggleView(APIView):
    permission_classes = [IsStudent]

    def post(self, request, assignment_id, milestone_id):
        assignment = get_object_or_404(ProjectAssignment, pk=assignment_id, student=request.user)
        milestone = get_object_or_404(ProjectMilestone, pk=milestone_id, project=assignment.project)
        comp, _ = MilestoneCompletion.objects.get_or_create(assignment=assignment, milestone=milestone)
        comp.is_completed = not comp.is_completed
        comp.save()
        assignment.recalculate_progress()

        log_activity(
            request.user,
            'Completed milestone' if comp.is_completed else 'Reopened milestone',
            f'{assignment.project.code} · {milestone.title}',
        )

        return Response({
            'status': 'success',
            'is_completed': comp.is_completed,
            'progress_pct': assignment.progress_pct,
            'assignment_status': assignment.status,
        })


class StudentSelfSubmitView(APIView):
    """
    Allow a student to submit their own project + GitHub link directly even when
    no faculty-assigned project exists yet. Automatically routes to their advisor
    and appears in the faculty Review Queue and 360° Student Monitor.
    """
    permission_classes = [IsStudent]

    def post(self, request):
        from datetime import timedelta
        from accounts.validators import validate_github_url
        from django.core.exceptions import ValidationError as DjangoValidationError

        title = (request.data.get('title') or '').strip()
        if len(title) < 3:
            return Response(
                {'status': 'error', 'message': 'Enter a project title (at least 3 characters).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_github = (request.data.get('github_url') or '').strip()
        try:
            github_url = validate_github_url(raw_github)
        except DjangoValidationError as exc:
            return Response(
                {'status': 'error', 'message': exc.message},
                status=status.HTTP_400_BAD_REQUEST,
            )

        summary = (request.data.get('summary') or '').strip()
        if not summary:
            return Response(
                {'status': 'error', 'message': 'Provide a concise implementation summary.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        category = request.data.get('category') or Project.Category.FULL_STACK
        valid_categories = {c[0] for c in Project.Category.choices}
        if category not in valid_categories:
            category = Project.Category.FULL_STACK

        tech_stack = (request.data.get('tech_stack') or '').strip()[:255]
        branch_name = (request.data.get('branch_name') or 'main').strip()[:100] or 'main'
        commit_hash = (request.data.get('commit_hash') or '').strip()[:64]
        live_demo_url = (request.data.get('live_demo_url') or '').strip()[:500]
        try:
            self_rating = max(1, min(10, int(request.data.get('self_rating', 8))))
        except (ValueError, TypeError):
            self_rating = 8

        student = request.user
        profile = getattr(student, 'student_profile', None)
        advisor = (profile.advisor if profile and profile.advisor_id else None) or User.objects.filter(
            role=User.Role.TEACHER, department=student.department, is_active=True
        ).first() or User.objects.filter(role=User.Role.TEACHER, is_active=True).first()

        project = Project.objects.create(
            code=generate_project_code(),
            title=title[:200],
            description=summary,
            objectives='Student-submitted project awaiting faculty rubric evaluation.',
            category=category,
            priority=Project.Priority.MEDIUM,
            department=student.department,
            tech_stack=tech_stack,
            due_date=timezone.localdate() + timedelta(days=14),
            max_score=100,
            created_by=student,
        )

        milestones = [
            ('Repository & Architecture Setup', 25, True),
            ('Core Implementation', 35, True),
            ('Testing & Documentation', 20, True),
            ('Faculty Review & Approval', 20, False),
        ]
        created_ms = []
        for idx, (m_title, weight, done) in enumerate(milestones, start=1):
            ms = ProjectMilestone.objects.create(
                project=project,
                title=m_title,
                order=idx,
                weight_pct=weight,
            )
            created_ms.append((ms, done))

        assignment = ProjectAssignment.objects.create(
            project=project,
            student=student,
            assigned_by=advisor,
            status=ProjectAssignment.Status.SUBMITTED,
            progress_pct=90,
            github_url=github_url,
            live_demo_url=live_demo_url,
            branch_name=branch_name,
        )

        for ms, done in created_ms:
            MilestoneCompletion.objects.create(
                assignment=assignment,
                milestone=ms,
                is_completed=done,
            )

        submission = Submission.objects.create(
            assignment=assignment,
            version=1,
            github_url=github_url,
            branch_name=branch_name,
            commit_hash=commit_hash,
            live_demo_url=live_demo_url,
            summary=summary,
            self_rating=self_rating,
            status=Submission.Status.SUBMITTED,
        )

        if advisor:
            notify(
                advisor,
                Notification.Kind.SUBMISSION,
                f'New Student Submission · {project.code}',
                f'{student.full_name} ({student.university_id}) submitted "{project.title}" on GitHub.',
            )

        log_activity(
            student,
            'Submitted new project via GitHub (v1)',
            f'{project.code} · {student.university_id}',
            {'github_url': github_url},
        )

        return Response(
            {
                'status': 'success',
                'message': f'Project {project.code} submitted for faculty review.',
                'submission': SubmissionSerializer(submission).data,
                'assignment': ProjectAssignmentSerializer(assignment).data,
            },
            status=status.HTTP_201_CREATED,
        )


class SubmissionCreateView(APIView):
    """Student uploads / updates a versioned GitHub submission for an assignment."""
    permission_classes = [IsStudent]

    def post(self, request, assignment_id):
        assignment = get_object_or_404(
            ProjectAssignment.objects.select_related('project', 'assigned_by'),
            pk=assignment_id,
            student=request.user,
        )
        serializer = SubmissionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        last_sub = assignment.submissions.order_by('-version').first()
        next_version = (last_sub.version + 1) if last_sub else 1

        submission = Submission.objects.create(
            assignment=assignment,
            version=next_version,
            github_url=data['github_url'],
            branch_name=data.get('branch_name', 'main') or 'main',
            commit_hash=data.get('commit_hash', ''),
            live_demo_url=data.get('live_demo_url', ''),
            summary=data['summary'],
            challenges=data.get('challenges', ''),
            self_rating=data.get('self_rating', 8),
            status=Submission.Status.SUBMITTED,
        )

        assignment.github_url = submission.github_url
        assignment.branch_name = submission.branch_name
        assignment.live_demo_url = submission.live_demo_url
        assignment.status = ProjectAssignment.Status.SUBMITTED
        assignment.progress_pct = max(assignment.progress_pct, 90)
        assignment.save(
            update_fields=['github_url', 'branch_name', 'live_demo_url', 'status', 'progress_pct', 'updated_at']
        )

        # Notify assigned teacher / project creator
        reviewer = assignment.assigned_by or assignment.project.created_by
        if reviewer:
            notify(
                reviewer,
                Notification.Kind.SUBMISSION,
                f'New Submission · {assignment.project.code}',
                f'{request.user.full_name} ({request.user.university_id}) uploaded v{next_version} on GitHub.',
            )

        log_activity(
            request.user,
            f'Submitted GitHub repository (v{next_version})',
            f'{assignment.project.code} · {request.user.university_id}',
            {'github_url': submission.github_url, 'version': next_version},
        )

        return Response(
            {
                'status': 'success',
                'message': f'Submission v{next_version} uploaded for faculty review.',
                'submission': SubmissionSerializer(submission).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AssignmentCommentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, assignment_id):
        assignment = get_object_or_404(
            ProjectAssignment.objects.select_related('project', 'student', 'assigned_by'),
            pk=assignment_id,
        )
        if request.user.is_student and assignment.student_id != request.user.id:
            return Response({'message': 'Access denied.'}, status=status.HTTP_403_FORBIDDEN)

        body = (request.data.get('body') or '').strip()
        if not body:
            return Response({'message': 'Comment text cannot be empty.'}, status=status.HTTP_400_BAD_REQUEST)

        comment = FeedbackComment.objects.create(
            assignment=assignment,
            author=request.user,
            body=body,
        )

        recipient = assignment.assigned_by if request.user.is_student else assignment.student
        if recipient and recipient.id != request.user.id:
            notify(
                recipient,
                Notification.Kind.COMMENT,
                f'Comment on {assignment.project.code}',
                f'{request.user.full_name}: {body[:120]}',
            )

        return Response(
            {
                'status': 'success',
                'comment': FeedbackCommentSerializer(comment).data,
            },
            status=status.HTTP_201_CREATED,
        )


# ─────────────────────── TEACHER DASHBOARD ───────────────────────

class TeacherDashboardOverviewView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        students = User.objects.filter(role=User.Role.STUDENT).select_related('student_profile')
        total_students = students.count()
        total_projects = Project.objects.filter(is_active=True).count()
        assignments = ProjectAssignment.objects.select_related('project', 'student')
        total_assignments = assignments.count()
        pending_reviews = Submission.objects.filter(status__in=['submitted', 'under_review']).count()
        approved_count = assignments.filter(status='approved').count()
        revision_count = assignments.filter(status='revision_requested').count()
        overdue_count = sum(1 for a in assignments if a.is_overdue)

        evals = Evaluation.objects.all()
        cohort_avg = evals.aggregate(avg=Avg('percentage'))['avg']
        cohort_avg = round(float(cohort_avg), 1) if cohort_avg is not None else 0.0

        # Status breakdown
        status_breakdown = {
            'approved': assignments.filter(status='approved').count(),
            'submitted': assignments.filter(status='submitted').count(),
            'under_review': assignments.filter(status='under_review').count(),
            'in_progress': assignments.filter(status='in_progress').count(),
            'revision_requested': assignments.filter(status='revision_requested').count(),
            'not_started': assignments.filter(status='not_started').count(),
        }

        # Grade distribution
        grade_buckets = {'O': 0, 'A+': 0, 'A': 0, 'B+': 0, 'B': 0, 'C': 0, 'F': 0}
        for ev in evals:
            grade_buckets[ev.grade_letter] = grade_buckets.get(ev.grade_letter, 0) + 1

        # Department averages
        dept_stats = []
        for dept_code, dept_label in User.DEPARTMENTS:
            dept_students = students.filter(department=dept_code)
            if dept_students.exists():
                d_avg = Evaluation.objects.filter(
                    submission__assignment__student__department=dept_code
                ).aggregate(avg=Avg('percentage'))['avg']
                dept_stats.append({
                    'department': dept_code,
                    'label': dept_label,
                    'student_count': dept_students.count(),
                    'avg_score': round(float(d_avg), 1) if d_avg is not None else 0.0,
                })

        # Rubric cohort averages
        rubric_agg = evals.aggregate(
            code_quality=Avg('code_quality'),
            architecture=Avg('architecture'),
            documentation=Avg('documentation'),
            innovation=Avg('innovation'),
            timeliness=Avg('timeliness'),
        )
        rubric_averages = {
            k: round(float(v), 1) if v is not None else 0.0
            for k, v in rubric_agg.items()
        }

        # Pending review queue
        pending_submissions = (
            Submission.objects.filter(status__in=['submitted', 'under_review'])
            .select_related('assignment__project', 'assignment__student')
            .order_by('submitted_at')[:10]
        )

        # Recent activities
        activities = ActivityLog.objects.select_related('actor')[:12]

        # Announcements
        announcements = Announcement.objects.select_related('author')[:6]

        # Top performers
        top_students = []
        for st in students:
            s_eval = Evaluation.objects.filter(submission__assignment__student=st).aggregate(avg=Avg('percentage'))['avg']
            s_approved = ProjectAssignment.objects.filter(student=st, status='approved').count()
            s_total = ProjectAssignment.objects.filter(student=st).count()
            if s_eval is not None:
                top_students.append({
                    'id': st.id,
                    'full_name': st.full_name,
                    'initials': st.initials,
                    'university_id': st.university_id,
                    'department': st.department,
                    'avg_percentage': round(float(s_eval), 1),
                    'grade': compute_grade_letter(float(s_eval)),
                    'approved_count': s_approved,
                    'total_projects': s_total,
                })
        top_students.sort(key=lambda x: x['avg_percentage'], reverse=True)

        completion_rate = round((approved_count / total_assignments) * 100, 1) if total_assignments else 0.0

        return Response({
            'kpis': {
                'total_students': total_students,
                'total_projects': total_projects,
                'total_assignments': total_assignments,
                'pending_reviews': pending_reviews,
                'approved_count': approved_count,
                'revision_count': revision_count,
                'overdue_count': overdue_count,
                'cohort_avg_score': cohort_avg,
                'cohort_grade': compute_grade_letter(cohort_avg) if evals.exists() else '—',
                'completion_rate': completion_rate,
            },
            'status_breakdown': status_breakdown,
            'grade_distribution': grade_buckets,
            'department_stats': dept_stats,
            'rubric_averages': rubric_averages,
            'pending_submissions': SubmissionSerializer(pending_submissions, many=True).data,
            'top_students': top_students[:6],
            'activities': ActivityLogSerializer(activities, many=True).data,
            'announcements': AnnouncementSerializer(announcements, many=True).data,
        })


class TeacherStudentListView(APIView):
    """Complete searchable roster of all students with summary metrics."""
    permission_classes = [IsTeacher]

    def get(self, request):
        search = request.query_params.get('q', '').strip()
        department = request.query_params.get('department', '').strip()
        year = request.query_params.get('year', '').strip()

        qs = User.objects.filter(role=User.Role.STUDENT).select_related(
            'student_profile', 'student_profile__advisor'
        )
        if department and department != 'ALL':
            qs = qs.filter(department=department)
        if year and year.isdigit():
            qs = qs.filter(student_profile__year_of_study=int(year))
        if search:
            qs = qs.filter(
                Q(full_name__icontains=search)
                | Q(university_id__icontains=search)
                | Q(email__icontains=search)
                | Q(github_username__icontains=search)
            )

        results = []
        for st in qs:
            metrics = compute_student_metrics(st)
            latest_sub = (
                Submission.objects.filter(assignment__student=st)
                .order_by('-submitted_at')
                .first()
            )
            serialized = UserSerializer(st).data
            serialized['metrics'] = metrics
            serialized['latest_submission'] = (
                {
                    'github_url': latest_sub.github_url,
                    'submitted_at': latest_sub.submitted_at.isoformat(),
                    'status': latest_sub.status,
                    'project_code': latest_sub.assignment.project.code,
                }
                if latest_sub
                else None
            )
            results.append(serialized)

        return Response({'students': results})


class TeacherStudentDetailView(APIView):
    """360° monitoring view of EVERYTHING about a single student."""
    permission_classes = [IsTeacher]

    def get(self, request, student_id):
        student = get_object_or_404(
            User.objects.select_related('student_profile', 'student_profile__advisor'),
            pk=student_id,
            role=User.Role.STUDENT,
        )
        metrics = compute_student_metrics(student)
        assignments = (
            ProjectAssignment.objects.filter(student=student)
            .select_related('project', 'project__created_by', 'student', 'assigned_by')
            .prefetch_related('project__milestones', 'milestone_completions', 'submissions__evaluation', 'comments__author')
        )
        submissions = (
            Submission.objects.filter(assignment__student=student)
            .select_related('assignment__project', 'assignment__student', 'evaluation')
            .order_by('-submitted_at')
        )
        activities = ActivityLog.objects.filter(
            Q(actor=student) | Q(target__icontains=student.university_id)
        ).select_related('actor')[:20]

        return Response({
            'student': UserSerializer(student).data,
            'metrics': metrics,
            'assignments': ProjectAssignmentSerializer(assignments, many=True).data,
            'submissions': SubmissionSerializer(submissions, many=True).data,
            'activities': ActivityLogSerializer(activities, many=True).data,
        })


class TeacherProjectListCreateView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        projects = Project.objects.filter(is_active=True).select_related('created_by').prefetch_related('milestones', 'assignments')
        return Response({'projects': ProjectSerializer(projects, many=True).data})

    def post(self, request):
        serializer = ProjectCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        project = Project.objects.create(
            code=generate_project_code(),
            title=data['title'],
            description=data['description'],
            objectives=data.get('objectives', ''),
            category=data['category'],
            priority=data['priority'],
            department=data.get('department', request.user.department),
            tech_stack=data.get('tech_stack', ''),
            due_date=data['due_date'],
            max_score=data.get('max_score', 100),
            created_by=request.user,
        )

        # Create milestones
        milestones_input = data.get('milestones', [])
        created_milestones = []
        if milestones_input:
            for idx, ms in enumerate(milestones_input, start=1):
                title = (ms.get('title') or '').strip()
                if title:
                    created_milestones.append(
                        ProjectMilestone.objects.create(
                            project=project,
                            title=title,
                            description=(ms.get('description') or '').strip(),
                            order=idx,
                            weight_pct=int(ms.get('weight_pct') or max(1, 100 // len(milestones_input))),
                        )
                    )
        else:
            defaults = [
                ('Repository & Architecture Setup', 20),
                ('Core Module Implementation', 35),
                ('Testing, Documentation & QA', 25),
                ('Final GitHub Delivery & Demo', 20),
            ]
            for idx, (title, weight) in enumerate(defaults, start=1):
                created_milestones.append(
                    ProjectMilestone.objects.create(
                        project=project,
                        title=title,
                        order=idx,
                        weight_pct=weight,
                    )
                )

        # Determine target students
        if data.get('assign_all'):
            target_students = User.objects.filter(role=User.Role.STUDENT)
        else:
            student_ids = data.get('student_ids', [])
            target_students = User.objects.filter(role=User.Role.STUDENT, id__in=student_ids)

        assigned_count = 0
        for student in target_students:
            assignment, created = ProjectAssignment.objects.get_or_create(
                project=project,
                student=student,
                defaults={'assigned_by': request.user},
            )
            if created:
                assigned_count += 1
                for ms in created_milestones:
                    MilestoneCompletion.objects.get_or_create(assignment=assignment, milestone=ms)
                notify(
                    student,
                    Notification.Kind.PROJECT_ASSIGNED,
                    f'New Project Assigned · {project.code}',
                    f'{request.user.full_name} assigned "{project.title}" (due {project.due_date.strftime("%b %d, %Y")}).',
                )

        log_activity(
            request.user,
            f'Created & assigned project to {assigned_count} student(s)',
            f'{project.code} · {project.title}',
        )

        return Response(
            {
                'status': 'success',
                'message': f'Project {project.code} created and assigned to {assigned_count} student(s).',
                'project': ProjectSerializer(project).data,
            },
            status=status.HTTP_201_CREATED,
        )


class TeacherProjectDetailView(APIView):
    permission_classes = [IsTeacher]

    def delete(self, request, pk):
        project = get_object_or_404(Project, pk=pk)
        code = project.code
        project.delete()
        log_activity(request.user, 'Deleted project', code)
        return Response({'status': 'success', 'message': f'Project {code} deleted.'})


class TeacherAssignStudentsView(APIView):
    permission_classes = [IsTeacher]

    def post(self, request, pk):
        project = get_object_or_404(Project, pk=pk)
        student_ids = request.data.get('student_ids', [])
        assign_all = bool(request.data.get('assign_all', False))

        if assign_all:
            target = User.objects.filter(role=User.Role.STUDENT)
        else:
            target = User.objects.filter(role=User.Role.STUDENT, id__in=student_ids)

        added = 0
        for st in target:
            assignment, created = ProjectAssignment.objects.get_or_create(
                project=project,
                student=st,
                defaults={'assigned_by': request.user},
            )
            if created:
                added += 1
                for ms in project.milestones.all():
                    MilestoneCompletion.objects.get_or_create(assignment=assignment, milestone=ms)
                notify(
                    st,
                    Notification.Kind.PROJECT_ASSIGNED,
                    f'Assigned · {project.code}',
                    f'{request.user.full_name} assigned "{project.title}" to you.',
                )

        return Response({
            'status': 'success',
            'message': f'Assigned {added} new student(s) to {project.code}.',
            'assigned_count': added,
        })


class TeacherSubmissionListView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        status_filter = request.query_params.get('status', 'all')
        search = request.query_params.get('q', '').strip()

        qs = (
            Submission.objects.select_related(
                'assignment__project',
                'assignment__student',
                'evaluation',
                'evaluation__evaluated_by',
            )
            .order_by('-submitted_at')
        )
        if status_filter and status_filter != 'all':
            qs = qs.filter(status=status_filter)
        if search:
            qs = qs.filter(
                Q(assignment__student__full_name__icontains=search)
                | Q(assignment__student__university_id__icontains=search)
                | Q(assignment__project__title__icontains=search)
                | Q(assignment__project__code__icontains=search)
            )
        return Response({'submissions': SubmissionSerializer(qs, many=True).data})


class EvaluateSubmissionView(APIView):
    permission_classes = [IsTeacher]

    def post(self, request, submission_id):
        submission = get_object_or_404(
            Submission.objects.select_related('assignment__project', 'assignment__student'),
            pk=submission_id,
        )

        def clamp(val):
            try:
                return max(0, min(20, int(val)))
            except (ValueError, TypeError):
                return 0

        verdict = request.data.get('verdict', 'approved')
        if verdict not in ('approved', 'revision_requested'):
            verdict = 'approved'

        evaluation, _ = Evaluation.objects.update_or_create(
            submission=submission,
            defaults={
                'evaluated_by': request.user,
                'code_quality': clamp(request.data.get('code_quality', 16)),
                'architecture': clamp(request.data.get('architecture', 16)),
                'documentation': clamp(request.data.get('documentation', 16)),
                'innovation': clamp(request.data.get('innovation', 16)),
                'timeliness': clamp(request.data.get('timeliness', 16)),
                'verdict': verdict,
                'feedback': (request.data.get('feedback') or '').strip(),
            },
        )

        student = submission.assignment.student
        project = submission.assignment.project
        if verdict == 'approved':
            notify(
                student,
                Notification.Kind.EVALUATION,
                f'Project Approved · {project.code}',
                f'You scored {evaluation.total_score}/{project.max_score} ({evaluation.grade_letter}) on "{project.title}".',
            )
        else:
            notify(
                student,
                Notification.Kind.REVISION,
                f'Revision Requested · {project.code}',
                f'{request.user.full_name} requested changes on "{project.title}". Check rubric feedback.',
            )

        log_activity(
            request.user,
            f'Evaluated {project.code} ({evaluation.percentage}% · {evaluation.grade_letter})',
            f'{student.full_name} ({student.university_id})',
            {'verdict': verdict, 'score': float(evaluation.percentage)},
        )

        return Response({
            'status': 'success',
            'message': 'Evaluation saved and published to student dashboard.',
            'evaluation': EvaluationSerializer(evaluation).data,
        })


# ─────────────────────── SHARED: ANNOUNCEMENTS & NOTIFICATIONS ───────────────────────

class AnnouncementListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Announcement.objects.select_related('author')
        if request.user.is_student:
            qs = qs.filter(Q(department='ALL') | Q(department=request.user.department))
        return Response({'announcements': AnnouncementSerializer(qs[:30], many=True).data})

    def post(self, request):
        if not request.user.is_teacher:
            return Response({'message': 'Only faculty members can publish announcements.'}, status=status.HTTP_403_FORBIDDEN)

        serializer = AnnouncementSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ann = serializer.save(author=request.user)

        target_students = User.objects.filter(role=User.Role.STUDENT)
        if ann.department and ann.department != 'ALL':
            target_students = target_students.filter(department=ann.department)

        for st in target_students:
            notify(st, Notification.Kind.ANNOUNCEMENT, ann.title, ann.message[:180])

        log_activity(request.user, 'Published announcement', ann.title)
        return Response(
            {
                'status': 'success',
                'message': 'Announcement broadcast successfully.',
                'announcement': AnnouncementSerializer(ann).data,
            },
            status=status.HTTP_201_CREATED,
        )


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Notification.objects.filter(recipient=request.user)[:25]
        unread = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({
            'notifications': NotificationSerializer(qs, many=True).data,
            'unread_count': unread,
        })


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({'status': 'success'})
