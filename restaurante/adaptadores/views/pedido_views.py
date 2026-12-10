from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from restaurante.application.exceptions import RestauranteApplicationError
from restaurante.infrastructure.di import (
    get_detalle_pedido_use_cases,
    get_pedido_use_cases,
    get_plato_use_cases,
)
from restaurante.adaptadores.http_errors import responder_error_aplicacion
from restaurante.adaptadores.pagination import paginar_resultados
from restaurante.adaptadores.permissions import EsPersonalRestaurante, es_administrador
from restaurante.adaptadores.serializers.detalle_pedido_serializer import (
    detalle_respuesta_data,
)
from restaurante.adaptadores.serializers.pedido_serializer import (
    PedidoCrearSerializer,
    PedidoEstadoSerializer,
    PedidoPropinaSerializer,
    PedidoRespuestaSerializer,
)


def _serializar_pedido(pedido):
    detalles = get_detalle_pedido_use_cases().listar_por_pedido(pedido.id_pedido)
    plato_use_cases = get_plato_use_cases()
    detalles_data = [
        detalle_respuesta_data(
            detalle,
            plato_use_cases.obtener_por_codigo(detalle.codigo_plato).nombre,
        )
        for detalle in detalles
    ]
    return PedidoRespuestaSerializer(
        {
            "id_pedido": pedido.id_pedido,
            "numero_mesa": pedido.numero_mesa,
            "garzon": pedido.garzon,
            "fecha": pedido.fecha,
            "propina": pedido.propina,
            "total": pedido.total,
            "estado": pedido.estado,
            "detalles": detalles_data,
        }
    ).data


class PedidoListCreateView(APIView):
    permission_classes = [EsPersonalRestaurante]

    def get(self, request):
        try:
            pedidos = get_pedido_use_cases().listar()
            estado = request.query_params.get("estado")
            if estado is not None:
                estados_validos = {
                    "abierto",
                    "en_cocina",
                    "servido",
                    "pagado",
                    "anulado",
                }
                if estado not in estados_validos:
                    raise ValidationError(
                        {
                            "estado": (
                                "Estado inválido. Use uno de los estados permitidos."
                            )
                        }
                    )
                pedidos = [pedido for pedido in pedidos if pedido.estado == estado]

            mesa = request.query_params.get("mesa")
            if mesa is not None:
                try:
                    numero_mesa = int(mesa)
                    if numero_mesa < 1:
                        raise ValueError
                except ValueError as exc:
                    raise ValidationError(
                        {"mesa": "Debe ser un número de mesa entero positivo."}
                    ) from exc
                pedidos = [
                    pedido for pedido in pedidos if pedido.numero_mesa == numero_mesa
                ]

            search = request.query_params.get("search")
            if search:
                termino = search.strip().lower()
                pedidos = [
                    pedido
                    for pedido in pedidos
                    if termino in pedido.garzon.lower()
                    or termino in pedido.estado.lower()
                    or termino == str(pedido.id_pedido)
                ]

            paginado = paginar_resultados(pedidos, request)
            if isinstance(paginado, dict):
                paginado["results"] = [
                    _serializar_pedido(pedido) for pedido in paginado["results"]
                ]
                return Response(paginado, status=status.HTTP_200_OK)

            return Response(
                [_serializar_pedido(pedido) for pedido in paginado],
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def post(self, request):
        serializer = PedidoCrearSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        try:
            pedido = get_pedido_use_cases().crear_con_detalle(
                numero_mesa=datos["numero_mesa"],
                garzon=datos["garzon"],
                items=datos["items"],
                porcentaje_propina=datos["porcentaje_propina"],
            )
            return Response(
                _serializar_pedido(pedido),
                status=status.HTTP_201_CREATED,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)


class PedidoDetailView(APIView):
    permission_classes = [EsPersonalRestaurante]

    def get(self, request, id_pedido: int):
        try:
            pedido = get_pedido_use_cases().obtener_por_id(id_pedido)
            return Response(
                _serializar_pedido(pedido),
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def patch(self, request, id_pedido: int):
        serializer = PedidoEstadoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        estado_destino = serializer.validated_data["estado"]
        if estado_destino in {"pagado", "anulado"} and not es_administrador(
            request.user
        ):
            raise PermissionDenied(
                "Solo un Administrador puede cobrar o anular pedidos."
            )

        try:
            pedido = get_pedido_use_cases().cambiar_estado(
                id_pedido=id_pedido,
                nuevo_estado=estado_destino,
            )
            return Response(
                _serializar_pedido(pedido),
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def delete(self, request, id_pedido: int):
        if not es_administrador(request.user):
            raise PermissionDenied("Solo un Administrador puede eliminar pedidos.")
        try:
            get_pedido_use_cases().eliminar(id_pedido)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)


class PedidoPropinaView(APIView):
    permission_classes = [EsPersonalRestaurante]

    def patch(self, request, id_pedido: int):
        if not es_administrador(request.user):
            raise PermissionDenied("Solo un Administrador puede modificar la propina.")
        serializer = PedidoPropinaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            pedido = get_pedido_use_cases().actualizar_propina(
                id_pedido=id_pedido,
                porcentaje_propina=serializer.validated_data["porcentaje_propina"],
            )
            return Response(
                _serializar_pedido(pedido),
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)