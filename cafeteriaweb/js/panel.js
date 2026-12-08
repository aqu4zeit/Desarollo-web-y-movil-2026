// ---- Panel del personal (F08) ----
const lblSaludo = document.getElementById("lblSaludo");
const avisoPanel = document.getElementById("avisoPanel");
const contenidoPanel = document.getElementById("contenidoPanel");

function mostrarAvisoPanel(texto, boton, href) {
    lblSaludo.innerText = "";
    document.getElementById("txtAvisoPanel").innerText = texto;
    const enlace = document.getElementById("lnkAvisoPanel");
    enlace.innerText = boton;
    enlace.setAttribute("href", href);
    avisoPanel.classList.remove("d-none");
    contenidoPanel.classList.add("d-none");
}

document.addEventListener("sesion", () => {
    if (sesion === null) {
        mostrarAvisoPanel("Ingresa con tu cuenta del personal.", "Ingresar", "index.html#ingresar");
        return;
    }
    if (tieneRol("cliente")) {
        mostrarAvisoPanel("Esta página es para el personal.", "Ir a mi cuenta", "mi-cuenta.html");
        return;
    }

    lblSaludo.innerText = "Hola, " + sesion.username + ".";
    avisoPanel.classList.add("d-none");
    contenidoPanel.classList.remove("d-none");

    // Solo las pestañas de sus roles; se abre la primera
    let primera = null;
    document.querySelectorAll("#tabsPanel button").forEach((boton) => {
        const permitida = boton.dataset.roles.split(",").some((rol) => tieneRol(rol));
        boton.classList.toggle("d-none", !permitida);
        if (permitida && primera === null) {
            primera = boton;
        }
    });
    if (primera !== null) {
        bootstrap.Tab.getOrCreateInstance(primera).show();
    }
});

// Cada pestaña carga sus datos al abrirse
const CARGAR_PESTANA = {
    "#tabVentas": () => cargarVentas(),
    "#tabDespacho": () => cargarOrdenes(),
    "#tabReportes": () => prepararReporte(),
    "#tabProductos": () => cargarProductos(),
    "#tabUsuarios": () => cargarUsuarios(),
    "#tabMensajes": () => cargarMensajes()
};
document.querySelectorAll("#tabsPanel button").forEach((boton) => {
    boton.addEventListener("shown.bs.tab", () => {
        CARGAR_PESTANA[boton.dataset.bsTarget]();
    });
});

// ---- Ayudas para las tablas ----
function filaAviso(tbody, columnas, texto) {
    tbody.innerHTML = "";
    const fila = document.createElement("tr");
    const celda = document.createElement("td");
    celda.setAttribute("colspan", columnas);
    celda.setAttribute("class", "aviso-catalogo");
    celda.innerText = texto;
    fila.appendChild(celda);
    tbody.appendChild(fila);
}

function celda(fila, texto, clase) {
    const td = document.createElement("td");
    if (clase) {
        td.setAttribute("class", clase);
    }
    td.innerText = texto;
    fila.appendChild(td);
    return td;
}

function boton(texto, alPresionar) {
    const btn = document.createElement("button");
    btn.setAttribute("type", "button");
    btn.setAttribute("class", "btn btn-sm btn-categoria me-1 mb-1");
    btn.innerText = texto;
    btn.addEventListener("click", () => {
        alPresionar(btn);
    });
    return btn;
}

function textoItems(items) {
    return items.map((i) => i.cantidad + " x " + i.nombre).join(", ");
}

// ---- Ventas (cajero) ----
const tablaVentas = document.getElementById("tablaVentas");

async function cargarVentas() {
    filaAviso(tablaVentas, 7, "Cargando ventas...");
    const respuesta = await llamarApi("GET", "/api/ventas?limit=50");
    if (respuesta.status !== 200) {
        filaAviso(tablaVentas, 7, "No pudimos cargar las ventas en este momento.");
        return;
    }
    if (respuesta.data.length === 0) {
        filaAviso(tablaVentas, 7, "Todavía no hay ventas.");
        return;
    }
    tablaVentas.innerHTML = "";
    respuesta.data.forEach((v) => {
        const fila = document.createElement("tr");
        celda(fila, "N° " + v.folio, "text-nowrap");
        celda(fila, fechaCorta(v.fecha), "text-nowrap");
        celda(fila, v.pedido_id, "text-nowrap");
        celda(fila, textoItems(v.items));
        celda(fila, formatoPrecio(v.total), "text-nowrap");
        celda(fila, v.anulada ? "Anulada" : "Vigente");
        const acciones = document.createElement("td");
        if (tieneRol("cajero") || tieneRol("admin")) {
            acciones.appendChild(boton("Reenviar boleta", (btn) => reenviarBoleta(v.folio, btn)));
        }
        fila.appendChild(acciones);
        tablaVentas.appendChild(fila);
    });
}

async function reenviarBoleta(folio, btn) {
    btn.disabled = true;
    const respuesta = await llamarApi("POST", "/api/boletas/" + folio + "/reenviar");
    btn.disabled = false;
    if (respuesta.status === 200) {
        mostrarMsg("msgVentas", "success", respuesta.message);
        return;
    }
    mostrarMsg("msgVentas", "danger", "No pudimos reenviar la boleta N° " + folio + " en este momento.");
}

document.getElementById("btnRecargarVentas").addEventListener("click", () => {
    mostrarMsg("msgVentas", "", "");
    cargarVentas();
});

// ---- Despacho (encargado de despacho) ----
const tablaOrdenes = document.getElementById("tablaOrdenes");
// Los mismos choferes que acepta el servicio de despacho
const CHOFERES = ["Chofer 1", "Chofer 2"];
const ESTADO_ORDEN = { pendiente: "Por preparar", en_preparacion: "En preparación", en_ruta: "En camino" };

async function cargarOrdenes() {
    filaAviso(tablaOrdenes, 6, "Cargando órdenes...");
    const respuesta = await llamarApi("GET", "/api/despacho/ordenes");
    if (respuesta.status !== 200) {
        filaAviso(tablaOrdenes, 6, "No pudimos cargar las órdenes en este momento.");
        return;
    }
    if (respuesta.data.length === 0) {
        filaAviso(tablaOrdenes, 6, "No hay órdenes por despachar.");
        return;
    }
    tablaOrdenes.innerHTML = "";
    respuesta.data.forEach((o) => {
        const fila = document.createElement("tr");
        celda(fila, o.numero);
        celda(fila, o.pedido_id, "text-nowrap");
        celda(fila, o.cliente.nombre + "\n" + o.cliente.direccion + ", " + o.cliente.comuna + "\n" + o.cliente.telefono);
        celda(fila, textoItems(o.items));
        let estado = ESTADO_ORDEN[o.estado] || o.estado;
        if (o.chofer) {
            estado = estado + " (" + o.chofer + ")";
        }
        celda(fila, estado);

        const acciones = document.createElement("td");
        // Solo el encargado de despacho cambia el estado; el dueño y el administrador solo miran
        if (tieneRol("despacho")) {
            agregarAccionesOrden(acciones, o);
        }
        acciones.appendChild(boton("Imprimir", () => imprimirOrden(o.pedido_id)));
        fila.appendChild(acciones);
        tablaOrdenes.appendChild(fila);
    });
}

function agregarAccionesOrden(acciones, orden) {
    if (orden.estado === "pendiente") {
        acciones.appendChild(boton("Preparar", (btn) => cambiarEstadoOrden(orden.pedido_id, "en_preparacion", null, btn)));
    }
    if (orden.estado === "en_preparacion") {
        const contenedor = document.createElement("div");
        contenedor.setAttribute("class", "mb-1");
        const select = document.createElement("select");
        select.setAttribute("class", "form-select form-select-sm");
        const opcion = document.createElement("option");
        opcion.value = "";
        opcion.innerText = "Elige un chofer";
        select.appendChild(opcion);
        CHOFERES.forEach((nombre) => {
            const op = document.createElement("option");
            op.value = nombre;
            op.innerText = nombre;
            select.appendChild(op);
        });
        select.addEventListener("change", () => {
            marcarCampo(select, "");
        });
        contenedor.appendChild(select);
        acciones.appendChild(contenedor);
        acciones.appendChild(boton("Enviar", (btn) => {
            if (!select.value) {
                marcarCampo(select, "Elige un chofer para enviar el pedido.");
                return;
            }
            cambiarEstadoOrden(orden.pedido_id, "en_ruta", select.value, btn);
        }));
    }
    if (orden.estado === "en_ruta") {
        acciones.appendChild(boton("Entregada", (btn) => cambiarEstadoOrden(orden.pedido_id, "entregada", null, btn)));
    }
}

async function cambiarEstadoOrden(pedidoId, estado, chofer, btn) {
    btn.disabled = true;
    const cuerpo = { estado: estado };
    if (chofer) {
        cuerpo.chofer = chofer;
    }
    const respuesta = await llamarApi("PATCH", "/api/despacho/ordenes/" + pedidoId + "/estado", cuerpo);
    btn.disabled = false;
    if (respuesta.status === 200) {
        mostrarMsg("msgOrdenes", "success", "Pedido " + pedidoId + ": " + (ESTADO_ORDEN[estado] || "Entregado") + ".");
        cargarOrdenes();
        return;
    }
    if (respuesta.status === 409) {
        mostrarMsg("msgOrdenes", "warning", "La orden del pedido " + pedidoId + " ya cambió de estado o el pedido fue anulado.");
        cargarOrdenes();
        return;
    }
    if (respuesta.status === 422) {
        mostrarMsg("msgOrdenes", "warning", respuesta.message || "Revisa los datos de la orden.");
        return;
    }
    mostrarMsg("msgOrdenes", "danger", "No pudimos actualizar la orden en este momento.");
}

// La orden imprimible viene como HTML del servicio de despacho
async function imprimirOrden(pedidoId) {
    let respuesta;
    try {
        respuesta = await fetch(API_URL + "/api/despacho/ordenes/" + pedidoId + "/imprimir", { credentials: "include" });
    } catch (error) {
        respuesta = null;
    }
    if (!respuesta || !respuesta.ok) {
        mostrarMsg("msgOrdenes", "danger", "No pudimos abrir la orden para imprimir.");
        return;
    }
    const html = await respuesta.text();
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const ventana = window.open(url);
    if (ventana) {
        ventana.addEventListener("load", () => ventana.print());
    }
}

document.getElementById("btnRecargarOrdenes").addEventListener("click", () => {
    mostrarMsg("msgOrdenes", "", "");
    cargarOrdenes();
});

// ---- Reportes (dueño): resumen de ventas por GraphQL ----
const txtDesde = document.getElementById("txtDesde");
const txtHasta = document.getElementById("txtHasta");
mascaraFecha(txtDesde);
mascaraFecha(txtHasta);

const CONSULTA_REPORTE = `query ($desde: String!, $hasta: String!) {
    resumenVentas(desde: $desde, hasta: $hasta) {
        cantidadVentas totalVendido ticketPromedio ventasAnuladas
        productos { nombre cantidad total }
    }
}`;

function fechaTexto(fecha) {
    return String(fecha.getDate()).padStart(2, "0") + "/" + String(fecha.getMonth() + 1).padStart(2, "0") + "/" + fecha.getFullYear();
}

const reglasReporte = {
    txtDesde: (v) => (fechaIso(v) ? "" : "Escribe una fecha que exista, como DD/MM/AAAA."),
    txtHasta: (v) => (fechaIso(v) ? "" : "Escribe una fecha que exista, como DD/MM/AAAA.")
};
activarRevision(reglasReporte);

// Por defecto: desde el primer día del mes hasta hoy
function prepararReporte() {
    if (txtDesde.value === "") {
        const hoy = new Date();
        txtDesde.value = fechaTexto(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
        txtHasta.value = fechaTexto(hoy);
    }
}

// Inicio o fin del dia en la hora local, en el formato ISO que pide el backend
function limiteDelDia(texto, finDelDia) {
    const partes = fechaIso(texto).split("-").map(Number);
    if (finDelDia) {
        return new Date(partes[0], partes[1] - 1, partes[2], 23, 59, 59).toISOString();
    }
    return new Date(partes[0], partes[1] - 1, partes[2], 0, 0, 0).toISOString();
}

document.getElementById("btnReporte").addEventListener("click", async () => {
    mostrarMsg("msgReporte", "", "");
    if (!revisarTodos(reglasReporte)) {
        return;
    }
    if (fechaIso(txtDesde.value) > fechaIso(txtHasta.value)) {
        marcarCampo(txtHasta, "Debe ser igual o posterior a la fecha Desde.");
        return;
    }

    const variables = { desde: limiteDelDia(txtDesde.value, false), hasta: limiteDelDia(txtHasta.value, true) };
    const respuesta = await llamarApi("POST", "/api/graphql", { query: CONSULTA_REPORTE, variables: variables });
    const datos = respuesta.data && respuesta.data.data && respuesta.data.data.resumenVentas;
    if (!datos) {
        let texto = "No pudimos generar el reporte en este momento.";
        if (respuesta.data && respuesta.data.errors && respuesta.data.errors.length > 0) {
            texto = respuesta.data.errors[0].message;
        }
        mostrarMsg("msgReporte", "warning", texto);
        document.getElementById("resultadoReporte").classList.add("d-none");
        return;
    }

    document.getElementById("repTotal").innerText = formatoPrecio(datos.totalVendido);
    document.getElementById("repCantidad").innerText = datos.cantidadVentas;
    document.getElementById("repTicket").innerText = formatoPrecio(datos.ticketPromedio);
    document.getElementById("repAnuladas").innerText = datos.ventasAnuladas;
    const tablaReporte = document.getElementById("tablaReporte");
    if (datos.productos.length === 0) {
        filaAviso(tablaReporte, 3, "No hubo ventas en este período.");
    } else {
        tablaReporte.innerHTML = "";
        datos.productos.slice().sort((a, b) => b.cantidad - a.cantidad).forEach((p) => {
            const fila = document.createElement("tr");
            celda(fila, p.nombre);
            celda(fila, p.cantidad);
            celda(fila, formatoPrecio(p.total));
            tablaReporte.appendChild(fila);
        });
    }
    document.getElementById("resultadoReporte").classList.remove("d-none");
});

// ---- Productos (dueño y administrador; el cajero solo el stock y si está activo) ----
const tablaProductos = document.getElementById("tablaProductos");
const formProducto = document.getElementById("formProducto");
const selProdCategoria = document.getElementById("selProdCategoria");
const btnGuardarProducto = document.getElementById("btnGuardarProducto");
const btnCancelarProducto = document.getElementById("btnCancelarProducto");
const CAMPOS_SIN_STOCK = ["txtProdNombre", "selProdCategoria", "txtProdDescripcion", "txtProdPrecio", "txtProdImagen", "chkProdDestacado"];
let categorias = [];
let productoEditando = null;

function soloStock() {
    return tieneRol("cajero") && !tieneRol("dueno") && !tieneRol("admin");
}

// El cajero no crea productos: el formulario aparece al presionar Editar
function ajustarFormProducto() {
    const cajero = soloStock();
    CAMPOS_SIN_STOCK.forEach((id) => {
        document.getElementById(id).disabled = cajero;
    });
    formProducto.classList.toggle("d-none", cajero && productoEditando === null);
}

const reglasProducto = {
    txtProdNombre: (v) => (v ? "" : "Escribe el nombre."),
    selProdCategoria: (v) => (v ? "" : "Elige una categoría."),
    txtProdDescripcion: (v) => (v ? "" : "Escribe una descripción."),
    txtProdPrecio: (v) => (/^\d+$/.test(v) && Number(v) > 0 && Number(v) <= 1000000 ? "" : "Escribe un precio entre 1 y 1.000.000, solo números."),
    txtProdStock: (v) => (/^\d+$/.test(v) && Number(v) <= 10000 ? "" : "Escribe un stock entre 0 y 10.000, solo números."),
    txtProdImagen: (v) => (v === "" || /^https?:\/\//.test(v) ? "" : "Debe ser una dirección que empiece con http:// o https://.")
};
activarRevision(reglasProducto);

// Campo de la pagina para cada dato que puede rechazar el backend (422)
const camposProducto = {
    nombre: "txtProdNombre", categoria_id: "selProdCategoria", descripcion: "txtProdDescripcion",
    precio: "txtProdPrecio", stock: "txtProdStock", imagen: "txtProdImagen"
};

async function cargarProductos() {
    ajustarFormProducto();
    filaAviso(tablaProductos, 6, "Cargando productos...");
    const respuestas = await Promise.all([
        llamarApi("GET", "/api/categorias"),
        llamarApi("GET", "/api/productos?incluir_inactivos=true&limit=200")
    ]);
    if (respuestas[0].status !== 200 || respuestas[1].status !== 200) {
        filaAviso(tablaProductos, 6, "No pudimos cargar los productos en este momento.");
        return;
    }
    categorias = respuestas[0].data;
    const elegida = selProdCategoria.value;
    selProdCategoria.innerHTML = "<option value=\"\">Elige una categoría</option>";
    categorias.forEach((c) => {
        const op = document.createElement("option");
        op.value = c.id;
        op.innerText = c.nombre;
        selProdCategoria.appendChild(op);
    });
    selProdCategoria.value = elegida;

    tablaProductos.innerHTML = "";
    respuestas[1].data.forEach((p) => {
        const fila = document.createElement("tr");
        celda(fila, p.nombre + (p.destacado ? " (destacado)" : ""));
        const categoria = categorias.find((c) => c.id === p.categoria_id);
        celda(fila, categoria ? categoria.nombre : "-");
        celda(fila, formatoPrecio(p.precio), "text-nowrap");
        celda(fila, p.stock);
        let estado = "En el menú";
        if (!p.activo) {
            estado = "Inactivo";
        } else if (p.stock === 0) {
            estado = "Agotado";
        }
        celda(fila, estado);
        const acciones = document.createElement("td");
        acciones.appendChild(boton("Editar", () => editarProducto(p)));
        fila.appendChild(acciones);
        tablaProductos.appendChild(fila);
    });
}

function limpiarProducto() {
    productoEditando = null;
    ["txtProdNombre", "txtProdDescripcion", "txtProdPrecio", "txtProdStock", "txtProdImagen"].forEach((id) => {
        document.getElementById(id).value = "";
    });
    selProdCategoria.value = "";
    document.getElementById("chkProdDestacado").checked = false;
    document.getElementById("chkProdActivo").checked = true;
    limpiarMarcas(reglasProducto);
    document.getElementById("tituloProducto").innerText = "Nuevo producto";
    btnGuardarProducto.innerText = "Agregar producto";
    btnCancelarProducto.classList.add("d-none");
    ajustarFormProducto();
}

function editarProducto(p) {
    limpiarProducto();
    productoEditando = p.id;
    document.getElementById("txtProdNombre").value = p.nombre;
    selProdCategoria.value = p.categoria_id;
    document.getElementById("txtProdDescripcion").value = p.descripcion;
    document.getElementById("txtProdPrecio").value = p.precio;
    document.getElementById("txtProdStock").value = p.stock;
    document.getElementById("txtProdImagen").value = p.imagen || "";
    document.getElementById("chkProdDestacado").checked = p.destacado;
    document.getElementById("chkProdActivo").checked = p.activo;
    document.getElementById("tituloProducto").innerText = "Editar: " + p.nombre;
    btnGuardarProducto.innerText = "Guardar cambios";
    btnCancelarProducto.classList.remove("d-none");
    ajustarFormProducto();
    mostrarMsg("msgProducto", "", "");
    document.getElementById("tituloProducto").scrollIntoView({ behavior: "smooth", block: "start" });
}

btnCancelarProducto.addEventListener("click", () => {
    limpiarProducto();
    mostrarMsg("msgProducto", "", "");
});

btnGuardarProducto.addEventListener("click", async () => {
    mostrarMsg("msgProducto", "", "");
    if (soloStock()) {
        guardarStock();
        return;
    }
    if (!revisarTodos(reglasProducto)) {
        mostrarMsg("msgProducto", "warning", "Revisa los campos marcados en rojo.");
        return;
    }
    const imagen = document.getElementById("txtProdImagen").value.trim();
    const datos = {
        categoria_id: Number(selProdCategoria.value),
        nombre: document.getElementById("txtProdNombre").value.trim(),
        descripcion: document.getElementById("txtProdDescripcion").value.trim(),
        precio: Number(document.getElementById("txtProdPrecio").value.trim()),
        stock: Number(document.getElementById("txtProdStock").value.trim()),
        destacado: document.getElementById("chkProdDestacado").checked,
        imagen: imagen === "" ? null : imagen,
        activo: document.getElementById("chkProdActivo").checked
    };

    btnGuardarProducto.disabled = true;
    let respuesta;
    if (productoEditando) {
        respuesta = await llamarApi("PUT", "/api/productos/" + productoEditando, datos);
    } else {
        respuesta = await llamarApi("POST", "/api/productos", datos);
    }
    btnGuardarProducto.disabled = false;

    if (respuesta.status === 200 || respuesta.status === 201) {
        const texto = productoEditando ? "Cambios guardados en " + datos.nombre + "." : datos.nombre + " se agregó al menú.";
        limpiarProducto();
        mostrarMsg("msgProducto", "success", texto);
        cargarProductos();
        return;
    }
    if (respuesta.status === 422 && respuesta.data && Array.isArray(respuesta.data.detail)) {
        respuesta.data.detail.forEach((d) => {
            const id = camposProducto[d.loc[d.loc.length - 1]];
            if (id) {
                marcarCampo(document.getElementById(id), "El servidor rechazó este dato.");
            }
        });
        mostrarMsg("msgProducto", "warning", "Revisa los campos marcados en rojo.");
        return;
    }
    mostrarMsg("msgProducto", "danger", "No pudimos guardar el producto en este momento.");
});

async function guardarStock() {
    if (!revisarTodos({ txtProdStock: reglasProducto.txtProdStock })) {
        mostrarMsg("msgProducto", "warning", "Revisa los campos marcados en rojo.");
        return;
    }
    const nombre = document.getElementById("txtProdNombre").value;
    const datos = {
        stock: Number(document.getElementById("txtProdStock").value.trim()),
        activo: document.getElementById("chkProdActivo").checked
    };
    btnGuardarProducto.disabled = true;
    const respuesta = await llamarApi("PATCH", "/api/productos/" + productoEditando + "/stock", datos);
    btnGuardarProducto.disabled = false;
    if (respuesta.status === 200) {
        limpiarProducto();
        mostrarMsg("msgProducto", "success", "Cambios guardados en " + nombre + ".");
        cargarProductos();
        return;
    }
    if (respuesta.status === 422) {
        marcarCampo(document.getElementById("txtProdStock"), "El servidor rechazó este dato.");
        mostrarMsg("msgProducto", "warning", "Revisa los campos marcados en rojo.");
        return;
    }
    mostrarMsg("msgProducto", "danger", "No pudimos guardar el producto en este momento.");
}

// ---- Usuarios (administrador) ----
const tablaUsuarios = document.getElementById("tablaUsuarios");
const btnGuardarUsuario = document.getElementById("btnGuardarUsuario");
const btnCancelarUsuario = document.getElementById("btnCancelarUsuario");
const checksRoles = document.querySelectorAll("#rolesUsuario input");
let usuarioEditando = null;

const NOMBRE_ROL = { cliente: "Cliente", cajero: "Cajero", despacho: "Despacho", dueno: "Dueño", admin: "Administrador" };

const reglasUsuario = {
    txtUsrCorreo: (v) => (correoValido(v) ? "" : "Escribe un correo válido, por ejemplo nombre@aroma.cl."),
    // Al editar no se cambia la clave
    txtUsrClave: (v) => (usuarioEditando || v.length >= 8 ? "" : "La clave debe tener al menos 8 caracteres.")
};
activarRevision(reglasUsuario);

async function cargarUsuarios() {
    filaAviso(tablaUsuarios, 4, "Cargando usuarios...");
    const respuesta = await llamarApi("GET", "/api/usuarios");
    if (respuesta.status !== 200) {
        filaAviso(tablaUsuarios, 4, "No pudimos cargar los usuarios en este momento.");
        return;
    }
    tablaUsuarios.innerHTML = "";
    // Primero el personal y despues los clientes, cada grupo con su titulo
    const personal = respuesta.data.filter((u) => !u.roles.includes("cliente"));
    const clientes = respuesta.data.filter((u) => u.roles.includes("cliente"));
    filaGrupo("Personal (" + personal.length + ")");
    personal.forEach(filaUsuario);
    if (clientes.length > 0) {
        filaGrupo("Clientes (" + clientes.length + ")");
        clientes.forEach(filaUsuario);
    }
}

function filaGrupo(texto) {
    const fila = document.createElement("tr");
    fila.setAttribute("class", "fila-grupo");
    const td = document.createElement("td");
    td.setAttribute("colspan", "4");
    td.innerText = texto;
    fila.appendChild(td);
    tablaUsuarios.appendChild(fila);
}

function filaUsuario(u) {
    const fila = document.createElement("tr");
    celda(fila, u.username);
    celda(fila, u.roles.map((r) => NOMBRE_ROL[r] || r).join(", "));
    celda(fila, u.activo ? "Activo" : "Inactivo");
    const acciones = document.createElement("td");
    if (!u.roles.includes("cliente")) {
        acciones.appendChild(boton("Editar", () => editarUsuario(u)));
    }
    fila.appendChild(acciones);
    tablaUsuarios.appendChild(fila);
}

function limpiarUsuario() {
    usuarioEditando = null;
    const correo = document.getElementById("txtUsrCorreo");
    const clave = document.getElementById("txtUsrClave");
    correo.value = "";
    correo.disabled = false;
    clave.value = "";
    clave.disabled = false;
    checksRoles.forEach((c) => {
        c.checked = false;
    });
    document.getElementById("chkUsrActivo").checked = true;
    limpiarMarcas(reglasUsuario);
    document.getElementById("tituloUsuario").innerText = "Nuevo usuario del personal";
    btnGuardarUsuario.innerText = "Crear usuario";
    btnCancelarUsuario.classList.add("d-none");
}

function editarUsuario(u) {
    limpiarUsuario();
    usuarioEditando = u.id;
    const correo = document.getElementById("txtUsrCorreo");
    correo.value = u.username;
    correo.disabled = true;
    document.getElementById("txtUsrClave").disabled = true;
    checksRoles.forEach((c) => {
        c.checked = u.roles.includes(c.value);
    });
    document.getElementById("chkUsrActivo").checked = u.activo;
    document.getElementById("tituloUsuario").innerText = "Editar: " + u.username;
    btnGuardarUsuario.innerText = "Guardar cambios";
    btnCancelarUsuario.classList.remove("d-none");
    mostrarMsg("msgUsuario", "", "");
}

btnCancelarUsuario.addEventListener("click", () => {
    limpiarUsuario();
    mostrarMsg("msgUsuario", "", "");
});

btnGuardarUsuario.addEventListener("click", async () => {
    mostrarMsg("msgUsuario", "", "");
    const roles = [...checksRoles].filter((c) => c.checked).map((c) => c.value);
    if (!revisarTodos(reglasUsuario)) {
        return;
    }
    if (roles.length === 0) {
        mostrarMsg("msgUsuario", "warning", "Elige al menos un perfil.");
        return;
    }
    const activo = document.getElementById("chkUsrActivo").checked;

    btnGuardarUsuario.disabled = true;
    let respuesta;
    if (usuarioEditando) {
        respuesta = await llamarApi("PUT", "/api/usuarios/" + usuarioEditando, { roles: roles, activo: activo });
    } else {
        respuesta = await llamarApi("POST", "/api/usuarios", {
            username: document.getElementById("txtUsrCorreo").value.trim().toLowerCase(),
            password: document.getElementById("txtUsrClave").value,
            roles: roles,
            activo: activo
        });
    }
    btnGuardarUsuario.disabled = false;

    if (respuesta.status === 200 || respuesta.status === 201) {
        const texto = usuarioEditando ? "Cambios guardados. Si tenía una sesión abierta, debe ingresar de nuevo." : "Usuario " + respuesta.data.username + " creado.";
        limpiarUsuario();
        mostrarMsg("msgUsuario", "success", texto);
        cargarUsuarios();
        return;
    }
    if (respuesta.status === 409) {
        if (usuarioEditando) {
            mostrarMsg("msgUsuario", "warning", "No puedes quitarte tu propio acceso de administrador.");
        } else {
            marcarCampo(document.getElementById("txtUsrCorreo"), "Ya existe un usuario con este correo.");
        }
        return;
    }
    if (respuesta.status === 422) {
        mostrarMsg("msgUsuario", "warning", "El servidor rechazó los datos. Revisa el correo, la clave y los perfiles.");
        return;
    }
    mostrarMsg("msgUsuario", "danger", "No pudimos guardar el usuario en este momento.");
});

// ---- Mensajes de contacto (cajero, dueño y administrador) ----
const tablaMensajes = document.getElementById("tablaMensajes");
const modalResponder = document.getElementById("modalResponder");
const btnResponder = document.getElementById("btnResponder");
let mensajeRespondiendo = null;

const reglasResponder = {
    txtRespuesta: (v) => {
        if (v === "") {
            return "Escribe la respuesta.";
        }
        return v.length >= 5 ? "" : "La respuesta debe tener al menos 5 caracteres.";
    }
};
activarRevision(reglasResponder);

async function cargarMensajes() {
    filaAviso(tablaMensajes, 5, "Cargando mensajes...");
    const respuesta = await llamarApi("GET", "/api/contacto");
    if (respuesta.status !== 200) {
        filaAviso(tablaMensajes, 5, "No pudimos cargar los mensajes en este momento.");
        return;
    }
    if (respuesta.data.length === 0) {
        filaAviso(tablaMensajes, 5, "No hay mensajes.");
        return;
    }
    tablaMensajes.innerHTML = "";
    respuesta.data.forEach((m) => {
        const fila = document.createElement("tr");
        celda(fila, fechaCorta(m.fecha), "text-nowrap");
        celda(fila, m.nombre);
        celda(fila, m.correo);
        celda(fila, m.mensaje);
        if (m.respondido) {
            celda(fila, "Respondido " + fechaCorta(m.respondido), "text-nowrap");
        } else {
            const acciones = document.createElement("td");
            acciones.appendChild(boton("Responder", () => abrirResponder(m)));
            fila.appendChild(acciones);
        }
        tablaMensajes.appendChild(fila);
    });
}

function abrirResponder(m) {
    mensajeRespondiendo = m;
    document.getElementById("tituloResponder").innerText = "Responder a " + m.nombre;
    document.getElementById("txtMensajeOriginal").innerText = m.mensaje;
    document.getElementById("txtRespuesta").value = "";
    limpiarMarcas(reglasResponder);
    mostrarMsg("msgResponder", "", "");
    bootstrap.Modal.getOrCreateInstance(modalResponder).show();
}

btnResponder.addEventListener("click", async () => {
    mostrarMsg("msgResponder", "", "");
    if (!revisarTodos(reglasResponder)) {
        return;
    }
    const texto = document.getElementById("txtRespuesta").value.trim();

    btnResponder.disabled = true;
    btnResponder.innerText = "Enviando...";
    const respuesta = await llamarApi("POST", "/api/contacto/" + mensajeRespondiendo.id + "/responder", { respuesta: texto });
    btnResponder.disabled = false;
    btnResponder.innerText = "Enviar respuesta";

    if (respuesta.status === 200) {
        bootstrap.Modal.getOrCreateInstance(modalResponder).hide();
        mostrarMsg("msgMensajes", "success", "Respuesta enviada a " + mensajeRespondiendo.correo + ".");
        cargarMensajes();
        return;
    }
    if (respuesta.status === 422) {
        marcarCampo(document.getElementById("txtRespuesta"), "El servidor rechazó este dato.");
        return;
    }
    mostrarMsg("msgResponder", "danger", "No pudimos enviar la respuesta en este momento.");
});

document.getElementById("btnRecargarMensajes").addEventListener("click", () => {
    mostrarMsg("msgMensajes", "", "");
    cargarMensajes();
});
