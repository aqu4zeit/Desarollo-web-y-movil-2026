# language: es
Característica: F05 Recibir promociones

  Escenario: CA05-1 Aceptar al crear la cuenta
    Dado que el visitante está creando su cuenta
    Cuando marca la casilla "Quiero recibir promociones"
    Entonces su cuenta queda suscrita a las promociones

  Escenario: CA05-2 No aceptar al crear la cuenta
    Dado que el visitante está creando su cuenta
    Cuando deja la casilla sin marcar
    Entonces su cuenta queda sin promociones

  Escenario: CA05-3 Activarlas en Mi cuenta
    Dado que el cliente no recibe promociones
    Cuando marca la casilla en Mi cuenta
    Entonces queda suscrito con el correo de su cuenta

  Escenario: CA05-4 Desactivarlas en Mi cuenta
    Dado que el cliente recibe promociones
    Cuando desmarca la casilla en Mi cuenta
    Entonces deja de estar suscrito

  Escenario: CA05-5 Un trabajador no puede suscribirse
    Dado que el cajero ingresó
    Cuando intenta suscribirse
    Entonces el backend responde 403
