from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal
from typing import Dict, Optional

from django.utils import timezone

from restaurante.domain.repositories.categoria_plato_repository import (
    CategoriaPlatoRepository,
)
from restaurante.domain.repositories.detalle_pedido_repository import (
    DetallePedidoRepository,
)
from restaurante.domain.repositories.pedido_repository import PedidoRepository
from restaurante.domain.repositories.plato_repository import PlatoRepository


class ReporteUseCases:
    def __init__(
        self,
        pedido_repo: PedidoRepository,
        detalle_repo: DetallePedidoRepository,
        plato_repo: PlatoRepository,
        categoria_repo: CategoriaPlatoRepository,
    ):
        self.pedido_repo = pedido_repo
        self.detalle_repo = detalle_repo
        self.plato_repo = plato_repo
        self.categoria_repo = categoria_repo

    def generar_reporte_ventas(
        self, fecha_objetivo: Optional[date] = None
    ) -> Dict[str, object]:
        fecha_consultada = fecha_objetivo or timezone.localdate()
        pedidos_del_dia = []
        for pedido in self.pedido_repo.listar():
            if pedido.estado == "anulado" or pedido.fecha is None:
                continue
            fecha_pedido = pedido.fecha
            if isinstance(fecha_pedido, datetime):
                if timezone.is_aware(fecha_pedido):
                    fecha_pedido = timezone.localtime(fecha_pedido)
                fecha_pedido = fecha_pedido.date()
            if fecha_pedido == fecha_consultada:
                pedidos_del_dia.append(pedido)

        platos = {plato.codigo: plato for plato in self.plato_repo.listar()}
        categorias = {
            categoria.id_categoria: categoria.nombre
            for categoria in self.categoria_repo.listar()
        }
        ventas_por_categoria = defaultdict(lambda: Decimal("0.00"))
        cantidades_por_plato = defaultdict(int)
        totales_por_plato = defaultdict(lambda: Decimal("0.00"))

        for pedido in pedidos_del_dia:
            for detalle in self.detalle_repo.listar_por_pedido(pedido.id_pedido):
                plato = platos[detalle.codigo_plato]
                total_linea = detalle.precio_unitario * detalle.cantidad
                nombre_categoria = categorias[plato.id_categoria]
                ventas_por_categoria[nombre_categoria] += total_linea
                cantidades_por_plato[plato.codigo] += detalle.cantidad
                totales_por_plato[plato.codigo] += total_linea

        ventas_dia_por_categoria = [
            {"categoria": categoria, "total_ventas": total}
            for categoria, total in sorted(
                ventas_por_categoria.items(),
                key=lambda item: (-item[1], item[0]),
            )
        ]
        top_5_platos_mas_pedidos = [
            {
                "codigo_plato": codigo,
                "nombre": platos[codigo].nombre,
                "cantidad_pedida": cantidad,
                "total_vendido": totales_por_plato[codigo],
            }
            for codigo, cantidad in sorted(
                cantidades_por_plato.items(),
                key=lambda item: (-item[1], -totales_por_plato[item[0]], item[0]),
            )[:5]
        ]
        return {
            "fecha": fecha_consultada.isoformat(),
            "ventas_dia_por_categoria": ventas_dia_por_categoria,
            "top_5_platos_mas_pedidos": top_5_platos_mas_pedidos,
        }
