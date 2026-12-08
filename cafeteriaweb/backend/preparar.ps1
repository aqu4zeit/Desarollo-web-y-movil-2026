# Prepara y levanta Aroma & Café en Docker.
#  1. Genera .env (no se sube a GitHub) con la clave root de Mongo y, la primera vez,
#     inicializa Vault y guarda su clave de apertura y su token raiz.
#  2. Emite con Vault (motor PKI) una CA local y el certificado HTTPS de la pagina y del gateway (certs/).
#  3. Carga en Vault un secreto distinto por cada tramo entre servicios.
#  4. Crea un usuario de Mongo por servicio, con acceso solo a su base, y guarda su URI en Vault.
#  5. Crea una politica y un token de Vault por servicio (minimo privilegio) y revoca el token anterior.
#  6. Levanta los servicios.
# Vault guarda sus datos en el volumen vault-datos y se abre solo al reiniciar; ejecutar de nuevo
# este script rota los secretos de los tramos, las claves de Mongo y los tokens.

# Docker escribe su progreso en stderr; cada comando se revisa con $LASTEXITCODE
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

function Nuevo-Secreto {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
}

# Servicios con token propio y tramos (origen-destino) con secreto propio
$servicios = "gateway", "auth", "inventory", "clients", "mensajeria", "orders", "payments", "despacho", "graphql"
$tramos = @(
    "gateway-auth", "gateway-inventory", "gateway-clients", "gateway-orders", "gateway-payments", "gateway-despacho",
    "gateway-graphql",
    "clients-auth", "clients-mensajeria",
    "graphql-inventory", "graphql-clients", "graphql-orders", "graphql-payments", "graphql-despacho",
    "orders-inventory", "orders-clients", "orders-despacho", "orders-payments",
    "payments-orders", "payments-clients", "payments-mensajeria",
    "despacho-orders",
    "laboratorio-mensajeria"
)
$conBase = "auth", "inventory", "clients", "orders", "payments", "despacho"

# Claves de los usuarios de prueba (solo laboratorio)
$clavesPrueba = [ordered]@{
    clave_admin    = "Admin2026!"
    clave_dueno    = "Dueno2026!"
    clave_cajero   = "Cajero2026!"
    clave_despacho = "Despacho2026!"
    clave_cliente  = "Camila2026!"
}

# 1. .env
$vars = [ordered]@{}
if (Test-Path .env) {
    Get-Content .env | ForEach-Object { if ($_ -match "^([^=]+)=(.*)$") { $vars[$matches[1]] = $matches[2] } }
}
# Clave de apertura y token raiz: los entrega Vault al inicializarse (paso 1, mas abajo)
if ($null -eq $vars.VAULT_UNSEAL_KEY) { $vars.VAULT_UNSEAL_KEY = "" }
if ($null -eq $vars.VAULT_ROOT_TOKEN) { $vars.VAULT_ROOT_TOKEN = "" }
if (-not $vars.MONGO_ROOT_PASSWORD) { $vars.MONGO_ROOT_PASSWORD = Nuevo-Secreto }
# Credenciales del comercio en la plataforma de pago de prueba: las usa el
# proveedor (por .env) y payments (por Vault)
if (-not $vars.PROVEEDOR_API_KEY) { $vars.PROVEEDOR_API_KEY = Nuevo-Secreto }
if (-not $vars.PROVEEDOR_CLAVE_FIRMA) { $vars.PROVEEDOR_CLAVE_FIRMA = Nuevo-Secreto }
foreach ($s in $servicios) {
    $clave = "$($s.ToUpper())_VAULT_TOKEN"
    if (-not $vars[$clave]) { $vars[$clave] = "pendiente" }
}
function Guardar-Env { $vars.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" } | Set-Content .env -Encoding ascii }
Guardar-Env

function Vault {
    $salida = docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e "VAULT_TOKEN=$($vars.VAULT_ROOT_TOKEN)" vault vault @args
    if ($LASTEXITCODE -ne 0) { throw "Fallo: vault $args" }
    $salida
}

function Mongo($js) {
    $salida = docker compose exec -T mongo mongosh --quiet -u root -p $vars.MONGO_ROOT_PASSWORD --authenticationDatabase admin --eval $js
    if ($LASTEXITCODE -ne 0) { throw "Fallo: mongosh" }
    $salida
}

# Estado de Vault (inicializado / sellado); $null si todavia no responde
function Estado-Vault {
    $json = docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 vault vault status -format=json 2>$null
    if ($json) { ($json -join "`n") | ConvertFrom-Json }
}

Write-Host "Levantando Vault y MongoDB..."
docker compose up -d vault mongo
if ($LASTEXITCODE -ne 0) { throw "No fue posible levantar Vault y MongoDB" }

# Espera a que ambos respondan
for ($i = 0; $i -lt 30; $i++) {
    $vaultOk = $null -ne (Estado-Vault)
    docker compose exec -T mongo mongosh --quiet -u root -p $vars.MONGO_ROOT_PASSWORD --authenticationDatabase admin --eval "db.runCommand({ping:1}).ok" 2>&1 | Out-Null
    if ($vaultOk -and $LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 2
}

# 1. Primera vez: se inicializa Vault (una sola clave de apertura, laboratorio)
if (-not (Estado-Vault).initialized) {
    Write-Host "Inicializando Vault..."
    $init = docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 vault vault operator init -key-shares=1 -key-threshold=1 -format=json
    if ($LASTEXITCODE -ne 0) { throw "No fue posible inicializar Vault" }
    $init = ($init -join "`n") | ConvertFrom-Json
    $vars.VAULT_UNSEAL_KEY = $init.unseal_keys_b64[0]
    $vars.VAULT_ROOT_TOKEN = $init.root_token
    # Los tokens de servicio de un Vault anterior ya no existen
    foreach ($s in $servicios) { $vars["$($s.ToUpper())_VAULT_TOKEN"] = "pendiente" }
    Guardar-Env
    # Se recrea el contenedor para que reciba la clave de apertura y se abra solo
    docker compose up -d vault
}
for ($i = 0; $i -lt 30; $i++) {
    $estado = Estado-Vault
    if ($estado -and -not $estado.sealed) { break }
    if ($estado) {
        docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 vault vault operator unseal $vars.VAULT_UNSEAL_KEY 2>&1 | Out-Null
    }
    Start-Sleep -Seconds 2
}
if ((Estado-Vault).sealed) { throw "Vault sigue sellado: revisar VAULT_UNSEAL_KEY en .env" }

$motores = (Vault secrets list -format=json) -join "`n" | ConvertFrom-Json
if (-not $motores.'secret/') { Vault secrets enable -path=secret kv-v2 | Out-Null }

# 2. HTTPS: CA local (motor PKI de Vault) y certificado de localhost / gateway
Write-Host "Emitiendo certificados HTTPS con Vault..."
if (-not $motores.'pki/') {
    Vault secrets enable pki | Out-Null
    Vault secrets tune -max-lease-ttl=87600h pki | Out-Null
    Vault write -field=certificate pki/root/generate/internal "common_name=Aroma Cafe CA local" ttl=87600h | Out-Null
}
Vault write pki/roles/aroma "allowed_domains=localhost,gateway" allow_bare_domains=true allow_subdomains=false allow_ip_sans=true max_ttl=8760h | Out-Null
New-Item -ItemType Directory -Force certs | Out-Null
(Vault read -field=certificate pki/cert/ca) -join "`n" | Set-Content certs\ca.crt -Encoding ascii
$cert = (Vault write -format=json pki/issue/aroma common_name=localhost alt_names=gateway ip_sans=127.0.0.1 ttl=8760h) -join "`n" | ConvertFrom-Json
$cert.data.certificate | Set-Content certs\servidor.crt -Encoding ascii
$cert.data.private_key | Set-Content certs\servidor.key -Encoding ascii

# 3. Secretos por tramo
Write-Host "Cargando secretos por tramo en Vault..."
foreach ($t in $tramos) {
    Vault kv put "secret/tramos/$t" "secret=$(Nuevo-Secreto)" | Out-Null
}

# 4. Usuario de Mongo por servicio y su URI en Vault
Write-Host "Creando usuarios de MongoDB por servicio..."
foreach ($s in $conBase) {
    $clave = Nuevo-Secreto
    $base = "aroma_$s"
    $usuario = "svc_$s"
    Mongo "const d = db.getSiblingDB('$base'); if (d.getUser('$usuario')) { d.updateUser('$usuario', {pwd: '$clave'}) } else { d.createUser({user: '$usuario', pwd: '$clave', roles: [{role: 'readWrite', db: '$base'}]}) }" | Out-Null
    $datos = @("mongodb_uri=mongodb://${usuario}:${clave}@mongo:27017/${base}?authSource=${base}")
    if ($s -eq "auth") { $clavesPrueba.GetEnumerator() | ForEach-Object { $datos += "$($_.Key)=$($_.Value)" } }
    if ($s -eq "payments") {
        $datos += "proveedor_api_key=$($vars.PROVEEDOR_API_KEY)"
        $datos += "proveedor_clave_firma=$($vars.PROVEEDOR_CLAVE_FIRMA)"
    }
    Vault kv put "secret/servicios/$s" @datos | Out-Null
}

# 5. Politica y token por servicio: lee solo sus tramos y su configuracion.
#    El token nuevo reemplaza al anterior, que se revoca (rotacion).
Write-Host "Creando politicas y tokens de Vault..."
foreach ($s in $servicios) {
    $hcl = "path `"secret/data/servicios/$s`" { capabilities = [`"read`"] }`n"
    foreach ($t in $tramos) {
        $partes = $t.Split("-")
        if ($partes[0] -eq $s -or $partes[1] -eq $s) {
            $hcl += "path `"secret/data/tramos/$t`" { capabilities = [`"read`"] }`n"
        }
    }
    # Windows PowerShell agrega un BOM al enviar texto por la tuberia: se quita en el contenedor
    $hcl | docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e "VAULT_TOKEN=$($vars.VAULT_ROOT_TOKEN)" vault sh -c "tr -d '\357\273\277\r' | vault policy write $s -" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No fue posible crear la politica $s" }
    $clave = "$($s.ToUpper())_VAULT_TOKEN"
    $anterior = $vars[$clave]
    $vars[$clave] = (Vault token create "-policy=$s" -period=720h -field=token)
    if ($anterior -and $anterior -ne "pendiente") {
        docker compose exec -T -e VAULT_ADDR=http://127.0.0.1:8200 -e "VAULT_TOKEN=$($vars.VAULT_ROOT_TOKEN)" vault vault token revoke $anterior 2>&1 | Out-Null
    }
}
Guardar-Env

# 6. Servicios
Write-Host "Construyendo y levantando los servicios..."
docker compose up -d --build --force-recreate auth inventory clients mensajeria orders payments despacho graphql proveedor_pago gateway frontend
if ($LASTEXITCODE -ne 0) { throw "No fue posible levantar los servicios" }

Write-Host ""
Write-Host "Listo: pagina https://localhost:5500  API https://localhost:8000  (pasarela de pago de prueba: http://localhost:9500)"
Write-Host "El navegador debe confiar en la CA local (una vez por equipo):"
Write-Host "  Import-Certificate -FilePath `"$PSScriptRoot\certs\ca.crt`" -CertStoreLocation Cert:\CurrentUser\Root"
Write-Host "Usuarios de prueba:"
Write-Host "  admin@aroma.cl     $($clavesPrueba.clave_admin)"
Write-Host "  dueno@aroma.cl     $($clavesPrueba.clave_dueno)"
Write-Host "  cajero@aroma.cl    $($clavesPrueba.clave_cajero)"
Write-Host "  despacho@aroma.cl  $($clavesPrueba.clave_despacho)"
Write-Host "  camila@aroma.cl    $($clavesPrueba.clave_cliente)"
