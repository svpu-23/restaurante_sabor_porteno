from datetime import date, datetime, time
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.db import DatabaseError, IntegrityError
from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from rest_framework.exceptions import ParseError, ValidationError
from rest_framework.test import APIRequestFactory, force_authenticate

from restaurante.adaptadores.exception_handler import custom_exception_handler
from restaurante.application.use_cases.reporte_use_cases import ReporteUseCases
from restaurante.domain.entities.categoria_plato import CategoriaPlato
from restaurante.domain.entities.detalle_pedido import DetallePedido
from restaurante.domain.entities.pedido import Pedido
from restaurante.domain.entities.plato import Plato
from restaurante.domain.repositories.categoria_plato_repository import (
    CategoriaPlatoRepository,
)
from restaurante.domain.repositories.detalle_pedido_repository import (
    DetallePedidoRepository,
)
from restaurante.domain.repositories.pedido_repository import PedidoRepository
from restaurante.domain.repositories.plato_repository import PlatoRepository


class _GroupQuery:
    def __init__(self, names, requested_names):
        self.names = names
        self.requested_names = requested_names

    def exists(self):
        return bool(self.names.intersection(self.requested_names))


class _Groups:
    def __init__(self, names):
        self.names = set(names)

    def filter(self, **kwargs):
        return _GroupQuery(self.names, kwargs["name__in"])


class _User:
    is_authenticated = True
    is_superuser = False

    def __init__(self, *groups):
        self.groups = _Groups(groups)


@override_settings(
    CORS_ALLOWED_ORIGINS=["http://localhost:5500"],
    CORS_ALLOW_ALL_ORIGINS=False,
)
class CorsConfigurationTests(SimpleTestCase):
    def test_allowed_origin_is_returned_on_preflight_request(self):
        response = self.client.options(
            "/api/platos/",
            HTTP_ORIGIN="http://localhost:5500",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
        )

        self.assertIn("Access-Control-Allow-Origin", response)
        self.assertEqual(
            response["Access-Control-Allow-Origin"], "http://localhost:5500"
        )


class PedidoRolePermissionTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.garzon = _User("Garzon")
        self.admin = _User("Administrador")
        self.pedido = Pedido(
            id_pedido=1,
            numero_mesa=2,
            garzon="Garzon",
            fecha=None,
            propina=Decimal("2.00"),
            total=Decimal("22.00"),
            estado="servido",
        )

    def _invoke(self, view, user, method, data=None):
        request = getattr(self.factory, method)(
            f"/api/pedidos/1/", data=data, format="json"
        )
        force_authenticate(request, user=user)
        with patch(
            "restaurante.adaptadores.views.pedido_views.get_detalle_pedido_use_cases"
        ) as get_detalle_use_cases:
            get_detalle_use_cases.return_value.listar_por_pedido.return_value = []
            return view.as_view()(request, id_pedido=1)

    def test_garzon_cannot_charge_or_void_orders(self):
        from restaurante.adaptadores.views.pedido_views import PedidoDetailView

        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases"
        ) as get_use_cases:
            for estado in ("pagado", "anulado"):
                with self.subTest(estado=estado):
                    response = self._invoke(
                        PedidoDetailView, self.garzon, "patch", {"estado": estado}
                    )
                    self.assertEqual(response.status_code, 403)
            get_use_cases.assert_not_called()

    def test_administrator_can_charge_and_void_orders(self):
        from restaurante.adaptadores.views.pedido_views import PedidoDetailView

        use_cases = MagicMock()
        use_cases.cambiar_estado.side_effect = lambda id_pedido, nuevo_estado: Pedido(
            id_pedido=id_pedido,
            numero_mesa=2,
            garzon="Garzon",
            fecha=None,
            propina=Decimal("2.00"),
            total=Decimal("22.00"),
            estado=nuevo_estado,
        )
        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases",
            return_value=use_cases,
        ):
            for estado in ("pagado", "anulado"):
                with self.subTest(estado=estado):
                    response = self._invoke(
                        PedidoDetailView, self.admin, "patch", {"estado": estado}
                    )
                    self.assertEqual(response.status_code, 200)

    def test_garzon_can_advance_operational_order_states(self):
        from restaurante.adaptadores.views.pedido_views import PedidoDetailView

        use_cases = MagicMock()
        use_cases.cambiar_estado.side_effect = lambda id_pedido, nuevo_estado: Pedido(
            id_pedido=id_pedido,
            numero_mesa=2,
            garzon="Garzon",
            fecha=None,
            propina=Decimal("2.00"),
            total=Decimal("22.00"),
            estado=nuevo_estado,
        )
        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases",
            return_value=use_cases,
        ):
            for estado in ("en_cocina", "servido"):
                with self.subTest(estado=estado):
                    response = self._invoke(
                        PedidoDetailView, self.garzon, "patch", {"estado": estado}
                    )
                    self.assertEqual(response.status_code, 200)

    def test_garzon_cannot_delete_order(self):
        from restaurante.adaptadores.views.pedido_views import PedidoDetailView

        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases"
        ) as get_use_cases:
            response = self._invoke(PedidoDetailView, self.garzon, "delete")
        self.assertEqual(response.status_code, 403)
        get_use_cases.assert_not_called()

    def test_administrator_can_delete_order(self):
        from restaurante.adaptadores.views.pedido_views import PedidoDetailView

        use_cases = MagicMock()
        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases",
            return_value=use_cases,
        ):
            response = self._invoke(PedidoDetailView, self.admin, "delete")
        self.assertEqual(response.status_code, 204)
        use_cases.eliminar.assert_called_once_with(1)

    def test_garzon_cannot_modify_tip(self):
        from restaurante.adaptadores.views.pedido_views import PedidoPropinaView

        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases"
        ) as get_use_cases:
            response = self._invoke(
                PedidoPropinaView,
                self.garzon,
                "patch",
                {"porcentaje_propina": "10.00"},
            )
        self.assertEqual(response.status_code, 403)
        get_use_cases.assert_not_called()

    def test_administrator_can_modify_tip(self):
        from restaurante.adaptadores.views.pedido_views import PedidoPropinaView

        use_cases = MagicMock()
        use_cases.actualizar_propina.return_value = self.pedido
        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases",
            return_value=use_cases,
        ):
            response = self._invoke(
                PedidoPropinaView,
                self.admin,
                "patch",
                {"porcentaje_propina": "10.00"},
            )
        self.assertEqual(response.status_code, 200)


class ListFilterTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.admin = _User("Administrador")
        self.pedidos = [
            Pedido(
                id_pedido=1,
                numero_mesa=2,
                garzon="Garzon",
                fecha=None,
                estado="abierto",
            ),
            Pedido(
                id_pedido=2,
                numero_mesa=3,
                garzon="Garzon",
                fecha=None,
                estado="servido",
            ),
        ]
        self.platos = [
            Plato("A", "Plato A", 1, Decimal("10.00"), disponible=True),
            Plato("B", "Plato B", 2, Decimal("20.00"), disponible=False),
            Plato("C", "Plato C", 1, Decimal("30.00"), disponible=False),
        ]

    def _request(self, view, url, params, use_cases_path, use_cases):
        request = self.factory.get(url, params)
        force_authenticate(request, user=self.admin)
        with patch(use_cases_path, return_value=use_cases):
            with patch(
                "restaurante.adaptadores.views.pedido_views.get_detalle_pedido_use_cases"
            ) as get_detalle_use_cases:
                get_detalle_use_cases.return_value.listar_por_pedido.return_value = []
                return view.as_view()(request)

    def test_pedido_filters_can_be_combined(self):
        from restaurante.adaptadores.views.pedido_views import PedidoListCreateView

        use_cases = MagicMock()
        use_cases.listar.return_value = self.pedidos
        response = self._request(
            PedidoListCreateView,
            "/api/pedidos/",
            {"estado": "abierto", "mesa": "2"},
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases",
            use_cases,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([pedido["id_pedido"] for pedido in response.data], [1])

    def test_invalid_pedido_state_returns_bad_request(self):
        from restaurante.adaptadores.views.pedido_views import PedidoListCreateView

        use_cases = MagicMock()
        use_cases.listar.return_value = self.pedidos
        response = self._request(
            PedidoListCreateView,
            "/api/pedidos/",
            {"estado": "desconocido"},
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases",
            use_cases,
        )

        self.assertEqual(response.status_code, 400)

    def test_plato_filters_can_be_combined(self):
        from restaurante.adaptadores.views.plato_views import PlatoListCreateView

        use_cases = MagicMock()
        use_cases.listar.return_value = self.platos
        response = self._request(
            PlatoListCreateView,
            "/api/platos/",
            {"categoria": "1", "disponible": "false"},
            "restaurante.adaptadores.views.plato_views.get_plato_use_cases",
            use_cases,
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([plato["codigo"] for plato in response.data], ["C"])

    def test_invalid_plato_availability_returns_bad_request(self):
        from restaurante.adaptadores.views.plato_views import PlatoListCreateView

        use_cases = MagicMock()
        use_cases.listar.return_value = self.platos
        response = self._request(
            PlatoListCreateView,
            "/api/platos/",
            {"disponible": "yes"},
            "restaurante.adaptadores.views.plato_views.get_plato_use_cases",
            use_cases,
        )

        self.assertEqual(response.status_code, 400)


class MasterPartialUpdateTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.admin = _User("Administrador")

    def _patch(self, view, url, kwargs, data):
        request = self.factory.patch(url, data=data, format="json")
        force_authenticate(request, user=self.admin)
        return view.as_view()(request, **kwargs)

    def test_patch_mesa_preserves_omitted_fields(self):
        from restaurante.adaptadores.views.mesa_views import MesaDetailView
        from restaurante.domain.entities.mesa import Mesa

        mesa_actual = Mesa(numero=4, capacidad=2, activa=True)
        use_cases = MagicMock()
        use_cases.obtener_por_numero.return_value = mesa_actual
        use_cases.actualizar.return_value = Mesa(numero=4, capacidad=6, activa=True)

        with patch(
            "restaurante.adaptadores.views.mesa_views.get_mesa_use_cases",
            return_value=use_cases,
        ):
            response = self._patch(
                MesaDetailView, "/api/mesas/4/", {"numero": 4}, {"capacidad": 6}
            )

        self.assertEqual(response.status_code, 200)
        use_cases.actualizar.assert_called_once_with(
            numero=4, capacidad=6, activa=True
        )

    def test_patch_categoria_accepts_partial_payload(self):
        from restaurante.adaptadores.views.categoria_views import CategoriaDetailView
        from restaurante.domain.entities.categoria_plato import CategoriaPlato

        use_cases = MagicMock()
        use_cases.obtener_por_id.return_value = CategoriaPlato(
            nombre="Fondos", id_categoria=2
        )
        use_cases.actualizar.return_value = CategoriaPlato(
            nombre="Platos principales", id_categoria=2
        )

        with patch(
            "restaurante.adaptadores.views.categoria_views.get_categoria_use_cases",
            return_value=use_cases,
        ):
            response = self._patch(
                CategoriaDetailView,
                "/api/categorias/2/",
                {"id_categoria": 2},
                {"nombre": "Platos principales"},
            )

        self.assertEqual(response.status_code, 200)
        use_cases.actualizar.assert_called_once_with(
            id_categoria=2, nombre="Platos principales"
        )

    def test_patch_plato_preserves_omitted_fields(self):
        from restaurante.adaptadores.views.plato_views import PlatoDetailView
        from restaurante.domain.entities.plato import Plato

        plato_actual = Plato(
            codigo="FON-01",
            nombre="Lomo a lo pobre",
            id_categoria=2,
            precio=Decimal("12900.00"),
            disponible=True,
        )
        use_cases = MagicMock()
        use_cases.obtener_por_codigo.return_value = plato_actual
        use_cases.actualizar.return_value = Plato(
            codigo="FON-01",
            nombre="Lomo a lo pobre",
            id_categoria=2,
            precio=Decimal("12900.00"),
            disponible=False,
        )

        with patch(
            "restaurante.adaptadores.views.plato_views.get_plato_use_cases",
            return_value=use_cases,
        ):
            response = self._patch(
                PlatoDetailView,
                "/api/platos/FON-01/",
                {"codigo": "FON-01"},
                {"disponible": False},
            )

        self.assertEqual(response.status_code, 200)
        use_cases.actualizar.assert_called_once_with(
            codigo="FON-01",
            nombre="Lomo a lo pobre",
            id_categoria=2,
            precio=Decimal("12900.00"),
            disponible=False,
        )


class EntitySerializerTests(SimpleTestCase):
    def test_entity_serializers_expose_expected_fields(self):
        from restaurante.adaptadores.serializers.categoria_serializer import (
            CategoriaPlatoSerializer,
        )
        from restaurante.adaptadores.serializers.detalle_pedido_serializer import (
            DetalleAgregarSerializer,
            DetalleRespuestaSerializer,
        )
        from restaurante.adaptadores.serializers.mesa_serializer import MesaSerializer
        from restaurante.adaptadores.serializers.pedido_serializer import (
            PedidoCrearSerializer,
            PedidoRespuestaSerializer,
        )
        from restaurante.adaptadores.serializers.plato_serializer import PlatoSerializer

        expected_fields = (
            (MesaSerializer, {"numero", "capacidad", "activa"}),
            (CategoriaPlatoSerializer, {"id_categoria", "nombre"}),
            (
                PlatoSerializer,
                {"codigo", "nombre", "id_categoria", "precio", "disponible"},
            ),
            (
                PedidoCrearSerializer,
                {
                    "numero_mesa",
                    "garzon",
                    "porcentaje_propina",
                    "items",
                    "detalles",
                },
            ),
            (
                PedidoRespuestaSerializer,
                {
                    "id_pedido",
                    "numero_mesa",
                    "garzon",
                    "estado",
                    "propina",
                    "total",
                    "fecha",
                    "detalles",
                },
            ),
            (
                DetalleAgregarSerializer,
                {"codigo_plato", "cantidad", "observacion"},
            ),
            (
                DetalleRespuestaSerializer,
                {
                    "id_detalle",
                    "id_pedido",
                    "codigo_plato",
                    "nombre_plato",
                    "cantidad",
                    "precio_unitario",
                    "subtotal",
                    "observacion",
                },
            ),
        )
        for serializer_class, fields in expected_fields:
            with self.subTest(serializer=serializer_class.__name__):
                self.assertEqual(set(serializer_class().fields), fields)

    def test_order_create_accepts_nested_detalles_alias(self):
        from restaurante.adaptadores.serializers.pedido_serializer import (
            PedidoCrearSerializer,
        )

        serializer = PedidoCrearSerializer(
            data={
                "numero_mesa": 1,
                "garzon": "Garzon",
                "detalles": [{"codigo_plato": "ENT-01", "cantidad": 2}],
            }
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(
            serializer.validated_data["items"],
            [{"codigo_plato": "ENT-01", "cantidad": 2}],
        )

    def test_order_create_keeps_items_input_compatible(self):
        from restaurante.adaptadores.serializers.pedido_serializer import (
            PedidoCrearSerializer,
        )

        serializer = PedidoCrearSerializer(
            data={
                "numero_mesa": 1,
                "garzon": "Garzon",
                "items": [{"codigo_plato": "ENT-01", "cantidad": 2}],
            }
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(
            serializer.validated_data["items"],
            [{"codigo_plato": "ENT-01", "cantidad": 2}],
        )

    def test_order_detail_endpoint_returns_nested_line_items(self):
        from restaurante.adaptadores.views.pedido_views import PedidoDetailView

        pedido = Pedido(
            id_pedido=7,
            numero_mesa=3,
            garzon="Garzon",
            fecha=None,
            propina=Decimal("3.00"),
            total=Decimal("33.00"),
            estado="abierto",
        )
        detalle = DetallePedido(
            id_pedido=7,
            codigo_plato="PASTA",
            cantidad=3,
            precio_unitario=Decimal("10.00"),
        )
        factory = APIRequestFactory()
        request = factory.get("/api/pedidos/7/")
        force_authenticate(request, user=_User("Administrador"))
        with patch(
            "restaurante.adaptadores.views.pedido_views.get_pedido_use_cases"
        ) as get_pedido_use_cases, patch(
            "restaurante.adaptadores.views.pedido_views.get_detalle_pedido_use_cases"
        ) as get_detalle_use_cases, patch(
            "restaurante.adaptadores.views.pedido_views.get_plato_use_cases"
        ) as get_plato_use_cases:
            get_pedido_use_cases.return_value.obtener_por_id.return_value = pedido
            get_detalle_use_cases.return_value.listar_por_pedido.return_value = [
                detalle
            ]
            get_plato_use_cases.return_value.obtener_por_codigo.return_value = Plato(
                "PASTA", "Pasta fresca", 1, Decimal("10.00")
            )
            response = PedidoDetailView.as_view()(request, id_pedido=7)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            set(response.data),
            {
                "id_pedido",
                "numero_mesa",
                "garzon",
                "fecha",
                "propina",
                "total",
                "estado",
                "detalles",
            },
        )
        self.assertEqual(
            response.data["detalles"],
            [
                {
                    "id_detalle": "7:PASTA",
                    "id_pedido": 7,
                    "codigo_plato": "PASTA",
                    "nombre_plato": "Pasta fresca",
                    "cantidad": 3,
                    "precio_unitario": "10.00",
                    "subtotal": "30.00",
                    "observacion": None,
                }
            ],
        )


class ReporteVentasTests(SimpleTestCase):
    def setUp(self):
        self.fecha = date(2026, 3, 15)
        self.pedido_repo = MagicMock(spec=PedidoRepository)
        self.detalle_repo = MagicMock(spec=DetallePedidoRepository)
        self.plato_repo = MagicMock(spec=PlatoRepository)
        self.categoria_repo = MagicMock(spec=CategoriaPlatoRepository)
        self.uso = ReporteUseCases(
            self.pedido_repo,
            self.detalle_repo,
            self.plato_repo,
            self.categoria_repo,
        )

        fecha_hoy = timezone.make_aware(datetime.combine(self.fecha, time(12)))
        fecha_ayer = timezone.make_aware(
            datetime.combine(date(2026, 3, 14), time(12))
        )
        self.pedido_repo.listar.return_value = [
            Pedido(1, "G", fecha=fecha_hoy, id_pedido=1),
            Pedido(2, "G", fecha=fecha_hoy, estado="pagado", id_pedido=2),
            Pedido(3, "G", fecha=fecha_hoy, estado="anulado", id_pedido=3),
            Pedido(4, "G", fecha=fecha_ayer, id_pedido=4),
        ]
        detalles_por_pedido = {
            1: [
                DetallePedido(1, "PASTA", 2, Decimal("10.00")),
                DetallePedido(1, "PLATO", 1, Decimal("30.00")),
            ],
            2: [
                DetallePedido(2, "PASTA", 1, Decimal("12.00")),
                DetallePedido(2, "EMP", 3, Decimal("5.00")),
            ],
            3: [DetallePedido(3, "EMP", 50, Decimal("5.00"))],
            4: [DetallePedido(4, "OTRO", 10, Decimal("2.00"))],
        }
        self.detalle_repo.listar_por_pedido.side_effect = (
            lambda id_pedido: detalles_por_pedido[id_pedido]
        )
        self.plato_repo.listar.return_value = [
            Plato("PASTA", "Pasta", 1, Decimal("10.00")),
            Plato("PLATO", "Plato", 2, Decimal("30.00")),
            Plato("EMP", "Empanada", 1, Decimal("5.00")),
            Plato("OTRO", "Otro", 2, Decimal("2.00")),
        ]
        self.categoria_repo.listar.return_value = [
            CategoriaPlato("Pastas", 1),
            CategoriaPlato("Fondos", 2),
        ]

    def test_report_defaults_to_local_date(self):
        with patch(
            "restaurante.application.use_cases.reporte_use_cases.timezone.localdate",
            return_value=self.fecha,
        ):
            reporte = self.uso.generar_reporte_ventas()

        self.assertEqual(reporte["fecha"], "2026-03-15")

    def test_admin_gets_sales_report_for_requested_date(self):
        from restaurante.adaptadores.views.reporte_views import ReporteVentasView

        request = self._authenticated_request(
            ReporteVentasView, _User("Administrador"), {"fecha": "2026-03-15"}
        )

        self.assertEqual(request.status_code, 200)
        self.assertEqual(request.data["fecha"], "2026-03-15")
        self.assertEqual(
            request.data["ventas_dia_por_categoria"],
            [
                {"categoria": "Pastas", "total_ventas": Decimal("47.00")},
                {"categoria": "Fondos", "total_ventas": Decimal("30.00")},
            ],
        )
        self.assertEqual(
            request.data["top_5_platos_mas_pedidos"],
            [
                {
                    "codigo_plato": "PASTA",
                    "nombre": "Pasta",
                    "cantidad_pedida": 3,
                    "total_vendido": Decimal("32.00"),
                },
                {
                    "codigo_plato": "EMP",
                    "nombre": "Empanada",
                    "cantidad_pedida": 3,
                    "total_vendido": Decimal("15.00"),
                },
                {
                    "codigo_plato": "PLATO",
                    "nombre": "Plato",
                    "cantidad_pedida": 1,
                    "total_vendido": Decimal("30.00"),
                },
            ],
        )

    def test_garzon_cannot_get_sales_report(self):
        from restaurante.adaptadores.views.reporte_views import ReporteVentasView

        with patch(
            "restaurante.adaptadores.views.reporte_views.get_reporte_use_cases"
        ) as get_use_cases:
            response = self._authenticated_request(
                ReporteVentasView, _User("Garzon"), {}
            )

        self.assertEqual(response.status_code, 403)
        get_use_cases.assert_not_called()

    def _authenticated_request(self, view, user, query_params):
        factory = APIRequestFactory()
        with patch(
            "restaurante.adaptadores.views.reporte_views.get_reporte_use_cases",
            return_value=self.uso,
        ):
            request = factory.get("/api/reportes/ventas/", query_params)
            force_authenticate(request, user=user)
            return view.as_view()(request)


class CustomExceptionHandlerTests(SimpleTestCase):
    def test_rest_framework_input_errors_keep_client_error_status(self):
        for exc in (
            ParseError("JSON mal formado"),
            ValidationError({"campo": ["Tipo de dato inválido"]}),
        ):
            with self.subTest(exception=type(exc).__name__):
                response = custom_exception_handler(exc, {})
                self.assertEqual(response.status_code, 400)

    def test_integrity_error_returns_conflict(self):
        response = custom_exception_handler(IntegrityError("internal detail"), {})

        self.assertEqual(response.status_code, 409)
        self.assertEqual(
            response.data,
            {"detail": "Conflicto de integridad en la base de datos."},
        )

    def test_database_error_returns_service_unavailable(self):
        response = custom_exception_handler(DatabaseError("internal detail"), {})

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.data,
            {"detail": "Error de comunicación con la base de datos."},
        )

    def test_unexpected_error_does_not_expose_exception_details(self):
        with self.assertLogs("restaurante.adaptadores.exception_handler", level="ERROR"):
            response = custom_exception_handler(
                RuntimeError("sensitive internal detail"),
                {},
            )

        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.data, {"detail": "Error interno controlado."})

class SearchPaginationAndJsonRouteTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.admin = _User("Administrador")
        self.platos = [
            Plato("P01", "Pastel de Choclo", 1, Decimal("9500.00"), disponible=True),
            Plato("P02", "Cazuela de Vacuno", 1, Decimal("8900.00"), disponible=True),
            Plato("P03", "Empanada de Pino", 2, Decimal("3200.00"), disponible=True),
        ]

    def test_plato_search_and_pagination(self):
        from restaurante.adaptadores.views.plato_views import PlatoListCreateView

        use_cases = MagicMock()
        use_cases.listar.return_value = self.platos
        request = self.factory.get(
            "/api/platos/", {"search": "de", "page": "1", "page_size": "1"}
        )
        force_authenticate(request, user=self.admin)
        with patch(
            "restaurante.adaptadores.views.plato_views.get_plato_use_cases",
            return_value=use_cases,
        ):
            response = PlatoListCreateView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 3)
        self.assertEqual(response.data["total_pages"], 3)
        self.assertEqual(response.data["next"], 2)
        self.assertIsNone(response.data["previous"])
        self.assertEqual(len(response.data["results"]), 1)

    def test_invalid_pagination_returns_bad_request(self):
        from restaurante.adaptadores.views.plato_views import PlatoListCreateView

        use_cases = MagicMock()
        use_cases.listar.return_value = self.platos
        request = self.factory.get("/api/platos/", {"page": "0"})
        force_authenticate(request, user=self.admin)
        with patch(
            "restaurante.adaptadores.views.plato_views.get_plato_use_cases",
            return_value=use_cases,
        ):
            response = PlatoListCreateView.as_view()(request)

        self.assertEqual(response.status_code, 400)

    def test_unknown_api_route_returns_json_404(self):
        response = self.client.get("/api/ruta-inexistente/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(
            response.json(), {"detail": "Ruta o recurso API no encontrado."}
        )
