# Restaurante Sabor Porteño — BackEnd API REST y Frontend React + Vite (Grupo P13-C1-G06)

Sistema de gestión de pedidos, mesas y carta desarrollado en **Python 3**, **Django 5.2** y **Django REST Framework**, estructurado bajo **Arquitectura Hexagonal (Puertos y Adaptadores)**, junto con un cliente web en **React + Vite**. Usa Oracle FreeSQL (`negocio`) para los datos del restaurante y SQLite (`default`) para autenticación, sesiones y administración de Django.

**Integrantes:**
- Benjamín Ignacio Baeza Castillo
- Vicente Alfonso Sepúlveda Quintanilla

---

## 1. Arquitectura del Proyecto

```text
restaurante/
├── domain/               # Entidades puras y puertos (interfaces de repositorio)
├── application/          # Casos de uso transaccionales y excepciones de negocio
├── infrastructure/       # Modelos ORM (managed=False), repositorios, router y di.py
├── adaptadores/          # API REST: serializadores, vistas, permisos y autenticación
└── management/commands/  # Comandos init_roles e init_datos_demo

frontend/
├── .env.example          # Plantilla de variables de entorno para Vite
├── package.json          # Dependencias y scripts (dev, build)
├── vite.config.js        # Configuración de Vite (puerto 5173, host y proxy /api)
└── src/
    ├── api/client.js     # Cliente fetch con CSRF, cookies HttpOnly y fieldErrors
    ├── context/          # AuthContext (sesión, rol y logout)
    ├── pages/            # LoginPage, MaestrasPage, PedidosPage y ReportesPage
    └── styles.css        # Estilos globales y estados de error por campo
```

---

## 2. Instalación desde cero

### Requisitos

- Python 3.11 o superior.
- Node.js (LTS) y `npm` (para el frontend React + Vite).
- Acceso a un esquema Oracle FreeSQL para las tablas de negocio.
- Git.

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
ALLOWED_HOSTS=127.0.0.1,localhost,testserver
CORS_ALLOW_ALL_ORIGINS=False
CORS_ALLOWED_ORIGINS=http://localhost:5173,[http://127.0.0.1:5173](http://127.0.0.1:5173)
CSRF_TRUSTED_ORIGINS=http://localhost:5173,[http://127.0.0.1:5173](http://127.0.0.1:5173)
```

Reemplazar los valores de ejemplo por los datos reales del esquema. Mantener `.env` fuera del repositorio; no subir credenciales.

5. **Crear tablas en Oracle FreeSQL:**

Ejecutar `sql/01_crear_tablas.sql` en el Worksheet de Oracle FreeSQL para crear las cinco tablas (`MESAS`, `CATEGORIAS_PLATO`, `PLATOS`, `PEDIDOS`, `DETALLE_PEDIDO`). Para cargar registros de ejemplo, ejecutar también `sql/02_datos_ejemplo.sql`.

6. **Migrar la base local SQLite e inicializar roles y usuarios:**

```bash
python manage.py migrate
python manage.py init_roles
python manage.py init_datos_demo
```

`init_roles` crea los grupos `Administrador` y `Garzon` y los usuarios `admin_porteno` y `garzon1`. Al crear usuarios nuevos genera contraseñas aleatorias y las muestra una sola vez en la salida. También se pueden definir mediante `INIT_ADMIN_PASSWORD` y `INIT_GARZON_PASSWORD` antes de ejecutar el comando. No restablece contraseñas de usuarios existentes.

`init_datos_demo` crea de forma idempotente cuatro mesas, tres categorías (`Entradas`, `Fondos`, `Postres`) y seis platos en la base Oracle `negocio`. Requiere que las tablas de negocio estén creadas previamente.

7. **Levantar el servidor de desarrollo:**

```bash
python manage.py runserver
```

### 2.1. Configuración y ejecución del frontend (React + Vite)

Con el backend Django corriendo en `http://127.0.0.1:8000` (Terminal 1), abre una **segunda terminal** en la raíz del proyecto:

1. **Entrar a la carpeta del frontend:**

```bash
cd frontend
```

2. **Crear el archivo de entorno a partir de `frontend/.env.example`:**

En Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

En Linux o macOS:

```bash
cp .env.example .env
```

`frontend/.env.example` define:

```dotenv
VITE_API_URL=/api
```

El proyecto usa el proxy de `frontend/vite.config.js`, que redirige `/api` hacia `http://127.0.0.1:8000` con `changeOrigin: false`. De esta forma el navegador mantiene un mismo origen para el frontend y la API, permitiendo el uso correcto de cookies `HttpOnly` y `X-CSRFToken`. Si en algún entorno se consume la API de forma directa (`VITE_API_URL=http://127.0.0.1:8000/api`), los orígenes `http://localhost:5173` y `http://127.0.0.1:5173` ya están habilitados en `CORS_ALLOWED_ORIGINS` y `CSRF_TRUSTED_ORIGINS` (tanto en `.env.example` como por defecto en `settings.py`).

3. **Instalar dependencias:**

```bash
npm install
```

4. **Levantar el servidor de desarrollo de Vite:**

```bash
npm run dev
```

5. **Abrir en el navegador:**

Ingresar a `http://127.0.0.1:5173` (o `http://localhost:5173`).

> **Compilación y archivos ignorados:** para generar el build de producción ejecutar `npm run build` dentro de `frontend/`. Los archivos/carpetas `frontend/.env`, `frontend/node_modules/` y `frontend/dist/` están en `.gitignore` y no deben subirse al repositorio (solo se mantiene `frontend/.env.example`).

#### Acceso en red local / cualquier IP (presentación)

Para que otros equipos o celulares en la misma red Wi-Fi puedan ingresar durante una presentación sin editar la IP en `CSRF_TRUSTED_ORIGINS`:

1. En el `.env` local de la raíz (no subir a GitHub ni modificar `.env.example`), activar temporalmente:

```dotenv
ALLOWED_HOSTS=*
CORS_ALLOW_ALL_ORIGINS=True
```

*(Por seguridad con cookies de sesión, `CORS_ALLOW_ALL_ORIGINS` permanece en `False` por defecto).*

2. Levantar el backend escuchando en todas las interfaces (Terminal 1):

```bash
python manage.py runserver 0.0.0.0:8000
```

3. Levantar Vite expuesto a la red (Terminal 2, dentro de `frontend/`):

```bash
npm run dev -- --host 0.0.0.0
```

4. Consultar la dirección IPv4 del equipo (en Windows con `ipconfig`) y abrir `http://<TU_IPV4>:5173` desde otro dispositivo en la misma red. Si no carga, revisar que el Firewall de Windows permita conexiones a `python.exe` y `node.exe` en la red actual.

---

## 3. Usuarios, roles y permisos

- **Autenticación:** el endpoint `/api/auth/login/` emite un JWT que se almacena en la cookie `HttpOnly` `access_token`. Las operaciones de escritura autenticadas validan CSRF; enviar el token recibido desde `/api/auth/csrf/` o en la respuesta de inicio de sesión mediante el encabezado `X-CSRFToken`.
- **Roles (grupos de Django):**
  - **`Administrador`:** acceso de administración en `/admin/` para el usuario inicial `admin_porteno` (superusuario), y gestión de mesas, categorías, platos, pedidos y detalles.
  - **`Garzon`:** lectura de mesas y carta; puede crear pedidos y avanzar sus estados operativos (`abierto -> en_cocina -> servido`). Recibe `403 Forbidden` si intenta cobrar (`pagado`), anular o eliminar pedidos, modificar la propina, gestionar mesas, categorías o platos, o consultar el reporte de ventas.
- **Usuarios iniciales:** ejecutar `python manage.py init_roles` crea los grupos `Administrador` y `Garzon` y los usuarios `admin_porteno` y `garzon1`, asignados a sus respectivos roles.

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
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/mesas/<numero>/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Consulta, edita completa o parcialmente, o elimina una mesa |
| `GET`, `POST` | `/api/categorias/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Lista o crea categorías de plato |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/categorias/<id_categoria>/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Consulta, edita completa o parcialmente, o elimina una categoría |
| `GET`, `POST` | `/api/platos/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Lista o crea platos; filtros GET opcionales `categoria` y `disponible` |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/platos/<codigo>/` | Lectura: `Administrador`/`Garzon`; escritura: `Administrador` | Consulta, edita completa o parcialmente, o elimina un plato |
| `GET`, `POST` | `/api/pedidos/` | Personal (`Administrador`/`Garzon`) | Lista o crea un pedido junto con su detalle (`detalles`, compatible con `items`); filtros GET opcionales `estado` y `mesa` |
| `GET`, `PATCH`, `DELETE` | `/api/pedidos/<id_pedido>/` | Lectura/transiciones operativas: personal; cobro, anulación y borrado: `Administrador` | Consulta, cambia el estado o elimina un pedido permitido por las reglas |
| `PATCH` | `/api/pedidos/<id_pedido>/propina/` | `Administrador` | Actualiza el porcentaje de propina (`0%` a `20%`) |
| `GET`, `POST` | `/api/pedidos/<id_pedido>/detalles/` | Personal (`Administrador`/`Garzon`) | Lista o agrega platos al pedido y recalcula el total |
| `PUT`, `DELETE` | `/api/pedidos/<id_pedido>/detalles/<codigo_plato>/` | Personal (`Administrador`/`Garzon`) | Actualiza la cantidad o elimina una línea del pedido |
| `GET` | `/api/reportes/ventas/` | `Administrador` | Reporte diario de ventas por categoría y top 5 de platos; acepta `?fecha=YYYY-MM-DD` |

Para crear un pedido, `POST /api/pedidos/` recibe `numero_mesa`, `garzon`, `porcentaje_propina` (opcional, por defecto `10`) y una lista anidada `detalles` (también se admite el nombre anterior `items`), con objetos que contienen `codigo_plato`, `cantidad` y `observacion` opcional. El pedido y sus detalles se guardan en una única transacción. El porcentaje de propina permitido va de `0` a `20`.

Los filtros de pedidos son combinables: `GET /api/pedidos/?estado=servido&mesa=2`; un estado no admitido o una mesa no numérica responde `400 Bad Request`. Los platos admiten `GET /api/platos/?categoria=2&disponible=true` (también `disponible=false`).

Para cambiar estado, `PATCH /api/pedidos/<id_pedido>/` recibe `{"estado": "en_cocina"}`. El garzón puede avanzar el flujo operativo hasta `servido`; solo el Administrador puede cambiar a `pagado` o `anulado`, eliminar pedidos y modificar la propina. Para actualizarla, `PATCH /api/pedidos/<id_pedido>/propina/` recibe `{"porcentaje_propina": "10.00"}`. El reporte de ventas usa la fecha local actual por defecto y excluye pedidos anulados.

---

## 5. Reglas de negocio implementadas (R1–R3)

- **R1 — Pedido único activo por mesa:** una mesa activa solo puede tener un pedido en estado `abierto`, `en_cocina` o `servido`. Intentar crear otro pedido activo para esa mesa devuelve `409 Conflict`.
- **R2 — Flujo de estados y creación atómica con detalle:** el pedido se crea junto con su lista de platos (`detalles`, compatible con `items`) dentro de `transaction.atomic(using="negocio")`. Las transiciones permitidas son `abierto -> en_cocina -> servido -> pagado`; se puede pasar a `anulado` desde cualquier estado no final. `pagado` y `anulado` son estados finales y solo el Administrador puede cobrar o anular; el garzón conserva las transiciones operativas hasta `servido`.
- **R3 — Propina e integridad referencial:** la propina se calcula como porcentaje del subtotal y debe estar entre `0%` y `20%`. Se bloquea el borrado de mesas con pedidos, categorías con platos y platos incluidos en pedidos; estos conflictos devuelven `409 Conflict`.

---

## 6. Documentación del modelo

- [Diccionario de datos y cardinalidades](docs/diccionario_datos.md)
- [Bitácora de desarrollo](docs/bitacora.md)

La colección de Postman para probar autenticación, CRUD, pedidos, permisos y reporte está en `docs/postman/Sabor_Porteno_Semana5.postman_collection.json`. Antes de ejecutarla, configure las variables `admin_password` y `garzon_password` con las contraseñas que mostró `python manage.py init_roles`; estas contraseñas se generan de forma aleatoria al crear usuarios.

Los modelos Oracle usan `managed = False`. Django Admin no permite registrar `DetallePedidoModel` porque utiliza una clave primaria compuesta; las otras cuatro entidades están registradas.

## Carga de datos de demostración y solución si no aparecen platos

Para que el frontend (`/maestras` y `/pedidos`) muestre mesas, categorías y platos, sigue este orden:

1. Ejecutar migraciones internas (SQLite `default`):
   ```powershell
   py manage.py migrate
   ```
2. Crear roles (`Administrador`, `Garzon`) y usuarios iniciales (`admin_porteno` y `garzon1`, sin guion bajo):
   ```powershell
   py manage.py init_roles
   ```
   *(Si no defines `INIT_ADMIN_PASSWORD` ni `INIT_GARZON_PASSWORD` en `.env`, el comando genera contraseñas aleatorias y las muestra en consola).*
3. Ejecutar completo el script `sql/01_crear_tablas.sql` en el Worksheet del esquema activo de Oracle FreeSQL (`26ai`) configurado en `.env`.
4. Cargar los datos de demostración en la base `negocio` (4 mesas, 3 categorías y 6 platos: `ENT-01`, `ENT-02`, `FON-01`, `FON-02`, `POS-01` y `POS-02`, todos disponibles):
   ```powershell
   py manage.py init_datos_demo
   ```

### Si no salen platos en pantalla
Si `/maestras` o `/pedidos` aparecen vacíos o arrojan **`ORA-00942`** (`table or view ... "PLATOS" does not exist`), significa que el esquema configurado en `.env` no tiene creadas las tablas aún. Repite los pasos 3 y 4 y comprueba el conteo con:

```powershell
py manage.py shell -c "from restaurante.infrastructure.models.plato_model import PlatoModel; print('Platos en negocio:', PlatoModel.objects.using('negocio').count())"
```

Debe imprimir `Platos en negocio: 6`.