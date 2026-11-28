// ---- Mi cuenta (version preliminar) ----
// Por ahora solo revisa la sesion; los pedidos y los datos se conectan despues
const lblSaludo = document.getElementById("lblSaludo");
const avisoCuenta = document.getElementById("avisoCuenta");
const contenidoCuenta = document.getElementById("contenidoCuenta");

function mostrarAvisoCuenta(texto, boton, href) {
    lblSaludo.innerText = "";
    document.getElementById("txtAvisoCuenta").innerText = texto;
    const enlace = document.getElementById("lnkAvisoCuenta");
    enlace.innerText = boton;
    enlace.setAttribute("href", href);
    avisoCuenta.classList.remove("d-none");
    contenidoCuenta.classList.add("d-none");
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
});
