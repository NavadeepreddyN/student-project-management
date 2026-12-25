"""Serializers for institutional auth, profiles, and password strength validation."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers

from .models import StudentProfile, TeacherProfile, User
from .validators import (
    evaluate_password_strength,
    normalize_klu_email,
    validate_klu_email,
    validate_strong_password,
    validate_university_id,
)


class AdvisorBriefSerializer(serializers.ModelSerializer):
    designation = serializers.SerializerMethodField()
    office_room = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'full_name', 'email', 'university_id', 'department', 'designation', 'office_room']

    def get_designation(self, obj):
        profile = getattr(obj, 'teacher_profile', None)
        return profile.designation if profile else 'Faculty Advisor'

    def get_office_room(self, obj):
        profile = getattr(obj, 'teacher_profile', None)
        return profile.office_room if profile else ''


class StudentProfileSerializer(serializers.ModelSerializer):
    advisor_info = AdvisorBriefSerializer(source='advisor', read_only=True)

    class Meta:
        model = StudentProfile
        fields = [
            'year_of_study',
            'semester',
            'section',
            'specialization',
            'cgpa',
            'linkedin_url',
            'portfolio_url',
            'advisor',
            'advisor_info',
        ]


class TeacherProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = TeacherProfile
        fields = ['designation', 'office_room', 'research_area', 'cabin_hours']


class UserSerializer(serializers.ModelSerializer):
    initials = serializers.ReadOnlyField()
    student_profile = StudentProfileSerializer(read_only=True)
    teacher_profile = TeacherProfileSerializer(read_only=True)
    department_display = serializers.CharField(source='get_department_display', read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'email',
            'university_id',
            'role',
            'full_name',
            'initials',
            'department',
            'department_display',
            'phone',
            'github_username',
            'bio',
            'student_profile',
            'teacher_profile',
            'created_at',
        ]
        read_only_fields = ['id', 'email', 'university_id', 'role', 'created_at']


class RegisterSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=User.Role.choices)
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(max_length=255)
    university_id = serializers.CharField(max_length=10)
    department = serializers.ChoiceField(choices=[d[0] for d in User.DEPARTMENTS], default='CSE')
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    github_username = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')

    # Optional student fields
    year_of_study = serializers.IntegerField(required=False, min_value=1, max_value=4, default=3)
    semester = serializers.IntegerField(required=False, min_value=1, max_value=8, default=6)
    section = serializers.CharField(max_length=10, required=False, allow_blank=True, default='S1')
    specialization = serializers.CharField(max_length=120, required=False, allow_blank=True, default='Full Stack Engineering')
    cgpa = serializers.DecimalField(max_digits=4, decimal_places=2, required=False, default=8.00)
    advisor_id = serializers.IntegerField(required=False, allow_null=True)

    # Optional teacher fields
    designation = serializers.CharField(max_length=120, required=False, allow_blank=True, default='Assistant Professor')
    office_room = serializers.CharField(max_length=60, required=False, allow_blank=True, default='C-Block 402')
    research_area = serializers.CharField(max_length=180, required=False, allow_blank=True, default='Software Engineering')

    def validate_full_name(self, value):
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError('Please enter your full name.')
        return cleaned

    def validate_email(self, value):
        try:
            cleaned = validate_klu_email(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message)
        if User.objects.filter(email=cleaned).exists():
            raise serializers.ValidationError('An account with this @kluniversity.in email already exists.')
        return cleaned

    def validate(self, attrs):
        role = attrs.get('role')
        university_id = attrs.get('university_id', '').strip()

        try:
            attrs['university_id'] = validate_university_id(university_id, role)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'university_id': exc.message})

        if User.objects.filter(university_id=attrs['university_id']).exists():
            raise serializers.ValidationError({
                'university_id': f'University ID {attrs["university_id"]} is already registered.'
            })

        password = attrs.get('password', '')
        confirm_password = attrs.get('confirm_password', '')

        try:
            validate_strong_password(password)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': exc.message})

        if password != confirm_password:
            raise serializers.ValidationError({'confirm_password': 'Passwords do not match.'})

        return attrs

    def create(self, validated_data):
        role = validated_data['role']
        user = User.objects.create_user(
            email=validated_data['email'],
            university_id=validated_data['university_id'],
            role=role,
            full_name=validated_data['full_name'],
            password=validated_data['password'],
            department=validated_data['department'],
            phone=validated_data.get('phone', ''),
            github_username=validated_data.get('github_username', ''),
        )

        if role == User.Role.STUDENT:
            advisor_id = validated_data.get('advisor_id')
            advisor = None
            if advisor_id:
                advisor = User.objects.filter(
                    pk=advisor_id,
                    role=User.Role.TEACHER,
                    is_active=True,
                ).first()
                if not advisor:
                    raise serializers.ValidationError({
                        'advisor_id': 'Selected faculty member was not found.'
                    })
            if not advisor:
                advisor = User.objects.filter(
                    role=User.Role.TEACHER,
                    department=validated_data['department'],
                    is_active=True,
                ).first() or User.objects.filter(role=User.Role.TEACHER, is_active=True).first()

            StudentProfile.objects.create(
                user=user,
                year_of_study=validated_data.get('year_of_study', 3),
                semester=validated_data.get('semester', 6),
                section=validated_data.get('section', 'S1') or 'S1',
                specialization=validated_data.get('specialization', 'Full Stack Engineering'),
                cgpa=validated_data.get('cgpa', 8.00),
                advisor=advisor,
            )
        else:
            TeacherProfile.objects.create(
                user=user,
                designation=validated_data.get('designation', 'Assistant Professor') or 'Assistant Professor',
                office_room=validated_data.get('office_room', 'C-Block 402') or 'C-Block 402',
                research_area=validated_data.get('research_area', 'Software Engineering'),
            )

        return user


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(
        help_text='Official @kluniversity.in email or 10-digit student / 4-digit faculty ID'
    )
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    role = serializers.ChoiceField(choices=User.Role.choices, required=False)

    def validate(self, attrs):
        raw_identifier = attrs.get('identifier', '').strip()
        password = attrs.get('password', '')
        expected_role = attrs.get('role')

        if not raw_identifier or not password:
            raise serializers.ValidationError('Credentials are required.')

        if '@' in raw_identifier:
            try:
                email = validate_klu_email(raw_identifier)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({'identifier': exc.message})
            user = User.objects.filter(email=email).first()
        else:
            if expected_role:
                try:
                    validate_university_id(raw_identifier, expected_role)
                except DjangoValidationError as exc:
                    raise serializers.ValidationError({'identifier': exc.message})
            elif not (raw_identifier.isdigit() and len(raw_identifier) in (4, 10)):
                raise serializers.ValidationError({
                    'identifier': 'Enter your @kluniversity.in email, 10-digit student ID, or 4-digit faculty ID.'
                })
            user = User.objects.filter(university_id=raw_identifier).first()

        if not user or not user.check_password(password):
            raise serializers.ValidationError('Invalid email/university ID or password.')

        if not user.is_active:
            raise serializers.ValidationError('This account has been deactivated. Contact administration.')

        if expected_role and user.role != expected_role:
            role_label = 'Student' if expected_role == 'student' else 'Faculty'
            actual_label = 'Student' if user.role == 'student' else 'Faculty'
            raise serializers.ValidationError({
                'role': f'This account belongs to the {actual_label} portal. Please switch to {actual_label} sign in instead of {role_label}.'
            })

        attrs['user'] = user
        return attrs


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    github_username = serializers.CharField(max_length=100, required=False, allow_blank=True)
    bio = serializers.CharField(required=False, allow_blank=True)
    department = serializers.ChoiceField(choices=[d[0] for d in User.DEPARTMENTS], required=False)

    # Student profile fields
    year_of_study = serializers.IntegerField(required=False, min_value=1, max_value=4)
    semester = serializers.IntegerField(required=False, min_value=1, max_value=8)
    section = serializers.CharField(max_length=10, required=False, allow_blank=True)
    specialization = serializers.CharField(max_length=120, required=False, allow_blank=True)
    cgpa = serializers.DecimalField(max_digits=4, decimal_places=2, required=False)
    linkedin_url = serializers.URLField(required=False, allow_blank=True)
    portfolio_url = serializers.URLField(required=False, allow_blank=True)

    # Teacher profile fields
    designation = serializers.CharField(max_length=120, required=False, allow_blank=True)
    office_room = serializers.CharField(max_length=60, required=False, allow_blank=True)
    research_area = serializers.CharField(max_length=180, required=False, allow_blank=True)
    cabin_hours = serializers.CharField(max_length=120, required=False, allow_blank=True)

    def update(self, instance, validated_data):
        for field in ('full_name', 'phone', 'github_username', 'bio', 'department'):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
        instance.save()

        if instance.is_student:
            sp, _ = StudentProfile.objects.get_or_create(user=instance)
            for field in ('year_of_study', 'semester', 'section', 'specialization', 'cgpa', 'linkedin_url', 'portfolio_url'):
                if field in validated_data:
                    setattr(sp, field, validated_data[field])
            sp.save()
        else:
            tp, _ = TeacherProfile.objects.get_or_create(user=instance)
            for field in ('designation', 'office_room', 'research_area', 'cabin_hours'):
                if field in validated_data:
                    setattr(tp, field, validated_data[field])
            tp.save()

        return instance


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = self.context['request'].user
        if not user.check_password(attrs['current_password']):
            raise serializers.ValidationError({'current_password': 'Current password is incorrect.'})
        try:
            validate_strong_password(attrs['new_password'])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': exc.message})
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'New passwords do not match.'})
        if attrs['current_password'] == attrs['new_password']:
            raise serializers.ValidationError({'new_password': 'New password must be different from your current password.'})
        return attrs


class PasswordStrengthRequestSerializer(serializers.Serializer):
    password = serializers.CharField(allow_blank=True, trim_whitespace=False)

    def to_representation(self, instance):
        return evaluate_password_strength(instance.get('password', ''))
