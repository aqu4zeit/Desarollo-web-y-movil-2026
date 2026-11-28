# Aroma & Café

Página web y backend de la cafetería Aroma & Café, proyecto del ramo Desarrollo Web y Móvil (NRC 8481, UNAB).
Caso 4 del curso: café de especialidad y repostería.

Página publicada: https://aqu4zeit.github.io/Desarollo-web-y-movil-2026/cafeteriaweb/

## Estructura

```
cafeteriaweb/
├── index.html      # página de inicio con todas las secciones
├── mi-cuenta.html  # Mi cuenta del cliente (P08, incremento 7: versión preliminar, solo diseño)
├── panel.html      # panel del personal (P09, incremento 8: versión preliminar, solo diseño)
├── favicon.svg     # ícono de la pestaña (taza con la paleta de la página)
├── css/
│   └── estilos.css # paleta (Propuesta 1, Semana 4) y estilos
├── js/
│   ├── comun.js     # conexión con el gateway (llamarApi), sesión, barra lateral y ventana Ingresar / Crear cuenta
│   ├── app.js       # menú, filtro, contacto y animaciones de la página de inicio
│   ├── mi-cuenta.js # Mi cuenta: por ahora solo revisa la sesión
│   └── panel.js     # panel: por ahora revisa la sesión y muestra las pestañas de cada rol
├── pruebas/        # criterios de aceptación de cada flujo en Gherkin (F00 a F08)
└── backend/        # microservicios, gateways y Docker (ver backend/README.md)
```

## Cómo verla en local

Todo se levanta con Docker desde `backend/`, incluida la página (contenedor `frontend`, con `python -m http.server 5500`):

```
cd backend
.\preparar.ps1
```

y entrar a **http://localhost:5500**. Usar `localhost` y no `127.0.0.1`: el gateway solo autoriza (CORS) el origen
`http://localhost:5500`. Abrir `index.html` con doble clic no funciona, porque el navegador no deja que una página
`file://` llame a la API.

## Backend

El backend (Evaluación 2) responde en http://localhost:8000/api. Las instrucciones, los usuarios de prueba y las
pruebas están en [backend/README.md](backend/README.md).

## Integración (Evaluación 3)

La página se conecta con el backend de a un flujo por vez. Cada flujo tiene sus escenarios en `pruebas/`.

| Flujo | Qué hace la página | Servicios | Estado |
|---|---|---|---|
| F00 Entorno | El gateway autoriza (CORS) a `http://localhost:5500` y expone el id de correlación | API Gateway | Integrado |
| F01 Menú y destacados | Lee categorías y productos; muestra "Agotado", "cargando" y "no disponible" con botón Reintentar | API Gateway, inventory | Integrado |
| F02 Contacto | Valida igual que el backend y guarda el mensaje; conserva lo escrito si el servicio falla | API Gateway, clients | Integrado |
| F03 Crear cuenta | Pestaña "Crear cuenta" en la ventana Ingresar: valida igual que el backend (RUN, teléfono, fecha), envía el código al correo y lo verifica; "Enviar otro código" si venció | API Gateway, clients, auth, mensajería | Integrado |
| F04 Ingresar y salir | Ventana "Ingresar" en la barra lateral; la sesión es la cookie HttpOnly del gateway (`/auth/me`) | API Gateway, auth | Integrado |
| F05 Promociones | Casilla "Quiero recibir promociones" al crear la cuenta; en Mi cuenta se podrá cambiar | API Gateway, clients | Al crear la cuenta: integrado. En Mi cuenta: pendiente |
| F06 Pedido y pago | Carrito, pedido y pago | API Gateway, orders, payments, inventory | Pendiente |
| F07 Mi cuenta | Pedidos, boleta, anular y datos del cliente | API Gateway, GraphQL, clients | Versión preliminar (solo diseño) |
| F08 Panel del personal | Pestañas según el rol: ventas, despacho, reportes, productos y usuarios | API Gateway, todos | Versión preliminar (solo diseño y pestañas por rol) |

El servicio de mensajería es de prueba y no envía correos reales. El código para verificar una cuenta nueva se
ve desde `backend/` con `.\ver-correos.ps1 correo@ejemplo.cl`.

### Evidencia por contenedor

Cada solicitud de la página escribe en la consola del navegador la ruta, el código HTTP y el id de correlación. Con
ese id se sigue la misma solicitud en los logs (desde `backend/`):

| Contenedor | Comando | Qué muestra |
|---|---|---|
| frontend | Pestaña **Red** del navegador; `docker compose logs frontend` | La página llama a `localhost:8000`; el contenedor registra cada archivo que entrega |
| gateway | `docker compose logs gateway --no-log-prefix \| Select-String "ID"` | Valida la sesión con auth, adjunta el secreto de Vault y enruta al servicio |
| auth | `docker compose logs auth --no-log-prefix \| Select-String "ID"` | Verifica el secreto del gateway y valida el token en MongoDB |
| backend (p. ej. clients) | `docker compose logs clients --no-log-prefix \| Select-String "ID"` | Verifica el secreto del gateway (o lo rechaza con 403) y la operación en MongoDB |

Los logs no muestran tokens, claves ni secretos: solo ids de usuario, roles, rutas y resultados.

### Bitácora de la integración

| Entrega | Qué se agregó o cambió |
|---|---|
| 23-11 (incrementos 0 a 2) | CORS en el gateway, menú y contacto conectados al backend, Gherkin de todos los flujos, páginas Mi cuenta y Panel vacías |
| 28-11 (incrementos 3 y 4) | Contenedor `frontend` (Python `http.server`) y logs de evidencia en cada contenedor; crear cuenta, verificar el correo, ingresar y salir; aviso en el momento en los formularios; fecha DD/MM/AAAA; la caja "Recibe promociones" se reemplazó por la casilla al crear la cuenta; Mi cuenta y Panel en versión preliminar |

La versión publicada en GitHub Pages no alcanza el backend local, así que ahí el menú muestra el aviso de "no
disponible". La integración se prueba en local.

## Librerías (por CDN)

| Librería | Para qué se usa | Licencia |
|---|---|---|
| [Bootstrap 5.3.8](https://getbootstrap.com) | Grilla, botones, modal, menú del celular y formulario | MIT |
| [Font Awesome 4.7](https://fontawesome.com/v4/) | Íconos | SIL OFL / MIT |
| [Google Fonts](https://fonts.google.com) | Playfair Display (títulos) y Lato (texto) | SIL OFL |
| [Animate.css 4.1.1](https://animate.style) | Animaciones al cargar la página y en el modal | MIT |
| [AOS 2.3.4](https://michalsnik.github.io/aos/) | Animaciones al hacer scroll | MIT |
| [Hover.css 2.3.1](https://ianlunn.github.io/Hover/) | Tarjetas del menú que suben al pasar el mouse | MIT |
| [Gumshoe 5.1.1](https://github.com/cferdinandi/gumshoe) | Marca en la barra la sección que se está viendo | MIT |

## Qué se hizo y de dónde salió

### Barra lateral
- **Se minimiza** con la flecha y queda con el monograma "A&C", los íconos y las redes. Basada en [Collapsible Sidebar with Icons](https://codepen.io/codepen-the-selector/pen/GRVJdyg) (CodePen).
- **Transición suave:** los íconos no se mueven, el texto se desvanece y las redes se deslizan de fila a columna.
- **Sección activa:** Gumshoe la marca al hacer scroll. Al hacer clic en una sección, la página la centra en pantalla ([scrollIntoView](https://developer.mozilla.org/es/docs/Web/API/Element/scrollIntoView)).
- **En celular** se abre con el botón ☰ ([Offcanvas de Bootstrap](https://getbootstrap.com/docs/5.3/components/offcanvas/#responsive)).

### Inicio
- **Foto de fondo** con una capa café encima para que el texto se lea.
- **Título, texto y botón** entran uno tras otro (Animate.css).
- **Vapor de la taza:** tres líneas onduladas que suben, de [Steam + Coffee Animation](https://codepen.io/evaschicker/pen/WNdMExe) (CodePen).

### Destacados y video
- **Destacados** con miniatura, que entran uno tras otro al hacer scroll (AOS).
- **Botón play** con un pulso, de [Pulsing Play Button](https://codepen.io/jaredringold/pen/zvwWyb) (CodePen).
- **Modal "Nuestro proceso"** con los 4 pasos como línea de tiempo, de [How To - Timeline](https://www.w3schools.com/howto/howto_css_timeline.asp) (W3Schools).

### Galería
- **Al pasar el mouse** la foto se acerca y el título sube. De [Zoom on Hover](https://www.w3schools.com/howto/howto_css_zoom_hover.asp) y [Image Overlay Slide](https://www.w3schools.com/howto/howto_css_image_overlay_slide.asp) (W3Schools).

### Menú
- **Botones de categoría** en vez de una lista desplegable. Filtran igual que antes.
- **Tarjetas** que suben al pasar el mouse (Hover.css) y entran con zoom al aparecer (AOS).
- **La caja cambia de alto suavemente** al filtrar. Técnica de [CSS-Tricks](https://css-tricks.com/using-css-transitions-auto-dimensions/): medir el alto antes y después del cambio y animar entre los dos.

### Ingresar y Crear cuenta (Evaluación 3)
- **Una sola ventana** con dos pestañas, "Ingresar" y "Crear cuenta" ([modal de Bootstrap](https://getbootstrap.com/docs/5.3/components/modal/)). Después de crear la cuenta pasa a "Verificar el correo"; si alguien intenta ingresar sin haber verificado, también lo lleva ahí.
- **Aviso en el momento:** cada campo se revisa al pasar al siguiente y, si está mal, se marca en rojo con el motivo debajo; el aviso se actualiza mientras se corrige. Usa las clases de [validación de Bootstrap](https://getbootstrap.com/docs/5.3/forms/validation/#server-side) (`is-invalid` e `invalid-feedback`). Las reglas son las mismas del backend (RUN con dígito verificador, teléfono +569, clave de 8 caracteres).
- **Fecha DD/MM/AAAA:** campo de texto donde las barras se ponen solas; se rechazan fechas que no existen (31/02) o futuras, y se envía al backend como AAAA-MM-DD.
- **Promociones:** casilla al crear la cuenta, en vez de la caja "Recibe promociones" de la página de inicio.

### Mi cuenta y Panel (versión preliminar)
- **Solo diseño:** misma barra lateral que el inicio; tablas vacías con un texto que dice qué va a aparecer.
- **Revisan la sesión:** sin sesión piden ingresar; un trabajador que abre Mi cuenta (o un cliente que abre el Panel) recibe un aviso.
- **Panel por rol:** cada perfil ve solo sus pestañas ([pills de Bootstrap](https://getbootstrap.com/docs/5.3/components/navs-tabs/#javascript-behavior)): cajero → Ventas, despacho → Despacho, dueño → Reportes, admin → todas.

### Nosotros y Contacto
- **Nosotros** con foto al lado del texto (grilla de Bootstrap).
- **Contacto** con [etiquetas flotantes de Bootstrap](https://getbootstrap.com/docs/5.3/forms/floating-labels/).

### Toda la página
- **Rebote al final:** al seguir bajando con la rueda del mouse, la página se estira un poco y vuelve. Usa la [fórmula "rubber band" de iOS](https://gist.github.com/originell/6961057).
- **Menos movimiento:** si la persona activó "reducir movimiento" en su sistema, las animaciones continuas se desactivan.

## Imágenes

Todas son de [Unsplash](https://unsplash.com) y se enlazan por URL:

- Galería (3 fotos)
- Fondo del inicio (granos de café)
- Foto de Nosotros (barista)
- Miniaturas de Espresso, Cappuccino y Cold Brew
