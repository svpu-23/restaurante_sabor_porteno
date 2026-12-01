from django.contrib import admin

from restaurante.infrastructure.models.mesa_model import MesaModel
from restaurante.infrastructure.models.categoria_plato_model import CategoriaPlatoModel
from restaurante.infrastructure.models.plato_model import PlatoModel
from restaurante.infrastructure.models.pedido_model import PedidoModel

# Django admin does not support registering models with composite primary keys.

@admin.register(MesaModel)
class MesaAdmin(admin.ModelAdmin):
    list_display = ("numero", "capacidad", "activa")
    list_filter = ("activa",)
    search_fields = ("numero",)


@admin.register(CategoriaPlatoModel)
class CategoriaPlatoAdmin(admin.ModelAdmin):
    list_display = ("id_categoria", "nombre")
    search_fields = ("nombre",)


@admin.register(PlatoModel)
class PlatoAdmin(admin.ModelAdmin):
    list_display = ("codigo", "nombre", "categoria", "precio", "disponible")
    list_filter = ("disponible", "categoria")
    search_fields = ("codigo", "nombre")


@admin.register(PedidoModel)
class PedidoAdmin(admin.ModelAdmin):
    list_display = (
        "id_pedido",
        "mesa",
        "garzon",
        "fecha",
        "propina",
        "total",
        "estado",
    )
    list_filter = ("estado", "fecha")
    search_fields = ("id_pedido", "garzon")
