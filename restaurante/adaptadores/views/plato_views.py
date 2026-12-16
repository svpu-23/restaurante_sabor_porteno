from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from restaurante.application.exceptions import RestauranteApplicationError
from restaurante.infrastructure.di import get_plato_use_cases
from restaurante.adaptadores.http_errors import responder_error_aplicacion
from restaurante.adaptadores.pagination import paginar_resultados
from restaurante.adaptadores.permissions import SoloAdminParaEscribir
from restaurante.adaptadores.serializers.plato_serializer import PlatoSerializer


class PlatoListCreateView(APIView):
    permission_classes = [SoloAdminParaEscribir]

    def get(self, request):
        platos = get_plato_use_cases().listar()
        categoria = request.query_params.get("categoria")
        if categoria is not None:
            try:
                id_categoria = int(categoria)
                if id_categoria < 1:
                    raise ValueError
            except ValueError as exc:
                raise ValidationError(
                    {"categoria": "Debe ser un identificador entero positivo."}
                ) from exc
            platos = [
                plato for plato in platos if plato.id_categoria == id_categoria
            ]

        disponible = request.query_params.get("disponible")
        if disponible is not None:
            valor = disponible.lower()
            if valor not in {"true", "false"}:
                raise ValidationError({"disponible": "Use 'true' o 'false'."})
            esta_disponible = valor == "true"
            platos = [
                plato for plato in platos if plato.disponible == esta_disponible
            ]

        search = request.query_params.get("search")
        if search:
            termino = search.strip().lower()
            platos = [
                plato
                for plato in platos
                if termino in plato.nombre.lower() or termino in plato.codigo.lower()
            ]

        paginado = paginar_resultados(platos, request)
        if isinstance(paginado, dict):
            paginado["results"] = PlatoSerializer(paginado["results"], many=True).data
            return Response(paginado, status=status.HTTP_200_OK)

        serializer = PlatoSerializer(paginado, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = PlatoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        try:
            plato = get_plato_use_cases().crear(
                codigo=datos["codigo"],
                nombre=datos["nombre"],
                id_categoria=datos["id_categoria"],
                precio=datos["precio"],
                disponible=datos.get("disponible", True),
            )
            return Response(
                PlatoSerializer(plato).data, status=status.HTTP_201_CREATED
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)


class PlatoDetailView(APIView):
    permission_classes = [SoloAdminParaEscribir]

    def get(self, request, codigo: str):
        try:
            plato = get_plato_use_cases().obtener_por_codigo(codigo)
            return Response(PlatoSerializer(plato).data, status=status.HTTP_200_OK)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def put(self, request, codigo: str):
        serializer = PlatoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        try:
            plato = get_plato_use_cases().actualizar(
                codigo=codigo,
                nombre=datos["nombre"],
                id_categoria=datos["id_categoria"],
                precio=datos["precio"],
                disponible=datos.get("disponible", True),
            )
            return Response(PlatoSerializer(plato).data, status=status.HTTP_200_OK)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def patch(self, request, codigo: str):
        try:
            use_cases = get_plato_use_cases()
            plato_actual = use_cases.obtener_por_codigo(codigo)
            serializer = PlatoSerializer(data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            datos = serializer.validated_data
            plato = use_cases.actualizar(
                codigo=codigo,
                nombre=datos.get("nombre", plato_actual.nombre),
                id_categoria=datos.get("id_categoria", plato_actual.id_categoria),
                precio=datos.get("precio", plato_actual.precio),
                disponible=datos.get("disponible", plato_actual.disponible),
            )
            return Response(PlatoSerializer(plato).data, status=status.HTTP_200_OK)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def delete(self, request, codigo: str):
        try:
            get_plato_use_cases().eliminar(codigo)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)