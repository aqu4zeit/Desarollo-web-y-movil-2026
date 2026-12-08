import html
import logging
import math
import os
import secrets
import unicodedata
from contextlib import asynccontextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
from typing import List, Optional

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import HTMLResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

# Configuracion
DB_NAME = os.getenv("DB_NAME", "aroma_despacho")
VAULT_ADDR = os.getenv("VAULT_ADDR", "http://127.0.0.1:8200")
VAULT_TOKEN = os.getenv("VAULT_TOKEN")
ORDERS_URL = os.getenv("ORDERS_URL", "http://127.0.0.1:9200")

LLAMADORES = ["gateway", "graphql", "orders"]

# "Esta entrega es gratuita y solo se realiza dentro de un radio especificado
# por el restaurant (3 kilometros a la redonda)". El local (Av. Siempreviva 123,
# Santiago) se ubica en el centro de Santiago y la distancia se calcula en linea
# recta (formula de haversine) hasta el centro de la comuna del cliente: la
# municipalidad, con coordenadas aproximadas. No se usa un servicio externo de
# mapas para no enviar la direccion del cliente fuera del sistema.
RADIO_KM = 3.0
LOCAL = (-33.4378, -70.6505)
COORDENADAS_COMUNAS = {
    "santiago": (-33.4378, -70.6505), "independencia": (-33.4196, -70.6563),
    "recoleta": (-33.4067, -70.6413), "providencia": (-33.4326, -70.6115),
    "estacion central": (-33.4517, -70.6844), "quinta normal": (-33.4296, -70.6987),
    "nunoa": (-33.4569, -70.5978), "san miguel": (-33.4973, -70.6516),
    "san joaquin": (-33.4960, -70.6280), "pedro aguirre cerda": (-33.4917, -70.6740),
    "conchali": (-33.3840, -70.6750), "renca": (-33.4050, -70.7280),
    "cerro navia": (-33.4250, -70.7420), "lo prado": (-33.4440, -70.7240),
    "macul": (-33.4870, -70.5990), "las condes": (-33.4110, -70.5670),
    "vitacura": (-33.3900, -70.5720), "la reina": (-33.4450, -70.5330),
    "huechuraba": (-33.3670, -70.6340), "cerrillos": (-33.4970, -70.7170),
    "lo espejo": (-33.5210, -70.6900), "la cisterna": (-33.5300, -70.6630),
    "san ramon": (-33.5370, -70.6450), "la granja": (-33.5400, -70.6250),
    "la florida": (-33.5220, -70.5980), "penalolen": (-33.4860, -70.5440),
    "el bosque": (-33.5620, -70.6760), "maipu": (-33.5100, -70.7570),
    "pudahuel": (-33.4400, -70.7600), "quilicura": (-33.3600, -70.7300),
    "lo barnechea": (-33.3500, -70.5180), "puente alto": (-33.6110, -70.5750),
    "san bernardo": (-33.5920, -70.6990),
}

# "Un par de choferes que utilizan sus vehiculos para las entregas"
CHOFERES = ["Chofer 1", "Chofer 2"]

# Estado de la orden de despacho -> estado que se informa al pedido
ESTADO_PEDIDO = {"en_preparacion": "en_preparacion", "en_ruta": "en_despacho", "entregada": "entregado"}
TRANSICIONES = {
    "pendiente": ["en_preparacion", "anulada"],
    "en_preparacion": ["en_ruta"],
    "en_ruta": ["entregada"],
    "entregada": [],
    "anulada": [],
}

client: AsyncIOMotorClient | None = None
db = None
SECRETOS = {}
SECRETO_ORDERS = ""


async def leer_vault(ruta):
    async with httpx.AsyncClient(timeout=5.0) as cliente_http:
        response = await cliente_http.get(
            f"{VAULT_ADDR}/v1/secret/data/{ruta}",
            headers={"X-Vault-Token": VAULT_TOKEN}
        )
    if response.status_code != 200:
        raise RuntimeError(f"No fue posible leer {ruta} desde Vault")
    return response.json()["data"]["data"]


async def cargar_secretos():
    entrantes = {}
    for origen in LLAMADORES:
        entrantes[origen] = (await leer_vault(f"tramos/{origen}-despacho"))["secret"]
    saliente = (await leer_vault("tramos/despacho-orders"))["secret"]
    propios = await leer_vault("servicios/despacho")
    return {"mongodb_uri": propios["mongodb_uri"], "entrantes": entrantes, "orders": saliente}


@asynccontextmanager
async def lifespan(app: FastAPI):
    global client, db, SECRETOS, SECRETO_ORDERS
    config = await cargar_secretos()
    SECRETOS = config["entrantes"]
    SECRETO_ORDERS = config["orders"]
    client = AsyncIOMotorClient(config["mongodb_uri"], tz_aware=True)
    db = client[DB_NAME]
    await db.ordenes.create_index("numero", unique=True)
    yield
    client.close()


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
log = logging.getLogger("despacho")

app = FastAPI(
    title="Despacho Service",
    description="Órdenes de despacho, cobertura y entregas de Aroma & Café",
    lifespan=lifespan
)


# Id de correlacion de la solicitud (lo envia el gateway) para los registros
CORRELACION = ContextVar("correlacion", default="-")


@app.middleware("http")
async def guardar_correlacion(request: Request, call_next):
    CORRELACION.set(request.headers.get("x-correlation-id", "-")[:36])
    return await call_next(request)


def registro(mensaje, *datos):
    log.info("%s " + mensaje, CORRELACION.get(), *datos)


def verificar_servicio(*permitidos):
    def verificar(
        x_service_name: str = Header(default=""),
        x_service_secret: str = Header(default=""),
        x_correlation_id: str = Header(default="-")
    ):
        corr = x_correlation_id[:36]
        esperado = SECRETOS.get(x_service_name)
        if (x_service_name not in permitidos or esperado is None
                or not secrets.compare_digest(x_service_secret, esperado)):
            log.info("%s secreto rechazado: origen=%s -> 403", corr, x_service_name or "-")
            raise HTTPException(status_code=403, detail="Solicitud no autorizada")
        log.info("%s secreto verificado: origen=%s (tramos/%s-despacho)", corr, x_service_name, x_service_name)
        return x_service_name
    return verificar


def identidad(
    x_authenticated_user: str | None = Header(default=None),
    x_authenticated_roles: str | None = Header(default=None)
):
    roles = x_authenticated_roles.split(",") if x_authenticated_roles else []
    return {"user_id": x_authenticated_user, "roles": roles}


def exigir_rol(usuario, *roles):
    if not any(rol in usuario["roles"] for rol in roles):
        raise HTTPException(status_code=403, detail="Permisos insuficientes")


async def avisar_orders(pedido_id, estado):
    try:
        async with httpx.AsyncClient(timeout=5.0) as cliente_http:
            return await cliente_http.post(
                f"{ORDERS_URL}/interno/pedidos/{pedido_id}/estado", json={"estado": estado},
                headers={"X-Service-Name": "despacho", "X-Service-Secret": SECRETO_ORDERS,
                         "X-Correlation-Id": CORRELACION.get()}
            )
    except httpx.RequestError:
        raise HTTPException(503, "Servicio orders no disponible")


def normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode()
    return " ".join(sin_tildes.lower().split())


def distancia_km(origen, destino):
    lat1, lon1, lat2, lon2 = map(math.radians, (*origen, *destino))
    a = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(a))


# Modelos
class ClienteDespacho(BaseModel):
    nombre: str
    correo: str
    direccion: str
    comuna: str
    telefono: str


class ItemDespacho(BaseModel):
    nombre: str
    cantidad: int


class OrdenIn(BaseModel):
    pedido_id: str
    cliente: ClienteDespacho
    items: List[ItemDespacho]


class EstadoIn(BaseModel):
    estado: str
    chofer: Optional[str] = None


class OrdenOut(BaseModel):
    pedido_id: str
    numero: int
    cliente: ClienteDespacho
    items: List[ItemDespacho]
    estado: str
    chofer: Optional[str] = None
    historial: List[dict]
    creado: datetime


def doc_to_ordenout(doc) -> OrdenOut:
    return OrdenOut(
        pedido_id=doc["_id"], numero=doc["numero"], cliente=doc["cliente"], items=doc["items"],
        estado=doc["estado"], chofer=doc.get("chofer"), historial=doc["historial"], creado=doc["creado"]
    )


async def buscar_orden(pedido_id):
    doc = await db.ordenes.find_one({"_id": pedido_id})
    if not doc:
        raise HTTPException(404, "Orden de despacho no encontrada")
    return doc


# EndPoints

@app.get("/health", tags=["sistema"])
def health():
    return {"status": "OK", "service": "Despacho Service"}


@app.get("/cobertura", tags=["cobertura"])
def cobertura(comuna: str = Query(min_length=2, max_length=60), origen=Depends(verificar_servicio("orders"))):
    centro = COORDENADAS_COMUNAS.get(normalizar(comuna))
    if centro is None:
        registro("cobertura: comuna %s sin ubicacion conocida -> fuera del radio", comuna)
        return {"comuna": comuna, "cubierta": False, "distancia_km": None, "radio_km": RADIO_KM}
    distancia = round(distancia_km(LOCAL, centro), 1)
    registro("cobertura: %s a %.1f km del local (radio %.0f km)", comuna, distancia, RADIO_KM)
    return {"comuna": comuna, "cubierta": distancia <= RADIO_KM, "distancia_km": distancia, "radio_km": RADIO_KM}


# orders crea la orden cuando el pedido queda pagado. Idempotente por pedido.
@app.post("/ordenes", response_model=OrdenOut, status_code=201, tags=["interno"])
async def crear_orden(datos: OrdenIn, origen=Depends(verificar_servicio("orders"))):
    existente = await db.ordenes.find_one({"_id": datos.pedido_id})
    if existente:
        return doc_to_ordenout(existente)
    # Numero correlativo: el encargado atiende en orden de llegada
    contador = await db.contadores.find_one_and_update(
        {"_id": "ordenes"}, {"$inc": {"valor": 1}}, upsert=True, return_document=ReturnDocument.AFTER
    )
    ahora = datetime.now(timezone.utc)
    orden = {
        "_id": datos.pedido_id,
        "numero": contador["valor"],
        "cliente": datos.cliente.model_dump(),
        "items": [i.model_dump() for i in datos.items],
        "estado": "pendiente",
        "historial": [{"estado": "pendiente", "fecha": ahora, "por": "orders"}],
        "creado": ahora,
    }
    try:
        await db.ordenes.insert_one(orden)
    except DuplicateKeyError:
        return doc_to_ordenout(await buscar_orden(datos.pedido_id))
    registro("orden de despacho %d creada para el pedido %s (mongo ordenes.insert_one)", orden["numero"], datos.pedido_id)
    return doc_to_ordenout(orden)


@app.post("/ordenes/{pedido_id}/anular", response_model=OrdenOut, tags=["interno"])
async def anular_orden(pedido_id: str, origen=Depends(verificar_servicio("orders"))):
    orden = await buscar_orden(pedido_id)
    if orden["estado"] == "anulada":
        return doc_to_ordenout(orden)
    if "anulada" not in TRANSICIONES[orden["estado"]]:
        raise HTTPException(409, "La orden ya está en preparación o despachada")
    orden = await db.ordenes.find_one_and_update(
        {"_id": pedido_id, "estado": orden["estado"]},
        {"$set": {"estado": "anulada"},
         "$push": {"historial": {"estado": "anulada", "fecha": datetime.now(timezone.utc), "por": "orders"}}},
        return_document=ReturnDocument.AFTER
    )
    return doc_to_ordenout(orden)


# Cola del encargado de despacho, en orden de llegada
@app.get("/ordenes", response_model=List[OrdenOut], tags=["encargado"])
async def listar_ordenes(
    estado: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    origen=Depends(verificar_servicio("gateway")),
    usuario=Depends(identidad)
):
    exigir_rol(usuario, "despacho", "dueno", "admin")
    query = {"estado": estado} if estado else {"estado": {"$in": ["pendiente", "en_preparacion", "en_ruta"]}}
    ordenes = []
    async for doc in db.ordenes.find(query).sort("numero", 1).skip(skip).limit(limit):
        ordenes.append(doc_to_ordenout(doc))
    return ordenes


# Para GraphQL: ordenes de varios pedidos en una sola llamada (batching)
@app.get("/interno/ordenes", tags=["interno"])
async def ordenes_de_pedidos(pedido_ids: str = Query(max_length=2000), origen=Depends(verificar_servicio("graphql"))):
    ids = pedido_ids.split(",")[:100]
    resultado = {}
    async for doc in db.ordenes.find({"_id": {"$in": ids}}):
        resultado[doc["_id"]] = {"numero": doc["numero"], "estado": doc["estado"], "chofer": doc.get("chofer")}
    return resultado


@app.get("/ordenes/{pedido_id}", response_model=OrdenOut, tags=["encargado"])
async def obtener_orden(
    pedido_id: str,
    origen=Depends(verificar_servicio("gateway", "graphql")),
    usuario=Depends(identidad)
):
    if origen == "gateway":
        exigir_rol(usuario, "despacho", "dueno", "admin")
    return doc_to_ordenout(await buscar_orden(pedido_id))


@app.patch("/ordenes/{pedido_id}/estado", response_model=OrdenOut, tags=["encargado"])
async def cambiar_estado(
    pedido_id: str,
    datos: EstadoIn,
    origen=Depends(verificar_servicio("gateway")),
    usuario=Depends(identidad)
):
    exigir_rol(usuario, "despacho")
    orden = await buscar_orden(pedido_id)
    if datos.estado not in ESTADO_PEDIDO or datos.estado not in TRANSICIONES[orden["estado"]]:
        registro("orden de despacho rechazada: no se puede pasar de %s a %s -> 409", orden["estado"], datos.estado)
        raise HTTPException(409, f"No se puede pasar de {orden['estado']} a {datos.estado}")
    cambios = {"estado": datos.estado}
    if datos.estado == "en_ruta":
        if datos.chofer not in CHOFERES:
            raise HTTPException(422, f"Debe indicar un chofer: {', '.join(CHOFERES)}")
        cambios["chofer"] = datos.chofer

    # orders es el dueno del estado del pedido: si rechaza el cambio, no se aplica
    r = await avisar_orders(pedido_id, ESTADO_PEDIDO[datos.estado])
    if r.status_code != 200:
        raise HTTPException(409, "El pedido no admite ese cambio (¿fue anulado?)")

    orden = await db.ordenes.find_one_and_update(
        {"_id": pedido_id, "estado": orden["estado"]},
        {"$set": cambios,
         "$push": {"historial": {"estado": datos.estado, "fecha": datetime.now(timezone.utc),
                                 "por": usuario["user_id"]}}},
        return_document=ReturnDocument.AFTER
    )
    if orden is None:
        raise HTTPException(409, "La orden cambió de estado, intente nuevamente")
    registro("orden de despacho %d (pedido %s): %s por %s (mongo ordenes.find_one_and_update)",
             orden["numero"], pedido_id, datos.estado, usuario["user_id"])
    return doc_to_ordenout(orden)


# RF 13: orden de despacho imprimible para cocina y chofer
@app.get("/ordenes/{pedido_id}/imprimir", response_class=HTMLResponse, tags=["encargado"])
async def imprimir_orden(
    pedido_id: str,
    origen=Depends(verificar_servicio("gateway")),
    usuario=Depends(identidad)
):
    exigir_rol(usuario, "despacho", "dueno", "admin")
    o = await buscar_orden(pedido_id)
    e = html.escape
    filas = "".join(f"<tr><td>{i['cantidad']}</td><td>{e(i['nombre'])}</td></tr>" for i in o["items"])
    c = o["cliente"]
    chofer = f" — {e(o['chofer'])}" if o.get("chofer") else ""
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Orden {o['numero']}</title>
<style>body{{font-family:sans-serif;max-width:420px;margin:2rem auto}}td{{padding:.2rem .5rem}}</style></head>
<body onload="window.print()"><h1>Aroma &amp; Café</h1><h2>Orden de despacho N° {o['numero']}</h2>
<p>Pedido {e(o['_id'])}<br>{o['creado'].strftime('%d-%m-%Y %H:%M')}</p>
<p><b>{e(c['nombre'])}</b><br>{e(c['direccion'])}, {e(c['comuna'])}<br>{e(c['telefono'])}</p>
<table><tr><th>Cant.</th><th>Producto</th></tr>{filas}</table>
<p>Estado: {e(o['estado'])}{chofer}</p></body></html>"""
