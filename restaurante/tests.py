from django.db import DatabaseError, IntegrityError
from django.test import SimpleTestCase
from rest_framework.exceptions import ParseError, ValidationError

from restaurante.adaptadores.exception_handler import custom_exception_handler


class CustomExceptionHandlerTests(SimpleTestCase):
    def test_rest_framework_input_errors_keep_client_error_status(self):
        for exc in (
            ParseError("JSON mal formado"),
            ValidationError({"campo": ["Tipo de dato inválido"]}),
        ):
            with self.subTest(exception=type(exc).__name__):
                response = custom_exception_handler(exc, {})
                self.assertEqual(response.status_code, 400)

    def test_integrity_error_returns_conflict(self):
        response = custom_exception_handler(IntegrityError("internal detail"), {})

        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            response.data,
            {"detail": "Conflicto de integridad en la base de datos."},
        )

    def test_database_error_returns_service_unavailable(self):
        response = custom_exception_handler(DatabaseError("internal detail"), {})

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.data,
            {"detail": "Error de comunicación con la base de datos."},
        )

    def test_unexpected_error_does_not_expose_exception_details(self):
        with self.assertLogs("restaurante.adaptadores.exception_handler", level="ERROR"):
            response = custom_exception_handler(
                RuntimeError("sensitive internal detail"),
                {},
            )

        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.data, {"detail": "Error interno controlado."})
