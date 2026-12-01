from decimal import Decimal

from rest_framework import serializers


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
    items = PedidoItemEntradaSerializer(many=True, allow_empty=False)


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
    numero_mesa = serializers.IntegerField()
    garzon = serializers.CharField()
    fecha = serializers.DateTimeField(allow_null=True)
    propina = serializers.DecimalField(max_digits=10, decimal_places=2)
    total = serializers.DecimalField(max_digits=10, decimal_places=2)
    estado = serializers.CharField()
