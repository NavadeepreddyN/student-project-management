from django.contrib import admin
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

admin.site.register(Project)
admin.site.register(ProjectMilestone)
admin.site.register(ProjectAssignment)
admin.site.register(MilestoneCompletion)
admin.site.register(Submission)
admin.site.register(Evaluation)
admin.site.register(FeedbackComment)
admin.site.register(Announcement)
admin.site.register(Notification)
admin.site.register(ActivityLog)
