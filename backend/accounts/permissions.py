"""Role-based permission classes for Student and Faculty dashboards."""
from rest_framework.permissions import BasePermission


class IsStudent(BasePermission):
    message = 'This endpoint is restricted to student accounts.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == 'student')


class IsTeacher(BasePermission):
    message = 'This endpoint is restricted to faculty/teacher accounts.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == 'teacher')
