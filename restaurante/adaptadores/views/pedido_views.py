from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from restaurante.application.exceptions import RestauranteApplicationError
from restaurante.infrastructure.di import get_pedido_use_cases
from restaurante.adaptadores.http_errors import responder_error_aplicacion
from restaurante.adaptadores.permissions import EsPersonalRestaurante
from restaurante.adaptadores.serializers.pedido_serializer import (
    PedidoCrearSerializer,
    PedidoEstadoSerializer,
    PedidoPropinaSerializer,
    PedidoRespuestaSerializer,
)


class PedidoListCreateView(APIView):
    permission_classes = [EsPersonalRestaurante]

    def get(self, request):
        pedidos = get_pedido_use_cases().listar()
        serializer = PedidoRespuestaSerializer(pedidos, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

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
                PedidoRespuestaSerializer(pedido).data,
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
                PedidoRespuestaSerializer(pedido).data,
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def patch(self, request, id_pedido: int):
        serializer = PedidoEstadoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            pedido = get_pedido_use_cases().cambiar_estado(
                id_pedido=id_pedido,
                nuevo_estado=serializer.validated_data["estado"],
            )
            return Response(
                PedidoRespuestaSerializer(pedido).data,
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)

    def delete(self, request, id_pedido: int):
        try:
            get_pedido_use_cases().eliminar(id_pedido)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)


class PedidoPropinaView(APIView):
    permission_classes = [EsPersonalRestaurante]

    def patch(self, request, id_pedido: int):
        serializer = PedidoPropinaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            pedido = get_pedido_use_cases().actualizar_propina(
                id_pedido=id_pedido,
                porcentaje_propina=serializer.validated_data["porcentaje_propina"],
            )
            return Response(
                PedidoRespuestaSerializer(pedido).data,
                status=status.HTTP_200_OK,
            )
        except RestauranteApplicationError as exc:
            return responder_error_aplicacion(exc)
