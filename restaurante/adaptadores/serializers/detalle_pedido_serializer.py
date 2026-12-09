from rest_framework import serializers


def detalle_respuesta_data(detalle, nombre_plato):
    return {
        "id_detalle": f"{detalle.id_pedido}:{detalle.codigo_plato}",
        "id_pedido": detalle.id_pedido,
        "codigo_plato": detalle.codigo_plato,
        "nombre_plato": nombre_plato,
        "cantidad": detalle.cantidad,
        "precio_unitario": detalle.precio_unitario,
        "subtotal": detalle.precio_unitario * detalle.cantidad,
        "observacion": detalle.observacion,
    }


class DetalleAgregarSerializer(serializers.Serializer):
    codigo_plato = serializers.CharField(max_length=20)
    cantidad = serializers.IntegerField(min_value=1)
    observacion = serializers.CharField(
        max_length=255, required=False, allow_blank=True, allow_null=True
    )


class DetalleActualizarSerializer(serializers.Serializer):
    cantidad = serializers.IntegerField(min_value=1)
    observacion = serializers.CharField(
        max_length=255, required=False, allow_blank=True, allow_null=True
    )


class DetalleRespuestaSerializer(serializers.Serializer):
    id_detalle = serializers.CharField(read_only=True)
    id_pedido = serializers.IntegerField(read_only=True)
    codigo_plato = serializers.CharField(read_only=True)
    nombre_plato = serializers.CharField(read_only=True)
    cantidad = serializers.IntegerField(read_only=True)
    precio_unitario = serializers.DecimalField(
        max_digits=10, decimal_places=2, read_only=True
    )
    subtotal = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    observacion = serializers.CharField(allow_null=True, read_only=True)

