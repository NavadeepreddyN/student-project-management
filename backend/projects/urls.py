from django.urls import path

from .views import (
    AnnouncementListCreateView,
    AssignmentCommentView,
    AssignmentDetailView,
    AssignmentStatusUpdateView,
    EvaluateSubmissionView,
    MilestoneToggleView,
    NotificationListView,
    NotificationMarkAllReadView,
    StudentAssignmentListView,
    StudentDashboardOverviewView,
    StudentSelfSubmitView,
    SubmissionCreateView,
    TeacherAssignStudentsView,
    TeacherDashboardOverviewView,
    TeacherProjectDetailView,
    TeacherProjectListCreateView,
    TeacherStudentDetailView,
    TeacherStudentListView,
    TeacherSubmissionListView,
)

urlpatterns = [
    # Student dashboard
    path('student/dashboard/', StudentDashboardOverviewView.as_view(), name='student-dashboard'),
    path('student/assignments/', StudentAssignmentListView.as_view(), name='student-assignments'),
    path('student/submissions/self-submit/', StudentSelfSubmitView.as_view(), name='student-self-submit'),
    path('assignments/<int:pk>/', AssignmentDetailView.as_view(), name='assignment-detail'),
    path('assignments/<int:pk>/status/', AssignmentStatusUpdateView.as_view(), name='assignment-status'),
    path('assignments/<int:assignment_id>/milestones/<int:milestone_id>/toggle/', MilestoneToggleView.as_view(), name='milestone-toggle'),
    path('assignments/<int:assignment_id>/submit/', SubmissionCreateView.as_view(), name='submission-create'),
    path('assignments/<int:assignment_id>/comments/', AssignmentCommentView.as_view(), name='assignment-comment'),

    # Teacher dashboard
    path('teacher/dashboard/', TeacherDashboardOverviewView.as_view(), name='teacher-dashboard'),
    path('teacher/students/', TeacherStudentListView.as_view(), name='teacher-students'),
    path('teacher/students/<int:student_id>/', TeacherStudentDetailView.as_view(), name='teacher-student-detail'),
    path('teacher/projects/', TeacherProjectListCreateView.as_view(), name='teacher-projects'),
    path('teacher/projects/<int:pk>/', TeacherProjectDetailView.as_view(), name='teacher-project-detail'),
    path('teacher/projects/<int:pk>/assign/', TeacherAssignStudentsView.as_view(), name='teacher-project-assign'),
    path('teacher/submissions/', TeacherSubmissionListView.as_view(), name='teacher-submissions'),
    path('teacher/submissions/<int:submission_id>/evaluate/', EvaluateSubmissionView.as_view(), name='teacher-evaluate'),

    # Shared
    path('announcements/', AnnouncementListCreateView.as_view(), name='announcements'),
    path('notifications/', NotificationListView.as_view(), name='notifications'),
    path('notifications/read-all/', NotificationMarkAllReadView.as_view(), name='notifications-read-all'),
]
