# Bitácora de Desarrollo — Restaurante Sabor Porteño (Grupo P13-C1-G06)

**Integrantes:**
* Benjamín Ignacio Baeza Castillo
* Vicente Alfonso Sepúlveda Quintanilla

---

## Semana 1 · Diseño, Base de Datos y Conexión
* **Diseño del Modelo ER y Diccionario de Datos (`docs/diccionario_datos.md`):** Definición de las 5 tablas (`MESAS`, `CATEGORIAS_PLATO`, `PLATOS`, `PEDIDOS`, `DETALLE_PEDIDO`), llaves primarias (`PK`), llaves foráneas (`FK`), PK compuesta en `DETALLE_PEDIDO`, restricciones `CHECK` y dos restricciones `UNIQUE` (`categorias_plato.nombre` y `platos.nombre`).
* **Scripts SQL (`sql/01_crear_tablas.sql`):** Creación de tablas, secuencias e integridad referencial en Oracle FreeSQL.
* **Configuración Django (`settings.py` y `NegocioRouter`):** Conexión dual configurada con Oracle (`negocio`) para las tablas del restaurante y SQLite (`default`) para usuarios, sesiones y administración de Django. Variables sensibles gestionadas mediante `.env` (`SECRET_KEY`, `DEBUG`, credenciales Oracle) y configuración regional `es-cl` / `America/Santiago`.

---

## Semana 2 · Arquitectura Hexagonal y Entidades Maestras
* **Separación por capas y por tabla:**
  * **Dominio (`restaurante/domain/`):** Entidades puras y puertos (interfaces de repositorio) separados por tabla (`mesa`, `categoria_plato`, `plato`, `pedido`, `detalle_pedido`).
  * **Aplicación (`restaurante/application/`):** Excepciones de negocio propias (`exceptions.py`) y casos de uso CRUD con validaciones de duplicados y borrado protegido.
  * **Infraestructura (`restaurante/infrastructure/`):** Modelos ORM (`managed = False` para Oracle) y repositorios concretos por entidad.
* **Limpieza de repositorio:** Exclusión de `.env`, `db.sqlite3`, `.vscode/` y archivos compilados `.pyc` mediante `.gitignore`, manteniendo `.env.example` sin credenciales reales.

---

## Semana 3 · Reglas de Negocio, Transacciones y Seguridad API
* **Inyección de dependencias (`restaurante/infrastructure/di.py`):** Factories desacopladas para repositorios y casos de uso.
* **Operaciones transaccionales y reglas de negocio (`R1-R3`):**
  * Creación atómica de `Pedido` junto con su `DetallePedido` y recálculo de totales dentro de `transaction.atomic(using="negocio")`.
  * Flujo de estados controlado (`abierto -> en_cocina -> servido -> pagado / anulado`), regla **R1** (máximo 1 pedido activo por mesa) y validación de propina entre `0%` y `20%`.
* **Autenticación y permisos (`restaurante/adaptadores/`):** Login, logout y perfil (`/api/auth/`) con JWT almacenado en cookie `HttpOnly` y protección CSRF, más control de acceso por roles (`Administrador` y `Garzon`).
* **Reparto de adaptadores REST:**
  * **Vicente Sepúlveda:** `di.py`, casos de uso transaccionales, autenticación `HttpOnly` + CSRF, manejo de errores HTTP y CRUD de `mesas` y `pedidos`.
  * **Benjamín Baeza:** Serializadores y vistas CRUD de `categorias_plato`, `platos` y `detalle_pedido` vía GitHub Desktop.

---

## Semana 4 · Consolidación BackEnd, Pruebas de Roles y Cierre
* **Manejador global de excepciones (`restaurante/adaptadores/exception_handler.py`):** Captura centralizada de excepciones de aplicación, errores de validación e integridad de base de datos, con respuestas JSON controladas y mensajes genéricos para errores inesperados.
* **Administración e inicialización (`restaurante/admin.py` e `init_roles`):** Registro en Django Admin de los modelos compatibles y comando `python manage.py init_roles` para crear los grupos `Administrador` y `Garzon` y los usuarios iniciales. `DetallePedidoModel` no se registra porque Django Admin no admite claves primarias compuestas.
* **Restricción de permisos en pedidos:** El `Garzon` mantiene la creación de pedidos y el avance operativo `abierto -> en_cocina -> servido`; solo `Administrador` puede cobrar (`pagado`), anular, eliminar pedidos o modificar propinas. Los intentos no autorizados responden `403 Forbidden`.
* **Reporte diario de ventas (`GET /api/reportes/ventas/`):** Caso de uso de aplicación basado en repositorios de dominio, disponible solo para `Administrador`. Devuelve ventas del día por categoría y los cinco platos más pedidos, excluyendo pedidos anulados; admite la fecha ISO opcional mediante `?fecha=YYYY-MM-DD`.
* **Documentación final (`README.md`, `docs/diccionario_datos.md`, `docs/reporte_problema.md`):** Guía de instalación desde cero, endpoints y permisos, diccionario de datos en Markdown, reglas `R1–R3` y reporte técnico del problema.
* **Consultas y datos de demostración:** Se agregaron filtros combinables por estado/mesa en pedidos y categoría/disponibilidad en platos, además del comando idempotente `python manage.py init_datos_demo`, que carga mesas, categorías y platos exclusivamente en Oracle (`negocio`).
* **Permisos y reporte:** El `Garzon` puede crear pedidos, editar detalles y avanzar estados operativos; solo `Administrador` puede cobrar, anular, eliminar pedidos, modificar propinas y consultar `GET /api/reportes/ventas/`. El reporte acepta `?fecha=YYYY-MM-DD`, excluye pedidos anulados y agrupa las ventas por categoría junto con el top cinco de platos.

---

## Semana 5 · Configuración API y Serialización
* **Punto 1 — Configuración DRF y CORS:** Se habilitó el middleware CORS y la lista configurable de orígenes permitidos mediante `CORS_ALLOWED_ORIGINS`; DRF declara explícitamente renderers/parsers JSON, autenticación JWT y sesión, permisos por rol y el manejador global de excepciones.
* **Punto 2 — Serializers y detalle anidado:** Se revisaron los serializers de las cinco entidades principales sin acoplarlos a modelos ORM. Las respuestas de pedidos incluyen sus detalles con código/nombre del plato, cantidad, precio unitario y subtotal; el identificador de detalle representa la clave compuesta pedido/plato.
* **Punto 3 — Rutas REST, códigos HTTP y errores JSON:** Se consolidaron todos los endpoints REST bajo `/api/` (`auth`, `mesas`, `categorias`, `platos`, `pedidos`, `detalles` y `reportes/ventas`), asegurando respuestas con códigos HTTP estándar (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `500`, `503`) y una ruta fallback para devolver JSON `404` ante URLs inexistentes.
* **Punto 4 — Permisos por rol, búsqueda, filtros y paginación:** Se reforzó el control de acceso por grupos (`Administrador` y `Garzon`), bloqueando con `403 Forbidden` al garzón en catálogos maestros, cobros, anulaciones, propinas y reportes. Se habilitaron filtros (`?categoria=`, `?disponible=`, `?estado=`, `?mesa=`, `?activa=`, `?capacidad_min=`), búsqueda por texto (`?search=`) y paginación estructurada (`?page=` y `?page_size=`) mediante `adaptadores/pagination.py`, respaldados por pruebas unitarias en `restaurante/tests.py`.
* **Punto 5 — Reporte de ventas y colección Postman:** Se integró el endpoint `/api/reportes/ventas/` (con filtro opcional `?fecha=YYYY-MM-DD`) restringido a administradores para consultar ventas por categoría y el top 5 de platos más pedidos, junto con la colección completa de pruebas importable en `docs/postman/Sabor_Porteno_Semana5.postman_collection.json`.
* **Colección Postman Semana 5:** La colección importable para autenticación, CRUD, pedidos con detalle anidado, permisos y reporte se encuentra en la ruta exacta `docs/postman/Sabor_Porteno_Semana5.postman_collection.json`.

---

## Semana 6 · Frontend React + Vite
* **Punto 1 — Login, sesión y permisos visuales:** Se creó la aplicación React + Vite, cliente API con cookies y CSRF, inicio/cierre de sesión, rutas protegidas y visualización del rol autenticado.
* **Punto 2 — Mantención de maestras:** Se implementaron las vistas de mesas, categorías y platos con operaciones CRUD, filtros de platos y mensajes de error/success. Descripción de categoría y cambio de código de plato quedan señalados como no disponibles porque esos campos no forman parte del contrato actual de la API.
* **Punto 3 — Pedidos con detalle y estados:** Se implementó el listado paginado y filtrable de pedidos con detalles anidados, creación de pedidos con múltiples ítems en una solicitud, elección de mesas activas sin pedidos vigentes y acciones de estados, propina y eliminación según el rol.
* **Punto 4 — Errores de la API en formularios:** Normalización de errores HTTP (`400`, `403`, `404` y reglas `R1–R3`) en `client.js`, soporte `PUT` en maestras y visualización clara de mensajes en `MaestrasPage.jsx` y `PedidosPage.jsx`.
* **Punto 5 — Pantalla de Reportes (`/reportes`):** Vista `ReportesPage.jsx` restringida al rol `Administrador` en `App.jsx`, consumiendo `GET /api/reportes/ventas/` con filtro por fecha.
* **Reparto de tareas y aportes (Semana 6):**
  - **Benjamín Baeza (`Lotso-o`):** Implementación de la base React + Vite, login con roles, maestras y pedidos (Puntos 1–3), mejora de `frontend/index.html`, validación de compilación con `npm run build` y pruebas de inicio de sesión vía `http://127.0.0.1:5173/`.
  - **Vicente Sepúlveda (`svpu-23`):** Manejo de errores de la API (`400/403/404` y reglas `R1–R3`), soporte `PUT` en maestras y pantalla `/reportes` (`ReportesPage.jsx`) (Puntos 4 y 5).