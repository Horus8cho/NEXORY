import { cargarProductos, aplicarFiltros, seleccionarCategoria, limpiarFiltros,
    mostrarMasProductos, alternarFavorito, alternarFiltroFavoritos,
    alternarFiltroOfertas, mostrarDetallesProducto, obtenerBaseDatos } from "./productos.js";
import { inicializarCarrito, agregarAlCarrito, sincronizarCarrito } from "./carrito.js";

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
    elemento("buscarProducto").addEventListener("input", aplicarFiltros);
    ["filtroCategoria", "filtroMarca", "ordenProductos"].forEach(id =>
        elemento(id).addEventListener("change", aplicarFiltros)
    );
    elemento("limpiarFiltros").addEventListener("click", limpiarFiltros);
    elemento("cargarMas").addEventListener("click", mostrarMasProductos);
    elemento("reintentarCarga").addEventListener("click", iniciarCatalogo);
    elemento("btnFavoritos").addEventListener("click", () => {
        if (obtenerBaseDatos()) alternarFiltroFavoritos();
    });
    elemento("verOfertas").addEventListener("click", evento => {
        evento.preventDefault();
        if (obtenerBaseDatos()) alternarFiltroOfertas();
        cerrarMenu();
    });
    elemento("btnBuscar").addEventListener("click", () => {
        elemento("productos").scrollIntoView({ block: "start" });
        elemento("buscarProducto").focus({ preventScroll: true });
    });
    botonMenu.addEventListener("click", () => {
        const activo = menu.classList.toggle("activa");
        botonMenu.setAttribute("aria-expanded", String(activo));
    });
    menu.querySelectorAll("a").forEach(enlace => enlace.addEventListener("click", cerrarMenu));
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
    const nombre = String(usuarioActual?.user_metadata?.nombre || "Cliente");
    elemento("perfilNombre").textContent = nombre;
    elemento("perfilEmail").textContent = usuarioActual?.email || "";
    elemento("perfilInicial").textContent = Array.from(nombre.trim())[0]?.toUpperCase() || "N";
    elemento("perfilEditarNombre").value = usuarioActual?.user_metadata?.nombre || "";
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
}

function aplicarSesion(sesion) {
    usuarioActual = sesion?.user || null;
    elemento("cuentaIndicador").hidden = !usuarioActual;
    elemento("btnCuenta").classList.toggle("activo", Boolean(usuarioActual));
    elemento("btnCuenta").setAttribute("aria-label", usuarioActual ? "Mi cuenta, sesión iniciada" : "Mi cuenta");
    if (cuentaPanel.open && !cuentaOcupada) {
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
            mostrarVistaCuenta("perfil");
            mensajeCuenta("Contraseña actualizada correctamente.", "exito");
        });
    });
    elemento("formPerfil").addEventListener("submit", evento => {
        evento.preventDefault();
        const nombre = String(new FormData(evento.currentTarget).get("nombre")).trim();
        if (!nombre || !usuarioActual) return mensajeCuenta("Ingresá un nombre válido.", "error");
        operarCuenta(async () => {
            const { data, error } = await clienteAuth.auth.updateUser({ data: { nombre } });
            if (error) throw error;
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

configurarCuenta();
