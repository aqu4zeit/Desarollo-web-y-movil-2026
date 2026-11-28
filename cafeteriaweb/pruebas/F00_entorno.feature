# language: es
Característica: F00 Entorno de integración

  Escenario: CA00-1 Levantar todo
    Dado que Docker está vacío
    Cuando se ejecuta .\preparar.ps1
    Entonces los 13 contenedores quedan funcionando, incluida la página

  Escenario: CA00-2 La página llama al gateway
    Dado que la página está en http://localhost:5500
    Cuando carga el menú
    Entonces la pestaña Red del navegador muestra las llamadas a localhost:8000

  Escenario: CA00-3 Otro sitio no puede usar el backend
    Dado que una página de otro sitio llama al gateway
    Cuando el navegador recibe la respuesta
    Entonces la bloquea por CORS

  Escenario: CA00-4 El gateway valida y enruta
    Dado que un cliente con sesión hace una acción protegida
    Cuando se revisa el log del gateway con el id de correlación
    Entonces muestra la validación con auth, el secreto de Vault y el servicio al que enrutó

  Escenario: CA00-5 Auth valida antes del enrutamiento
    Dado que el gateway pidió validar la sesión
    Cuando se revisa el log de auth con el mismo id
    Entonces muestra el secreto del gateway verificado y el token válido

  Escenario: CA00-6 El backend verifica el secreto
    Dado que alguien llama al servicio de clientes con un secreto falso
    Cuando el servicio lo revisa
    Entonces responde 403 y su log muestra "secreto rechazado"

  Escenario: CA00-7 El backend registra la base de datos
    Dado que el cliente cambió sus promociones en Mi cuenta
    Cuando se revisa el log de clients con el id de correlación
    Entonces muestra la actualización en MongoDB
