// ---- Conexion con el backend ----
const API_URL = "https://localhost:8000";

// Devuelve {status, message, data}; status 0 si el gateway no responde
async function llamarApi(metodo, ruta, cuerpo, cabeceras) {
    const opciones = { method: metodo, credentials: "include", headers: Object.assign({}, cabeceras) };
    if (cuerpo !== undefined) {
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = JSON.stringify(cuerpo);
    }

    let respuesta;
    try {
        respuesta = await fetch(API_URL + ruta, opciones);
    } catch (error) {
        console.log(metodo, ruta, "-> sin respuesta del gateway");
        return { status: 0, message: "Sin conexión con el servidor", data: null };
    }

    const correlacion = respuesta.headers.get("X-Correlation-Id");
    console.log(metodo, ruta, "->", respuesta.status, "correlacion:", correlacion);

    let data = null;
    try {
        data = await respuesta.json();
    } catch (error) {
        data = null;
    }
    let message = "";
    if (data && data.message) {
        message = data.message;
    } else if (data && typeof data.detail === "string") {
        message = data.detail;
    }
    return { status: respuesta.status, message: message, data: data };
}

function formatoPrecio(precio) {
    return "$" + precio.toLocaleString("es-CL");
}

// 29-11-2026 17:41
function fechaCorta(iso) {
    return new Date(iso).toLocaleString("es-CL", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false
    });
}

// ---- Validaciones (mismas reglas que el backend) ----
function correoValido(correo) {
    return /^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(correo);
}

// RUN chileno con digito verificador (modulo 11)
function runValido(run) {
    if (!/^\d{7,8}-[\dkK]$/.test(run)) {
        return false;
    }
    const partes = run.split("-");
    let suma = 0;
    let multiplo = 2;
    for (let i = partes[0].length - 1; i >= 0; i--) {
        suma = suma + Number(partes[0][i]) * multiplo;
        multiplo = multiplo === 7 ? 2 : multiplo + 1;
    }
    const resto = 11 - (suma % 11);
    let esperado = String(resto);
    if (resto === 11) {
        esperado = "0";
    } else if (resto === 10) {
        esperado = "K";
    }
    return partes[1].toUpperCase() === esperado;
}

// Fecha DD/MM/AAAA -> AAAA-MM-DD (formato del backend); "" si no existe
function fechaIso(texto) {
    const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
    if (!partes) {
        return "";
    }
    const dia = Number(partes[1]);
    const mes = Number(partes[2]);
    const anio = Number(partes[3]);
    const fecha = new Date(anio, mes - 1, dia);
    // Descarta fechas como 31/02
    if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) {
        return "";
    }
    return partes[3] + "-" + partes[2] + "-" + partes[1];
}

// Las barras de la fecha se ponen solas: 15081995 -> 15/08/1995
function mascaraFecha(campo) {
    campo.addEventListener("input", (e) => {
        if (e.inputType && e.inputType.startsWith("delete")) {
            return;
        }
        const numeros = campo.value.replace(/\D/g, "").slice(0, 8);
        let texto = numeros.slice(0, 2);
        if (numeros.length > 2) {
            texto = texto + "/" + numeros.slice(2, 4);
        }
        if (numeros.length > 4) {
            texto = texto + "/" + numeros.slice(4);
        }
        campo.value = texto;
    });
}

// ---- Revision de cada campo al terminar de escribirlo ----
// reglas: { idCampo: funcion(valor) que devuelve "" o el mensaje de error }
function marcarCampo(campo, error) {
    campo.classList.toggle("is-invalid", error !== "");
    let aviso = campo.parentElement.querySelector(".invalid-feedback");
    if (!aviso) {
        aviso = document.createElement("div");
        aviso.setAttribute("class", "invalid-feedback");
        campo.parentElement.appendChild(aviso);
    }
    aviso.innerText = error;
}

function revisarCampo(reglas, id) {
    const campo = document.getElementById(id);
    const error = reglas[id](campo.value.trim());
    marcarCampo(campo, error);
    return error === "";
}

function activarRevision(reglas) {
    Object.keys(reglas).forEach((id) => {
        const campo = document.getElementById(id);
        // Al salir del campo se revisa; mientras se corrige, el aviso se actualiza
        campo.addEventListener("blur", () => {
            if (campo.value !== "" || campo.classList.contains("is-invalid")) {
                revisarCampo(reglas, id);
            }
        });
        campo.addEventListener("input", () => {
            if (campo.classList.contains("is-invalid")) {
                revisarCampo(reglas, id);
            }
        });
        campo.addEventListener("change", () => {
            revisarCampo(reglas, id);
        });
    });
}

// Revisa todos; deja el cursor en el primero con error
function revisarTodos(reglas) {
    let primero = null;
    Object.keys(reglas).forEach((id) => {
        if (!revisarCampo(reglas, id) && primero === null) {
            primero = document.getElementById(id);
        }
    });
    if (primero !== null) {
        primero.focus();
    }
    return primero === null;
}

function limpiarMarcas(reglas) {
    Object.keys(reglas).forEach((id) => {
        marcarCampo(document.getElementById(id), "");
    });
}

// ---- Sesion ----
// La sesion es una cookie HttpOnly: la pagina no la lee, le pregunta al gateway
let sesion = null;

function tieneRol(rol) {
    return sesion !== null && sesion.roles.includes(rol);
}

async function cargarSesion() {
    const respuesta = await llamarApi("GET", "/auth/me");
    if (respuesta.status === 200) {
        sesion = respuesta.data;
    } else {
        sesion = null;
    }
    pintarCuenta();
    document.dispatchEvent(new CustomEvent("sesion"));
    return sesion;
}

function crearItemCuenta(icono, texto, href) {
    const item = document.createElement("li");
    item.setAttribute("class", "nav-item");

    const enlace = document.createElement("a");
    enlace.setAttribute("class", "nav-link");
    enlace.setAttribute("href", href);
    enlace.setAttribute("title", texto);

    const i = document.createElement("i");
    i.setAttribute("class", "fa " + icono + " fa-fw");
    const span = document.createElement("span");
    span.innerText = texto;

    enlace.appendChild(i);
    enlace.appendChild(span);
    item.appendChild(enlace);
    return { item: item, enlace: enlace };
}

// Barra lateral: "Ingresar" sin sesion; "Mi cuenta" o "Panel" y "Salir" con sesion
function pintarCuenta() {
    const navCuenta = document.getElementById("navCuenta");
    if (!navCuenta) {
        return;
    }
    navCuenta.innerHTML = "";

    if (sesion === null) {
        const ingresar = crearItemCuenta("fa-sign-in", "Ingresar", "#");
        ingresar.enlace.addEventListener("click", (e) => {
            e.preventDefault();
            abrirIngresar("");
        });
        navCuenta.appendChild(ingresar.item);
        return;
    }

    if (tieneRol("cliente")) {
        navCuenta.appendChild(crearItemCuenta("fa-user", "Mi cuenta", "mi-cuenta.html").item);
    } else {
        navCuenta.appendChild(crearItemCuenta("fa-tachometer", "Panel", "panel.html").item);
    }

    const salir = crearItemCuenta("fa-sign-out", "Salir", "#");
    salir.enlace.addEventListener("click", (e) => {
        e.preventDefault();
        cerrarSesion();
    });
    navCuenta.appendChild(salir.item);
}

async function cerrarSesion() {
    await llamarApi("POST", "/auth/logout");
    sesion = null;
    pintarCuenta();
    document.dispatchEvent(new CustomEvent("sesion"));
}

// ---- Barra lateral ----
const sidebar = document.getElementById("sidebar");
const btnColapsar = document.getElementById("btnColapsar");

if (btnColapsar) {
    btnColapsar.addEventListener("click", () => {
        sidebar.classList.toggle("colapsada");
        if (sidebar.classList.contains("colapsada")) {
            btnColapsar.setAttribute("title", "Abrir barra");
        } else {
            btnColapsar.setAttribute("title", "Cerrar barra");
        }
    });
}

// ---- Ventana Ingresar / Crear cuenta ----
// Solo existe en index.html; las otras paginas llevan a index.html#ingresar
const modalIngresar = document.getElementById("modalIngresar");

function mostrarMsg(idMsg, tipo, texto) {
    const msg = document.getElementById(idMsg);
    msg.innerHTML = "";
    if (!texto) {
        return;
    }
    const alerta = document.createElement("div");
    alerta.setAttribute("class", "alert alert-" + tipo + " mb-0");
    alerta.innerText = texto;
    msg.appendChild(alerta);
}

function mostrarMsgIngresar(tipo, texto) {
    mostrarMsg("msgIngresar", tipo, texto);
}

// Muestra uno de los tres paneles: ingresar, registro o verificar
function mostrarPanel(nombre) {
    document.getElementById("panelIngresar").classList.toggle("d-none", nombre !== "ingresar");
    document.getElementById("panelRegistro").classList.toggle("d-none", nombre !== "registro");
    document.getElementById("panelVerificar").classList.toggle("d-none", nombre !== "verificar");
    document.getElementById("tabIngresar").classList.toggle("active", nombre === "ingresar");
    document.getElementById("tabRegistro").classList.toggle("active", nombre === "registro");
    // El formulario de registro necesita una ventana mas ancha
    document.getElementById("dialogoIngresar").classList.toggle("modal-lg", nombre === "registro");
}

function abrirIngresar(aviso) {
    if (!modalIngresar) {
        location.href = "index.html#ingresar";
        return;
    }
    mostrarPanel("ingresar");
    mostrarMsgIngresar(aviso ? "info" : "", aviso);
    bootstrap.Modal.getOrCreateInstance(modalIngresar).show();
}

// Pasa al panel del codigo para ese correo
function pedirCodigo(correo, tipo, texto) {
    document.getElementById("lblCorreoVerificar").innerText = correo;
    document.getElementById("txtCodigo").value = "";
    marcarCampo(document.getElementById("txtCodigo"), "");
    mostrarMsg("msgVerificar", tipo, texto);
    mostrarPanel("verificar");
}

if (modalIngresar) {
    document.getElementById("tabIngresar").addEventListener("click", () => {
        mostrarPanel("ingresar");
    });
    document.getElementById("tabRegistro").addEventListener("click", () => {
        mostrarPanel("registro");
    });

    // ---- Ingresar (F04) ----
    const btnIngresar = document.getElementById("btnIngresar");

    const reglasIngresar = {
        txtUsuario: (v) => {
            if (!v) {
                return "Escribe tu correo.";
            }
            return correoValido(v) ? "" : "Escribe un correo válido, por ejemplo nombre@correo.cl.";
        },
        txtClave: (v) => (v ? "" : "Escribe tu clave.")
    };
    activarRevision(reglasIngresar);

    btnIngresar.addEventListener("click", async () => {
        mostrarMsgIngresar("", "");
        if (!revisarTodos(reglasIngresar)) {
            return;
        }
        const usuario = document.getElementById("txtUsuario").value.trim();
        const clave = document.getElementById("txtClave").value;

        btnIngresar.disabled = true;
        btnIngresar.innerText = "Ingresando...";
        const respuesta = await llamarApi("POST", "/auth/login", { username: usuario, password: clave });
        btnIngresar.disabled = false;
        btnIngresar.innerText = "Ingresar";

        if (respuesta.status === 200) {
            document.getElementById("txtClave").value = "";
            limpiarMarcas(reglasIngresar);
            bootstrap.Modal.getOrCreateInstance(modalIngresar).hide();
            await cargarSesion();
            return;
        }
        if (respuesta.status === 401) {
            mostrarMsgIngresar("warning", "Correo o clave incorrectos.");
            return;
        }
        if (respuesta.status === 403) {
            pedirCodigo(usuario.toLowerCase(), "info", "Tu cuenta no está verificada. Escribe el código que llegó a tu correo.");
            return;
        }
        if (respuesta.status === 422) {
            mostrarMsgIngresar("warning", "Revisa el correo y la clave.");
            return;
        }
        if (respuesta.status === 429) {
            mostrarMsgIngresar("warning", "Demasiados intentos. Espera un minuto e intenta de nuevo.");
            return;
        }
        mostrarMsgIngresar("danger", "El servicio de ingreso no está disponible en este momento.");
    });

    // ---- Crear cuenta (F03) ----
    const btnCrearCuenta = document.getElementById("btnCrearCuenta");
    const txtRegFecha = document.getElementById("txtRegFecha");

    mascaraFecha(txtRegFecha);

    function largoMinimo(nombre, minimo) {
        return (v) => {
            if (!v) {
                return "Escribe tu " + nombre + ".";
            }
            return v.length >= minimo ? "" : "Debe tener al menos " + minimo + " caracteres.";
        };
    }

    const reglasRegistro = {
        txtRegNombre: largoMinimo("nombre", 3),
        txtRegRun: (v) => {
            if (!v) {
                return "Escribe tu RUN.";
            }
            return runValido(v) ? "" : "RUN no válido. Escríbelo sin puntos y con guion, por ejemplo 12345678-5.";
        },
        txtRegFecha: (v) => {
            if (!v) {
                return "Escribe tu fecha de nacimiento.";
            }
            const iso = fechaIso(v);
            if (!iso) {
                return "Escribe una fecha que exista, como DD/MM/AAAA.";
            }
            const hoy = new Date();
            const hoyIso = hoy.getFullYear() + "-" + String(hoy.getMonth() + 1).padStart(2, "0") + "-" + String(hoy.getDate()).padStart(2, "0");
            if (iso >= hoyIso) {
                return "La fecha debe ser anterior a hoy.";
            }
            if (Number(iso.slice(0, 4)) < hoy.getFullYear() - 120) {
                return "Revisa el año.";
            }
            return "";
        },
        selRegSexo: (v) => (v ? "" : "Elige una opción."),
        txtRegCorreo: (v) => {
            if (!v) {
                return "Escribe tu correo.";
            }
            return correoValido(v) ? "" : "Escribe un correo válido, por ejemplo nombre@correo.cl.";
        },
        txtRegTelefono: (v) => (/^\+569\d{8}$/.test(v) ? "" : "Debe tener el formato +569 y 8 números."),
        txtRegDireccion: largoMinimo("dirección", 3),
        selRegRegion: (v) => (v ? "" : "Elige tu región."),
        selRegProvincia: (v) => (v ? "" : "Elige tu provincia."),
        selRegComuna: (v) => (v ? "" : "Elige tu comuna."),
        txtRegClave: (v) => (v.length >= 8 ? "" : "La clave debe tener al menos 8 caracteres."),
        txtRegClave2: (v) => {
            if (!v) {
                return "Repite tu clave.";
            }
            return v === document.getElementById("txtRegClave").value.trim() ? "" : "Las claves no coinciden.";
        }
    };
    activarTerritorio("selRegRegion", "selRegProvincia", "selRegComuna");
    activarRevision(reglasRegistro);

    // Si cambia la clave, se vuelve a revisar la repeticion
    document.getElementById("txtRegClave").addEventListener("input", () => {
        if (document.getElementById("txtRegClave2").value !== "") {
            revisarCampo(reglasRegistro, "txtRegClave2");
        }
    });

    // Campo de la pagina para cada dato que puede rechazar el backend (422)
    const camposRegistro = {
        "nombre": "txtRegNombre", "run": "txtRegRun", "fecha_nacimiento": "txtRegFecha", "sexo": "selRegSexo",
        "correo": "txtRegCorreo", "telefono": "txtRegTelefono", "direccion": "txtRegDireccion", "comuna": "selRegComuna",
        "provincia": "selRegProvincia", "region": "selRegRegion", "password": "txtRegClave"
    };

    function leerRegistro() {
        return {
            nombre: document.getElementById("txtRegNombre").value.trim(),
            run: document.getElementById("txtRegRun").value.trim().toUpperCase(),
            fecha_nacimiento: fechaIso(txtRegFecha.value.trim()),
            sexo: document.getElementById("selRegSexo").value,
            correo: document.getElementById("txtRegCorreo").value.trim().toLowerCase(),
            telefono: document.getElementById("txtRegTelefono").value.trim(),
            direccion: document.getElementById("txtRegDireccion").value.trim(),
            comuna: document.getElementById("selRegComuna").value,
            provincia: document.getElementById("selRegProvincia").value,
            region: document.getElementById("selRegRegion").value,
            password: document.getElementById("txtRegClave").value,
            promociones: document.getElementById("chkPromociones").checked
        };
    }

    btnCrearCuenta.addEventListener("click", async () => {
        mostrarMsg("msgRegistro", "", "");
        if (!revisarTodos(reglasRegistro)) {
            mostrarMsg("msgRegistro", "warning", "Revisa los campos marcados en rojo.");
            return;
        }
        const datos = leerRegistro();

        btnCrearCuenta.disabled = true;
        btnCrearCuenta.innerText = "Creando cuenta...";
        const respuesta = await llamarApi("POST", "/api/clientes/registro", datos);
        btnCrearCuenta.disabled = false;
        btnCrearCuenta.innerText = "Crear cuenta";

        if (respuesta.status === 201) {
            document.getElementById("txtRegClave").value = "";
            document.getElementById("txtRegClave2").value = "";
            limpiarMarcas(reglasRegistro);
            pedirCodigo(datos.correo, "", "");
            return;
        }
        if (respuesta.status === 409) {
            marcarCampo(document.getElementById("txtRegCorreo"), "Puede que ya exista una cuenta con este correo.");
            marcarCampo(document.getElementById("txtRegRun"), "Puede que ya exista una cuenta con este RUN.");
            mostrarMsg("msgRegistro", "warning", "Ya existe una cuenta con ese correo o RUN.");
            return;
        }
        if (respuesta.status === 422) {
            if (respuesta.data && Array.isArray(respuesta.data.detail)) {
                respuesta.data.detail.forEach((d) => {
                    const id = camposRegistro[d.loc[d.loc.length - 1]];
                    if (id) {
                        marcarCampo(document.getElementById(id), "El servidor rechazó este dato.");
                    }
                });
                mostrarMsg("msgRegistro", "warning", "El servidor rechazó algunos datos. Revisa los campos marcados en rojo.");
            } else {
                // Por ejemplo, el servicio de correo informa que el correo no existe
                marcarCampo(document.getElementById("txtRegCorreo"), respuesta.message || "Correo no válido.");
                mostrarMsg("msgRegistro", "warning", "Revisa los campos marcados en rojo.");
            }
            return;
        }
        if (respuesta.status === 429) {
            mostrarMsg("msgRegistro", "warning", "Enviaste demasiadas solicitudes. Espera un minuto e intenta de nuevo.");
            return;
        }
        mostrarMsg("msgRegistro", "danger", "El registro no está disponible en este momento.");
    });

    // ---- Verificar el correo (F03) ----
    const btnVerificar = document.getElementById("btnVerificar");

    const reglasVerificar = {
        txtCodigo: (v) => (/^\d{6}$/.test(v) ? "" : "El código tiene 6 números.")
    };
    activarRevision(reglasVerificar);

    btnVerificar.addEventListener("click", async () => {
        mostrarMsg("msgVerificar", "", "");
        if (!revisarTodos(reglasVerificar)) {
            return;
        }
        const correo = document.getElementById("lblCorreoVerificar").innerText;
        const codigo = document.getElementById("txtCodigo").value.trim();

        btnVerificar.disabled = true;
        const respuesta = await llamarApi("POST", "/api/clientes/verificar", { correo: correo, codigo: codigo });
        btnVerificar.disabled = false;

        if (respuesta.status === 200) {
            document.getElementById("txtUsuario").value = correo;
            marcarCampo(document.getElementById("txtUsuario"), "");
            mostrarPanel("ingresar");
            mostrarMsgIngresar("success", "Correo verificado, ya puedes ingresar.");
            return;
        }
        if (respuesta.status === 400) {
            marcarCampo(document.getElementById("txtCodigo"), "El código no es válido o venció.");
            mostrarMsg("msgVerificar", "warning", "Si pasaron 15 minutos o fallaste 5 veces, presiona \"Enviar otro código\".");
            return;
        }
        if (respuesta.status === 429) {
            mostrarMsg("msgVerificar", "warning", "Demasiados intentos. Espera un minuto e intenta de nuevo.");
            return;
        }
        mostrarMsg("msgVerificar", "danger", "La verificación no está disponible en este momento.");
    });

    document.getElementById("btnReenviar").addEventListener("click", async () => {
        const correo = document.getElementById("lblCorreoVerificar").innerText;
        const respuesta = await llamarApi("POST", "/api/clientes/reenviar-codigo", { correo: correo });
        if (respuesta.status === 200) {
            document.getElementById("txtCodigo").value = "";
            marcarCampo(document.getElementById("txtCodigo"), "");
            mostrarMsg("msgVerificar", "info", "Te enviamos un código nuevo. El anterior ya no sirve.");
            return;
        }
        mostrarMsg("msgVerificar", "danger", "No pudimos enviar otro código en este momento.");
    });
}

// Desde otra pagina se llega con index.html#ingresar
cargarSesion().then(() => {
    if (modalIngresar && location.hash === "#ingresar" && sesion === null) {
        abrirIngresar("");
    }
});
