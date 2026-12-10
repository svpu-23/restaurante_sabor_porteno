from django.urls import path, re_path
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from restaurante.adaptadores.views.auth_views import (
    CsrfTokenView,
    LoginView,
    LogoutView,
    PerfilUsuarioView,
)
from restaurante.adaptadores.views.mesa_views import MesaListCreateView, MesaDetailView
from restaurante.adaptadores.views.categoria_views import (
    CategoriaListCreateView,
    CategoriaDetailView,
)
from restaurante.adaptadores.views.plato_views import PlatoListCreateView, PlatoDetailView
from restaurante.adaptadores.views.pedido_views import (
    PedidoListCreateView,
    PedidoDetailView,
    PedidoPropinaView,
)
from restaurante.adaptadores.views.detalle_pedido_views import (
    DetallePedidoListCreateView,
    DetallePedidoDetailView,
)
from restaurante.adaptadores.views.reporte_views import ReporteVentasView


class RutaNoEncontradaView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        return Response(
            {"detail": "Ruta o recurso API no encontrado."},
            status=status.HTTP_404_NOT_FOUND,
        )

    post = put = patch = delete = get


urlpatterns = [
    # Autenticación HttpOnly + CSRF
    path("auth/csrf/", CsrfTokenView.as_view(), name="auth-csrf"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", PerfilUsuarioView.as_view(), name="auth-me"),
    # CRUD Mesas
    path("mesas/", MesaListCreateView.as_view(), name="mesas-list-create"),
    path("mesas/<int:numero>/", MesaDetailView.as_view(), name="mesas-detail"),
    # CRUD Categorías de Plato
    path("categorias/", CategoriaListCreateView.as_view(), name="categorias-list-create"),
    path(
        "categorias/<int:id_categoria>/",
        CategoriaDetailView.as_view(),
        name="categorias-detail",
    ),
    # CRUD Platos
    path("platos/", PlatoListCreateView.as_view(), name="platos-list-create"),
    path("platos/<str:codigo>/", PlatoDetailView.as_view(), name="platos-detail"),
    # CRUD Pedidos
    path("pedidos/", PedidoListCreateView.as_view(), name="pedidos-list-create"),
    path("pedidos/<int:id_pedido>/", PedidoDetailView.as_view(), name="pedidos-detail"),
    path(
        "pedidos/<int:id_pedido>/propina/",
        PedidoPropinaView.as_view(),
        name="pedidos-propina",
    ),
    # CRUD Detalle de Pedido (PK compuesta: id_pedido + codigo_plato)
    path(
        "pedidos/<int:id_pedido>/detalles/",
        DetallePedidoListCreateView.as_view(),
        name="detalles-list-create",
    ),
    path(
        "pedidos/<int:id_pedido>/detalles/<str:codigo_plato>/",
        DetallePedidoDetailView.as_view(),
        name="detalles-detail",
    ),
    # Reporte de ventas
    path("reportes/ventas/", ReporteVentasView.as_view(), name="reporte-ventas"),
    # Fallback JSON 404 para rutas inexistentes bajo /api/
    re_path(r"^.*$", RutaNoEncontradaView.as_view(), name="api-not-found"),
]