// La conexion con el backend (llamarApi) y la sesion estan en comun.js

const galeria = [
    { "imagen": "https://images.unsplash.com/photo-1760175445000-0e01e193d1cd?w=600&q=80", "titulo": "Nuestro café" },
    { "imagen": "https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=600&q=80", "titulo": "Nuestro local" },
    { "imagen": "https://images.unsplash.com/photo-1623334044303-241021148842?w=600&q=80", "titulo": "Pastelería" }
];

// Productos del catalogo con el nombre de su categoria
let productos = [];

// Anima el alto de una caja cuando cambia su contenido
function animarAlto(elemento, cambiarContenido) {
    const altoAntes = elemento.offsetHeight;
    cambiarContenido();
    const altoDespues = elemento.offsetHeight;

    if (altoAntes === altoDespues || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    elemento.style.overflow = "hidden";
    const animacion = elemento.animate(
        [{ height: altoAntes + "px" }, { height: altoDespues + "px" }],
        { duration: 400, easing: "ease" }
    );
    animacion.onfinish = () => {
        elemento.style.overflow = "";
    };
}

// ---- Destacados ----
const listaDestacados = document.getElementById("listaDestacados");

// Cada destacado entra con AOS, uno tras otro (150 ms de diferencia)
function mostrarDestacados() {
    listaDestacados.innerHTML = "";
    const destacados = productos.filter((p) => p.destacado);

    if (destacados.length === 0) {
        mostrarAviso(listaDestacados, "li", "No hay destacados por ahora.", false);
        return;
    }

    destacados.forEach((p, indice) => {
        const item = document.createElement("li");
        item.setAttribute("class", "list-group-item d-flex align-items-center gap-3 bg-transparent");
        item.setAttribute("data-aos", "fade-up");
        item.setAttribute("data-aos-delay", indice * 150);

        // Puede venir sin imagen
        if (p.imagen) {
            const miniatura = document.createElement("img");
            miniatura.setAttribute("class", "miniatura");
            miniatura.setAttribute("src", p.imagen);
            miniatura.setAttribute("alt", p.nombre);
            item.appendChild(miniatura);
        }

        const nombre = document.createElement("span");
        nombre.setAttribute("class", "flex-grow-1");
        nombre.innerText = p.nombre;

        const precio = document.createElement("span");
        precio.setAttribute("class", "precio");
        precio.innerText = formatoPrecio(p.precio);

        item.appendChild(nombre);
        item.appendChild(precio);
        listaDestacados.appendChild(item);
    });
}

// ---- Galeria ----
const contenedorGaleria = document.getElementById("contenedorGaleria");

galeria.forEach((foto) => {
    const col = document.createElement("div");
    col.setAttribute("class", "col-md-4");

    const caja = document.createElement("figure");
    caja.setAttribute("class", "foto");

    const imagen = document.createElement("img");
    imagen.setAttribute("src", foto.imagen);
    imagen.setAttribute("alt", foto.titulo);

    const titulo = document.createElement("figcaption");
    titulo.innerText = foto.titulo;

    caja.appendChild(imagen);
    caja.appendChild(titulo);
    col.appendChild(caja);
    contenedorGaleria.appendChild(col);
});

// ---- Menu con filtro por categoria ----
// Un boton por categoria
const filtroCategorias = document.getElementById("filtroCategorias");
const contenedorMenu = document.getElementById("contenedorMenu");

function crearBotonCategoria(texto, valor) {
    const btn = document.createElement("button");
    btn.setAttribute("type", "button");
    btn.setAttribute("class", "btn btn-categoria");
    btn.innerText = texto;

    btn.addEventListener("click", () => {
        filtroCategorias.querySelectorAll(".btn-categoria").forEach((b) => {
            b.classList.remove("active");
        });
        btn.classList.add("active");

        // Al filtrar, la caja del menu cambia de alto de forma suave
        animarAlto(contenedorMenu, () => {
            if (valor === "") {
                mostrarMenu(productos);
                return;
            }
            mostrarMenu(productos.filter((p) => p.categoria_id === valor));
        });
    });

    filtroCategorias.appendChild(btn);
    return btn;
}

function crearFiltros(categorias) {
    filtroCategorias.innerHTML = "";
    crearBotonCategoria("Todas", "").classList.add("active");
    categorias.forEach((c) => {
        crearBotonCategoria(c.nombre, c.id);
    });
}

// Columna con AOS y tarjeta con Hover.css
function mostrarMenu(lista) {
    contenedorMenu.innerHTML = "";

    lista.forEach((p, indice) => {
        const col = document.createElement("div");
        col.setAttribute("class", "col-sm-6 col-lg-3");
        col.setAttribute("data-aos", "zoom-in");
        // AOS solo trae retrasos en multiplos de 50 ms
        col.setAttribute("data-aos-delay", indice * 100);

        const card = document.createElement("div");
        card.setAttribute("class", "card card-menu h-100 hvr-float");

        const cardBody = document.createElement("div");
        cardBody.setAttribute("class", "card-body");

        const categoria = document.createElement("small");
        categoria.setAttribute("class", "text-uppercase");
        categoria.innerText = p.categoria;

        const titulo = document.createElement("h5");
        titulo.setAttribute("class", "card-title mt-1");
        titulo.innerText = p.nombre;

        const descripcion = document.createElement("p");
        descripcion.setAttribute("class", "card-text");
        descripcion.innerText = p.descripcion;

        const precio = document.createElement("p");
        precio.setAttribute("class", "precio mb-0");
        precio.innerText = formatoPrecio(p.precio);

        cardBody.appendChild(categoria);
        cardBody.appendChild(titulo);
        cardBody.appendChild(descripcion);
        cardBody.appendChild(precio);

        // disponible = activo y con stock
        if (!p.disponible) {
            card.classList.add("agotado");
            const etiqueta = document.createElement("span");
            etiqueta.setAttribute("class", "badge etiqueta-agotado mt-2");
            etiqueta.innerText = "Agotado";
            cardBody.appendChild(etiqueta);
        } else {
            const btnAgregar = document.createElement("button");
            btnAgregar.setAttribute("type", "button");
            btnAgregar.setAttribute("class", "btn btn-cafe btn-sm mt-3");
            btnAgregar.innerHTML = "<i class=\"fa fa-plus\"></i> Agregar";
            btnAgregar.addEventListener("click", () => {
                if (agregarAlCarrito(p)) {
                    btnAgregar.innerHTML = "<i class=\"fa fa-check\"></i> Agregado";
                } else {
                    btnAgregar.innerText = "No hay más stock";
                }
                setTimeout(() => {
                    btnAgregar.innerHTML = "<i class=\"fa fa-plus\"></i> Agregar";
                }, 1200);
            });
            cardBody.appendChild(btnAgregar);
        }
        card.appendChild(cardBody);
        col.appendChild(card);
        contenedorMenu.appendChild(col);
    });
    ajustarCajaMenu();
}

// La caja del menu muestra 2 filas; si hay mas productos, se recorren con scroll dentro de la caja
const FILAS_VISIBLES = 2;

function ajustarCajaMenu() {
    contenedorMenu.style.maxHeight = "";
    const columnas = Array.from(contenedorMenu.children);
    // Las filas se distinguen por su distancia al borde de la caja (offsetTop no cambia con las animaciones)
    const filas = [...new Set(columnas.map((c) => c.offsetTop))];
    if (filas.length <= FILAS_VISIBLES) {
        return;
    }
    // Distancia desde el borde superior de la caja hasta la primera fila que queda bajo el scroll
    const base = columnas[0].offsetParent === contenedorMenu ? 0 : contenedorMenu.offsetTop;
    const limite = filas[FILAS_VISIBLES] - base;
    contenedorMenu.style.maxHeight = limite + "px";
    contenedorMenu.scrollTop = 0;
    // Lo que queda bajo el scroll aparece sin la animacion de AOS (esa se activa con el scroll de la pagina)
    columnas.filter((c) => c.offsetTop - base >= limite).forEach((c) => c.removeAttribute("data-aos"));
}

// Al cambiar el ancho de la ventana cambian las columnas por fila
let esperaAjuste = null;
window.addEventListener("resize", () => {
    clearTimeout(esperaAjuste);
    esperaAjuste = setTimeout(ajustarCajaMenu, 150);
});

// ---- Carga del catalogo ----
// Aviso de cargando, sin productos o no disponible
function mostrarAviso(contenedor, etiqueta, texto, conReintento) {
    const aviso = document.createElement(etiqueta);
    if (etiqueta === "li") {
        aviso.setAttribute("class", "list-group-item bg-transparent aviso-catalogo");
    } else {
        aviso.setAttribute("class", "col-12 aviso-catalogo");
    }

    const parrafo = document.createElement("p");
    parrafo.setAttribute("class", "mb-2");
    parrafo.innerText = texto;
    aviso.appendChild(parrafo);

    if (conReintento) {
        const btn = document.createElement("button");
        btn.setAttribute("type", "button");
        btn.setAttribute("class", "btn btn-cafe btn-sm");
        btn.innerText = "Reintentar";
        btn.addEventListener("click", cargarCatalogo);
        aviso.appendChild(btn);
    }
    contenedor.appendChild(aviso);
}

async function cargarCatalogo() {
    listaDestacados.innerHTML = "";
    contenedorMenu.innerHTML = "";
    filtroCategorias.innerHTML = "";
    mostrarAviso(listaDestacados, "li", "Cargando destacados...", false);
    mostrarAviso(contenedorMenu, "div", "Cargando el menú...", false);

    // Las dos consultas se hacen al mismo tiempo
    const respuestas = await Promise.all([
        llamarApi("GET", "/api/categorias"),
        llamarApi("GET", "/api/productos")
    ]);
    const responseCategorias = respuestas[0];
    const responseProductos = respuestas[1];

    // Si falla cualquiera de las dos no se muestra un menu a medias
    if (responseCategorias.status !== 200 || responseProductos.status !== 200) {
        productos = [];
        listaDestacados.innerHTML = "";
        contenedorMenu.innerHTML = "";
        mostrarAviso(listaDestacados, "li", "Los destacados no están disponibles en este momento.", false);
        mostrarAviso(contenedorMenu, "div", "El menú no está disponible en este momento. Intenta de nuevo en unos minutos.", true);
        return;
    }

    // Une cada producto con el nombre de su categoria
    productos = responseProductos.data.map((p) => {
        const categoria = responseCategorias.data.find((c) => c.id === p.categoria_id);
        let nombreCategoria = "";
        if (categoria) {
            nombreCategoria = categoria.nombre;
        }
        return Object.assign({}, p, { categoria: nombreCategoria });
    });

    mostrarDestacados();
    crearFiltros(responseCategorias.data);
    if (productos.length === 0) {
        contenedorMenu.innerHTML = "";
        mostrarAviso(contenedorMenu, "div", "Todavía no hay productos en el menú.", false);
        return;
    }
    mostrarMenu(productos);
}

cargarCatalogo();

// ---- Carrito (F06) ----
// Se guarda en el navegador para no perderlo al ingresar o al recargar la pagina
const modalCarrito = document.getElementById("modalCarrito");
const listaCarrito = document.getElementById("listaCarrito");
const btnConfirmar = document.getElementById("btnConfirmar");
let carrito = leerCarrito();
// Misma clave en los reintentos: el backend no crea dos pedidos (doble clic)
let clavePedido = null;

function leerCarrito() {
    try {
        const guardado = JSON.parse(localStorage.getItem("carrito"));
        if (Array.isArray(guardado)) {
            return guardado;
        }
    } catch (error) {
        // Sin acceso al almacenamiento el carrito dura hasta recargar
    }
    return [];
}

function guardarCarrito() {
    clavePedido = null;
    try {
        localStorage.setItem("carrito", JSON.stringify(carrito));
    } catch (error) {
        // Sin acceso al almacenamiento el carrito dura hasta recargar
    }
    document.getElementById("cantCarrito").innerText = carrito.reduce((suma, i) => suma + i.cantidad, 0);
}

// El backend acepta hasta 50 unidades por producto
function maximoDe(producto) {
    return Math.min(producto.stock, 50);
}

// Devuelve false si ya se llego al stock disponible
function agregarAlCarrito(producto) {
    const item = carrito.find((i) => i.producto_id === producto.id);
    if (item && item.cantidad >= maximoDe(producto)) {
        return false;
    }
    if (item) {
        item.cantidad = item.cantidad + 1;
    } else {
        carrito.push({ producto_id: producto.id, cantidad: 1 });
    }
    guardarCarrito();
    return true;
}

function crearBotonCarrito(contenido, titulo, alPresionar) {
    const btn = document.createElement("button");
    btn.setAttribute("type", "button");
    btn.setAttribute("class", "btn btn-sm btn-categoria");
    btn.setAttribute("title", titulo);
    btn.innerHTML = contenido;
    btn.addEventListener("click", () => {
        alPresionar();
        guardarCarrito();
        mostrarCarrito();
    });
    return btn;
}

function mostrarCarrito() {
    listaCarrito.innerHTML = "";
    // Solo productos que siguen en el menu (si el menu no cargo, se conserva todo)
    if (productos.length > 0) {
        carrito = carrito.filter((i) => productos.some((p) => p.id === i.producto_id));
    }

    if (productos.length === 0 && carrito.length > 0) {
        mostrarAviso(listaCarrito, "li", "El menú no está disponible en este momento, así que no se puede confirmar el pedido.", false);
        btnConfirmar.disabled = true;
        document.getElementById("totalCarrito").innerText = "-";
        return;
    }
    if (carrito.length === 0) {
        mostrarAviso(listaCarrito, "li", "Tu carrito está vacío. Agrega productos desde el menú.", false);
    }

    let total = 0;
    carrito.forEach((item) => {
        const p = productos.find((prod) => prod.id === item.producto_id);
        const subtotal = p.precio * item.cantidad;
        total = total + subtotal;

        const fila = document.createElement("li");
        fila.setAttribute("class", "list-group-item bg-transparent d-flex align-items-center gap-2 px-0");

        const nombre = document.createElement("div");
        nombre.setAttribute("class", "flex-grow-1");
        nombre.innerText = p.nombre;
        const unitario = document.createElement("small");
        unitario.setAttribute("class", "d-block text-muted");
        unitario.innerText = formatoPrecio(p.precio) + " c/u";
        nombre.appendChild(unitario);

        const menos = crearBotonCarrito("<i class=\"fa fa-minus\"></i>", "Quitar uno", () => {
            item.cantidad = item.cantidad - 1;
            if (item.cantidad === 0) {
                carrito = carrito.filter((i) => i !== item);
            }
        });
        const cantidad = document.createElement("span");
        cantidad.setAttribute("class", "px-1");
        cantidad.innerText = item.cantidad;
        const mas = crearBotonCarrito("<i class=\"fa fa-plus\"></i>", "Agregar uno", () => {
            item.cantidad = item.cantidad + 1;
        });
        mas.disabled = item.cantidad >= maximoDe(p);

        const precio = document.createElement("span");
        precio.setAttribute("class", "precio text-end ancho-subtotal");
        precio.innerText = formatoPrecio(subtotal);

        const quitar = crearBotonCarrito("<i class=\"fa fa-trash\"></i>", "Quitar del carrito", () => {
            carrito = carrito.filter((i) => i !== item);
        });

        fila.appendChild(nombre);
        fila.appendChild(menos);
        fila.appendChild(cantidad);
        fila.appendChild(mas);
        fila.appendChild(precio);
        fila.appendChild(quitar);
        listaCarrito.appendChild(fila);
    });

    document.getElementById("totalCarrito").innerText = formatoPrecio(total);
    btnConfirmar.disabled = carrito.length === 0;
}

// Direccion de despacho del cliente (la usa el backend al crear el pedido)
async function mostrarDespacho() {
    const lblDespacho = document.getElementById("lblDespacho");
    lblDespacho.innerText = "";
    if (!tieneRol("cliente")) {
        return;
    }
    const respuesta = await llamarApi("GET", "/api/clientes/me");
    if (respuesta.status === 200) {
        lblDespacho.innerText = "Despacho a: " + respuesta.data.direccion + ", " + respuesta.data.comuna;
    }
}

document.getElementById("lnkCarrito").addEventListener("click", (e) => {
    e.preventDefault();
    mostrarMsg("msgCarrito", "", "");
    mostrarCarrito();
    mostrarDespacho();
    const panel = bootstrap.Offcanvas.getInstance(sidebar);
    if (panel) {
        panel.hide();
    }
    bootstrap.Modal.getOrCreateInstance(modalCarrito).show();
});

function restaurarConfirmar() {
    btnConfirmar.disabled = carrito.length === 0;
    btnConfirmar.innerText = "Confirmar pedido y pagar";
}

btnConfirmar.addEventListener("click", async () => {
    mostrarMsg("msgCarrito", "", "");
    if (sesion === null) {
        bootstrap.Modal.getOrCreateInstance(modalCarrito).hide();
        abrirIngresar("Ingresa para confirmar tu pedido.");
        return;
    }
    if (!tieneRol("cliente")) {
        mostrarMsg("msgCarrito", "warning", "Los pedidos en línea son para clientes.");
        return;
    }

    if (clavePedido === null) {
        clavePedido = crypto.randomUUID();
    }
    // Desactivado para no enviar dos veces
    btnConfirmar.disabled = true;
    btnConfirmar.innerText = "Creando el pedido...";
    // Solo se envian productos y cantidades: el precio y el total los calcula el backend
    const items = carrito.map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad }));
    const respuesta = await llamarApi("POST", "/api/pedidos", { items: items }, { "Idempotency-Key": clavePedido });

    if (respuesta.status === 201) {
        const pedido = respuesta.data;
        carrito = [];
        guardarCarrito();
        btnConfirmar.innerText = "Abriendo el pago...";
        const pago = await llamarApi("POST", "/api/pagos", { pedido_id: pedido.id });
        if (pago.status === 201 && pago.data.url_pago) {
            // La pasarela de pago devuelve a mi-cuenta.html con el resultado
            location.href = pago.data.url_pago;
            return;
        }
        mostrarCarrito();
        restaurarConfirmar();
        mostrarMsg("msgCarrito", "warning", "Tu pedido " + pedido.id + " por " + formatoPrecio(pedido.total) +
            " quedó pendiente de pago. Puedes pagarlo desde Mi cuenta.");
        return;
    }

    restaurarConfirmar();
    if (respuesta.status === 409) {
        mostrarMsg("msgCarrito", "warning", "No hay stock suficiente para uno o más productos. Revisa las cantidades.");
        await cargarCatalogo();
        mostrarCarrito();
        return;
    }
    if (respuesta.status === 422) {
        mostrarMsg("msgCarrito", "warning", respuesta.message || "Revisa los productos del carrito.");
        return;
    }
    if (respuesta.status === 403) {
        mostrarMsg("msgCarrito", "warning", "Tu cuenta todavía no puede hacer pedidos. Verifica tu correo.");
        return;
    }
    if (respuesta.status === 401) {
        await cargarSesion();
        bootstrap.Modal.getOrCreateInstance(modalCarrito).hide();
        abrirIngresar("Tu sesión venció. Ingresa de nuevo.");
        return;
    }
    if (respuesta.status === 429) {
        mostrarMsg("msgCarrito", "warning", "Enviaste demasiadas solicitudes. Espera un minuto e intenta de nuevo.");
        return;
    }
    mostrarMsg("msgCarrito", "danger", "No pudimos crear el pedido en este momento.");
});

guardarCarrito();

// ---- Contacto ----
const msgContacto = document.getElementById("msgContacto");
const btnEnviar = document.getElementById("btnEnviar");

// Campos que puede rechazar el backend (422)
const camposContacto = { "nombre": "nombre", "correo": "correo", "mensaje": "mensaje" };

function mostrarAlerta(tipo, texto) {
    animarAlto(msgContacto, () => {
        msgContacto.innerHTML = "";
        const alerta = document.createElement("div");
        alerta.setAttribute("class", "alert alert-" + tipo);
        alerta.innerText = texto;
        msgContacto.appendChild(alerta);
    });
}

// Mismas reglas que el backend; cada campo se revisa al terminar de escribirlo
const reglasContacto = {
    txtNombre: (v) => (v.length < 3 ? "El nombre debe tener al menos 3 caracteres." : ""),
    txtCorreo: (v) => (correoValido(v) ? "" : "Ingresa un correo válido, por ejemplo nombre@gmail.com."),
    txtMensaje: (v) => (v.length < 5 ? "El mensaje debe tener al menos 5 caracteres." : "")
};
activarRevision(reglasContacto);

btnEnviar.addEventListener("click", async () => {
    if (!revisarTodos(reglasContacto)) {
        mostrarAlerta("warning", "Revisa los campos marcados en rojo.");
        return;
    }
    const nombre = document.getElementById("txtNombre").value.trim();
    const correo = document.getElementById("txtCorreo").value.trim();
    const mensaje = document.getElementById("txtMensaje").value.trim();

    // Desactivado para no enviar dos veces
    btnEnviar.disabled = true;
    btnEnviar.innerText = "Enviando...";
    const respuesta = await llamarApi("POST", "/api/contacto", { nombre, correo, mensaje });
    btnEnviar.disabled = false;
    btnEnviar.innerText = "Enviar";

    if (respuesta.status === 201) {
        mostrarAlerta("success", `Gracias ${nombre}. ${respuesta.message}`);
        document.getElementById("txtNombre").value = "";
        document.getElementById("txtCorreo").value = "";
        document.getElementById("txtMensaje").value = "";
        limpiarMarcas(reglasContacto);
        return;
    }

    if (respuesta.status === 422) {
        let campos = [];
        if (Array.isArray(respuesta.data.detail)) {
            campos = respuesta.data.detail.map((d) => camposContacto[d.loc[d.loc.length - 1]]).filter((c) => c);
        }
        let texto = "El servidor rechazó los datos. Revisa el formulario.";
        if (campos.length > 0) {
            texto = "El servidor rechazó los datos. Revisa: " + campos.join(", ") + ".";
        }
        mostrarAlerta("warning", texto);
        return;
    }
    if (respuesta.status === 429) {
        mostrarAlerta("warning", "Enviaste demasiadas solicitudes. Espera un minuto e intenta de nuevo.");
        return;
    }
    if (respuesta.status === 0) {
        mostrarAlerta("danger", "No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.");
        return;
    }
    mostrarAlerta("danger", "El servicio de mensajes no está disponible en este momento. Intenta de nuevo en unos minutos.");
});

// ---- Barra lateral (el boton para colapsarla esta en comun.js) ----
// Marca la seccion visible (Gumshoe)
const spy = new Gumshoe("#navSecciones a", {
    offset: () => window.innerHeight / 2
});

// Centra la seccion elegida y en celular cierra el panel
document.querySelectorAll("#navSecciones .nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
        e.preventDefault();
        const seccion = document.querySelector(link.getAttribute("href"));
        let posicion = "center";
        if (seccion.offsetHeight > window.innerHeight) {
            posicion = "start";
        }
        seccion.scrollIntoView({ behavior: "smooth", block: posicion });

        const panel = bootstrap.Offcanvas.getInstance(sidebar);
        if (panel) {
            panel.hide();
        }
    });
});

// ---- Rebote al llegar al final de la pagina ----
// Formula de rubber band de iOS
const contenido = document.querySelector(".contenido");
const limiteRebote = 120;
let distanciaEstirada = 0;
let temporizadorRebote;

function alFinalDeLaPagina() {
    return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1;
}

function estirar(distancia) {
    distanciaEstirada = distanciaEstirada + distancia;
    const desplazamiento = (1 - 1 / (distanciaEstirada * 0.55 / limiteRebote + 1)) * limiteRebote;
    contenido.style.transition = "none";
    contenido.style.transform = "translateY(" + (-desplazamiento) + "px)";
}

function soltar() {
    distanciaEstirada = 0;
    contenido.style.transition = "transform 0.5s cubic-bezier(0.25, 1.4, 0.5, 1)";
    contenido.style.transform = "";
}

window.addEventListener("wheel", (e) => {
    if (e.deltaY <= 0 || !alFinalDeLaPagina() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }
    estirar(e.deltaY);
    clearTimeout(temporizadorRebote);
    temporizadorRebote = setTimeout(soltar, 150);
}, { passive: true });

// ---- Animaciones al hacer scroll (AOS) ----
// Va al final para animar tambien lo creado con JavaScript
AOS.init({
    once: true,
    duration: 600
});
