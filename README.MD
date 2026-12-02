# Restaurante Sabor Porteño — BackEnd API REST (Grupo P13-C1-G06)

Sistema de gestión de pedidos, mesas y carta desarrollado en **Python 3**, **Django 5.2** y **Django REST Framework**, estructurado bajo **Arquitectura Hexagonal (Puertos y Adaptadores)**. Usa Oracle FreeSQL (`negocio`) para los datos del restaurante y SQLite (`default`) para autenticación, sesiones y administración de Django.

**Integrantes:**
* Benjamín Ignacio Baeza Castillo
* Vicente Alfonso Sepúlveda Quintanilla

---

## 1. Arquitectura del Proyecto

```text
restaurante/
├── domain/               # Entidades puras y puertos (interfaces de repositorio)
├── application/          # Casos de uso transaccionales y excepciones de negocio
├── infrastructure/       # Modelos ORM (managed=False), repositorios, router y di.py
├── adaptadores/          # API REST: serializadores, vistas, permisos y autenticación
└── management/commands/  # Comando init_roles para inicialización automática
```

---

## 2. Instalación desde cero

### Requisitos

* Python 3.11 o superior.
* Acceso a un esquema Oracle FreeSQL para las tablas de negocio.
* Git.

1. **Clonar el repositorio y entrar a la carpeta:**

```bash
git clone <URL_DEL_REPOSITORIO>
cd restaurante_sabor_porteno
```

2. **Crear y activar entorno virtual:**

```bash
python -m venv entorno
```

```powershell
.\entorno\Scripts\Activate.ps1
```

En Linux o macOS:

```bash
source entorno/bin/activate
```

3. **Instalar dependencias:**

```bash
pip install -r requirements.txt
```

4. **Configurar variables de entorno:**

Copiar `.env.example` a `.env` y completar las credenciales de Oracle FreeSQL y Django. Por ejemplo:

```dotenv
SECRET_KEY=tu_clave_secreta_django
DEBUG=True
DB_HOST=db.freesql.com
DB_PORT=1521
DB_SERVICE=servicio_freesql
DB_USER=usuario_oracle
DB_PASSWORD=clave_oracle
```

Reemplazar los valores de ejemplo por los datos reales del esquema. Mantener `.env` fuera del repositorio; no subir credenciales.

5. **Crear tablas en Oracle FreeSQL:**

Ejecutar `sql/01_crear_tablas.sql` en el Worksheet de Oracle FreeSQL para crear las cinco tablas (`MESAS`, `CATEGORIAS_PLATO`, `PLATOS`, `PEDIDOS`, `DETALLE_PEDIDO`). Para cargar registros de ejemplo, ejecutar también `sql/02_datos_ejemplo.sql`.

6. **Migrar la base local SQLite e inicializar roles y usuarios:**

```bash
python manage.py migrate
python manage.py init_roles
```

`init_roles` crea los grupos `Administrador` y `Garzon` y los usuarios `admin_porteno` y `garzon1`. Al crear usuarios nuevos genera contraseñas aleatorias y las muestra una sola vez en la salida. También se pueden definir mediante `INIT_ADMIN_PASSWORD` y `INIT_GARZON_PASSWORD` antes de ejecutar el comando. No restablece contraseñas de usuarios existentes.

7. **Levantar el servidor de desarrollo:**

```bash
python manage.py runserver
```

---

## 3. Usuarios, roles y permisos

* **Autenticación:** el endpoint `/api/auth/login/` emite un JWT que se almacena en la cookie `HttpOnly` `access_token`. Las operaciones de escritura autenticadas validan CSRF; enviar el token recibido desde `/api/auth/csrf/` o en la respuesta de inicio de sesión mediante el encabezado `X-CSRFToken`.
* **Roles (grupos de Django):**
  * **`Administrador`:** acceso de administración en `/admin/` para el usuario inicial `admin_porteno` (superusuario), y gestión de mesas, categorías, platos, pedidos y detalles.
  * **`Garzon`:** lectura de mesas y carta; puede crear y gestionar pedidos, detalles, estados y propinas. Recibe `403 Forbidden` si intenta crear, modificar o eliminar mesas, categorías o platos.
* **Usuarios iniciales:** ejecutar `python manage.py init_roles` crea los grupos `Administrador` y `Garzon` y los usuarios `admin_porteno` y `garzon1`, asignados a sus respectivos roles.

---

## 4. API REST

Base local: `http://127.0.0.1:8000`. Los endpoints de negocio requieren autenticación, excepto los marcados como públicos.

| Método | Ruta | Permiso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/csrf/` | Público | Obtiene el token CSRF |
| `POST` | `/api/auth/login/` | Público | Inicia sesión y guarda el JWT en cookie `HttpOnly` |
| `POST` | `/api/auth/logout/` | Público | Cierra sesión y elimina la cookie |
| `GET` | `/api/auth/me/` | Autenticado | Retorna perfil y roles del usuario actual |
| `GET`, `POST` | `/api/mesas/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Lista o crea mesas |
| `GET`, `PUT`, `DELETE` | `/api/mesas/<numero>/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Consulta, edita o elimina una mesa |
| `GET`, `POST` | `/api/categorias/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Lista o crea categorías de plato |
| `GET`, `PUT`, `DELETE` | `/api/categorias/<id_categoria>/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Consulta, edita o elimina una categoría |
| `GET`, `POST` | `/api/platos/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Lista o crea platos |
| `GET`, `PUT`, `DELETE` | `/api/platos/<codigo>/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Consulta, edita o elimina un plato |
| `GET`, `POST` | `/api/pedidos/` | Personal (`Administrador`/`Garzon`) | Lista o crea un pedido junto con su detalle (`items`) |
| `GET`, `PATCH`, `DELETE` | `/api/pedidos/<id_pedido>/` | Personal (`Administrador`/`Garzon`) | Consulta, cambia el estado o elimina un pedido permitido por las reglas |
| `PATCH` | `/api/pedidos/<id_pedido>/propina/` | Personal (`Administrador`/`Garzon`) | Actualiza el porcentaje de propina (`0%` a `20%`) |
| `GET`, `POST` | `/api/pedidos/<id_pedido>/detalles/` | Personal (`Administrador`/`Garzon`) | Lista o agrega platos al pedido y recalcula el total |
| `PUT`, `DELETE` | `/api/pedidos/<id_pedido>/detalles/<codigo_plato>/` | Personal (`Administrador`/`Garzon`) | Actualiza la cantidad o elimina una línea del pedido |

Para crear un pedido, `POST /api/pedidos/` recibe `numero_mesa`, `garzon`, `porcentaje_propina` (opcional, por defecto `10`) e `items`, una lista de objetos con `codigo_plato`, `cantidad` y `observacion` opcional. El porcentaje de propina permitido va de `0` a `20`.

Para cambiar estado, `PATCH /api/pedidos/<id_pedido>/` recibe `{"estado": "en_cocina"}`. Para actualizar la propina, `PATCH /api/pedidos/<id_pedido>/propina/` recibe `{"porcentaje_propina": "10.00"}`.

---

## 5. Reglas de negocio implementadas (R1–R3)

* **R1 — Pedido único activo por mesa:** una mesa activa solo puede tener un pedido en estado `abierto`, `en_cocina` o `servido`. Intentar crear otro pedido activo para esa mesa devuelve `409 Conflict`.
* **R2 — Flujo de estados y creación atómica con detalle:** el pedido se crea junto con su lista de platos (`items`) dentro de `transaction.atomic(using="negocio")`. Las transiciones permitidas son `abierto -> en_cocina -> servido -> pagado`; se puede pasar a `anulado` desde cualquier estado no final. `pagado` y `anulado` son estados finales.
* **R3 — Propina e integridad referencial:** la propina se calcula como porcentaje del subtotal y debe estar entre `0%` y `20%`. Se bloquea el borrado de mesas con pedidos, categorías con platos y platos incluidos en pedidos; estos conflictos devuelven `409 Conflict`.

---

## 6. Documentación del modelo

* [Diccionario de datos y cardinalidades](docs/diccionario_datos.md)
* [Bitácora de desarrollo](docs/bitacora.md)

Los modelos Oracle usan `managed = False`. Django Admin no permite registrar `DetallePedidoModel` porque utiliza una clave primaria compuesta; las otras cuatro entidades están registradas.