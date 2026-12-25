"""Seed realistic KL University accounts, projects, GitHub submissions, and evaluations."""
from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import StudentProfile, TeacherProfile, User
from projects.models import (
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


class Command(BaseCommand):
    help = 'Populate PostgreSQL with realistic KL University project management data.'

    def handle(self, *args, **options):
        today = timezone.localdate()

        # ── Faculty (4-digit university IDs) ──
        teachers_data = [
            {
                'email': 'dr.ramesh@kluniversity.in',
                'university_id': '1042',
                'full_name': 'Dr. Ramesh Babu',
                'department': 'CSE',
                'github_username': 'drramesh-klu',
                'designation': 'Professor & Capstone Chair',
                'office_room': 'C-Block 512',
                'research_area': 'Distributed Systems & Cloud Architecture',
            },
            {
                'email': 'dr.lakshmi@kluniversity.in',
                'university_id': '1087',
                'full_name': 'Dr. Lakshmi Narayana',
                'department': 'AI&DS',
                'github_username': 'lakshmi-aids',
                'designation': 'Associate Professor',
                'office_room': 'R&D Block 304',
                'research_area': 'Applied Machine Learning & MLOps',
            },
        ]

        teachers = []
        for td in teachers_data:
            user, created = User.objects.get_or_create(
                email=td['email'],
                defaults={
                    'university_id': td['university_id'],
                    'role': User.Role.TEACHER,
                    'full_name': td['full_name'],
                    'department': td['department'],
                    'github_username': td['github_username'],
                    'phone': '+91 98480 12000',
                    'bio': f'{td["designation"]} at KL University mentoring final-year engineering capstones.',
                },
            )
            if created:
                user.set_password('Faculty@2026!')
                user.save()
                TeacherProfile.objects.create(
                    user=user,
                    designation=td['designation'],
                    office_room=td['office_room'],
                    research_area=td['research_area'],
                )
            teachers.append(user)

        lead_teacher = teachers[0]

        # ── Students (10-digit university IDs) ──
        students_data = [
            ('2200030123', 'arjun.reddy@kluniversity.in', 'Arjun Reddy', 'CSE', 4, 7, 'S1', 'Full Stack Engineering', 9.24, 'arjunreddy-dev'),
            ('2200030248', 'ananya.sharma@kluniversity.in', 'Ananya Sharma', 'CSE', 4, 7, 'S1', 'Cloud & DevOps', 9.48, 'ananyasharma'),
            ('2200030391', 'karthik.varma@kluniversity.in', 'Karthik Varma', 'AI&DS', 3, 6, 'S2', 'Applied AI Systems', 8.76, 'karthikv-ml'),
            ('2200030415', 'sneha.patel@kluniversity.in', 'Sneha Patel', 'CSE', 3, 6, 'S2', 'Security Engineering', 8.95, 'snehapatel-sec'),
            ('2200030529', 'rohan.kumar@kluniversity.in', 'Rohan Kumar', 'CSIT', 4, 7, 'S1', 'Distributed Databases', 8.12, 'rohankumar-io'),
            ('2200030674', 'meghana.rao@kluniversity.in', 'Meghana Rao', 'ECE', 3, 6, 'S3', 'Embedded & IoT', 8.54, 'meghanarao-iot'),
        ]

        students = []
        for idx, (uid, email, name, dept, yr, sem, sec, spec, cgpa, gh) in enumerate(students_data):
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    'university_id': uid,
                    'role': User.Role.STUDENT,
                    'full_name': name,
                    'department': dept,
                    'github_username': gh,
                    'phone': f'+91 98490 3310{idx}',
                    'bio': f'Year {yr} {dept} student focusing on {spec}.',
                },
            )
            if created:
                user.set_password('Student@2026!')
                user.save()
                StudentProfile.objects.create(
                    user=user,
                    year_of_study=yr,
                    semester=sem,
                    section=sec,
                    specialization=spec,
                    cgpa=cgpa,
                    advisor=teachers[0] if dept != 'AI&DS' else teachers[1],
                    linkedin_url=f'https://linkedin.com/in/{gh}',
                )
            students.append(user)

        # ── Projects ──
        projects_spec = [
            {
                'code': 'PRJ-2026-01',
                'title': 'Distributed Task Scheduler & Telemetry Console',
                'category': 'Systems',
                'priority': 'high',
                'department': 'CSE',
                'tech_stack': 'React, Django, PostgreSQL, Redis, Docker',
                'due_date': today + timedelta(days=12),
                'description': 'Design and implement a fault-tolerant distributed task scheduler with live execution metrics, retry policies, dead-letter queue inspection, and role-based operator dashboards.',
                'objectives': '1. Reliable PostgreSQL-backed job queue.\n2. REST API with idempotency keys.\n3. Dark observability dashboard.\n4. Comprehensive README and architecture diagram.',
                'milestones': ['Architecture RFC & Schema', 'Core Scheduler Engine', 'Observability UI', 'Benchmark & Final Delivery'],
            },
            {
                'code': 'PRJ-2026-02',
                'title': 'Academic Research Repository & Citation Graph',
                'category': 'Full Stack',
                'priority': 'medium',
                'department': 'CSE',
                'tech_stack': 'React, Django REST, PostgreSQL, Full-Text Search',
                'due_date': today + timedelta(days=24),
                'description': 'Build a university-grade paper indexing portal supporting PDF metadata extraction, BibTeX export, co-author graph visualization, and faculty peer-review workflows.',
                'objectives': '1. Fast full-text search via PostgreSQL.\n2. Clean citation graph visualization.\n3. Peer-review approval workflow.',
                'milestones': ['Database Modeling', 'Search & Indexing API', 'Graph Visualization', 'Deployment & QA'],
            },
            {
                'code': 'PRJ-2026-03',
                'title': 'Zero-Trust Campus API Gateway',
                'category': 'Cybersecurity',
                'priority': 'critical',
                'department': 'CSE',
                'tech_stack': 'Django, PostgreSQL, JWT, Rate Limiting',
                'due_date': today - timedelta(days=5),
                'description': 'Implement a hardened authentication gateway with token rotation, anomaly scoring, audit logging, IP throttling, and interactive security policy auditing.',
                'objectives': '1. Strict RBAC policy enforcement.\n2. Immutable security audit trail.\n3. Automated integration tests.',
                'milestones': ['Threat Model', 'JWT Rotation & Audit Logs', 'Rate Limiter', 'Security Report'],
            },
            {
                'code': 'PRJ-2026-04',
                'title': 'Predictive Maintenance Pipeline for Lab Hardware',
                'category': 'AI / ML',
                'priority': 'high',
                'department': 'AI&DS',
                'tech_stack': 'Python, PostgreSQL, React, Scikit-Learn',
                'due_date': today + timedelta(days=18),
                'description': 'Create an end-to-end telemetry ingestion and anomaly detection pipeline that predicts server rack failures across university data centers 72 hours ahead.',
                'objectives': '1. Clean ETL pipeline into PostgreSQL.\n2. Calibrated anomaly scoring.\n3. Alert triage interface.',
                'milestones': ['Data Cleaning & EDA', 'Baseline Model', 'REST Inference API', 'Alert Dashboard'],
            },
        ]

        projects = []
        for idx, pspec in enumerate(projects_spec):
            proj, created = Project.objects.get_or_create(
                code=pspec['code'],
                defaults={
                    'title': pspec['title'],
                    'description': pspec['description'],
                    'objectives': pspec['objectives'],
                    'category': pspec['category'],
                    'priority': pspec['priority'],
                    'department': pspec['department'],
                    'tech_stack': pspec['tech_stack'],
                    'due_date': pspec['due_date'],
                    'max_score': 100,
                    'created_by': teachers[0] if idx < 3 else teachers[1],
                },
            )
            if created:
                for order, mtitle in enumerate(pspec['milestones'], start=1):
                    ProjectMilestone.objects.get_or_create(
                        project=proj,
                        title=mtitle,
                        defaults={
                            'order': order,
                            'weight_pct': 25,
                            'due_date': pspec['due_date'] - timedelta(days=(4 - order) * 5),
                        },
                    )
            projects.append(proj)

        # ── Assign projects to students & create realistic submissions/evaluations ──
        assignments_plan = [
            # (project_idx, student_idx, state, scores, gh_repo, verdict, student_summary, faculty_feedback)
            (0, 0, 'approved', (19, 18, 17, 18, 19), 'https://github.com/arjunreddy-dev/klu-task-scheduler', 'approved',
             'Implemented PostgreSQL job queue, worker retry backoff, and live telemetry console.',
             'Clean concurrency handling and well-structured PostgreSQL indexing. Strong commit hygiene.'),
            (1, 0, 'submitted', None, 'https://github.com/arjunreddy-dev/research-citation-graph', None,
             'Implemented full-text search ranking and interactive co-author citation graph.', ''),
            (2, 0, 'approved', (18, 17, 18, 17, 16), 'https://github.com/arjunreddy-dev/campus-zero-trust-gateway', 'approved',
             'Built rotating JWT gateway, rate limiting middleware, and immutable audit table.',
             'Solid RBAC middleware and audit logging. Consider adding stricter token reuse tests.'),
            (0, 1, 'approved', (20, 19, 19, 18, 20), 'https://github.com/ananyasharma/distributed-scheduler-pro', 'approved',
             'Delivered deterministic retry scheduler with Docker compose setup and architecture docs.',
             'Exemplary architecture document, deterministic retries, and clean React telemetry UI.'),
            (2, 1, 'approved', (19, 19, 18, 19, 18), 'https://github.com/ananyasharma/zero-trust-api-gateway', 'approved',
             'Added policy engine, IP throttling, and automated pytest security matrix.',
             'Production-grade security controls and comprehensive test matrix.'),
            (3, 2, 'submitted', None, 'https://github.com/karthikv-ml/lab-predictive-maintenance', None,
             'Trained isolation forest & LSTM ensemble with REST endpoint ready for review.', ''),
            (0, 2, 'revision_requested', (13, 12, 11, 14, 15), 'https://github.com/karthikv-ml/scheduler-mvp', 'revision_requested',
             'Initial MVP with basic task creation endpoint and polling worker script.',
             'Good prototype, but dead-letter queue persistence and API docs are missing. Please resubmit v2.'),
            (2, 3, 'approved', (18, 18, 17, 18, 19), 'https://github.com/snehapatel-sec/klu-zt-gateway', 'approved',
             'Completed threat model, token revocation list, and structured security audit logs.',
             'Thorough threat model and crisp token revocation audit trail.'),
            (1, 3, 'in_progress', None, '', None, '', ''),
            (0, 4, 'in_progress', None, '', None, '', ''),
            (2, 4, 'submitted', None, 'https://github.com/rohankumar-io/campus-gateway', None,
             'Completed rate limiting layer and integration test suite.', ''),
            (3, 5, 'approved', (17, 16, 17, 17, 18), 'https://github.com/meghanarao-iot/rack-telemetry-ml', 'approved',
             'Built sensor telemetry ETL pipeline and threshold alerting dashboard.',
             'Well-calibrated thresholds and crisp data ingestion pipeline.'),
        ]

        for p_idx, s_idx, state, scores, gh_url, verdict, student_summary, faculty_feedback in assignments_plan:
            proj = projects[p_idx]
            student = students[s_idx]
            assignment, created = ProjectAssignment.objects.get_or_create(
                project=proj,
                student=student,
                defaults={
                    'assigned_by': proj.created_by,
                    'status': 'in_progress' if state == 'in_progress' else 'not_started',
                    'progress_pct': 50 if state == 'in_progress' else 0,
                },
            )
            if not created:
                continue

            milestones = list(proj.milestones.all())
            for m_idx, ms in enumerate(milestones):
                done = (state in ('approved', 'submitted', 'revision_requested')) or (state == 'in_progress' and m_idx < 2)
                MilestoneCompletion.objects.get_or_create(
                    assignment=assignment,
                    milestone=ms,
                    defaults={'is_completed': done},
                )

            if gh_url:
                sub, _ = Submission.objects.get_or_create(
                    assignment=assignment,
                    version=1,
                    defaults={
                        'github_url': gh_url,
                        'branch_name': 'main',
                        'commit_hash': f'a{p_idx}c{s_idx}9f4e',
                        'live_demo_url': f'https://{student.github_username}.github.io/{proj.code.lower()}' if state == 'approved' else '',
                        'summary': student_summary or f'Completed core requirements for {proj.title}.',
                        'challenges': 'Handling concurrent database updates and edge-case validation cleanly.',
                        'self_rating': 9 if state == 'approved' else 8,
                        'status': 'submitted',
                    },
                )
                assignment.github_url = gh_url
                assignment.live_demo_url = sub.live_demo_url
                assignment.status = state
                assignment.progress_pct = 100 if state == 'approved' else 90
                assignment.save(update_fields=['github_url', 'live_demo_url', 'status', 'progress_pct'])

                if scores and verdict:
                    cq, arch, doc, inn, tim = scores
                    Evaluation.objects.get_or_create(
                        submission=sub,
                        defaults={
                            'evaluated_by': proj.created_by,
                            'code_quality': cq,
                            'architecture': arch,
                            'documentation': doc,
                            'innovation': inn,
                            'timeliness': tim,
                            'verdict': verdict,
                            'feedback': faculty_feedback,
                        },
                    )

                FeedbackComment.objects.get_or_create(
                    assignment=assignment,
                    author=proj.created_by,
                    body='Please ensure your README includes PostgreSQL migration steps and environment variable documentation.',
                )

        # ── Announcements (idempotent) ──
        announcements_seed = [
            (
                'Final Capstone Code Freeze & GitHub Audit',
                'All final-year teams must push their clean release branch, passing tests, and architecture README to GitHub before the evaluation window closes. Only verified @kluniversity.in portal submissions are graded.',
                'urgent',
                'ALL',
                lead_teacher,
            ),
            (
                'Mid-Semester Rubric Weightage Reminder',
                'Evaluations are graded evenly across five criteria: Code Quality (20), System Architecture (20), Documentation (20), Innovation (20), and Timeliness (20).',
                'important',
                'CSE',
                lead_teacher,
            ),
            (
                'Office Hours for Architecture Reviews',
                'Faculty mentors are available in C-Block 512 (Mon–Fri, 2:00 PM – 4:30 PM) for database schema and deployment walkthroughs.',
                'normal',
                'ALL',
                teachers[1],
            ),
        ]
        for title, message, priority, dept, author in announcements_seed:
            Announcement.objects.get_or_create(
                title=title,
                department=dept,
                author=author,
                defaults={'message': message, 'priority': priority},
            )

        # ── Sample Activity & Notifications (idempotent) ──
        activities_seed = [
            (students[0], 'Submitted GitHub repository (v1)', 'PRJ-2026-02 · 2200030123'),
            (lead_teacher, 'Evaluated PRJ-2026-01 (96.0% · O)', 'Ananya Sharma (2200030248)'),
            (students[2], 'Submitted GitHub repository (v1)', 'PRJ-2026-04 · 2200030391'),
            (lead_teacher, 'Published announcement', 'Final Capstone Code Freeze & GitHub Audit'),
        ]
        for actor, action, target in activities_seed:
            ActivityLog.objects.get_or_create(actor=actor, action=action, target=target)

        notifications_seed = [
            (students[0], 'evaluation', 'Project Approved · PRJ-2026-01', 'Dr. Ramesh Babu scored your submission 91/100 (O). Great engineering rigor.'),
            (students[0], 'announcement', 'Final Capstone Code Freeze & GitHub Audit', 'Ensure your GitHub repository includes setup instructions before the deadline.'),
            (lead_teacher, 'submission', '3 Pending GitHub Submissions', 'Arjun Reddy, Karthik Varma, and Rohan Kumar have submissions awaiting faculty review.'),
        ]
        for recipient, kind, title, message in notifications_seed:
            Notification.objects.get_or_create(
                recipient=recipient,
                kind=kind,
                title=title,
                defaults={'message': message},
            )

        self.stdout.write(self.style.SUCCESS(
            '\nSeed complete!\n'
            '  Faculty Login:  dr.ramesh@kluniversity.in  | ID: 1042       | Pass: Faculty@2026!\n'
            '  Student Login:  arjun.reddy@kluniversity.in | ID: 2200030123 | Pass: Student@2026!\n'
        ))
