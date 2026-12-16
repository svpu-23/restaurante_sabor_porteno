from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from restaurante.application.exceptions import RestauranteApplicationError
from restaurante.infrastructure.di import get_mesa_use_cases
from restaurante.adaptadores.http_errors import responder_error_aplicacion
from restaurante.adaptadores.pagination import paginar_resultados
from restaurante.adaptadores.permissions import SoloAdminParaEscribir
from restaurante.adaptadores.serializers.mesa_serializer import MesaSerializer


class MesaListCreateView(APIView):
    permission_classes = [SoloAdminParaEscribir]

    def get(self, request):
        mesas = get_mesa_use_cases().listar()

        activa = request.query_params.get("activa")
        if activa is not None:
            valor = activa.lower()
            if valor not in {"true", "false"}:
                raise ValidationError({"activa": "Use 'true' o 'false'."})
            esta_activa = valor == "true"
            mesas = [mesa for mesa in mesas if mesa.activa == esta_activa]

        capacidad_min = request.query_params.get("capacidad_min")
        if capacidad_min is not None:
            try:
                minimo = int(capacidad_min)
                if minimo < 1:
                    raise ValueError
            except ValueError as exc:
                raise ValidationError(
                    {"capacidad_min": "Debe ser un entero positivo."}
                ) from exc
            mesas = [mesa for mesa in mesas if mesa.capacidad >= minimo]

        search = request.query_params.get("search")
        if search:
            termino = search.strip()
            mesas = [mesa for mesa in mesas if termino in str(mesa.numero)]

        paginado = paginar_resultados(mesas, request)
        if isinstance(paginado, dict):
            paginado["results"] = MesaSerializer(paginado["results"], many=True).data
            return Response(paginado, status=status.HTTP_200_OK)

        serializer = MesaSerializer(paginado, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = MesaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        try:
            mesa = get_mesa_use_cases().crear(
                capacidad=datos["capacidad"],
                activa=datos.get("activa", True),
                numero=datos.get("numero"),
            )
            return Response(
                MesaSerializer(mesa).data, status=status.HTTP_201_CREATED
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)


class MesaDetailView(APIView):
    permission_classes = [SoloAdminParaEscribir]

    def get(self, request, numero: int):
        try:
            mesa = get_mesa_use_cases().obtener_por_numero(numero)
            return Response(MesaSerializer(mesa).data, status=status.HTTP_200_OK)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def put(self, request, numero: int):
        serializer = MesaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        try:
            mesa = get_mesa_use_cases().actualizar(
                numero=numero,
                capacidad=datos["capacidad"],
                activa=datos.get("activa", True),
            )
            return Response(MesaSerializer(mesa).data, status=status.HTTP_200_OK)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def patch(self, request, numero: int):
        try:
            use_cases = get_mesa_use_cases()
            mesa_actual = use_cases.obtener_por_numero(numero)
            serializer = MesaSerializer(data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            datos = serializer.validated_data
            mesa = use_cases.actualizar(
                numero=numero,
                capacidad=datos.get("capacidad", mesa_actual.capacidad),
                activa=datos.get("activa", mesa_actual.activa),
            )
            return Response(MesaSerializer(mesa).data, status=status.HTTP_200_OK)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def delete(self, request, numero: int):
        try:
            get_mesa_use_cases().eliminar(numero)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)