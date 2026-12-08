// ---- Regiones, provincias y comunas de Chile ----
// División político-administrativa vigente: 16 regiones, 56 provincias y 346 comunas
// (incluye la Región de Ñuble, creada en 2018). Ordenadas de norte a sur.
const TERRITORIO = {
    "Arica y Parinacota": {
        "Arica": ["Arica", "Camarones"],
        "Parinacota": ["Putre", "General Lagos"]
    },
    "Tarapacá": {
        "Iquique": ["Iquique", "Alto Hospicio"],
        "Tamarugal": ["Pozo Almonte", "Camiña", "Colchane", "Huara", "Pica"]
    },
    "Antofagasta": {
        "Antofagasta": ["Antofagasta", "Mejillones", "Sierra Gorda", "Taltal"],
        "El Loa": ["Calama", "Ollagüe", "San Pedro de Atacama"],
        "Tocopilla": ["Tocopilla", "María Elena"]
    },
    "Atacama": {
        "Copiapó": ["Copiapó", "Caldera", "Tierra Amarilla"],
        "Chañaral": ["Chañaral", "Diego de Almagro"],
        "Huasco": ["Vallenar", "Alto del Carmen", "Freirina", "Huasco"]
    },
    "Coquimbo": {
        "Elqui": ["La Serena", "Coquimbo", "Andacollo", "La Higuera", "Paihuano", "Vicuña"],
        "Choapa": ["Illapel", "Canela", "Los Vilos", "Salamanca"],
        "Limarí": ["Ovalle", "Combarbalá", "Monte Patria", "Punitaqui", "Río Hurtado"]
    },
    "Valparaíso": {
        "Valparaíso": ["Valparaíso", "Casablanca", "Concón", "Juan Fernández", "Puchuncaví", "Quintero", "Viña del Mar"],
        "Isla de Pascua": ["Isla de Pascua"],
        "Los Andes": ["Los Andes", "Calle Larga", "Rinconada", "San Esteban"],
        "Petorca": ["La Ligua", "Cabildo", "Papudo", "Petorca", "Zapallar"],
        "Quillota": ["Quillota", "La Calera", "Hijuelas", "La Cruz", "Nogales"],
        "San Antonio": ["San Antonio", "Algarrobo", "Cartagena", "El Quisco", "El Tabo", "Santo Domingo"],
        "San Felipe de Aconcagua": ["San Felipe", "Catemu", "Llaillay", "Panquehue", "Putaendo", "Santa María"],
        "Marga Marga": ["Quilpué", "Limache", "Olmué", "Villa Alemana"]
    },
    "Metropolitana": {
        "Santiago": ["Santiago", "Cerrillos", "Cerro Navia", "Conchalí", "El Bosque", "Estación Central", "Huechuraba",
            "Independencia", "La Cisterna", "La Florida", "La Granja", "La Pintana", "La Reina", "Las Condes",
            "Lo Barnechea", "Lo Espejo", "Lo Prado", "Macul", "Maipú", "Ñuñoa", "Pedro Aguirre Cerda", "Peñalolén",
            "Providencia", "Pudahuel", "Quilicura", "Quinta Normal", "Recoleta", "Renca", "San Joaquín", "San Miguel",
            "San Ramón", "Vitacura"],
        "Cordillera": ["Puente Alto", "Pirque", "San José de Maipo"],
        "Chacabuco": ["Colina", "Lampa", "Tiltil"],
        "Maipo": ["San Bernardo", "Buin", "Calera de Tango", "Paine"],
        "Melipilla": ["Melipilla", "Alhué", "Curacaví", "María Pinto", "San Pedro"],
        "Talagante": ["Talagante", "El Monte", "Isla de Maipo", "Padre Hurtado", "Peñaflor"]
    },
    "O'Higgins": {
        "Cachapoal": ["Rancagua", "Codegua", "Coinco", "Coltauco", "Doñihue", "Graneros", "Las Cabras", "Machalí", "Malloa",
            "Mostazal", "Olivar", "Peumo", "Pichidegua", "Quinta de Tilcoco", "Rengo", "Requínoa", "San Vicente"],
        "Cardenal Caro": ["Pichilemu", "La Estrella", "Litueche", "Marchigüe", "Navidad", "Paredones"],
        "Colchagua": ["San Fernando", "Chépica", "Chimbarongo", "Lolol", "Nancagua", "Palmilla", "Peralillo", "Placilla",
            "Pumanque", "Santa Cruz"]
    },
    "Maule": {
        "Talca": ["Talca", "Constitución", "Curepto", "Empedrado", "Maule", "Pelarco", "Pencahue", "Río Claro",
            "San Clemente", "San Rafael"],
        "Cauquenes": ["Cauquenes", "Chanco", "Pelluhue"],
        "Curicó": ["Curicó", "Hualañé", "Licantén", "Molina", "Rauco", "Romeral", "Sagrada Familia", "Teno", "Vichuquén"],
        "Linares": ["Linares", "Colbún", "Longaví", "Parral", "Retiro", "San Javier", "Villa Alegre", "Yerbas Buenas"]
    },
    "Ñuble": {
        "Diguillín": ["Chillán", "Bulnes", "Chillán Viejo", "El Carmen", "Pemuco", "Pinto", "Quillón", "San Ignacio", "Yungay"],
        "Itata": ["Quirihue", "Cobquecura", "Coelemu", "Ninhue", "Portezuelo", "Ránquil", "Treguaco"],
        "Punilla": ["San Carlos", "Coihueco", "Ñiquén", "San Fabián", "San Nicolás"]
    },
    "Biobío": {
        "Concepción": ["Concepción", "Coronel", "Chiguayante", "Florida", "Hualpén", "Hualqui", "Lota", "Penco",
            "San Pedro de la Paz", "Santa Juana", "Talcahuano", "Tomé"],
        "Arauco": ["Lebu", "Arauco", "Cañete", "Contulmo", "Curanilahue", "Los Álamos", "Tirúa"],
        "Biobío": ["Los Ángeles", "Alto Biobío", "Antuco", "Cabrero", "Laja", "Mulchén", "Nacimiento", "Negrete", "Quilaco",
            "Quilleco", "San Rosendo", "Santa Bárbara", "Tucapel", "Yumbel"]
    },
    "La Araucanía": {
        "Cautín": ["Temuco", "Carahue", "Cholchol", "Cunco", "Curarrehue", "Freire", "Galvarino", "Gorbea", "Lautaro",
            "Loncoche", "Melipeuco", "Nueva Imperial", "Padre Las Casas", "Perquenco", "Pitrufquén", "Pucón", "Saavedra",
            "Teodoro Schmidt", "Toltén", "Vilcún", "Villarrica"],
        "Malleco": ["Angol", "Collipulli", "Curacautín", "Ercilla", "Lonquimay", "Los Sauces", "Lumaco", "Purén", "Renaico",
            "Traiguén", "Victoria"]
    },
    "Los Ríos": {
        "Valdivia": ["Valdivia", "Corral", "Lanco", "Los Lagos", "Máfil", "Mariquina", "Paillaco", "Panguipulli"],
        "Ranco": ["La Unión", "Futrono", "Lago Ranco", "Río Bueno"]
    },
    "Los Lagos": {
        "Llanquihue": ["Puerto Montt", "Calbuco", "Cochamó", "Fresia", "Frutillar", "Llanquihue", "Los Muermos", "Maullín",
            "Puerto Varas"],
        "Chiloé": ["Castro", "Ancud", "Chonchi", "Curaco de Vélez", "Dalcahue", "Puqueldón", "Queilén", "Quellón", "Quemchi",
            "Quinchao"],
        "Osorno": ["Osorno", "Puerto Octay", "Purranque", "Puyehue", "Río Negro", "San Juan de la Costa", "San Pablo"],
        "Palena": ["Chaitén", "Futaleufú", "Hualaihué", "Palena"]
    },
    "Aysén": {
        "Coyhaique": ["Coyhaique", "Lago Verde"],
        "Aysén": ["Aysén", "Cisnes", "Guaitecas"],
        "Capitán Prat": ["Cochrane", "O'Higgins", "Tortel"],
        "General Carrera": ["Chile Chico", "Río Ibáñez"]
    },
    "Magallanes": {
        "Magallanes": ["Punta Arenas", "Laguna Blanca", "Río Verde", "San Gregorio"],
        "Antártica Chilena": ["Cabo de Hornos", "Antártica"],
        "Tierra del Fuego": ["Porvenir", "Primavera", "Timaukel"],
        "Última Esperanza": ["Natales", "Torres del Paine"]
    }
};

// Llena un selector con una opcion vacia y la lista; queda desactivado si no hay lista
function llenarSelector(selector, texto, lista) {
    selector.innerHTML = "";
    const vacia = document.createElement("option");
    vacia.value = "";
    vacia.innerText = texto;
    selector.appendChild(vacia);
    lista.forEach((nombre) => {
        const opcion = document.createElement("option");
        opcion.value = nombre;
        opcion.innerText = nombre;
        selector.appendChild(opcion);
    });
    selector.disabled = lista.length === 0;
}

// Región -> provincia -> comuna: al elegir una, la siguiente muestra solo lo que le corresponde
function activarTerritorio(idRegion, idProvincia, idComuna) {
    const region = document.getElementById(idRegion);
    const provincia = document.getElementById(idProvincia);
    const comuna = document.getElementById(idComuna);

    llenarSelector(region, "Elige tu región", Object.keys(TERRITORIO));
    llenarSelector(provincia, "Primero elige la región", []);
    llenarSelector(comuna, "Primero elige la provincia", []);

    region.addEventListener("change", () => {
        const provincias = TERRITORIO[region.value] ? Object.keys(TERRITORIO[region.value]) : [];
        llenarSelector(provincia, region.value ? "Elige tu provincia" : "Primero elige la región", provincias);
        llenarSelector(comuna, "Primero elige la provincia", []);
    });
    provincia.addEventListener("change", () => {
        const comunas = TERRITORIO[region.value] && TERRITORIO[region.value][provincia.value]
            ? TERRITORIO[region.value][provincia.value] : [];
        llenarSelector(comuna, provincia.value ? "Elige tu comuna" : "Primero elige la provincia", comunas);
    });
}

// Deja elegidos los datos guardados (Mi cuenta). Si un dato antiguo no esta en la lista,
// se muestra igual para no perderlo.
function elegirTerritorio(idRegion, idProvincia, idComuna, datos) {
    const region = document.getElementById(idRegion);
    const provincia = document.getElementById(idProvincia);
    const comuna = document.getElementById(idComuna);

    const provincias = TERRITORIO[datos.region] ? Object.keys(TERRITORIO[datos.region]) : [];
    const comunas = provincias.includes(datos.provincia) ? TERRITORIO[datos.region][datos.provincia] : [];
    llenarSelector(region, "Elige tu región", Object.keys(TERRITORIO));
    llenarSelector(provincia, "Elige tu provincia", provincias);
    llenarSelector(comuna, "Elige tu comuna", comunas);

    [[region, datos.region], [provincia, datos.provincia], [comuna, datos.comuna]].forEach(([selector, valor]) => {
        if (valor && !Array.from(selector.options).some((o) => o.value === valor)) {
            const opcion = document.createElement("option");
            opcion.value = valor;
            opcion.innerText = valor;
            selector.appendChild(opcion);
        }
        selector.disabled = false;
        selector.value = valor || "";
    });
}
