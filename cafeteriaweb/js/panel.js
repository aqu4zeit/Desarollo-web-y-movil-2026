// ---- Panel del personal (version preliminar) ----
// Por ahora solo revisa la sesion y muestra las pestañas de cada rol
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

    lblSaludo.innerText = "Hola, " + sesion.username + " (" + sesion.roles.join(", ") + ").";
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
