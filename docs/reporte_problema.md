# Reporte Técnico del Problema — Restaurante Sabor Porteño

**Grupo:** P13-C1-G06  
**Integrantes:** Benjamín Ignacio Baeza Castillo · Vicente Alfonso Sepúlveda Quintanilla

---

## 1. Descripción del Problema

El restaurante **Sabor Porteño** gestionaba la asignación de mesas, comandas de cocina y cálculo de cuentas de forma manual, generando tres problemas operativos críticos:

1. **Colisión de comandas en sala:** apertura simultánea de más de un pedido activo en una misma mesa.
2. **Descuadre de totales y propinas:** errores al sumar platos agregados o modificados durante la atención y aplicación de porcentajes de propina fuera de norma.
3. **Falta de trazabilidad y control de acceso:** ausencia de control sobre los estados del pedido en cocina y acceso sin distinción de roles entre administración y garzones.

---

## 2. Solución Arquitectónica Implementada

Se diseñó e implementó un backend REST en **Django 5.2** y **Django REST Framework** bajo **Arquitectura Hexagonal**, separando la lógica del dominio y los casos de uso de la persistencia y la capa HTTP:

* **Persistencia híbrida (`NegocioRouter`):** las cinco tablas operativas del restaurante (`MESAS`, `CATEGORIAS_PLATO`, `PLATOS`, `PEDIDOS`, `DETALLE_PEDIDO`) residen en Oracle FreeSQL (`negocio`), mientras que autenticación, sesiones, grupos y administración de Django utilizan SQLite (`default`).
* **Atomicidad transaccional:** la creación de pedidos con sus líneas de detalle y el recálculo de totales se ejecutan dentro de `transaction.atomic(using="negocio")`, evitando pedidos o totales parciales cuando una operación falla.
* **Seguridad de sesiones:** autenticación JWT almacenada en cookie `HttpOnly`, validación CSRF para solicitudes autenticadas de escritura y autorización mediante los roles `Administrador` y `Garzon`.

---

## 3. Reglas de Negocio Resueltas (`R1–R3`)

* **R1 — Exclusividad de mesa activa:** antes de crear un pedido se valida que la mesa exista, esté activa y no tenga otro pedido en estado `abierto`, `en_cocina` o `servido`.
* **R2 — Máquina de estados del pedido:** las transiciones permitidas son `abierto -> en_cocina -> servido -> pagado`; desde cada estado no final se permite también pasar a `anulado`.
* **R3 — Cálculo de propina e integridad referencial:** la propina se limita al intervalo `0%–20%` sobre el subtotal. Se impide eliminar mesas con pedidos, categorías con platos y platos incluidos en pedidos.

---

## 4. Resultados y Validación

* Las pruebas automatizadas del manejador global verifican errores de entrada `400`, conflictos de integridad `409`, errores de base de datos `503` y respuestas `500` genéricas que no exponen el detalle interno.
* `python manage.py check` se ejecutó correctamente, sin problemas de configuración de Django.
* Los permisos de las vistas restringen la escritura de mesas y carta al rol `Administrador`; `Garzon` puede consultar esos recursos y operar pedidos y sus detalles.
