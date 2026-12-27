// ========================================
// NEXORY - GESTIÓN DE PRODUCTOS
// ========================================


// ========================================
// 1. VARIABLES Y ESTADO
// ========================================

const URL_DATOS = "./data/productos.json";
export const escaparHtml = valor => String(valor ?? "").replace(/[&<>"']/g, signo => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[signo]);

function resolverImagenCatalogo(ruta, origen) {
    if (/^\.\/assets\/img\/productos\/[A-Za-z0-9_-]+\.webp$/.test(ruta)) return ruta;
    if (/^storage:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(ruta)) {
        return origen + "/storage/v1/object/public/nexory-productos/" + ruta.slice(8);
    }
    return "";
}

async function obtenerCatalogoRemoto(datos) {
    const respuestaModo = await fetch("./data/catalogo.json", { cache: "no-store" });
    if (!respuestaModo.ok) throw new Error("Configuración del catálogo no disponible");
    const { fuente } = await respuestaModo.json();
    if (fuente === "local") return datos;
    if (fuente !== "supabase") throw new Error("Fuente inválida");
    const respuestaAuth = await fetch("./data/auth.json", { cache: "no-store" });
    if (!respuestaAuth.ok) throw new Error("Falta configuración de Supabase");
    const { supabaseUrl, supabasePublishableKey } = await respuestaAuth.json();
    const url = new URL(supabaseUrl);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") || !supabasePublishableKey?.startsWith("sb_publishable_")) throw new Error("Configuración inválida");
    const leer = async ruta => {
        const respuesta = await fetch(url.origin + "/rest/v1/" + ruta, { headers: { apikey: supabasePublishableKey }, cache: "no-store" });
        if (!respuesta.ok) throw new Error("Error de catálogo remoto");
        return respuesta.json();
    };
    const leerPaginado = async ruta => {
        const resultados = [];
        for (let offset = 0;; offset += 500) {
            const pagina = await leer(ruta + "&limit=500&offset=" + offset);
            if (!Array.isArray(pagina)) throw new Error("Respuesta inválida");
            resultados.push(...pagina);
            if (pagina.length < 500) return resultados;
        }
    };
    const [productos, cupones, ajustes] = await Promise.all([
        leerPaginado("nexory_productos?select=*&activo=eq.true&order=id.asc"),
        leerPaginado("nexory_cupones?select=*&activo=eq.true&order=codigo.asc"),
        leer("nexory_ajustes?select=*&id=eq.1")
    ]);
    if (!Array.isArray(productos) || !Array.isArray(cupones) || ajustes.length !== 1) throw new Error("Datos inválidos");
    return { ...datos, productos: productos.map(p => ({ ...p, imagen: resolverImagenCatalogo(p.imagen, url.origin) })), cupones: cupones.map(cupon => ({ ...cupon, compraMinima: cupon.compra_minima })),
        configuracion: { ...datos.configuracion, costoEnvio: ajustes[0].costo_envio, envioGratisDesde: ajustes[0].envio_gratis_desde } };
}
const CLAVE_FAVORITOS = "nexoryFavoritos";

let baseDatos = null;
let productos = [];
let categorias = [];
let productosFiltrados = [];

let cantidadVisible = 12;
let productosPorPagina = 12;

let soloFavoritos = false;
let soloOfertas = false;

let favoritos = cargarFavoritos();


// ========================================
// 2. ELEMENTOS DEL DOM
// ========================================

const contenedorProductos =
    document.querySelector("#contenedorProductos");

const contenedorCategorias =
    document.querySelector("#contenedorCategorias");

const buscarProducto =
    document.querySelector("#buscarProducto");

const filtroCategoria =
    document.querySelector("#filtroCategoria");

const filtroMarca =
    document.querySelector("#filtroMarca");

const ordenProductos =
    document.querySelector("#ordenProductos");

const contadorProductos =
    document.querySelector("#contadorProductos");

const contadorFavoritos =
    document.querySelector("#contadorFavoritos");

const btnFavoritos =
    document.querySelector("#btnFavoritos");

const verOfertas =
    document.querySelector("#verOfertas");

const cargando =
    document.querySelector("#cargando");

const errorCarga =
    document.querySelector("#errorCarga");

const sinResultados =
    document.querySelector("#sinResultados");

const cargarMas =
    document.querySelector("#cargarMas");

const departamentoCliente =
    document.querySelector("#departamentoCliente");


// ========================================
// 3. FUNCIONES GENERALES
// ========================================

export function formatearPrecio(precio) {

    return new Intl.NumberFormat("es-UY", {
        style: "currency",
        currency: "UYU",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(precio);

}


export function calcularPrecioFinal(producto) {

    const { precio, descuento } = producto;

    return Math.round(
        precio - precio * (descuento / 100)
    );

}


export function obtenerProductoPorId(id) {

    return productos.find(
        producto => producto.id === Number(id)
    );

}


export function obtenerBaseDatos() {

    return baseDatos;

}


export function obtenerProductos() {

    return productos;

}


function normalizarTexto(texto) {

    return String(texto || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

}


// ========================================
// 4. NOTIFICACIONES
// ========================================

export function mostrarNotificacion(
    mensaje,
    icono = "success"
) {

    Swal.fire({
        target: document.querySelector("dialog[open]") || document.body,
        toast: true,
        position: "top-end",
        icon: icono,
        title: mensaje,
        showConfirmButton: false,
        timer: 2500,
        timerProgressBar: true
    });

}


// ========================================
// 5. CARGA ASÍNCRONA DEL JSON
// ========================================

export async function cargarProductos() {

    cargando.hidden = false;
    errorCarga.hidden = true;
    sinResultados.hidden = true;
    cargarMas.hidden = true;

    contenedorProductos.innerHTML = "";
    contadorProductos.textContent = "Cargando productos...";

    cambiarEstadoFiltros(true);

    try {

        const respuesta = await fetch(URL_DATOS);

        if (!respuesta.ok) {

            throw new Error(
                `Error HTTP: ${respuesta.status}`
            );

        }

        const datos = await obtenerCatalogoRemoto(await respuesta.json());

        if (
            !Array.isArray(datos.productos) ||
            !Array.isArray(datos.categorias) ||
            !Array.isArray(datos.departamentos) ||
            !Array.isArray(datos.cupones) ||
            !datos.configuracion
        ) {

            throw new Error(
                "La estructura del JSON no es válida."
            );

        }

        baseDatos = datos;

        productos = datos.productos;
        categorias = datos.categorias;

        productosPorPagina =
            datos.configuracion.productosPorPagina || 12;

        cantidadVisible = productosPorPagina;

        if (!accesoFavoritos) favoritos = favoritos.filter(id =>
            productos.some(producto => producto.id === id)
        );

        generarCategorias();
        generarFiltros();
        generarDepartamentos();

        actualizarContadorFavoritos();
        aplicarFiltros();
        document.dispatchEvent(new Event("nexory:favoritos"));

        mostrarNotificacion(
            "¡Bienvenido a NEXORY!"
        );

        return true;

    } catch (error) {

        baseDatos = null;
        productos = [];
        categorias = [];
        productosFiltrados = [];

        contenedorProductos.innerHTML = "";
        contenedorCategorias.innerHTML = "";

        contadorProductos.textContent =
            "No se pudieron cargar los productos";

        errorCarga.hidden = false;

        Swal.fire({
            icon: "error",
            title: "Error de carga",
            text: "No pudimos obtener los productos. Verificá la conexión, data/catalogo.json y la configuración del catálogo en Supabase.",
            confirmButtonText: "Entendido"
        });

        return false;

    } finally {

        cargando.hidden = true;

        cambiarEstadoFiltros(baseDatos === null);

    }

}


function cambiarEstadoFiltros(deshabilitado) {

    buscarProducto.disabled = deshabilitado;
    filtroCategoria.disabled = deshabilitado;
    filtroMarca.disabled = deshabilitado;
    ordenProductos.disabled = deshabilitado;
    btnFavoritos.disabled = deshabilitado;

    document.querySelector("#limpiarFiltros").disabled =
        deshabilitado;

}


// ========================================
// 6. GENERAR CATEGORÍAS
// ========================================

function generarCategorias() {

    contenedorCategorias.innerHTML = categorias
        .map(categoria => {

            const { id, nombre, icono } = categoria;

            const cantidad = productos.filter(
                producto => producto.categoria === id
            ).length;

            return `
                <button
                    type="button"
                    class="categoria-card"
                    data-categoria="${id}"
                    aria-pressed="false">

                    <i class="bi ${icono}"
                        aria-hidden="true"></i>

                    <h3>${escaparHtml(nombre)}</h3>

                    <p>${cantidad} productos</p>

                </button>
            `;

        })
        .join("");

}


// ========================================
// 7. GENERAR FILTROS
// ========================================

function generarFiltros() {

    filtroCategoria.innerHTML = `
        <option value="todos">
            Todas las categorías
        </option>
    `;

    categorias.forEach(categoria => {

        const opcion = document.createElement("option");

        opcion.value = categoria.id;
        opcion.textContent = categoria.nombre;

        filtroCategoria.appendChild(opcion);

    });


    const marcas = [
        ...new Set(
            productos.map(producto => producto.marca)
        )
    ].sort((primeraMarca, segundaMarca) =>
        primeraMarca.localeCompare(segundaMarca, "es")
    );


    filtroMarca.innerHTML = `
        <option value="todos">
            Todas las marcas
        </option>
    `;

    marcas.forEach(marca => {

        const opcion = document.createElement("option");

        opcion.value = marca;
        opcion.textContent = marca;

        filtroMarca.appendChild(opcion);

    });

}


// ========================================
// 8. DEPARTAMENTOS DE URUGUAY
// ========================================

function generarDepartamentos() {

    departamentoCliente.innerHTML = `
        <option value="">
            Seleccioná un departamento
        </option>
    `;

    baseDatos.departamentos.forEach(departamento => {

        const opcion = document.createElement("option");

        opcion.value = departamento;
        opcion.textContent = departamento;

        departamentoCliente.appendChild(opcion);

    });

}


// ========================================
// 9. ESTADO DEL STOCK
// ========================================

function generarEstadoStock(stock) {

    if (stock === 0) {

        return `
            <span class="producto-stock agotado">
                Sin stock
            </span>
        `;

    }

    if (stock <= 5) {

        return `
            <span class="producto-stock ultimas-unidades">
                ¡Últimas ${stock} unidades!
            </span>
        `;

    }

    return `
        <span class="producto-stock">
            Stock disponible: ${stock}
        </span>
    `;

}


// ========================================
// 10. ETIQUETAS DE PRODUCTOS
// ========================================

function generarEtiqueta(producto) {

    const { descuento, nuevo, destacado } = producto;

    if (descuento > 0) {

        return `
            <span class="producto-etiqueta oferta">
                -${descuento}%
            </span>
        `;

    }

    if (nuevo) {

        return `
            <span class="producto-etiqueta nuevo">
                NUEVO
            </span>
        `;

    }

    if (destacado) {

        return `
            <span class="producto-etiqueta">
                DESTACADO
            </span>
        `;

    }

    return "";

}


// ========================================
// 11. CREAR TARJETAS DE PRODUCTOS
// ========================================

function crearTarjetaProducto(producto) {

    const {
        id,
        nombre,
        marca,
        categoria,
        precio,
        descuento,
        stock,
        imagen,
        descripcion
    } = producto;

    const precioFinal = calcularPrecioFinal(producto);

    const favorito = esFavorito(id);

    const categoriaProducto = categorias.find(
        elemento => elemento.id === categoria
    );

    const iconoCategoria =
        categoriaProducto?.icono || "bi-box-seam";

    const precioAnterior = descuento > 0
        ? `
            <span class="precio-anterior">
                ${formatearPrecio(precio)}
            </span>
        `
        : "";

    return `
        <article class="producto-card"
            data-id="${id}">

            <div class="producto-imagen">

                ${generarEtiqueta(producto)}

                <button
                    type="button"
                    class="btn-favorito ${favorito ? "activo" : ""}"
                    data-accion="favorito"
                    data-id="${id}"
                    aria-pressed="${favorito}"
                    aria-label="${favorito
                        ? "Quitar de favoritos"
                        : "Agregar a favoritos"}">

                    <i class="bi ${favorito
                        ? "bi-heart-fill"
                        : "bi-heart"}"></i>

                </button>

                <img
                    src="${escaparHtml(imagen)}"
                    alt="${escaparHtml(nombre)}"
                    loading="lazy"
                    data-imagen-producto>
                ${producto.imagen_tipo === "ilustracion" ? '<span class="imagen-ilustracion">Ilustración original</span>' : ""}

                <div class="imagen-provisional"
                    aria-hidden="true" hidden>

                    <i class="bi ${iconoCategoria}"></i>

                    <span>NEXORY</span>

                </div>

            </div>

            <div class="producto-info">

                <span class="producto-marca">
                    ${escaparHtml(marca)}
                </span>

                <h3 class="producto-nombre">
                    ${escaparHtml(nombre)}
                </h3>

                <p class="producto-descripcion">
                    ${escaparHtml(descripcion)}
                </p>

                ${producto.imagen_credito ? '<small class="imagen-credito">'+escaparHtml(producto.imagen_credito)+'</small>' : ""}
                <div class="producto-precios">

                    <strong class="producto-precio">
                        ${formatearPrecio(precioFinal)}
                    </strong>

                    ${precioAnterior}

                </div>

                ${generarEstadoStock(stock)}

                <div class="producto-acciones">

                    <button
                        type="button"
                        class="btn-agregar"
                        data-accion="agregar"
                        data-id="${id}"
                        ${stock === 0 ? "disabled" : ""}>

                        <i class="bi bi-cart-plus"></i>

                        ${stock === 0
                            ? "Agotado"
                            : "Agregar al carrito"}

                    </button>

                    <button
                        type="button"
                        class="btn-detalles"
                        data-accion="detalles"
                        data-id="${id}"
                        aria-label="Ver detalles de ${escaparHtml(nombre)}"
                        title="Ver detalles">

                        <i class="bi bi-eye"></i>

                    </button>

                </div>

            </div>

        </article>
    `;

}


// ========================================
// 12. RENDERIZAR PRODUCTOS
// ========================================

export function renderizarProductos() {

    const productosVisibles = productosFiltrados.slice(
        0,
        cantidadVisible
    );

    contenedorProductos.innerHTML = productosVisibles
        .map(crearTarjetaProducto)
        .join("");

    configurarImagenesProvisionales();

    const categoriaActual = categorias.find(categoria => categoria.id === filtroCategoria.value);
    const sincronizando = soloFavoritos && !favoritosCargados && favoritosOcupados;
    const falloFavoritos = soloFavoritos && !favoritosCargados && !favoritosOcupados;
    contadorProductos.textContent = sincronizando ? "Mis favoritos · Cargando…" :
        falloFavoritos ? "Mis favoritos · No disponibles" :
        (soloFavoritos ? "Mis favoritos · " : categoriaActual ? categoriaActual.nombre + " · " : "") +
        `Mostrando ${productosVisibles.length} de ${productosFiltrados.length} productos`;

    document.querySelector("#tituloSinResultados").textContent =
        sincronizando ? "Cargando tus favoritos…" : falloFavoritos ? "No pudimos cargar tus favoritos" :
        soloFavoritos ? (favoritos.length ? "No hay favoritos disponibles" : "Todavía no tenés favoritos") : "No encontramos productos";
    document.querySelector("#textoSinResultados").textContent =
        sincronizando ? "Estamos consultando los productos de tu cuenta." : falloFavoritos ? "Reintentá la sincronización." :
        soloFavoritos ? (favoritos.length ? "Es posible que algún producto ya no esté publicado." : "Tocá el corazón de un producto para guardarlo acá.") : "Probá utilizando otros filtros.";
    document.querySelector("#reintentarFavoritosCatalogo").hidden = !falloFavoritos;
    sinResultados.hidden =
        productosFiltrados.length !== 0;

    cargarMas.hidden =
        cantidadVisible >= productosFiltrados.length;

}


// ========================================
// 13. IMÁGENES PROVISIONALES
// ========================================

function configurarImagenesProvisionales() {

    const imagenes = contenedorProductos
        .querySelectorAll("[data-imagen-producto]");

    imagenes.forEach(imagen => {

        function mostrarImagenProvisional() {

            imagen.hidden = true;

            const provisional = imagen.parentElement
                .querySelector(".imagen-provisional");

            if (provisional) {

                provisional.hidden = false;

            }

        }

        imagen.addEventListener(
            "error",
            mostrarImagenProvisional,
            { once: true }
        );

        if (imagen.complete && imagen.naturalWidth === 0) {

            mostrarImagenProvisional();

        }

    });

}


// ========================================
// 14. BUSCADOR Y FILTROS
// ========================================

// Una búsqueda escrita empieza en todo el catálogo. Los filtros manuales
// siguen disponibles para acotar los resultados después de escribir.
export function buscarEnTodoElCatalogo() {
    if (!baseDatos) return;

    if (buscarProducto.value.trim()) {
        filtroCategoria.value = "todos";
        filtroMarca.value = "todos";
        soloFavoritos = false;
        soloOfertas = false;
        actualizarEstadoBotones();
    }

    aplicarFiltros();
}

export function aplicarFiltros() {

    const textoBusqueda =
        normalizarTexto(buscarProducto.value.trim());

    const categoriaSeleccionada =
        filtroCategoria.value || "todos";

    const marcaSeleccionada =
        filtroMarca.value || "todos";

    const ordenSeleccionado =
        ordenProductos.value || "predeterminado";


    productosFiltrados = productos.filter(producto => {

        const textoProducto = normalizarTexto(
            `${producto.nombre} ${producto.marca} ${producto.descripcion}`
        );

        const coincideBusqueda =
            textoProducto.includes(textoBusqueda);

        const coincideCategoria =
            categoriaSeleccionada === "todos" ||
            producto.categoria === categoriaSeleccionada;

        const coincideMarca =
            marcaSeleccionada === "todos" ||
            producto.marca === marcaSeleccionada;

        const coincideFavoritos =
            !soloFavoritos || esFavorito(producto.id);

        const coincideOfertas =
            !soloOfertas || producto.descuento > 0;

        return (
            coincideBusqueda &&
            coincideCategoria &&
            coincideMarca &&
            coincideFavoritos &&
            coincideOfertas
        );

    });


    switch (ordenSeleccionado) {

        case "menor-precio":

            productosFiltrados.sort(
                (primerProducto, segundoProducto) =>
                    calcularPrecioFinal(primerProducto) -
                    calcularPrecioFinal(segundoProducto)
            );

            break;


        case "mayor-precio":

            productosFiltrados.sort(
                (primerProducto, segundoProducto) =>
                    calcularPrecioFinal(segundoProducto) -
                    calcularPrecioFinal(primerProducto)
            );

            break;


        case "nombre-asc":

            productosFiltrados.sort(
                (primerProducto, segundoProducto) =>
                    primerProducto.nombre.localeCompare(
                        segundoProducto.nombre,
                        "es"
                    )
            );

            break;


        case "nombre-desc":

            productosFiltrados.sort(
                (primerProducto, segundoProducto) =>
                    segundoProducto.nombre.localeCompare(
                        primerProducto.nombre,
                        "es"
                    )
            );

            break;


        default:

            productosFiltrados.sort(
                (primerProducto, segundoProducto) =>
                    primerProducto.id - segundoProducto.id
            );

            break;

    }


    cantidadVisible = productosPorPagina;

    actualizarCategoriasActivas();
    renderizarProductos();

}


// ========================================
// 15. SELECCIONAR CATEGORÍA
// ========================================

export function seleccionarCategoria(categoria) {

    if (!baseDatos || !categorias.some(item => item.id === categoria)) return;

    // Una tarjeta abre la categoría completa, no una combinación de filtros anterior.
    buscarProducto.value = "";
    filtroMarca.value = "todos";
    soloFavoritos = false;
    soloOfertas = false;
    filtroCategoria.value = categoria;
    actualizarEstadoBotones();
    aplicarFiltros();

    // En pantallas angostas los filtros ocupan varias filas. El contador está
    // inmediatamente antes de las tarjetas (o del aviso de categoría vacía).
    const modoCompacto = window.matchMedia("(max-width: 992px)").matches;
    const destino = document.querySelector(modoCompacto ? "#resultadosProductos" : "#productos");
    if (modoCompacto) destino.focus({ preventScroll: true });
    destino.scrollIntoView({ block: "start", behavior: modoCompacto ? "instant" : "auto" });

}


function actualizarCategoriasActivas() {

    const tarjetas = contenedorCategorias
        .querySelectorAll(".categoria-card");

    tarjetas.forEach(tarjeta => {

        const activa =
            tarjeta.dataset.categoria === filtroCategoria.value;

        tarjeta.classList.toggle("activa", activa);

        tarjeta.setAttribute("aria-pressed", activa);

    });

}


// ========================================
// 16. LIMPIAR FILTROS
// ========================================

export function limpiarFiltros() {

    buscarProducto.value = "";
    filtroCategoria.value = "todos";
    filtroMarca.value = "todos";
    ordenProductos.value = "predeterminado";

    soloFavoritos = false;
    soloOfertas = false;

    actualizarEstadoBotones();

    aplicarFiltros();

}


// ========================================
// 17. PAGINACIÓN
// ========================================

export function mostrarMasProductos() {

    cantidadVisible += productosPorPagina;

    renderizarProductos();

}


// ========================================
// 18. SISTEMA DE FAVORITOS
// ========================================

function cargarFavoritos() {

    try {

        const datosGuardados =
            localStorage.getItem(CLAVE_FAVORITOS);

        const datos = JSON.parse(datosGuardados || "[]");

        return Array.isArray(datos)
            ? [...new Set(datos.filter(Number.isInteger))]
            : [];

    } catch (error) {

        return [];

    }

}


function guardarFavoritos() {

    localStorage.setItem(
        CLAVE_FAVORITOS,
        JSON.stringify(favoritos)
    );

}


function esFavorito(id) {

    return favoritos.includes(Number(id));

}


function actualizarContadorFavoritos() {

    contadorFavoritos.textContent = favoritos.length;

}


// Los favoritos de invitado nunca se mezclan con una cuenta.
let accesoFavoritos = null;
let revisionFavoritos = 0;
let favoritosOcupados = false;
let favoritosCargados = true;

function refrescarVistaFavoritos() {
    actualizarContadorFavoritos();
    if (baseDatos) aplicarFiltros();
    document.dispatchEvent(new Event("nexory:favoritos"));
}

export function obtenerFavoritosCuenta() {
    return { ids: [...favoritos], ocupado: favoritosOcupados, cargado: favoritosCargados };
}

export function configurarFavoritosCuenta(acceso) {
    revisionFavoritos++;
    accesoFavoritos = acceso;
    favoritosOcupados = false;
    favoritosCargados = !acceso;
    favoritos = acceso ? [] : cargarFavoritos();
    refrescarVistaFavoritos();
}

export async function sincronizarFavoritosCuenta() {
    const acceso = accesoFavoritos;
    if (!acceso || favoritosOcupados) return;
    const revision = revisionFavoritos;
    favoritosOcupados = true;
    refrescarVistaFavoritos();
    try {
        const ids = await acceso.leer();
        if (revision !== revisionFavoritos) return;
        favoritos = [...new Set(ids.filter(Number.isInteger))];
        favoritosCargados = true;
    } catch {
        if (revision === revisionFavoritos) favoritosCargados = false;
    } finally {
        if (revision === revisionFavoritos) {
            favoritosOcupados = false;
            refrescarVistaFavoritos();
        }
    }
}

export async function alternarFavorito(id) {
    const producto = obtenerProductoPorId(id);
    if (!producto || favoritosOcupados) return;
    if (accesoFavoritos && !favoritosCargados) {
        mostrarNotificacion("No se han cargado tus favoritos. Reintentá desde Mi cuenta.", "warning");
        return;
    }
    const anterior = [...favoritos];
    const yaEsFavorito = esFavorito(producto.id);
    const revision = revisionFavoritos;
    const acceso = accesoFavoritos;
    favoritosOcupados = true;
    try {
        if (acceso) await acceso.cambiar(producto.id, !yaEsFavorito);
        if (revision !== revisionFavoritos) return;
        favoritos = yaEsFavorito ? favoritos.filter(x => x !== producto.id) : [...favoritos, producto.id];
        if (!acceso) guardarFavoritos();
        mostrarNotificacion(yaEsFavorito ? "Producto eliminado de favoritos" : "Producto agregado a favoritos", yaEsFavorito ? "info" : "success");
    } catch {
        if (revision === revisionFavoritos) {
            favoritos = anterior;
            mostrarNotificacion("No se pudieron guardar los favoritos", "error");
        }
    } finally {
        if (revision === revisionFavoritos) {
            favoritosOcupados = false;
            refrescarVistaFavoritos();
        }
    }
}

// ========================================
// 19. FILTRO DE FAVORITOS Y OFERTAS
// ========================================

// Abrir siempre la colección completa. El botón visible permite volver al catálogo.
export function mostrarFavoritos() {
    if (!baseDatos) return;
    buscarProducto.value = "";
    filtroCategoria.value = "todos";
    filtroMarca.value = "todos";
    soloOfertas = false;
    soloFavoritos = true;
    actualizarEstadoBotones();
    aplicarFiltros();
    const destino = document.querySelector("#resultadosProductos");
    destino.focus({ preventScroll: true });
    destino.scrollIntoView({ block: "start", behavior: "instant" });
    if (accesoFavoritos && !favoritosCargados && !favoritosOcupados) sincronizarFavoritosCuenta();
}

export function salirFavoritos() {
    if (!soloFavoritos) return;
    soloFavoritos = false;
    actualizarEstadoBotones();
    aplicarFiltros();
}

export function alternarFiltroOfertas() {

    if (!baseDatos) {

        return;

    }

    soloFavoritos = false;
    soloOfertas = !soloOfertas;

    actualizarEstadoBotones();
    aplicarFiltros();

    mostrarNotificacion(
        soloOfertas
            ? "Mostrando productos en oferta"
            : "Mostrando todas las ofertas y productos",
        "info"
    );

}


function actualizarEstadoBotones() {

    document.querySelector("#tituloCatalogo").textContent = soloFavoritos ? "Mis favoritos" : "Nuestros productos";
    document.querySelector("#subtituloCatalogo").textContent = soloFavoritos ? "Los productos que guardaste para más adelante." : "Encontrá la tecnología ideal para vos.";
    document.querySelector("#filtrosCatalogo").hidden = soloFavoritos;
    document.querySelector("#volverCatalogo").hidden = !soloFavoritos;

    btnFavoritos.classList.toggle(
        "activo",
        soloFavoritos
    );

    btnFavoritos.setAttribute(
        "aria-pressed",
        soloFavoritos
    );

    verOfertas.classList.toggle(
        "activo",
        soloOfertas
    );

}


// ========================================
// 20. DETALLES DEL PRODUCTO
// ========================================

export function mostrarDetallesProducto(id) {

    const producto = obtenerProductoPorId(id);

    if (!producto) {

        return;

    }

    const {
        nombre,
        marca,
        categoria,
        descripcion,
        imagen,
        stock,
        descuento
    } = producto;

    const categoriaProducto = categorias.find(
        elemento => elemento.id === categoria
    );

    Swal.fire({

        titleText: nombre,

        imageUrl: imagen,
        imageAlt: nombre,
        imageWidth: 230,
        imageHeight: 200,

        width: 600,

        html: `
            <div class="detalles-producto">

                ${producto.imagen_tipo === "ilustracion" ? "<p>Imagen: ilustración original (no fotografía).</p>" : ""}
                ${producto.imagen_credito ? "<p>"+escaparHtml(producto.imagen_credito)+"</p>" : ""}
                <p>
                    <strong>Marca:</strong>
                    ${escaparHtml(marca)}
                </p>

                <p>
                    <strong>Categoría:</strong>
                    ${escaparHtml(categoriaProducto?.nombre || categoria)}
                </p>

                <p>
                    <strong>Descripción:</strong>
                    ${escaparHtml(descripcion)}
                </p>

                <p>
                    <strong>Descuento:</strong>
                    ${descuento}%
                </p>

                ${generarEstadoStock(stock)}

                <p class="producto-precio">
                    ${formatearPrecio(
                        calcularPrecioFinal(producto)
                    )}
                </p>

            </div>
        `,

        confirmButtonText: "Cerrar",

        didOpen: popup => {

            const imagenModal =
                popup.querySelector(".swal2-image");

            if (!imagenModal) {

                return;

            }

            function ocultarImagen() {

                imagenModal.style.display = "none";

            }

            imagenModal.addEventListener(
                "error",
                ocultarImagen,
                { once: true }
            );

            if (
                imagenModal.complete &&
                imagenModal.naturalWidth === 0
            ) {

                ocultarImagen();

            }

        }

    });

}
