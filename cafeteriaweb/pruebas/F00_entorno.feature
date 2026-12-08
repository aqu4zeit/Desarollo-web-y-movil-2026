# language: es
Característica: F00 Entorno de integración

  Escenario: CA00-1 Levantar todo
    Dado que Docker está vacío
    Cuando se ejecuta .\preparar.ps1
    Entonces los 13 contenedores quedan funcionando, incluida la página

  Escenario: CA00-2 La página llama al gateway
    Dado que la página está en https://localhost:5500
    Cuando carga el menú
    Entonces la pestaña Red del navegador muestra las llamadas a https://localhost:8000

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

  Escenario: CA00-8 Solo HTTPS
    Dado que la página y el gateway están levantados
    Cuando alguien los llama por http://
    Entonces la conexión se rechaza y la cookie de sesión solo viaja por HTTPS (Secure)

  Escenario: CA00-9 Vault conserva los secretos
    Dado que el sistema se detuvo con docker compose down
    Cuando se levanta de nuevo con docker compose up -d
    Entonces Vault se abre solo y los servicios leen sus secretos sin ejecutar preparar.ps1

  Escenario: CA00-10 Mínimo privilegio en Vault
    Dado que se usa el token de Vault del servicio de pedidos
    Cuando intenta leer la configuración del servicio de pagos o escribir un secreto
    Entonces Vault responde "permission denied"
