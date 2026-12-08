# Sirve los archivos del sitio (montados en /pagina) por HTTPS, con el certificado
# que preparar.ps1 emite desde Vault (certs/). Registra cada archivo que entrega.
import functools
import http.server
import ssl

class Manejador(http.server.SimpleHTTPRequestHandler):
    # El navegador revisa cada vez si el archivo cambio (si no cambio, responde 304 y usa su copia)
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


manejador = functools.partial(Manejador, directory="/pagina")
servidor = http.server.ThreadingHTTPServer(("0.0.0.0", 5500), manejador)
contexto = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
contexto.load_cert_chain("/certs/servidor.crt", "/certs/servidor.key")
# El saludo TLS se hace en el hilo de cada conexion, no en el que acepta
servidor.socket = contexto.wrap_socket(servidor.socket, server_side=True, do_handshake_on_connect=False)
print("Sirviendo https://localhost:5500", flush=True)
servidor.serve_forever()
