from datetime import date

from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from restaurante.infrastructure.di import get_reporte_use_cases
from restaurante.adaptadores.permissions import EsAdministrador


class ReporteVentasView(APIView):
    permission_classes = [EsAdministrador]

    def get(self, request):
        fecha = request.query_params.get("fecha")
        fecha_objetivo = None
        if fecha:
            try:
                fecha_objetivo = date.fromisoformat(fecha)
            except ValueError as exc:
                raise ValidationError(
                    {"fecha": "Debe tener formato ISO YYYY-MM-DD."}
                ) from exc

        reporte = get_reporte_use_cases().generar_reporte_ventas(fecha_objetivo)
        return Response(reporte, status=status.HTTP_200_OK)
