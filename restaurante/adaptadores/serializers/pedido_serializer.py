from decimal import Decimal

from rest_framework import serializers

from restaurante.adaptadores.serializers.detalle_pedido_serializer import (
    DetalleRespuestaSerializer,
)


class PedidoItemEntradaSerializer(serializers.Serializer):
    codigo_plato = serializers.CharField(max_length=20)
    cantidad = serializers.IntegerField(min_value=1)
    observacion = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        allow_null=True,
    )


class PedidoCrearSerializer(serializers.Serializer):
    numero_mesa = serializers.IntegerField(min_value=1)
    garzon = serializers.CharField(max_length=100)
    porcentaje_propina = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("10.00"),
        min_value=Decimal("0.00"),
        max_value=Decimal("20.00"),
    )
    items = PedidoItemEntradaSerializer(many=True, allow_empty=False, required=False)
    detalles = PedidoItemEntradaSerializer(
        many=True, allow_empty=False, required=False
    )

    def validate(self, attrs):
        items = attrs.pop("items", None)
        detalles = attrs.pop("detalles", None)
        if (items is None) == (detalles is None):
            raise serializers.ValidationError(
                "Envíe exactamente una lista anidada: 'items' o 'detalles'."
            )
        attrs["items"] = detalles if detalles is not None else items
        return attrs


class PedidoEstadoSerializer(serializers.Serializer):
    estado = serializers.ChoiceField(
        choices=["abierto", "en_cocina", "servido", "pagado", "anulado"]
    )


class PedidoPropinaSerializer(serializers.Serializer):
    porcentaje_propina = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=Decimal("0.00"),
        max_value=Decimal("20.00"),
    )


class PedidoRespuestaSerializer(serializers.Serializer):
    id_pedido = serializers.IntegerField(read_only=True)
    numero_mesa = serializers.IntegerField(read_only=True)
    garzon = serializers.CharField(read_only=True)
    fecha = serializers.DateTimeField(allow_null=True, read_only=True)
    propina = serializers.DecimalField(
        max_digits=10, decimal_places=2, read_only=True
    )
    total = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)
    estado = serializers.CharField(read_only=True)
    detalles = DetalleRespuestaSerializer(many=True, read_only=True)
