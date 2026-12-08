# Pruebas de integracion del sistema completo (Docker levantado con preparar.ps1).
# Ejecutar desde backend/:  python -m pytest e2e/test_stack.py -q
import json
import random
import subprocess
import time

import httpx
import pytest

from conftest import (BASE, CARPETA, compose, correos, en_red_privada, esperar_estado, ingresar, leer_env, pagar_en_pasarela,
                      run_valido)

# Datos que comparten las pruebas (se ejecutan en orden)
ESTADO = {}


def crear_pedido(cliente, producto, cantidad):
    r = cliente.post("/api/pedidos", json={"items": [{"producto_id": producto["id"], "cantidad": cantidad}]})
    assert r.status_code == 201, r.text
    return r.json()


def pagar(cliente, pedido_id, accion="aprobar"):
    r = cliente.post("/api/pagos", json={"pedido_id": pedido_id})
    assert r.status_code == 201, r.text
    assert pagar_en_pasarela(r.json()["url_pago"], accion).status_code == 303
    return r.json()


def stock(producto_id):
    return httpx.get(f"{BASE}/api/productos/{producto_id}").json()["stock"]


# A. Frontera: los servicios internos no se ven desde fuera de Docker
@pytest.mark.parametrize("puerto", [8100, 8090, 8200, 9000, 9100, 9200, 9300, 9400, 9600, 27017])
def test_servicios_internos_sin_puerto_publico(puerto):
    with pytest.raises(httpx.TransportError):
        httpx.get(f"http://localhost:{puerto}/", timeout=2.0)


# A. Dentro de la red privada, sin la credencial del tramo, todos rechazan (403)
def test_servicios_rechazan_llamadas_sin_credencial():
    codigo = """
import httpx, json
destinos = [("GET", "http://inventory:9100/productos"), ("GET", "http://clients:9000/clientes/me"),
            ("GET", "http://orders:9200/pedidos/mios"), ("GET", "http://payments:9300/ventas"),
            ("GET", "http://despacho:9400/ordenes"), ("GET", "http://auth:8100/usuarios"),
            ("POST", "http://graphql:8090/graphql")]
cabeceras = {"X-Service-Name": "gateway", "X-Service-Secret": "adivinado",
             "X-Authenticated-User": "USR-0001", "X-Authenticated-Roles": "admin"}
print(json.dumps([httpx.request(m, u, headers=cabeceras, json={}).status_code for m, u in destinos]))
"""
    assert json.loads(en_red_privada(codigo)) == [403] * 7


# A. HTTPS: la pagina y el gateway solo atienden conexiones cifradas
@pytest.mark.parametrize("puerto", [5500, 8000])
def test_solo_https(puerto):
    assert httpx.get(f"https://localhost:{puerto}/").status_code in (200, 404)
    with pytest.raises(httpx.TransportError):
        httpx.get(f"http://localhost:{puerto}/", timeout=2.0)


# A. Vault: cada servicio solo lee su configuracion y sus tramos (minimo privilegio)
def vault_como(token, *args):
    r = subprocess.run(["docker", "compose", "exec", "-T", "-e", "VAULT_ADDR=http://127.0.0.1:8200",
                        "-e", f"VAULT_TOKEN={token}", "vault", "vault", *args],
                       cwd=CARPETA, capture_output=True, text=True, encoding="utf-8")
    return r.returncode, (r.stdout + r.stderr).strip()


def test_vault_minimo_privilegio():
    token = leer_env()["ORDERS_VAULT_TOKEN"]
    esperado = {
        "secret/data/servicios/orders": "read",
        "secret/data/tramos/orders-inventory": "read",
        "secret/data/servicios/payments": "deny",
        "secret/data/tramos/gateway-auth": "deny",
        "sys/policies/acl/orders": "deny",
    }
    assert {ruta: vault_como(token, "token", "capabilities", ruta)[1] for ruta in esperado} == esperado
    codigo, salida = vault_como(token, "kv", "get", "secret/servicios/payments")
    assert codigo != 0 and "permission denied" in salida
    codigo, salida = vault_como(token, "kv", "put", "secret/servicios/intruso", "clave=valor")
    assert codigo != 0 and "permission denied" in salida


# B. Login incorrecto
def test_login_incorrecto():
    r = httpx.post(f"{BASE}/auth/login", json={"username": "camila@aroma.cl", "password": "incorrecta"})
    assert r.status_code == 401
    assert "set-cookie" not in r.headers


# C. Login con cookie HttpOnly, Secure y SameSite=Strict, y sesion activa
def test_login_crea_cookie_httponly_y_sesion(camila):
    cookie = [c for c in camila.cookies.jar if c.name == "session_token"][0]
    assert cookie.has_nonstandard_attr("HttpOnly")
    assert cookie.secure
    assert cookie.get_nonstandard_attr("SameSite").lower() == "strict"
    me = camila.get("/auth/me").json()
    assert me["username"] == "camila@aroma.cl" and me["roles"] == ["cliente"]


# D. Autorizacion por rol y cabeceras de identidad falsificadas
def test_roles(camila, admin):
    assert camila.get("/api/usuarios").status_code == 403
    assert admin.get("/api/usuarios").status_code == 200
    falsa = httpx.get(f"{BASE}/api/usuarios", headers={"X-Authenticated-User": "USR-0001", "X-Authenticated-Roles": "admin"})
    assert falsa.status_code == 401


# Permisos del personal: el cajero cambia stock y lee mensajes; el dueño mira despacho
def test_permisos_del_personal(cajero, dueno):
    p = httpx.get(f"{BASE}/api/productos").json()[0]
    stock = cajero.patch(f"/api/productos/{p['id']}/stock", json={"stock": p["stock"], "activo": True})
    assert stock.status_code == 200
    assert cajero.put(f"/api/productos/{p['id']}", json={}).status_code == 403
    assert cajero.get("/api/contacto").status_code == 200
    assert cajero.get("/api/despacho/ordenes").status_code == 403
    assert cajero.get("/api/usuarios").status_code == 403
    assert dueno.get("/api/despacho/ordenes").status_code == 200
    assert dueno.patch("/api/despacho/ordenes/PED-0000/estado", json={"estado": "en_preparacion"}).status_code == 403
    assert dueno.post("/api/boletas/1/reenviar").status_code == 403
    assert dueno.get("/api/contacto").status_code == 200


# Contacto: un visitante escribe y el cajero le responde por correo
def test_responder_mensaje_de_contacto(cajero):
    correo = f"visita{random.randint(10000, 99999)}@gmail.com"
    datos = {"nombre": "Visita Prueba", "correo": correo, "mensaje": "¿Abren los feriados?"}
    assert httpx.post(f"{BASE}/api/contacto", json=datos).status_code == 201
    mensaje = next(m for m in cajero.get("/api/contacto").json() if m["correo"] == correo)
    r = cajero.post(f"/api/contacto/{mensaje['id']}/responder", json={"respuesta": "Sí, de 9:00 a 20:00."})
    assert r.status_code == 200
    assert any("Sí, de 9:00 a 20:00." in m["cuerpo"] for m in correos(correo))
    assert httpx.post(f"{BASE}/api/contacto/{mensaje['id']}/responder", json={"respuesta": "Hola hola"}).status_code == 401


# Compra completa: el servidor calcula el precio, el pago confirma, sale la boleta
def test_compra_completa(camila, productos):
    espresso = productos["Espresso"]
    stock_antes = stock(espresso["id"])
    r = camila.post("/api/pedidos", json={"items": [{"producto_id": espresso["id"], "cantidad": 2, "precio": 1}],
                                          "total": 1})
    pedido = r.json()
    assert pedido["total"] == 2 * espresso["precio"]
    assert stock(espresso["id"]) == stock_antes - 2

    pago = pagar(camila, pedido["id"])
    pedido = esperar_estado(camila, pedido["id"], "pagado")
    boleta = camila.get(f"/api/boletas/pedido/{pedido['id']}").json()
    assert boleta["total"] == pedido["total"] and boleta["neto"] + boleta["iva"] == boleta["total"]
    assert any(f"N° {boleta['folio']}" in m["asunto"] for m in correos("camila@aroma.cl"))
    ESTADO.update(pedido=pedido["id"], pago=pago["id"], folio=boleta["folio"])


# Pago duplicado: el proveedor repite el aviso y no se registra otra venta
def test_aviso_de_pago_duplicado(admin):
    env = leer_env()
    token = compose("exec", "-T", "mongo", "mongosh", "--quiet", "-u", "root", "-p", env["MONGO_ROOT_PASSWORD"],
                    "--authenticationDatabase", "admin", "--eval",
                    f"print(db.getSiblingDB('aroma_payments').pagos.findOne({{_id: '{ESTADO['pago']}'}}).token)")
    r = httpx.post(f"http://localhost:9500/transacciones/{token}/reenviar-aviso",
                   headers={"X-Api-Key": env["PROVEEDOR_API_KEY"]})
    assert r.json()["respuesta_comercio"] == 200
    ventas = [v for v in admin.get("/api/ventas?limit=500").json() if v["pedido_id"] == ESTADO["pedido"]]
    assert len(ventas) == 1


def test_aviso_falsificado():
    evento = {"evento_id": "falso", "token": "x", "referencia": ESTADO["pago"], "estado": "aprobado",
              "monto": 1, "fecha": "2026-01-01T00:00:00+00:00"}
    r = httpx.post(f"{BASE}/api/pagos/notificacion", json=evento, headers={"X-Firma": "0" * 64})
    assert r.status_code == 401


# Propiedad del recurso: otro cliente no ve ni anula el pedido de Camila
def test_otro_cliente_no_accede_a_pedidos_ajenos(cliente_nuevo):
    assert cliente_nuevo.get(f"/api/pedidos/{ESTADO['pedido']}").status_code == 404
    assert cliente_nuevo.get(f"/api/boletas/pedido/{ESTADO['pedido']}").status_code == 404
    r = cliente_nuevo.post(f"/api/pedidos/{ESTADO['pedido']}/anular", json={"motivo": "Intento ajeno"})
    assert r.status_code == 404
    consulta = {"query": f'{{ pedido(id: "{ESTADO["pedido"]}") {{ id total }} }}'}
    assert cliente_nuevo.post("/api/graphql", json=consulta).json()["data"]["pedido"] is None


# Despacho: el encargado avanza el pedido hasta entregarlo
def test_flujo_de_despacho(encargado, camila):
    ruta = f"/api/despacho/ordenes/{ESTADO['pedido']}/estado"
    assert camila.patch(ruta, json={"estado": "en_preparacion"}).status_code == 403
    assert encargado.patch(ruta, json={"estado": "entregada"}).status_code == 409
    assert encargado.patch(ruta, json={"estado": "en_preparacion"}).status_code == 200
    assert encargado.patch(ruta, json={"estado": "en_ruta", "chofer": "Chofer 1"}).status_code == 200
    assert encargado.patch(ruta, json={"estado": "entregada"}).status_code == 200
    assert camila.get(f"/api/pedidos/{ESTADO['pedido']}").json()["estado"] == "entregado"
    anular = camila.post(f"/api/pedidos/{ESTADO['pedido']}/anular", json={"motivo": "Ya lo recibí"})
    assert anular.status_code == 409


# Anular un pedido pagado: motivo obligatorio, devuelve stock y dinero
def test_anular_pagado_recupera_stock_y_reembolsa(camila, productos):
    cheesecake = productos["Cheesecake"]
    antes = stock(cheesecake["id"])
    pedido = crear_pedido(camila, cheesecake, 2)
    pago = pagar(camila, pedido["id"])
    esperar_estado(camila, pedido["id"], "pagado")
    assert camila.post(f"/api/pedidos/{pedido['id']}/anular", json={"motivo": ""}).status_code == 422
    r = camila.post(f"/api/pedidos/{pedido['id']}/anular", json={"motivo": "Me equivoqué de producto"})
    assert r.json()["estado"] == "anulado"
    assert stock(cheesecake["id"]) == antes
    assert camila.get(f"/api/pagos/{pago['id']}").json()["estado"] == "reembolsado"
    assert camila.get(f"/api/boletas/pedido/{pedido['id']}").json()["anulada"] is True


def test_pago_rechazado_deja_el_pedido_pendiente(camila, productos):
    pedido = crear_pedido(camila, productos["Croissant"], 1)
    pago = pagar(camila, pedido["id"], "rechazar")
    time.sleep(1)
    assert camila.get(f"/api/pagos/{pago['id']}").json()["estado"] == "rechazado"
    assert camila.get(f"/api/pedidos/{pedido['id']}").json()["estado"] == "pendiente_pago"
    camila.post(f"/api/pedidos/{pedido['id']}/anular", json={"motivo": "Prueba de pago rechazado"})


def test_stock_insuficiente_y_cobertura(cliente_nuevo, productos):
    latte = productos["Latte helado"]["id"]
    assert cliente_nuevo.post("/api/pedidos", json={"items": [{"producto_id": latte, "cantidad": 50}]}).status_code == 409
    perfil = cliente_nuevo.get("/api/clientes/me").json()
    datos = {k: perfil[k] for k in ("nombre", "direccion", "comuna", "provincia", "region", "telefono")}
    # Radio de 3 km: Independencia (unos 2 km) se acepta; Providencia (unos 3,7 km) y Puente Alto no
    rechazos = {}
    for comuna in ("Providencia", "Puente Alto"):
        cliente_nuevo.put("/api/clientes/me", json=dict(datos, comuna=comuna))
        rechazos[comuna] = cliente_nuevo.post("/api/pedidos", json={"items": [{"producto_id": latte, "cantidad": 1}]})
    cliente_nuevo.put("/api/clientes/me", json=datos)
    for comuna, r in rechazos.items():
        assert r.status_code == 422 and f"No hay despacho a {comuna}: queda a" in r.json()["detail"], r.text


# GraphQL: agregacion, autorizacion por operacion y por campo, y limite de costo
def test_graphql(camila, dueno):
    anio = '(desde: "2026-01-01", hasta: "2026-12-31")'
    resumen = dueno.post("/api/graphql", json={"query": "{ resumenVentas" + anio +
                                                         " { cantidadVentas totalVendido pedidosPorEstado { estado cantidad } } }"}).json()
    assert resumen["data"]["resumenVentas"]["cantidadVentas"] >= 1
    prohibido = camila.post("/api/graphql", json={"query": "{ resumenVentas" + anio + " { totalVendido } }"}).json()
    assert prohibido["errors"][0]["extensions"]["code"] == "FORBIDDEN"
    campo = dueno.post("/api/graphql", json={"query": f'{{ pedido(id: "{ESTADO["pedido"]}") {{ total cliente {{ telefono }} }} }}'}).json()
    assert campo["data"]["pedido"]["total"] > 0 and campo["data"]["pedido"]["cliente"] is None
    alias = " ".join(f"a{i}: misPedidos {{ id estado total }}" for i in range(40))
    assert camila.post("/api/graphql", json={"query": "{ " + alias + " }"}).status_code == 400


# Dependencia caida: si payments no responde, mis pedidos llegan igual con error parcial
def test_dependencia_caida_error_parcial(camila):
    compose("stop", "payments")
    try:
        r = camila.post("/api/graphql", json={"query": "{ misPedidos(primeros: 3) { id estado pago { estado } } }"}).json()
    finally:
        compose("start", "payments")
    assert len(r["data"]["misPedidos"]) > 0
    assert all(p["pago"] is None for p in r["data"]["misPedidos"])
    assert r["errors"][0]["path"][-1] == "pago"
    time.sleep(4)


# Sin verificar el correo no se puede ingresar (ni, por lo tanto, comprar)
def test_cliente_sin_verificar_no_ingresa():
    correo = f"sinverificar{random.randint(1000, 9999)}@gmail.com"
    datos = {
        "run": run_valido(), "nombre": "Cliente Sin Verificar", "correo": correo, "password": "Prueba2026!",
        "telefono": "+56955555555", "fecha_nacimiento": "2000-01-01", "sexo": "otro",
        "direccion": "Av. Providencia 1300", "comuna": "Providencia", "provincia": "Santiago", "region": "Metropolitana",
    }
    assert httpx.post(f"{BASE}/api/clientes/registro", json=datos).status_code == 201
    r = httpx.post(f"{BASE}/auth/login", json={"username": correo, "password": "Prueba2026!"})
    assert r.status_code == 403
    assert "session_token" not in r.cookies


# F. Logout: revoca la sesion en el Auth Service
def test_logout_revoca_la_sesion():
    cliente = ingresar("camila@aroma.cl")
    token = [c for c in cliente.cookies.jar if c.name == "session_token"][0].value
    assert cliente.post("/auth/logout").status_code == 200
    # Aunque alguien guardara el token, ya no sirve
    assert httpx.get(f"{BASE}/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
