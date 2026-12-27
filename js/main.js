import { cargarProductos, aplicarFiltros, buscarEnTodoElCatalogo, seleccionarCategoria, limpiarFiltros,
    mostrarMasProductos, alternarFavorito, mostrarFavoritos, salirFavoritos,
    alternarFiltroOfertas, mostrarDetallesProducto, obtenerBaseDatos, obtenerProductoPorId, formatearPrecio, calcularPrecioFinal,
    configurarFavoritosCuenta, sincronizarFavoritosCuenta, obtenerFavoritosCuenta } from "./productos.js";
import { inicializarCarrito, agregarAlCarrito, sincronizarCarrito, configurarPedidosCuenta } from "./carrito.js";

const elemento = id => document.getElementById(id);
const menu = elemento("navegacion");
const botonMenu = elemento("btnMenu");

function cerrarMenu() {
    menu.classList.remove("activa");
    botonMenu.setAttribute("aria-expanded", "false");
}

async function iniciarCatalogo() {
    elemento("btnCarrito").disabled = true;
    const cargado = await cargarProductos();
    if (cargado) sincronizarCarrito();
    elemento("btnCarrito").disabled = !cargado;
}

function configurarEventos() {
    inicializarCarrito();
    elemento("contenedorProductos").addEventListener("click", evento => {
        const boton = evento.target.closest("[data-accion]");
        if (!boton || !obtenerBaseDatos()) return;
        const { accion, id } = boton.dataset;
        if (accion === "agregar") agregarAlCarrito(id);
        if (accion === "favorito") alternarFavorito(id);
        if (accion === "detalles") mostrarDetallesProducto(id);
    });
    elemento("contenedorCategorias").addEventListener("click", evento => {
        const tarjeta = evento.target.closest("[data-categoria]");
        if (tarjeta) seleccionarCategoria(tarjeta.dataset.categoria);
    });
    elemento("buscarProducto").addEventListener("input", buscarEnTodoElCatalogo);
    ["filtroCategoria", "filtroMarca", "ordenProductos"].forEach(id =>
        elemento(id).addEventListener("change", aplicarFiltros)
    );
    elemento("limpiarFiltros").addEventListener("click", limpiarFiltros);
    elemento("cargarMas").addEventListener("click", mostrarMasProductos);
    elemento("reintentarCarga").addEventListener("click", iniciarCatalogo);
    elemento("btnFavoritos").addEventListener("click", () => {
        if (obtenerBaseDatos()) mostrarFavoritos();
    });
    elemento("volverCatalogo").addEventListener("click", () => {
        salirFavoritos();
        elemento("productos").scrollIntoView({ block: "start", behavior: "instant" });
    });
    elemento("reintentarFavoritosCatalogo").addEventListener("click", sincronizarFavoritosCuenta);
    document.querySelectorAll('a[href="#productos"]:not(#verOfertas)').forEach(enlace => enlace.addEventListener("click", salirFavoritos));
    elemento("verOfertas").addEventListener("click", evento => {
        evento.preventDefault();
        if (obtenerBaseDatos()) alternarFiltroOfertas();
        cerrarMenu();
    });
    elemento("btnBuscar").addEventListener("click", () => {
        salirFavoritos();
        elemento("productos").scrollIntoView({ block: "start" });
        elemento("buscarProducto").focus({ preventScroll: true });
    });
    botonMenu.addEventListener("click", () => {
        const activo = menu.classList.toggle("activa");
        botonMenu.setAttribute("aria-expanded", String(activo));
    });
    menu.querySelectorAll("a").forEach(enlace => enlace.addEventListener("click", cerrarMenu));
    // El encabezado es sticky: volver a su posición no equivale a volver al inicio.
    document.querySelectorAll('a[href="#inicio"]').forEach(enlace => {
        enlace.addEventListener("click", evento => {
            if (evento.defaultPrevented || evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
            evento.preventDefault();
            cerrarMenu();
            // Conservá los fragmentos de autenticación; solo sustituí anclas de navegación.
            if (["#productos", "#categorias", "#nosotros", "#inicio"].includes(location.hash)) {
                history.replaceState(history.state, "", "#inicio");
            }
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        });
    });
}

configurarEventos();
iniciarCatalogo();

// Cuenta del cliente: Supabase Auth. El catálogo y el carrito son independientes.
const cuentaPanel = elemento("cuentaPanel");
const cuentaFormularios = [...cuentaPanel.querySelectorAll("[data-cuenta-form]")];
const cuentaTabs = elemento("cuentaTabs");
const cuentaConexion = elemento("cuentaConexion");
const cuentaMensaje = elemento("cuentaMensaje");
let clienteAuth = null;
let usuarioActual = null;
let vistaCuenta = "ingreso";
let recuperandoClave = false;
let cuentaOcupada = false;

function mensajeCuenta(texto = "", tipo = "") {
    cuentaMensaje.textContent = texto;
    cuentaMensaje.dataset.tipo = tipo;
}

function estadoConexion(texto, tipo = "") {
    cuentaConexion.textContent = texto;
    cuentaConexion.dataset.tipo = tipo;
    cuentaConexion.hidden = !texto;
}

function habilitarCuenta() {
    cuentaPanel.querySelectorAll('button[type="submit"], #cuentaSalir').forEach(boton => {
        boton.disabled = !clienteAuth || cuentaOcupada;
    });
}

function limpiarClaves() {
    cuentaPanel.querySelectorAll('input[autocomplete="current-password"], input[autocomplete="new-password"]').forEach(input => {
        input.value = "";
        input.type = "password";
    });
    cuentaPanel.querySelectorAll("[data-ver-clave]").forEach(boton => {
        boton.setAttribute("aria-pressed", "false");
        boton.setAttribute("aria-label", "Mostrar contraseña");
        boton.querySelector("span").textContent = "Ver";
    });
}

function actualizarPerfil() {
    const { nombre: nombreGuardado = "", apellido = "", telefono = "" } = usuarioActual?.user_metadata || {};
    const nombre = [nombreGuardado, apellido].filter(Boolean).join(" ") || "Cliente";
    elemento("perfilNombre").textContent = nombre;
    elemento("perfilEmail").textContent = usuarioActual?.email || "";
    elemento("perfilInicial").textContent = Array.from(nombre.trim())[0]?.toUpperCase() || "N";
    elemento("perfilEditarNombre").value = nombreGuardado;
    elemento("perfilApellido").value = apellido;
    elemento("perfilTelefono").value = telefono;
}

function mostrarVistaCuenta(vista, limpiarMensaje = true) {
    if (recuperandoClave) vista = "nueva";
    else if (usuarioActual) vista = "perfil";
    else if (vista === "perfil" || vista === "nueva") vista = "ingreso";
    vistaCuenta = vista;
    cuentaFormularios.forEach(seccion => {
        seccion.hidden = seccion.dataset.cuentaForm !== vista;
    });
    cuentaTabs.hidden = !["ingreso", "registro"].includes(vista);
    cuentaTabs.querySelectorAll("button").forEach(boton => {
        boton.setAttribute("aria-pressed", String(boton.dataset.cuentaVista === vista));
    });
    const titulos = {
        ingreso: ["Mi cuenta", "Entrá a tu cuenta o creá una nueva."],
        registro: ["Creá tu cuenta", "Sumate a NEXORY."],
        recuperar: ["Recuperar acceso", "Te enviaremos las instrucciones por correo."],
        nueva: ["Nueva contraseña", "Elegí una contraseña nueva para tu cuenta."],
        perfil: ["Mi cuenta", "Gestioná los datos de tu perfil."]
    };
    elemento("cuentaTitulo").textContent = titulos[vista][0];
    elemento("cuentaSubtitulo").textContent = titulos[vista][1];
    if (vista === "perfil") actualizarPerfil();
    if (limpiarMensaje) mensajeCuenta();
    habilitarCuenta();
}

function abrirCuenta() {
    mostrarVistaCuenta(usuarioActual ? "perfil" : "ingreso");
    if (!cuentaPanel.open) cuentaPanel.showModal();
    if (usuarioActual && !recuperandoClave) mostrarTabCliente("perfil");
}

let revisionAdmin = 0;
function aplicarSesion(sesion) {
    const anterior = usuarioActual?.id || null;
    usuarioActual = sesion?.user || null;
    cambiarCliente(recuperandoClave ? null : usuarioActual?.id || null);
    const solicitudAdmin = ++revisionAdmin;
    const adminId = usuarioActual?.id;
    elemento("enlaceAdmin").hidden = true;
    if (adminId && !recuperandoClave) setTimeout(async () => {
        try {
            const { data, error } = await clienteAuth.from("nexory_admins").select("user_id").eq("user_id", adminId).maybeSingle();
            if (solicitudAdmin === revisionAdmin && usuarioActual?.id === adminId && !recuperandoClave)
                elemento("enlaceAdmin").hidden = Boolean(error || !data);
        } catch { /* El enlace permanece oculto. */ }
    }, 0);
    elemento("cuentaIndicador").hidden = !usuarioActual;
    elemento("btnCuenta").classList.toggle("activo", Boolean(usuarioActual));
    elemento("btnCuenta").setAttribute("aria-label", usuarioActual ? "Mi cuenta, sesión iniciada" : "Mi cuenta");
    if (cuentaPanel.open && !cuentaOcupada && anterior !== (usuarioActual?.id || null)) {
        mostrarVistaCuenta(usuarioActual ? "perfil" : "ingreso", false);
    }
}

function errorDeCuenta(error) {
    const mensajes = {
        invalid_credentials: "Correo o contraseña incorrectos.",
        email_not_confirmed: "Confirmá tu correo antes de iniciar sesión.",
        weak_password: "Elegí una contraseña más segura.",
        over_email_send_rate_limit: "Esperá un momento antes de solicitar otro correo.",
        over_request_rate_limit: "Demasiados intentos. Volvé a probar más tarde.",
        same_password: "La nueva contraseña debe ser distinta a la anterior.",
        signup_disabled: "Por ahora no es posible crear cuentas."
    };
    return mensajes[error?.code] || "No pudimos completar la solicitud. Verificá la conexión e intentá nuevamente.";
}

function paginaDeRetorno() {
    // Solo retornamos a esta misma página; no conservamos parámetros ni fragmentos.
    return location.origin + location.pathname;
}

async function operarCuenta(operacion) {
    if (!clienteAuth || cuentaOcupada) return;
    cuentaOcupada = true;
    habilitarCuenta();
    mensajeCuenta("Procesando…");
    try {
        await operacion();
    } catch (error) {
        mensajeCuenta(errorDeCuenta(error), "error");
    } finally {
        // Las contraseñas nunca se guardan en el storage de la tienda.
        limpiarClaves();
        cuentaOcupada = false;
        habilitarCuenta();
    }
}

async function conectarCuenta() {
    try {
        const respuesta = await fetch("./data/auth.json", { cache: "no-store" });
        if (!respuesta.ok) throw new Error("Configuración no disponible");
        const { supabaseUrl, supabasePublishableKey } = await respuesta.json();
        if (!supabaseUrl || !supabasePublishableKey) {
            estadoConexion("Acceso aún no activado. Podés explorar las pantallas; las compras siguen en modo simulado.");
            return;
        }
        const url = new URL(supabaseUrl);
        if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") ||
            !supabasePublishableKey.startsWith("sb_publishable_")) {
            estadoConexion("Configuración de autenticación incompleta o inválida.", "error");
            return;
        }
        // Carga diferida: no bloquea el catálogo cuando no hay configuración.
        const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.102.0/+esm");
        clienteAuth = createClient(url.origin, supabasePublishableKey, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        clienteAuth.auth.onAuthStateChange((evento, sesion) => {
            if (evento === "PASSWORD_RECOVERY" && sesion) {
                recuperandoClave = true;
                aplicarSesion(sesion);
                abrirCuenta();
            } else {
                if (evento === "SIGNED_OUT") recuperandoClave = false;
                aplicarSesion(sesion);
            }
        });
        const { data, error } = await clienteAuth.auth.getSession();
        if (error) throw error;
        aplicarSesion(data.session);
        estadoConexion("");
        habilitarCuenta();
    } catch {
        clienteAuth = null;
        aplicarSesion(null);
        estadoConexion("No se pudo iniciar el servicio de cuentas. El catálogo sigue disponible.", "error");
        habilitarCuenta();
    }
}

function configurarCuenta() {
    elemento("btnCuenta").addEventListener("click", abrirCuenta);
    elemento("cuentaFooter").addEventListener("click", abrirCuenta);
    elemento("cerrarCuenta").addEventListener("click", () => cuentaPanel.close());
    cuentaPanel.addEventListener("close", () => {
        limpiarClaves();
        mensajeCuenta();
    });
    cuentaPanel.addEventListener("click", evento => {
        const boton = evento.target.closest("[data-cuenta-vista], [data-ver-clave]");
        if (!boton) return;
        if (boton.dataset.cuentaVista) {
            if (cuentaOcupada) return;
            limpiarClaves();
            mostrarVistaCuenta(boton.dataset.cuentaVista);
        } else {
            const input = elemento(boton.dataset.verClave);
            const visible = input.type === "password";
            input.type = visible ? "text" : "password";
            boton.setAttribute("aria-pressed", String(visible));
            boton.setAttribute("aria-label", visible ? "Ocultar contraseña" : "Mostrar contraseña");
            boton.querySelector("span").textContent = visible ? "Ocultar" : "Ver";
        }
    });
    elemento("cuentaIngreso").addEventListener("submit", evento => {
        evento.preventDefault();
        const datos = new FormData(evento.currentTarget);
        operarCuenta(async () => {
            const { data, error } = await clienteAuth.auth.signInWithPassword({
                email: String(datos.get("email")).trim(), password: String(datos.get("password"))
            });
            if (error) throw error;
            aplicarSesion(data.session);
            mostrarVistaCuenta("perfil");
            mensajeCuenta("¡Bienvenido a NEXORY!", "exito");
        });
    });
    elemento("cuentaRegistro").addEventListener("submit", evento => {
        evento.preventDefault();
        const datos = new FormData(evento.currentTarget);
        const nombre = String(datos.get("nombre")).trim();
        const password = String(datos.get("password"));
        if (!nombre) return mensajeCuenta("Ingresá tu nombre.", "error");
        if (password.length < 10 || password !== datos.get("repetir")) {
            return mensajeCuenta("Las contraseñas deben coincidir y tener al menos 10 caracteres.", "error");
        }
        operarCuenta(async () => {
            const { data, error } = await clienteAuth.auth.signUp({
                email: String(datos.get("email")).trim(), password,
                options: { data: { nombre }, emailRedirectTo: paginaDeRetorno() }
            });
            if (error) throw error;
            aplicarSesion(data.session);
            mostrarVistaCuenta(data.session ? "perfil" : "ingreso");
            elemento("cuentaRegistro").reset();
            mensajeCuenta(data.session ? "¡Tu cuenta ya está lista!" :
                "Revisá tu correo para confirmar el registro, si corresponde.", "exito");
        });
    });
    elemento("cuentaRecuperar").addEventListener("submit", evento => {
        evento.preventDefault();
        const email = String(new FormData(evento.currentTarget).get("email")).trim();
        operarCuenta(async () => {
            const { error } = await clienteAuth.auth.resetPasswordForEmail(email, { redirectTo: paginaDeRetorno() });
            if (error) throw error;
            mensajeCuenta("Si existe una cuenta, recibirás un correo con las instrucciones.", "exito");
        });
    });
    elemento("cuentaNuevaClave").addEventListener("submit", evento => {
        evento.preventDefault();
        const datos = new FormData(evento.currentTarget);
        const password = String(datos.get("password"));
        if (!recuperandoClave || !usuarioActual) return mensajeCuenta("Solicitá un nuevo enlace de recuperación.", "error");
        if (password.length < 10 || password !== datos.get("repetir")) {
            return mensajeCuenta("Las contraseñas deben coincidir y tener al menos 10 caracteres.", "error");
        }
        operarCuenta(async () => {
            const { error } = await clienteAuth.auth.updateUser({ password });
            if (error) throw error;
            recuperandoClave = false;
            cambiarCliente(usuarioActual?.id || null);
            mostrarVistaCuenta("perfil");
            mensajeCuenta("Contraseña actualizada correctamente.", "exito");
        });
    });
    elemento("formPerfil").addEventListener("submit", evento => {
        evento.preventDefault();
        const campos = new FormData(evento.currentTarget);
        const nombre = String(campos.get("nombre")).trim();
        const apellido = String(campos.get("apellido")).trim();
        const telefono = String(campos.get("telefono")).trim();
        const id = usuarioActual?.id;
        if (!nombre || !usuarioActual) return mensajeCuenta("Ingresá un nombre válido.", "error");
        operarCuenta(async () => {
            const { data, error } = await clienteAuth.auth.updateUser({ data: { nombre, apellido, telefono } });
            if (error) throw error;
            if (usuarioActual?.id !== id) return;
            usuarioActual = data.user;
            actualizarPerfil();
            mensajeCuenta("Cambios guardados.", "exito");
        });
    });
    elemento("cuentaSalir").addEventListener("click", () => operarCuenta(async () => {
        const { error } = await clienteAuth.auth.signOut({ scope: "local" });
        if (error) throw error;
        recuperandoClave = false;
        aplicarSesion(null);
        mostrarVistaCuenta("ingreso");
        mensajeCuenta("Sesión cerrada.", "exito");
    }));
    habilitarCuenta();
    conectarCuenta();
}

// Datos de cuenta privados: cada petición se limita al usuario activo.
let idCliente = null;
let revisionCliente = 0;
let tabCliente = "perfil";
let direccionEditada = null;
let revisionDirecciones = 0;
let revisionPedidos = 0;

function clienteVigente(id, revision = revisionCliente) {
    return Boolean(id && idCliente === id && usuarioActual?.id === id && revision === revisionCliente && !recuperandoClave);
}

function cambiarCliente(id) {
    if (id === idCliente) return;
    idCliente = id;
    const revision = ++revisionCliente;
    cerrarFormDireccion();
    ["listaDirecciones", "listaFavoritosCuenta", "listaPedidosCuenta"].forEach(clave => elemento(clave).replaceChildren());
    elemento("formPerfil").reset();
    actualizarPerfil();
    mostrarTabCliente("perfil", false);
    if (!id) {
        configurarFavoritosCuenta(null);
        configurarPedidosCuenta(null);
        return;
    }
    const cliente = clienteAuth;
    const verificar = () => {
        if (!clienteVigente(id, revision)) throw new Error("Cuenta cambiada");
    };
    configurarFavoritosCuenta({
        leer: async () => {
            verificar();
            const { data, error } = await cliente.from("nexory_favoritos").select("producto_id").eq("user_id", id);
            if (error) throw error;
            verificar();
            return data.map(({ producto_id }) => producto_id);
        },
        cambiar: async (producto_id, agregar) => {
            verificar();
            const tabla = cliente.from("nexory_favoritos");
            const { error } = await (agregar
                ? tabla.insert({ user_id: id, producto_id })
                : tabla.delete().eq("user_id", id).eq("producto_id", producto_id));
            if (error && !(agregar && error.code === "23505")) throw error;
            verificar();
        }
    });
    configurarPedidosCuenta({
        guardar: async pedido => {
            verificar();
            const { error } = await cliente.from("nexory_pedidos_demo").insert({ user_id: id, numero: pedido.numero, detalle: pedido });
            if (error) throw error;
            verificar();
        },
        abrir: () => { verificar(); abrirCuenta(); mostrarTabCliente("pedidos"); }
    });
    // No realizar peticiones dentro del callback de cambio de sesión de Auth.
    setTimeout(() => { if (clienteVigente(id, revision)) sincronizarFavoritosCuenta(); }, 0);
}

function mostrarTabCliente(tab, cargar = true) {
    tabCliente = tab;
    cuentaPanel.querySelectorAll("[data-cliente-tab]").forEach(boton =>
        boton.setAttribute("aria-pressed", String(boton.dataset.clienteTab === tab)));
    cuentaPanel.querySelectorAll("[data-cliente-seccion]").forEach(seccion =>
        seccion.hidden = seccion.dataset.clienteSeccion !== tab);
    if (!cargar || !clienteVigente(idCliente)) return;
    mensajeCuenta();
    if (tab === "direcciones") cargarDirecciones();
    if (tab === "favoritos") { renderFavoritosCuenta(); sincronizarFavoritosCuenta(); }
    if (tab === "pedidos") cargarPedidosCuenta();
}

function nodoCliente(etiqueta, texto, clase) {
    const nodo = document.createElement(etiqueta);
    nodo.textContent = texto;
    if (clase) nodo.className = clase;
    return nodo;
}

function estadoLista(id, texto) {
    elemento(id).replaceChildren(nodoCliente("p", texto, "cliente-estado"));
}

function botonCliente(texto, accion, eliminar = false) {
    const boton = nodoCliente("button", texto, "cuenta-secundario" + (eliminar ? " cliente-eliminar" : ""));
    boton.type = "button";
    boton.addEventListener("click", accion);
    return boton;
}

function cerrarFormDireccion() {
    direccionEditada = null;
    elemento("formDireccion").reset();
    elemento("formDireccion").hidden = true;
}

function abrirFormDireccion(direccion = null) {
    if (!clienteVigente(idCliente) || cuentaOcupada) return;
    const departamentos = obtenerBaseDatos()?.departamentos;
    if (!departamentos?.length) return mensajeCuenta("Esperá a que cargue el catálogo e intentá de nuevo.", "error");
    const formulario = elemento("formDireccion");
    cerrarFormDireccion();
    const selector = elemento("dirDepartamento");
    selector.replaceChildren(new Option("Seleccioná (ej.: Canelones)", ""), ...departamentos.map(nombre => new Option(nombre, nombre)));
    direccionEditada = direccion?.id || null;
    ["alias", "destinatario", "calle", "localidad", "departamento", "codigo_postal"].forEach(campo => {
        formulario.elements.namedItem(campo).value = direccion?.[campo] || "";
    });
    elemento("direccionTitulo").textContent = direccion ? "Editar dirección" : "Nueva dirección";
    formulario.hidden = false;
    elemento("dirAlias").focus();
}

async function cargarDirecciones() {
    const id = idCliente, revision = revisionCliente, solicitud = ++revisionDirecciones;
    if (!clienteVigente(id, revision)) return;
    estadoLista("listaDirecciones", "Cargando direcciones…");
    try {
        const { data, error } = await clienteAuth.from("nexory_direcciones")
            .select("id,alias,destinatario,calle,localidad,departamento,codigo_postal")
            .eq("user_id", id).order("created_at", { ascending: false });
        if (!clienteVigente(id, revision) || solicitud !== revisionDirecciones) return;
        if (error) throw error;
        if (!data.length) return estadoLista("listaDirecciones", "Todavía no guardaste ninguna dirección.");
        const lista = elemento("listaDirecciones");
        lista.replaceChildren();
        data.forEach(direccion => {
            const tarjeta = nodoCliente("article", "", "cliente-item");
            const acciones = nodoCliente("div", "", "cliente-acciones");
            acciones.append(botonCliente("Editar", () => abrirFormDireccion(direccion)),
                botonCliente("Eliminar", () => eliminarDireccion(direccion.id), true));
            tarjeta.append(nodoCliente("h4", direccion.alias), nodoCliente("p", direccion.destinatario),
                nodoCliente("p", direccion.calle), nodoCliente("p", [direccion.localidad, direccion.departamento, direccion.codigo_postal].filter(Boolean).join(" · ")), acciones);
            lista.append(tarjeta);
        });
    } catch {
        if (clienteVigente(id, revision) && solicitud === revisionDirecciones) estadoLista("listaDirecciones", "No se pudieron cargar. Revisá la configuración y volvé a seleccionar Direcciones.");
    }
}

function guardarDireccion(evento) {
    evento.preventDefault();
    const id = idCliente, revision = revisionCliente, editada = direccionEditada;
    if (!clienteVigente(id, revision)) return;
    const datos = Object.fromEntries([...new FormData(evento.currentTarget)].map(([campo, valor]) => [campo, String(valor).trim()]));
    if (!datos.alias || datos.destinatario.length < 2 || datos.calle.length < 3 || datos.localidad.length < 2 || !obtenerBaseDatos()?.departamentos.includes(datos.departamento)) {
        return mensajeCuenta("Completá correctamente los campos de la dirección.", "error");
    }
    operarCuenta(async () => {
        if (!clienteVigente(id, revision)) return;
        const tabla = clienteAuth.from("nexory_direcciones");
        const { error } = await (editada
            ? tabla.update(datos).eq("user_id", id).eq("id", editada)
            : tabla.insert({ ...datos, user_id: id })).select("id").single();
        if (error) throw error;
        if (!clienteVigente(id, revision)) return;
        cerrarFormDireccion();
        mensajeCuenta("Dirección guardada.", "exito");
        await cargarDirecciones();
    });
}

async function eliminarDireccion(direccionId) {
    const id = idCliente, revision = revisionCliente;
    if (!clienteVigente(id, revision) || cuentaOcupada) return;
    const resultado = await Swal.fire({ target: cuentaPanel, title: "¿Eliminar dirección?", icon: "question",
        showCancelButton: true, confirmButtonText: "Eliminar", cancelButtonText: "Cancelar" });
    if (!resultado.isConfirmed || !clienteVigente(id, revision)) return;
    operarCuenta(async () => {
        const { error } = await clienteAuth.from("nexory_direcciones").delete().eq("user_id", id).eq("id", direccionId);
        if (error) throw error;
        if (!clienteVigente(id, revision)) return;
        cerrarFormDireccion();
        mensajeCuenta("Dirección eliminada.", "exito");
        await cargarDirecciones();
    });
}

function renderFavoritosCuenta() {
    if (!clienteVigente(idCliente)) return;
    const { ids, ocupado, cargado } = obtenerFavoritosCuenta();
    if (ocupado) return estadoLista("listaFavoritosCuenta", "Sincronizando favoritos…");
    if (!cargado) return estadoLista("listaFavoritosCuenta", "No se cargaron los favoritos. Presioná Actualizar.");
    if (!ids.length) return estadoLista("listaFavoritosCuenta", "Todavía no tenés favoritos en esta cuenta.");
    if (!obtenerBaseDatos()) return estadoLista("listaFavoritosCuenta", "Esperando el catálogo…");
    const lista = elemento("listaFavoritosCuenta");
    lista.replaceChildren();
    ids.forEach(id => {
        const producto = obtenerProductoPorId(id);
        const tarjeta = nodoCliente("article", "", "cliente-item");
        tarjeta.append(nodoCliente("h4", producto?.nombre || "Producto no disponible"));
        if (producto) {
            tarjeta.append(nodoCliente("p", formatearPrecio(calcularPrecioFinal(producto)) + " UYU"),
                botonCliente("Quitar de favoritos", () => alternarFavorito(id), true));
        }
        lista.append(tarjeta);
    });
}

async function cargarPedidosCuenta() {
    const id = idCliente, revision = revisionCliente, solicitud = ++revisionPedidos;
    if (!clienteVigente(id, revision)) return;
    estadoLista("listaPedidosCuenta", "Cargando pedidos simulados…");
    try {
        async function leerCuentaPaginada(tabla,columnas,orden) {
            const filas=[];
            for(let desde=0;;desde+=500) {
                let query=clienteAuth.from(tabla).select(columnas).eq("user_id",id);
                for(const [campo,asc] of orden)query=query.order(campo,{ascending:asc});
                const {data,error}=await query.range(desde,desde+499);
                if(error)throw error;
                if(!clienteVigente(id,revision)||solicitud!==revisionPedidos)throw Error("Cuenta cambiada");
                filas.push(...data);
                if(data.length<500)return filas;
            }
        }
        const [data,seguimiento] = await Promise.all([
            leerCuentaPaginada("nexory_pedidos_demo","numero,detalle,created_at",[["created_at",false],["numero",true]]),
            leerCuentaPaginada("nexory_seguimiento_demo","numero,estado,actualizado_at",[["numero",true]]).catch(()=>null)
        ]);
        if (!clienteVigente(id, revision) || solicitud !== revisionPedidos) return;
        if (!data.length) return estadoLista("listaPedidosCuenta", "Todavía no tenés compras simuladas en esta cuenta.");
        const lista = elemento("listaPedidosCuenta");
        lista.replaceChildren();
        const nombresEstado={pendiente:"Pendiente",confirmado:"Confirmado",preparando:"Preparando",enviado:"Enviado",entregado:"Entregado",cancelado:"Cancelado"};
        const porNumero=new Map((seguimiento||[]).map(x=>[x.numero,x.estado]));
        data.forEach(({ numero, detalle, created_at }) => {
            const tarjeta = nodoCliente("article", "", "cliente-item");
            tarjeta.append(nodoCliente("h4", numero), nodoCliente("p", new Date(created_at).toLocaleString("es-UY")),
                nodoCliente("span", "Simulación", "cliente-demo"));
            if(seguimiento)tarjeta.append(nodoCliente("p","Seguimiento de prueba: "+(nombresEstado[porNumero.get(numero)||"pendiente"]||"Pendiente")));
            if (Array.isArray(detalle?.productos)) detalle.productos.forEach(producto => {
                if (producto && typeof producto.nombre === "string") tarjeta.append(nodoCliente("p", producto.nombre + " × " + String(producto.cantidad)));
            });
            if (Number.isFinite(detalle?.total)) tarjeta.append(nodoCliente("h4", "Total: " + formatearPrecio(detalle.total) + " UYU"));
            lista.append(tarjeta);
        });
    } catch {
        if (clienteVigente(id, revision) && solicitud === revisionPedidos) estadoLista("listaPedidosCuenta", "No se pudieron cargar los pedidos. Presioná Actualizar.");
    }
}

function configurarPanelCliente() {
    cuentaPanel.querySelectorAll("[data-cliente-tab]").forEach(boton =>
        boton.addEventListener("click", () => { if (!cuentaOcupada) mostrarTabCliente(boton.dataset.clienteTab); }));
    elemento("nuevaDireccion").addEventListener("click", () => abrirFormDireccion());
    elemento("cancelarDireccion").addEventListener("click", cerrarFormDireccion);
    elemento("formDireccion").addEventListener("submit", guardarDireccion);
    elemento("refrescarFavoritos").addEventListener("click", sincronizarFavoritosCuenta);
    elemento("refrescarPedidos").addEventListener("click", cargarPedidosCuenta);
    elemento("irFavoritos").addEventListener("click", () => {
        cuentaPanel.close(); mostrarFavoritos();
    });
    document.addEventListener("nexory:favoritos", renderFavoritosCuenta);
    elemento("cambiarClaveCuenta").addEventListener("click", () => {
        if (!clienteVigente(idCliente) || !usuarioActual.email) return;
        operarCuenta(async () => {
            const { error } = await clienteAuth.auth.resetPasswordForEmail(usuarioActual.email, { redirectTo: paginaDeRetorno() });
            if (error) throw error;
            mensajeCuenta("Revisá tu correo para cambiar la contraseña.", "exito");
        });
    });
}

configurarPanelCliente();
configurarCuenta();
