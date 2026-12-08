// ---- Mi cuenta (F07) ----
const lblSaludo = document.getElementById("lblSaludo");
const avisoCuenta = document.getElementById("avisoCuenta");
const contenidoCuenta = document.getElementById("contenidoCuenta");
let cuentaCargada = false;

function mostrarAvisoCuenta(texto, boton, href) {
    lblSaludo.innerText = "";
    document.getElementById("txtAvisoCuenta").innerText = texto;
    const enlace = document.getElementById("lnkAvisoCuenta");
    enlace.innerText = boton;
    enlace.setAttribute("href", href);
    avisoCuenta.classList.remove("d-none");
    contenidoCuenta.classList.add("d-none");
    resultadoPago.classList.add("d-none");
    cuentaCargada = false;
}

document.addEventListener("sesion", () => {
    if (sesion === null) {
        mostrarAvisoCuenta("Ingresa para ver tus pedidos y tus datos.", "Ingresar", "index.html#ingresar");
        return;
    }
    if (!tieneRol("cliente")) {
        mostrarAvisoCuenta("Esta página es para clientes. El personal usa el panel.", "Ir al panel", "panel.html");
        return;
    }
    lblSaludo.innerText = "Hola, " + sesion.username + ".";
    avisoCuenta.classList.add("d-none");
    contenidoCuenta.classList.remove("d-none");
    if (!cuentaCargada) {
        cuentaCargada = true;
        mostrarResultadoPago();
        cargarPedidos();
        cargarPerfil();
    }
});

// Abre la pasarela de pago de un pedido pendiente (la pasarela vuelve a esta pagina)
async function pagarPedido(pedidoId, boton, idMsg) {
    boton.disabled = true;
    boton.innerText = "Abriendo el pago...";
    const pago = await llamarApi("POST", "/api/pagos", { pedido_id: pedidoId });
    if (pago.status === 201 && pago.data.url_pago) {
        location.href = pago.data.url_pago;
        return;
    }
    boton.disabled = false;
    boton.innerText = "Pagar";
    if (pago.status === 409) {
        mostrarMsg(idMsg, "warning", "El pedido " + pedidoId + " ya no está pendiente de pago.");
        cargarPedidos();
        return;
    }
    mostrarMsg(idMsg, "danger", "No pudimos abrir el pago en este momento. Intenta de nuevo en unos minutos.");
}

// ---- Resultado del pago (F06) ----
// La pasarela de pago devuelve a esta pagina con ?pedido=PED-XXXXXXXX
const resultadoPago = document.getElementById("resultadoPago");
const btnPagarAhora = document.getElementById("btnPagarAhora");
const pedidoDelPago = new URLSearchParams(location.search).get("pedido");

const ESTADOS_PAGADOS = ["pagado", "en_preparacion", "en_despacho", "entregado"];

async function mostrarResultadoPago() {
    if (!pedidoDelPago || !/^PED-[0-9A-F]{8}$/.test(pedidoDelPago)) {
        return;
    }
    resultadoPago.classList.remove("d-none");
    mostrarMsg("msgPago", "info", "Revisando el pago...");

    const respuesta = await llamarApi("GET", "/api/pedidos/" + pedidoDelPago);
    if (respuesta.status === 404) {
        mostrarMsg("msgPago", "warning", "No encontramos ese pedido.");
        return;
    }
    if (respuesta.status !== 200) {
        mostrarMsg("msgPago", "danger", "No pudimos revisar el pedido en este momento. Recarga la página en unos minutos.");
        return;
    }

    const pedido = respuesta.data;
    const resumen = "Tu pedido " + pedido.id + " por " + formatoPrecio(pedido.total);
    if (ESTADOS_PAGADOS.includes(pedido.estado)) {
        mostrarMsg("msgPago", "success", "¡Pago aprobado! " + resumen + " está pagado. Te enviamos la boleta N° " +
            pedido.folio_boleta + " a " + pedido.cliente.correo + ".");
        return;
    }
    if (pedido.estado === "pendiente_pago") {
        mostrarMsg("msgPago", "warning", "El pago no se completó. " + resumen + " sigue pendiente de pago.");
        btnPagarAhora.classList.remove("d-none");
        return;
    }
    mostrarMsg("msgPago", "info", resumen + " está anulado.");
}

btnPagarAhora.addEventListener("click", () => {
    pagarPedido(pedidoDelPago, btnPagarAhora, "msgPago");
});

// ---- Mis pedidos (GraphQL: pedido, pago y despacho en una sola consulta) ----
const tablaPedidos = document.getElementById("tablaPedidos");

const CONSULTA_PEDIDOS = `query {
    misPedidos(primeros: 20) {
        id estado total creado
        pago { estado folioBoleta }
        despacho { estado chofer }
    }
}`;

const ESTADO_PEDIDO = {
    pendiente_pago: "Pendiente de pago", pagado: "Pagado", en_preparacion: "En preparación",
    en_despacho: "En camino", entregado: "Entregado", anulado: "Anulado"
};
const ESTADO_PAGO = { iniciado: "En proceso", aprobado: "Aprobado", rechazado: "Rechazado", reembolsado: "Devuelto" };
const ESTADO_DESPACHO = {
    pendiente: "Por preparar", en_preparacion: "En preparación", en_ruta: "En camino",
    entregada: "Entregado", anulada: "Cancelado"
};

function filaAviso(texto) {
    tablaPedidos.innerHTML = "";
    const fila = document.createElement("tr");
    const celda = document.createElement("td");
    celda.setAttribute("colspan", "7");
    celda.setAttribute("class", "aviso-catalogo");
    celda.innerText = texto;
    fila.appendChild(celda);
    tablaPedidos.appendChild(fila);
    return celda;
}

function celdaTexto(fila, texto) {
    const celda = document.createElement("td");
    celda.setAttribute("class", "text-nowrap");
    celda.innerText = texto;
    fila.appendChild(celda);
    return celda;
}

function botonAccion(texto, alPresionar) {
    const btn = document.createElement("button");
    btn.setAttribute("type", "button");
    btn.setAttribute("class", "btn btn-sm btn-categoria me-1 mb-1");
    btn.innerText = texto;
    btn.addEventListener("click", () => {
        alPresionar(btn);
    });
    return btn;
}

async function cargarPedidos() {
    mostrarMsg("msgPedidos", "", "");
    filaAviso("Cargando tus pedidos...");
    const respuesta = await llamarApi("POST", "/api/graphql", { query: CONSULTA_PEDIDOS });
    const datos = respuesta.data && respuesta.data.data;
    if (respuesta.status !== 200 || !datos || !datos.misPedidos) {
        const celda = filaAviso("No pudimos cargar tus pedidos en este momento. ");
        const reintentar = botonAccion("Reintentar", cargarPedidos);
        celda.appendChild(reintentar);
        return;
    }

    // Si un servicio no respondio, GraphQL entrega lo demas y avisa del campo que falto
    // El path del error dice que pedido fallo, por ejemplo ["misPedidos", 1, "pago"]
    const errores = respuesta.data.errors || [];
    const pagosFallidos = errores.filter((e) => e.path && e.path.includes("pago")).map((e) => e.path[1]);
    if (pagosFallidos.length > 0) {
        mostrarMsg("msgPedidos", "warning", "No pudimos consultar el estado del pago en este momento. Lo demás está al día.");
    }

    const pedidos = datos.misPedidos;
    if (pedidos.length === 0) {
        const celda = filaAviso("Todavía no tienes pedidos. ");
        const enlace = document.createElement("a");
        enlace.setAttribute("href", "index.html#menu");
        enlace.innerText = "Ver el menú";
        celda.appendChild(enlace);
        return;
    }

    tablaPedidos.innerHTML = "";
    pedidos.forEach((p, indice) => {
        const fila = document.createElement("tr");
        celdaTexto(fila, p.id);
        celdaTexto(fila, fechaCorta(p.creado));
        celdaTexto(fila, formatoPrecio(p.total));
        celdaTexto(fila, ESTADO_PEDIDO[p.estado] || p.estado);

        let pago = "-";
        if (p.pago) {
            pago = ESTADO_PAGO[p.pago.estado] || p.pago.estado;
        } else if (pagosFallidos.includes(indice)) {
            pago = "No disponible";
        }
        celdaTexto(fila, pago);

        let despacho = "-";
        if (p.despacho) {
            despacho = ESTADO_DESPACHO[p.despacho.estado] || p.despacho.estado;
            if (p.despacho.chofer) {
                despacho = despacho + " (" + p.despacho.chofer + ")";
            }
        }
        celdaTexto(fila, despacho);

        const acciones = document.createElement("td");
        if (p.pago && p.pago.folioBoleta) {
            acciones.appendChild(botonAccion("Boleta", () => verBoleta(p.id)));
        }
        if (p.estado === "pendiente_pago") {
            acciones.appendChild(botonAccion("Pagar", (btn) => pagarPedido(p.id, btn, "msgPedidos")));
        }
        if (p.estado === "pendiente_pago" || p.estado === "pagado") {
            acciones.appendChild(botonAccion("Anular", () => abrirAnular(p)));
        }
        fila.appendChild(acciones);
        tablaPedidos.appendChild(fila);
    });
}

// ---- Boleta ----
const modalBoleta = document.getElementById("modalBoleta");
const cuerpoBoleta = document.getElementById("cuerpoBoleta");

function lineaBoleta(contenedor, izquierda, derecha, clase) {
    const linea = document.createElement("div");
    linea.setAttribute("class", "d-flex justify-content-between " + (clase || ""));
    const a = document.createElement("span");
    a.innerText = izquierda;
    const b = document.createElement("span");
    b.innerText = derecha;
    linea.appendChild(a);
    linea.appendChild(b);
    contenedor.appendChild(linea);
}

async function verBoleta(pedidoId) {
    document.getElementById("tituloBoleta").innerText = "Boleta";
    cuerpoBoleta.innerHTML = "";
    cuerpoBoleta.innerText = "Cargando la boleta...";
    bootstrap.Modal.getOrCreateInstance(modalBoleta).show();

    const respuesta = await llamarApi("GET", "/api/boletas/pedido/" + pedidoId);
    if (respuesta.status === 404) {
        cuerpoBoleta.innerText = "Este pedido no tiene boleta.";
        return;
    }
    if (respuesta.status !== 200) {
        cuerpoBoleta.innerText = "No pudimos cargar la boleta en este momento.";
        return;
    }

    const b = respuesta.data;
    document.getElementById("tituloBoleta").innerText = "Boleta N° " + b.folio;
    cuerpoBoleta.innerHTML = "";
    if (b.anulada) {
        const etiqueta = document.createElement("span");
        etiqueta.setAttribute("class", "badge etiqueta-agotado mb-3");
        etiqueta.innerText = "Anulada: el pago fue devuelto";
        cuerpoBoleta.appendChild(etiqueta);
    }
    lineaBoleta(cuerpoBoleta, "Pedido", b.pedido_id);
    lineaBoleta(cuerpoBoleta, "Fecha", fechaCorta(b.fecha));
    lineaBoleta(cuerpoBoleta, "Cliente", b.cliente.nombre, "mb-3");
    b.items.forEach((i) => {
        lineaBoleta(cuerpoBoleta, i.cantidad + " x " + i.nombre, formatoPrecio(i.subtotal));
    });
    cuerpoBoleta.appendChild(document.createElement("hr"));
    lineaBoleta(cuerpoBoleta, "Neto", formatoPrecio(b.neto));
    lineaBoleta(cuerpoBoleta, "IVA (19%)", formatoPrecio(b.iva));
    lineaBoleta(cuerpoBoleta, "Total", formatoPrecio(b.total), "fw-bold");
}

// ---- Anular un pedido ----
const modalAnular = document.getElementById("modalAnular");
const btnAnular = document.getElementById("btnAnular");
let pedidoAnular = null;

const reglasAnular = {
    txtMotivo: (v) => {
        if (!v) {
            return "Escribe el motivo.";
        }
        return v.length >= 5 ? "" : "El motivo debe tener al menos 5 caracteres.";
    }
};
activarRevision(reglasAnular);

function abrirAnular(pedido) {
    pedidoAnular = pedido;
    document.getElementById("tituloAnular").innerText = "Anular pedido " + pedido.id;
    let texto = "El pedido se anula y los productos vuelven al menú.";
    if (pedido.estado === "pagado") {
        texto = "El pedido se anula, los productos vuelven al menú y te devolvemos el pago de " + formatoPrecio(pedido.total) + ".";
    }
    document.getElementById("txtAnular").innerText = texto;
    document.getElementById("txtMotivo").value = "";
    limpiarMarcas(reglasAnular);
    mostrarMsg("msgAnular", "", "");
    bootstrap.Modal.getOrCreateInstance(modalAnular).show();
}

btnAnular.addEventListener("click", async () => {
    mostrarMsg("msgAnular", "", "");
    if (!revisarTodos(reglasAnular)) {
        return;
    }
    const motivo = document.getElementById("txtMotivo").value.trim();

    btnAnular.disabled = true;
    btnAnular.innerText = "Anulando...";
    const respuesta = await llamarApi("POST", "/api/pedidos/" + pedidoAnular.id + "/anular", { motivo: motivo });
    btnAnular.disabled = false;
    btnAnular.innerText = "Anular pedido";

    if (respuesta.status === 200) {
        bootstrap.Modal.getOrCreateInstance(modalAnular).hide();
        await cargarPedidos();
        let texto = "Pedido " + pedidoAnular.id + " anulado.";
        if (pedidoAnular.estado === "pagado") {
            texto = texto + " Te devolvimos el pago.";
        }
        mostrarMsg("msgPedidos", "success", texto);
        return;
    }
    if (respuesta.status === 409) {
        mostrarMsg("msgAnular", "warning", "Este pedido ya no se puede anular porque ya se está preparando o fue despachado.");
        cargarPedidos();
        return;
    }
    if (respuesta.status === 502) {
        mostrarMsg("msgAnular", "danger", "No pudimos devolver el pago, así que el pedido sigue pagado. Intenta de nuevo en unos minutos.");
        return;
    }
    if (respuesta.status === 404) {
        mostrarMsg("msgAnular", "warning", "No encontramos ese pedido.");
        return;
    }
    mostrarMsg("msgAnular", "danger", "No pudimos anular el pedido en este momento. Intenta de nuevo en unos minutos.");
});

// ---- Mis datos ----
const formPerfil = document.getElementById("formPerfil");
const btnGuardarPerfil = document.getElementById("btnGuardarPerfil");
const chkPromociones = document.getElementById("chkPerfilPromociones");

function largoPerfil(nombre, minimo) {
    return (v) => {
        if (!v) {
            return "Escribe tu " + nombre + ".";
        }
        return v.length >= minimo ? "" : "Debe tener al menos " + minimo + " caracteres.";
    };
}

const reglasPerfil = {
    txtPerfilNombre: largoPerfil("nombre", 3),
    txtPerfilTelefono: (v) => (/^\+569\d{8}$/.test(v) ? "" : "Debe tener el formato +569 y 8 números."),
    txtPerfilDireccion: largoPerfil("dirección", 3),
    selPerfilRegion: (v) => (v ? "" : "Elige tu región."),
    selPerfilProvincia: (v) => (v ? "" : "Elige tu provincia."),
    selPerfilComuna: (v) => (v ? "" : "Elige tu comuna.")
};
activarTerritorio("selPerfilRegion", "selPerfilProvincia", "selPerfilComuna");
activarRevision(reglasPerfil);

// Campo de la pagina para cada dato que puede rechazar el backend (422)
const camposPerfil = {
    nombre: "txtPerfilNombre", telefono: "txtPerfilTelefono", direccion: "txtPerfilDireccion",
    region: "selPerfilRegion", provincia: "selPerfilProvincia", comuna: "selPerfilComuna"
};

function llenarPerfil(perfil) {
    document.getElementById("lblCorreoRun").innerText = "Correo: " + perfil.correo + " · RUN: " + perfil.run;
    ["nombre", "telefono", "direccion"].forEach((dato) => {
        document.getElementById(camposPerfil[dato]).value = perfil[dato];
    });
    elegirTerritorio("selPerfilRegion", "selPerfilProvincia", "selPerfilComuna", perfil);
    chkPromociones.checked = perfil.promociones;
}

async function cargarPerfil() {
    mostrarMsg("msgPerfil", "", "");
    const respuesta = await llamarApi("GET", "/api/clientes/me");
    if (respuesta.status !== 200) {
        mostrarMsg("msgPerfil", "danger", "No pudimos cargar tus datos en este momento.");
        return;
    }
    llenarPerfil(respuesta.data);
    formPerfil.disabled = false;
}

btnGuardarPerfil.addEventListener("click", async () => {
    mostrarMsg("msgPerfil", "", "");
    if (!revisarTodos(reglasPerfil)) {
        mostrarMsg("msgPerfil", "warning", "Revisa los campos marcados en rojo.");
        return;
    }
    const datos = {};
    Object.keys(camposPerfil).forEach((dato) => {
        datos[dato] = document.getElementById(camposPerfil[dato]).value.trim();
    });

    btnGuardarPerfil.disabled = true;
    btnGuardarPerfil.innerText = "Guardando...";
    const respuesta = await llamarApi("PUT", "/api/clientes/me", datos);
    btnGuardarPerfil.disabled = false;
    btnGuardarPerfil.innerText = "Guardar cambios";

    if (respuesta.status === 200) {
        llenarPerfil(respuesta.data);
        mostrarMsg("msgPerfil", "success", "Tus datos se guardaron.");
        return;
    }
    if (respuesta.status === 422 && respuesta.data && Array.isArray(respuesta.data.detail)) {
        respuesta.data.detail.forEach((d) => {
            const id = camposPerfil[d.loc[d.loc.length - 1]];
            if (id) {
                marcarCampo(document.getElementById(id), "El servidor rechazó este dato.");
            }
        });
        mostrarMsg("msgPerfil", "warning", "Revisa los campos marcados en rojo.");
        return;
    }
    if (respuesta.status === 401) {
        await cargarSesion();
        return;
    }
    mostrarMsg("msgPerfil", "danger", "No pudimos guardar tus datos en este momento.");
});

// La casilla se guarda apenas se marca o desmarca
chkPromociones.addEventListener("change", async () => {
    const quiere = chkPromociones.checked;
    chkPromociones.disabled = true;
    const respuesta = await llamarApi("PATCH", "/api/clientes/me/promociones", { promociones: quiere });
    chkPromociones.disabled = false;

    if (respuesta.status === 200) {
        if (quiere) {
            mostrarMsg("msgPromociones", "success", "Te enviaremos nuestras promociones a " + respuesta.data.correo + ".");
        } else {
            mostrarMsg("msgPromociones", "success", "Ya no recibirás promociones.");
        }
        return;
    }
    chkPromociones.checked = !quiere;
    mostrarMsg("msgPromociones", "danger", "No pudimos guardar tu preferencia en este momento.");
});
