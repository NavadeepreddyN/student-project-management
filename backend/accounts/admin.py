from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import StudentProfile, TeacherProfile, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ('university_id', 'full_name', 'email', 'role', 'department', 'is_active')
    list_filter = ('role', 'department', 'is_active')
    search_fields = ('university_id', 'full_name', 'email')
    ordering = ('full_name',)
    fieldsets = (
        ('Account', {'fields': ('email', 'university_id', 'role', 'password')}),
        ('Personal Info', {'fields': ('full_name', 'department', 'phone', 'github_username', 'bio')}),
        ('Permissions', {'fields': ('is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')}),
    )
    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields': ('email', 'university_id', 'role', 'full_name', 'department', 'password1', 'password2'),
        }),
    )


admin.site.register(StudentProfile)
admin.site.register(TeacherProfile)
