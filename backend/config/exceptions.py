"""Consistent JSON error formatting across the REST API."""
from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        detail = response.data
        message = 'Request could not be processed.'
        errors = {}

        if isinstance(detail, dict):
            if 'detail' in detail:
                message = str(detail['detail'])
            elif 'non_field_errors' in detail:
                nfe = detail['non_field_errors']
                message = str(nfe[0]) if isinstance(nfe, list) and nfe else str(nfe)
            else:
                errors = {
                    k: (str(v[0]) if isinstance(v, list) and v else str(v))
                    for k, v in detail.items()
                }
                if errors:
                    first_key = next(iter(errors))
                    message = errors[first_key]
        elif isinstance(detail, list) and detail:
            message = str(detail[0])

        response.data = {
            'status': 'error',
            'message': message,
            'errors': errors,
        }
    return response
