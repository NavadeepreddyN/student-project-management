"""Management command to remove duplicate rows across all PostgreSQL project tables."""
from django.core.management.base import BaseCommand
from django.db import transaction

from projects.models import (
    ActivityLog,
    Announcement,
    FeedbackComment,
    Notification,
    ProjectMilestone,
    Submission,
)


def dedupe_model(model, key_fields, order_by='id'):
    """Keep the earliest record per unique key tuple and delete duplicates."""
    seen = set()
    to_delete = []
    for obj in model.objects.order_by(order_by).only('id', *key_fields):
        key = tuple(getattr(obj, f) for f in key_fields)
        if key in seen:
            to_delete.append(obj.id)
        else:
            seen.add(key)
    if to_delete:
        model.objects.filter(id__in=to_delete).delete()
    return len(to_delete)


class Command(BaseCommand):
    help = 'Remove duplicate records from PostgreSQL tables while preserving unique rows.'

    @transaction.atomic
    def handle(self, *args, **options):
        counts = {
            'milestones': dedupe_model(ProjectMilestone, ('project_id', 'title')),
            'submissions': dedupe_model(Submission, ('assignment_id', 'github_url', 'summary')),
            'comments': dedupe_model(FeedbackComment, ('assignment_id', 'author_id', 'body')),
            'announcements': dedupe_model(Announcement, ('title', 'department', 'author_id')),
            'notifications': dedupe_model(Notification, ('recipient_id', 'kind', 'title', 'message')),
            'activity_logs': dedupe_model(ActivityLog, ('actor_id', 'action', 'target')),
        }

        total = sum(counts.values())
        for table, removed in counts.items():
            self.stdout.write(f'  {table}: removed {removed} duplicate(s)')

        if total == 0:
            self.stdout.write(self.style.SUCCESS('No duplicate records found. Database is clean.'))
        else:
            self.stdout.write(self.style.SUCCESS(f'Removed {total} duplicate record(s) successfully.'))
