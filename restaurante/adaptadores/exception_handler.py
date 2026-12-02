import logging

from django.db import DatabaseError, IntegrityError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from restaurante.application.exceptions import RestauranteApplicationError
from restaurante.adaptadores.http_errors import responder_error_aplicacion

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    if isinstance(exc, RestauranteApplicationError):
        return responder_error_aplicacion(exc)

    response = drf_exception_handler(exc, context)
    if response is not None:
        return response

    exc_info = (type(exc), exc, exc.__traceback__)
    if isinstance(exc, IntegrityError):
        logger.error("API database integrity error", exc_info=exc_info)
        return Response(
            {"detail": "Conflicto de integridad en la base de datos."},
            status=status.HTTP_409_CONFLICT,
        )

    if isinstance(exc, DatabaseError):
        logger.error("API database communication error", exc_info=exc_info)
        return Response(
            {"detail": "Error de comunicación con la base de datos."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    logger.error("Unhandled API exception", exc_info=exc_info)
    return Response(
        {"detail": "Error interno controlado."},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
