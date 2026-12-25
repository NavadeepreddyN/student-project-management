"""Authentication and profile API views."""
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User
from .serializers import (
    AdvisorBriefSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    PasswordStrengthRequestSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)
from .validators import evaluate_password_strength


def build_auth_payload(user: User) -> dict:
    refresh = RefreshToken.for_user(user)
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'user': UserSerializer(user).data,
    }


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {
                'status': 'success',
                'message': 'Account created successfully.',
                **build_auth_payload(user),
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        return Response(
            {
                'status': 'success',
                'message': f'Welcome back, {user.full_name}.',
                **build_auth_payload(user),
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except TokenError:
                pass
        return Response({'status': 'success', 'message': 'Signed out successfully.'})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({'user': UserSerializer(request.user).data})

    def patch(self, request):
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response({
            'status': 'success',
            'message': 'Profile updated successfully.',
            'user': UserSerializer(user).data,
        })


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password', 'updated_at'])
        return Response({
            'status': 'success',
            'message': 'Password updated successfully.',
        })


class PasswordStrengthView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        password = request.data.get('password', '')
        return Response(evaluate_password_strength(str(password)))


class TeacherListView(APIView):
    """Public list of all registered faculty members for student advisor selection."""
    permission_classes = [AllowAny]

    def get(self, request):
        teachers = (
            User.objects.filter(role=User.Role.TEACHER, is_active=True)
            .select_related('teacher_profile')
            .order_by('full_name')
        )
        return Response({'teachers': AdvisorBriefSerializer(teachers, many=True).data})
