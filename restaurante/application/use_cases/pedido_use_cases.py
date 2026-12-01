from decimal import Decimal
from typing import Dict, List
from django.db import transaction

from restaurante.domain.entities.pedido import Pedido
from restaurante.domain.entities.detalle_pedido import DetallePedido
from restaurante.domain.repositories.mesa_repository import MesaRepository
from restaurante.domain.repositories.pedido_repository import PedidoRepository
from restaurante.domain.repositories.detalle_pedido_repository import DetallePedidoRepository
from restaurante.domain.repositories.plato_repository import PlatoRepository
from restaurante.application.exceptions import (
    DatosRestauranteInvalidosError,
    MesaNoEncontradaError,
    MesaInactivaError,
    MesaConPedidoActivoError,
    PlatoNoEncontradoError,
    PlatoNoDisponibleError,
    PedidoNoEncontradoError,
    PedidoCerradoError,
    PedidoConDetallesError,
    TransicionEstadoInvalidaError,
    PropinaFueraDeRangoError,
)

ESTADOS_ACTIVOS = {"abierto", "en_cocina", "servido"}
ESTADOS_FINALES = {"pagado", "anulado"}

TRANSICIONES_VALIDAS = {
    "abierto": {"en_cocina", "anulado"},
    "en_cocina": {"servido", "anulado"},
    "servido": {"pagado", "anulado"},
    "pagado": set(),
    "anulado": set(),
}


class PedidoUseCases:
    def __init__(
        self,
        pedido_repo: PedidoRepository,
        mesa_repo: MesaRepository,
        detalle_repo: DetallePedidoRepository,
        plato_repo: PlatoRepository,
    ):
        self.pedido_repo = pedido_repo
        self.mesa_repo = mesa_repo
        self.detalle_repo = detalle_repo
        self.plato_repo = plato_repo

    def listar(self) -> List[Pedido]:
        return self.pedido_repo.listar()

    def obtener_por_id(self, id_pedido: int) -> Pedido:
        pedido = self.pedido_repo.obtener_por_id(id_pedido)
        if not pedido:
            raise PedidoNoEncontradoError(f"El pedido #{id_pedido} no existe.")
        return pedido

    def crear_con_detalle(
        self,
        numero_mesa: int,
        garzon: str,
        items: List[Dict],
        porcentaje_propina: Decimal = Decimal("10"),
    ) -> Pedido:
        """Crea un pedido junto con sus líneas de detalle en una sola operación atómica."""
        garzon_limpio = garzon.strip()
        if not garzon_limpio:
            raise DatosRestauranteInvalidosError("El nombre del garzón es obligatorio.")

        if not items:
            raise DatosRestauranteInvalidosError(
                "El pedido debe incluir al menos un plato en su detalle."
            )

        if porcentaje_propina < Decimal("0") or porcentaje_propina > Decimal("20"):
            raise PropinaFueraDeRangoError(
                "La propina debe estar entre 0% y 20% del subtotal."
            )

        mesa = self.mesa_repo.obtener_por_numero(numero_mesa)
        if not mesa:
            raise MesaNoEncontradaError(f"La mesa número {numero_mesa} no existe.")
        if not mesa.activa:
            raise MesaInactivaError(f"La mesa número {numero_mesa} se encuentra inactiva.")

        pedidos_mesa = [
            p for p in self.pedido_repo.listar()
            if p.numero_mesa == numero_mesa and p.estado in ESTADOS_ACTIVOS
        ]
        if pedidos_mesa:
            raise MesaConPedidoActivoError(
                f"La mesa {numero_mesa} ya tiene el pedido activo #{pedidos_mesa[0].id_pedido}."
            )

        items_agrupados: Dict[str, Dict] = {}
        for item in items:
            codigo = item["codigo_plato"].strip().upper()
            cantidad = int(item["cantidad"])
            if cantidad <= 0:
                raise DatosRestauranteInvalidosError("La cantidad debe ser mayor a 0.")

            plato = self.plato_repo.obtener_por_codigo(codigo)
            if not plato:
                raise PlatoNoEncontradoError(f"El plato '{codigo}' no existe.")
            if not plato.disponible:
                raise PlatoNoDisponibleError(f"El plato '{plato.nombre}' no está disponible.")

            obs = item.get("observacion")
            obs_limpia = obs.strip() if obs and obs.strip() else None

            if codigo in items_agrupados:
                items_agrupados[codigo]["cantidad"] += cantidad
            else:
                items_agrupados[codigo] = {
                    "plato": plato,
                    "cantidad": cantidad,
                    "observacion": obs_limpia,
                }

        with transaction.atomic(using="negocio"):
            nuevo_pedido = Pedido(
                numero_mesa=numero_mesa,
                garzon=garzon_limpio,
                propina=Decimal("0.00"),
                total=Decimal("0.00"),
                estado="abierto",
            )
            pedido_creado = self.pedido_repo.crear(nuevo_pedido)

            subtotal = Decimal("0.00")
            for codigo, info in items_agrupados.items():
                plato = info["plato"]
                cantidad = info["cantidad"]
                detalle = DetallePedido(
                    id_pedido=pedido_creado.id_pedido,
                    codigo_plato=codigo,
                    cantidad=cantidad,
                    precio_unitario=plato.precio,
                    observacion=info["observacion"],
                )
                self.detalle_repo.agregar(detalle)
                subtotal += plato.precio * cantidad

            propina = (subtotal * porcentaje_propina / Decimal("100")).quantize(
                Decimal("0.01")
            )
            pedido_final = Pedido(
                id_pedido=pedido_creado.id_pedido,
                numero_mesa=pedido_creado.numero_mesa,
                garzon=pedido_creado.garzon,
                fecha=pedido_creado.fecha,
                propina=propina,
                total=subtotal + propina,
                estado="abierto",
            )
            return self.pedido_repo.actualizar(pedido_final)

    def cambiar_estado(self, id_pedido: int, nuevo_estado: str) -> Pedido:
        pedido = self.obtener_por_id(id_pedido)
        estado_destino = nuevo_estado.strip().lower()

        permitidos = TRANSICIONES_VALIDAS.get(pedido.estado, set())
        if estado_destino not in permitidos:
            raise TransicionEstadoInvalidaError(
                f"No se puede pasar de '{pedido.estado}' a '{estado_destino}'. "
                f"Transiciones permitidas: {sorted(permitidos) if permitidos else 'ninguna (estado final)'}."
            )

        with transaction.atomic(using="negocio"):
            pedido_actualizado = Pedido(
                id_pedido=pedido.id_pedido,
                numero_mesa=pedido.numero_mesa,
                garzon=pedido.garzon,
                fecha=pedido.fecha,
                propina=pedido.propina,
                total=pedido.total,
                estado=estado_destino,
            )
            return self.pedido_repo.actualizar(pedido_actualizado)

    def actualizar_propina(
        self, id_pedido: int, porcentaje_propina: Decimal
    ) -> Pedido:
        pedido = self.obtener_por_id(id_pedido)
        if pedido.estado in ESTADOS_FINALES:
            raise PedidoCerradoError(
                f"No se puede modificar un pedido en estado '{pedido.estado}'."
            )

        if porcentaje_propina < Decimal("0") or porcentaje_propina > Decimal("20"):
            raise PropinaFueraDeRangoError(
                "La propina debe estar entre 0% y 20% del subtotal."
            )

        with transaction.atomic(using="negocio"):
            detalles = self.detalle_repo.listar_por_pedido(id_pedido)
            subtotal = sum(
                (d.precio_unitario * d.cantidad for d in detalles),
                Decimal("0.00"),
            )
            propina = (
                subtotal * porcentaje_propina / Decimal("100")
            ).quantize(Decimal("0.01"))
            pedido_actualizado = Pedido(
                id_pedido=pedido.id_pedido,
                numero_mesa=pedido.numero_mesa,
                garzon=pedido.garzon,
                fecha=pedido.fecha,
                propina=propina,
                total=subtotal + propina,
                estado=pedido.estado,
            )
            return self.pedido_repo.actualizar(pedido_actualizado)

    def eliminar(self, id_pedido: int) -> None:
        pedido = self.obtener_por_id(id_pedido)
        if pedido.estado == "pagado":
            raise PedidoCerradoError(
                f"No se puede eliminar el pedido #{id_pedido} porque ya está pagado."
            )
        if self.detalle_repo.listar_por_pedido(id_pedido):
            raise PedidoConDetallesError(
                f"No se puede eliminar el pedido #{id_pedido} porque tiene platos asociados."
            )

        with transaction.atomic(using="negocio"):
            self.pedido_repo.eliminar(id_pedido)
