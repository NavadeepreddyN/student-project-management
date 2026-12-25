"""Root URL configuration for KLU ProjectHub."""
from django.contrib import admin
from django.urls import include, path
from django.http import JsonResponse


def health_check(request):
    return JsonResponse({
        'status': 'ok',
        'service': 'KLU ProjectHub API',
        'database': 'PostgreSQL',
        'domain_policy': '@kluniversity.in',
    })


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', health_check, name='api-health'),
    path('api/auth/', include('accounts.urls')),
    path('api/', include('projects.urls')),
]
