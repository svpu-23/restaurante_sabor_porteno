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
