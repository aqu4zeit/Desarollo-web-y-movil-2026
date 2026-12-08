# Aroma & Café — Backend

Backend seguro de la tienda en línea (Evaluación 2). Todo corre en Docker; solo la página (puerto 5500), el API
Gateway (puerto 8000), ambos por HTTPS, y la pasarela de pago de prueba (puerto 9500) se ven desde fuera.

## Servicios

| Carpeta | Puerto interno | Qué hace |
|---|---|---|
| `gateway` | 8000 (publicado, HTTPS) | API Gateway: rutas explícitas con su rol, sesión por cookie HttpOnly y Secure, límite de solicitudes |
| `auth` | 8100 | Authentication Service: login, introspección, logout, usuarios y perfiles |
| `inventory` | 9100 | Catálogo, stock y reservas de stock |
| `clients` | 9000 | Registro y perfil del cliente, verificación del correo, promociones y contacto |
| `orders` | 9200 | Pedidos y sus estados, anulación con motivo |
| `payments` | 9300 | Pagos, ventas de la caja web y boletas |
| `despacho` | 9400 | Órdenes de despacho, cobertura por radio de 3 km desde el local y choferes |
| `graphql` | 8090 | GraphQL Gateway privado: mis pedidos y reporte de ventas |
| `mensajeria` | 9600 | API de mensajería **de prueba** (valida correos y guarda los mensajes en un buzón) |
| `proveedor_pago` | 9500 (publicado) | Pasarela de pago **de prueba** (página de pago, aviso firmado, reembolso) |
| Vault, MongoDB | 8200, 27017 | Secretos por servicio (guardados en disco) y una base por servicio |

## Requisitos

- Docker Desktop (con Docker Compose)
- PowerShell

## Iniciar y detener

```
cd backend
.\preparar.ps1
```

`preparar.ps1` genera el archivo `.env` con claves aleatorias (queda fuera de Git; ver `.env.ejemplo`), inicializa
Vault la primera vez, emite con Vault el certificado HTTPS (`certs/`, fuera de Git), carga en Vault un secreto por
cada tramo entre servicios, crea un usuario de MongoDB por servicio, crea una política y un token de Vault por
servicio y levanta todo. La API queda en https://localhost:8000/api y el GraphQL Gateway en
https://localhost:8000/graphql (ver `GET /health`).

Vault corre en modo servidor y guarda sus datos cifrados en el volumen `vault-datos`: al reiniciar (o tras
`docker compose down` y `up`) se abre solo con la clave de `.env` y conserva los secretos. Volver a ejecutar
`preparar.ps1` rota los secretos de los tramos, las claves de MongoDB y los tokens (el token anterior se revoca).

| Acción | Comando |
|---|---|
| Ver el estado | `docker compose ps` |
| Detener (conserva los datos) | `docker compose down` |
| Detener y borrar los datos | `docker compose down -v` |
| Volver al estado inicial (borra solo MongoDB; Vault y el certificado se conservan) | `docker compose down`, `docker volume rm aroma_mongo-datos` y `.\preparar.ps1` |
| Ver los correos de prueba (código de verificación, boletas, respuestas de contacto) | `.\ver-correos.ps1 correo@ejemplo.cl` |

## Usuarios de prueba

| Usuario | Clave | Perfil |
|---|---|---|
| admin@aroma.cl | Admin2026! | Administrador |
| dueno@aroma.cl | Dueno2026! | Dueño |
| cajero@aroma.cl | Cajero2026! | Cajero virtual |
| despacho@aroma.cl | Despacho2026! | Encargado de despacho |
| camila@aroma.cl | Camila2026! | Cliente |

## Pruebas

| Pruebas | Comando |
|---|---|
| Unitarias de un servicio (MongoDB local en 27017) | `cd orders` y `python -m pytest -q` |
| GraphQL Gateway | `cd graphql`, `npm ci` y `node --test tests/graphql.test.js` |
| Integración del sistema completo (con Docker levantado) | `python -m pytest e2e/test_stack.py -q` |
| Carga | ver la cabecera de `e2e/prueba_carga.py` |

## Conexión con el frontend

La página corre en su propio contenedor (`frontend`, `http.server` de Python por HTTPS en el puerto 5500, solo con los
archivos del sitio) y llama al gateway con `fetch`. Como página (`https://localhost:5500`) y gateway
(`https://localhost:8000`) son orígenes distintos, el gateway tiene `CORSMiddleware`:

- Autoriza solo el origen `FRONTEND_ORIGEN` (por defecto `https://localhost:5500`), con credenciales para que viaje
  la cookie de sesión. Otro origen no recibe `Access-Control-Allow-Origin` y el navegador bloquea la respuesta.
- Expone `X-Correlation-Id`, para enlazar la acción de la página con su línea en el log del gateway.

Cambio respecto de la Evaluación 2: allí se proponía montar la página dentro del gateway (`StaticFiles`) para evitar
CORS. Se eligió CORS porque deja la página independiente del backend, como en la Unidad 1, y el gateway sigue
sirviendo solo la API. Como la página y el gateway comparten el host `localhost`, la cookie `SameSite=Strict` del login
sigue viajando.

Después de pagar, la pasarela de prueba vuelve a `URL_RETORNO`, que apunta a la página del cliente
(`https://localhost:5500/mi-cuenta.html?pedido=...`).

## Seguridad del despliegue

| Tema | Cómo queda | Cómo se comprueba |
|---|---|---|
| HTTPS | Página y gateway solo atienden HTTPS. El certificado lo emite el motor PKI de Vault (CA local "Aroma Cafe CA local", válido para `localhost` y `gateway`). La cookie de sesión es `HttpOnly`, `Secure` y `SameSite=Strict` (`COOKIE_SECURE=true`) | `test_solo_https` y `test_login_crea_cookie_httponly_y_sesion` |
| Vault persistente | Modo servidor con almacenamiento en disco (volumen `vault-datos`); se abre solo al arrancar | `docker compose down`, `docker compose up -d` y las pruebas siguen pasando sin ejecutar `preparar.ps1` |
| Mínimo privilegio | Cada servicio tiene su política: lee solo su configuración y sus tramos, sin escribir | `test_vault_minimo_privilegio` (el token de orders no lee la configuración de payments ni escribe) |
| Rotación | `preparar.ps1` cambia secretos de tramos, claves de MongoDB y tokens, y revoca los tokens anteriores | Ejecutarlo de nuevo y repetir las pruebas |
| Cobertura de despacho | Radio de 3 km desde el local (Av. Siempreviva 123, Santiago) al centro de la comuna del cliente | `test_cobertura_por_radio_de_3_km` y `test_stock_insuficiente_y_cobertura` |

Límites conocidos (laboratorio):

- La clave para abrir Vault y su token raíz quedan en `.env`. En producción la apertura la haría un servicio de
  claves externo (auto-unseal) y el token raíz se revocaría después de la configuración inicial.
- La distancia se mide al centro de la comuna, no a la dirección exacta: no se usa un servicio de mapas externo
  para no enviar la dirección del cliente fuera del sistema.
- La CA es local: cada equipo debe confiar en `certs/ca.crt` una vez. La pasarela de pago de prueba (9500) simula
  un proveedor externo y sigue en HTTP; su aviso al gateway sí viaja por HTTPS.

## De dónde salió cada parte

| Parte | Base | Qué se agregó |
|---|---|---|
| Microservicios (FastAPI + Motor + MongoDB) | CRUD de la Semana 6 (`lifespan`, Pydantic, `ObjectId`, `q/skip/limit`) | Una base y un usuario por servicio, reglas del negocio, índices y datos de prueba |
| Protección de cada servicio | Semana 8 y guía "API Gateway + Vault + FastAPI" (`X-Gateway-Secret`, `secrets.compare_digest`) | Un secreto distinto por cada tramo origen-destino, leído de Vault |
| API Gateway | Semanas 7 a 9 (httpx, Vault, Bearer, `X-Authenticated-*`) | Lista explícita de rutas con su rol, límite por IP, tiempos de espera, `X-Correlation-Id` |
| Sesión del navegador | Guía "Autenticación y autorización" (`/auth/login`, `/auth/me`, `/auth/logout`, cookie HttpOnly, `fetch` con `credentials`) | — |
| Auth Service | Semana 9 (login, introspección, logout, 15 minutos) | Claves con [Argon2](https://pypi.org/project/argon2-cffi/) (la guía lo nombra), usuarios y sesiones en MongoDB |
| GraphQL Gateway | Semana 5 (Apollo Server + Express, `gql`, resolvers) | Sin base de datos: los resolvers llaman a las APIs internas; límites de profundidad y costo, batching |
| Docker Compose y Vault en contenedor | Guía "Autenticación y autorización" y guía de Vault (`hashicorp/vault`) | Redes pública, privada y de proveedores; health checks |
| Pruebas | Guía "Autenticación y autorización" (pytest) | Pruebas de propiedad, pagos duplicados, stock, GraphQL y carga |
| Pasarela de pago y mensajería | La pauta permite adaptadores de prueba si no hay un proveedor real | Firma HMAC del aviso, reintentos y reembolso; buzón de correo de prueba |

El GraphQL Gateway usa Express 4.21.2 en vez de 5.2.1 (Semana 5) porque Apollo Server 3 solo acepta Express 4; en la
Semana 5 se instaló con yarn, que no lo revisa.
