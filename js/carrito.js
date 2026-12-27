// Carrito y circuito de compra simulado.
import { obtenerProductoPorId, obtenerBaseDatos, calcularPrecioFinal,
    formatearPrecio, mostrarNotificacion, escaparHtml } from "./productos.js";

const CLAVE_CARRITO = "nexoryCarrito";
const CLAVE_CUPON = "nexoryCupon";
const CLAVE_PEDIDOS = "nexoryPedidos";
const elemento = id => document.getElementById(id);
const panel = elemento("carritoPanel");
const checkout = elemento("checkoutPanel");
const formulario = elemento("formularioCompra");

function leerStorage(clave, alternativa) {
    try {
        return JSON.parse(localStorage.getItem(clave)) || alternativa;
    } catch {
        return alternativa;
    }
}

function guardarStorage(clave, valor) {
    try {
        localStorage.setItem(clave, JSON.stringify(valor));
        return true;
    } catch {
        return false;
    }
}

const carritoGuardado = leerStorage(CLAVE_CARRITO, []);
let carrito = Array.isArray(carritoGuardado) ? carritoGuardado : [];
const cuponGuardado = leerStorage(CLAVE_CUPON, "");
let codigoCupon = typeof cuponGuardado === "string" ? cuponGuardado : cuponGuardado?.codigo || "";
let compraEnCurso = false;
// Las simulaciones firmadas se guardan en su propia cuenta, sin datos de envío.
let accesoPedidos = null;
export function configurarPedidosCuenta(acceso) { accesoPedidos = acceso; }

function guardarCarrito() {
    const carritoGuardado = guardarStorage(CLAVE_CARRITO, carrito);
    const cuponGuardado = guardarStorage(CLAVE_CUPON, codigoCupon);
    if (!carritoGuardado || !cuponGuardado) {
        mostrarNotificacion("No se pudo guardar el carrito en este navegador.", "warning");
    }
}

export function sincronizarCarrito() {
    if (!obtenerBaseDatos()) return;
    const cantidades = new Map();
    carrito.forEach(item => {
        const id = Number(item?.id || item?.productoId || item?.producto?.id);
        const cantidad = Number(item?.cantidad);
        const producto = obtenerProductoPorId(id);
        if (producto && Number.isInteger(cantidad) && cantidad > 0 && producto.stock > 0) {
            cantidades.set(id, Math.min((cantidades.get(id) || 0) + cantidad, producto.stock));
        }
    });
    carrito = Array.from(cantidades, ([id, cantidad]) => ({ id, cantidad }));
    renderizarCarrito();
    guardarCarrito();
}

function obtenerItems() {
    return carrito.map(({ id, cantidad }) => {
        const producto = obtenerProductoPorId(id);
        return producto ? { producto, cantidad, precioUnitario: calcularPrecioFinal(producto) } : null;
    }).filter(Boolean);
}

function calcularTotales() {
    const datos = obtenerBaseDatos();
    const items = obtenerItems();
    const subtotal = items.reduce((suma, { cantidad, precioUnitario }) => suma + cantidad * precioUnitario, 0);
    const cupon = datos?.cupones.find(item => item.activo && item.codigo === codigoCupon && subtotal >= item.compraMinima);
    const descuento = cupon ? Math.round(subtotal * cupon.descuento / 100) : 0;
    // El umbral de envío se calcula sobre los productos tras aplicar el cupón.
    const neto = subtotal - descuento;
    const envio = items.length && neto < (datos?.configuracion.envioGratisDesde || 5000)
        ? (datos?.configuracion.costoEnvio ?? 250) : 0;
    return { items, subtotal, descuento, envio, total: neto + envio, cupon };
}

function actualizarTotales() {
    const { items, subtotal, descuento, envio, total, cupon } = calcularTotales();
    elemento("subtotalCarrito").textContent = formatearPrecio(subtotal);
    elemento("descuentoCarrito").textContent = "-" + formatearPrecio(descuento);
    elemento("envioCarrito").textContent = envio === 0 && items.length ? "Gratis" : formatearPrecio(envio);
    elemento("totalCarrito").textContent = formatearPrecio(total);
    elemento("totalCheckout").textContent = formatearPrecio(total);
    elemento("quitarCupon").hidden = !codigoCupon;
    elemento("estadoCupon").textContent = cupon
        ? `${cupon.codigo} aplicado: ${cupon.descuento}% de descuento.`
        : codigoCupon ? "El cupón ya no cumple la compra mínima." : "";
    elemento("detalleCheckout").innerHTML = `
        <div class="checkout-productos">${items.map(({ producto, cantidad, precioUnitario }) => `
            <div class="resumen-fila"><span>${cantidad} × ${escaparHtml(producto.nombre)}</span>
            <strong>${formatearPrecio(cantidad * precioUnitario)}</strong></div>`).join("")}</div>
        <div class="resumen-fila"><span>Subtotal</span><strong>${formatearPrecio(subtotal)}</strong></div>
        <div class="resumen-fila"><span>Descuento por cupón</span><strong>-${formatearPrecio(descuento)}</strong></div>
        <div class="resumen-fila"><span>Envío</span><strong>${envio ? formatearPrecio(envio) : "Gratis"}</strong></div>`;
}

function renderizarCarrito() {
    const items = obtenerItems();
    elemento("contadorCarrito").textContent = items.reduce((suma, item) => suma + item.cantidad, 0);
    elemento("carritoVacio").hidden = items.length > 0;
    elemento("resumenCarrito").hidden = items.length === 0;
    elemento("contenedorCarrito").innerHTML = items.map(({ producto, cantidad, precioUnitario }) => `
        <article class="carrito-item">
            <div class="carrito-item-imagen"><img src="${escaparHtml(producto.imagen)}" alt="${escaparHtml(producto.nombre)}"></div>
            <div class="carrito-item-info">
                <h3>${escaparHtml(producto.nombre)}</h3>
                <p class="carrito-item-precio">${formatearPrecio(precioUnitario * cantidad)}</p>
                <div class="control-cantidad">
                    <button type="button" data-accion="restar" data-id="${producto.id}" aria-label="Restar unidad" ${cantidad <= 1 ? "disabled" : ""}>−</button>
                    <span>${cantidad}</span>
                    <button type="button" data-accion="sumar" data-id="${producto.id}" aria-label="Sumar unidad" ${cantidad >= producto.stock ? "disabled" : ""}>+</button>
                </div>
            </div>
            <button type="button" class="btn-eliminar" data-accion="eliminar" data-id="${producto.id}" aria-label="Eliminar ${escaparHtml(producto.nombre)}"><i class="bi bi-trash3"></i></button>
        </article>`).join("");
    elemento("contenedorCarrito").querySelectorAll("img").forEach(imagen => {
        const reemplazar = () => {
            const icono = document.createElement("i");
            icono.className = "bi bi-box-seam";
            icono.setAttribute("aria-hidden", "true");
            imagen.replaceWith(icono);
        };
        imagen.addEventListener("error", reemplazar, { once: true });
        if (imagen.complete && !imagen.naturalWidth) reemplazar();
    });
    actualizarTotales();
}

function actualizarCarrito() {
    if (!carrito.length) {
        codigoCupon = "";
        elemento("codigoCupon").value = "";
    }
    renderizarCarrito();
    guardarCarrito();
}

export function agregarAlCarrito(id, notificar = true) {
    const producto = obtenerProductoPorId(id);
    if (!producto || producto.stock <= 0) return;
    const item = carrito.find(item => item.id === producto.id);
    if (item && item.cantidad >= producto.stock) {
        mostrarNotificacion("No hay más unidades disponibles.", "warning");
        return;
    }
    if (item) item.cantidad++;
    else carrito.push({ id: producto.id, cantidad: 1 });
    actualizarCarrito();
    if (notificar) mostrarNotificacion("Producto agregado al carrito");
}

function cambiarCantidad(id, diferencia) {
    const item = carrito.find(item => item.id === Number(id));
    if (!item) return;
    if (diferencia > 0) agregarAlCarrito(id, false);
    else if (item.cantidad > 1) {
        item.cantidad--;
        actualizarCarrito();
    }
}

function eliminarProducto(id) {
    carrito = carrito.filter(item => item.id !== Number(id));
    actualizarCarrito();
}

function aplicarCupon() {
    const codigo = elemento("codigoCupon").value.trim().toUpperCase();
    const cupon = obtenerBaseDatos()?.cupones.find(item => item.codigo === codigo && item.activo);
    if (!cupon) {
        mostrarNotificacion("Cupón no válido.", "error");
        return;
    }
    if (calcularTotales().subtotal < cupon.compraMinima) {
        mostrarNotificacion(`Compra mínima: ${formatearPrecio(cupon.compraMinima)}`, "warning");
        return;
    }
    codigoCupon = codigo;
    actualizarCarrito();
    mostrarNotificacion("Cupón aplicado correctamente");
}

function quitarCupon() {
    codigoCupon = "";
    elemento("codigoCupon").value = "";
    actualizarCarrito();
}

function abrirCarrito() {
    if (!obtenerBaseDatos() || panel.open) return;
    elemento("codigoCupon").value = codigoCupon;
    renderizarCarrito();
    panel.showModal();
}

async function vaciarCarrito() {
    const resultado = await Swal.fire({
        target: panel, icon: "warning", title: "¿Vaciar carrito?",
        text: "Se eliminarán todos los productos y el cupón.",
        showCancelButton: true, confirmButtonText: "Vaciar", cancelButtonText: "Cancelar"
    });
    if (resultado.isConfirmed) {
        carrito = [];
        actualizarCarrito();
    }
}

function abrirCheckout() {
    if (!carrito.length || !obtenerBaseDatos()) return;
    actualizarTotales();
    panel.close();
    checkout.showModal();
}

function volverCarrito() {
    checkout.close();
    abrirCarrito();
}

function leerPedidos() {
    const pedidos = leerStorage(CLAVE_PEDIDOS, []);
    return Array.isArray(pedidos) ? pedidos : [];
}

async function confirmarCompra(evento) {
    evento.preventDefault();
    if (compraEnCurso || !formulario.reportValidity()) return;
    const datos = obtenerBaseDatos();
    const { items, subtotal, descuento, envio, total, cupon } = calcularTotales();
    if (!datos || !items.length || items.some(({ producto, cantidad }) => cantidad > producto.stock)) {
        mostrarNotificacion("Revisá las cantidades del carrito.", "warning");
        return;
    }
    const { nombre, email, direccion, telefono, departamento, metodoPago } = Object.fromEntries(new FormData(formulario));
    if (nombre.trim().length < 3 || !email.trim() || direccion.trim().length < 5 ||
        telefono.replace(/\D/g, "").length < 7 || !datos.departamentos.includes(departamento) ||
        !metodoPago || !Array.from(elemento("metodoPago").options).some(opcion => opcion.value === metodoPago)) {
        mostrarNotificacion("Completá todos los datos con información ficticia válida.", "warning");
        return;
    }
    const acceso = accesoPedidos;
    compraEnCurso = true;
    const boton = formulario.querySelector('button[type="submit"]');
    boton.disabled = true;
    try {
        const resultado = await Swal.fire({
            target: checkout, icon: "question", title: "¿Confirmar pedido simulado?",
            text: `Total: ${formatearPrecio(total)} UYU. No se realizará ningún cobro.`,
            showCancelButton: true, confirmButtonText: "Confirmar pedido", cancelButtonText: "Volver"
        });
        if (!resultado.isConfirmed) return;
        if (acceso !== accesoPedidos) { mostrarNotificacion("La cuenta cambió. Volvé a confirmar el pedido.", "warning"); return; }
        const pedido = {
            numero: "NX-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36)).slice(0, 12).toUpperCase(),
            fecha: new Date().toISOString(),
            productos: items.map(({ producto, cantidad, precioUnitario }) => ({
                id: producto.id, nombre: producto.nombre, cantidad, precioUnitario
            })),
            subtotal, descuento, envio, total,
            cupon: cupon?.codigo || "",
            departamento,
            metodoPago: elemento("metodoPago").selectedOptions[0].textContent.trim()
        };
        // Se conserva el pedido, no los datos personales del formulario.
        if (acceso) {
            await acceso.guardar(pedido);
            if (acceso !== accesoPedidos) return;
        } else {
            const pedidos = leerPedidos();
            pedidos.unshift(pedido);
            if (!guardarStorage(CLAVE_PEDIDOS, pedidos)) throw new Error("No se pudo guardar");
        }
        carrito = [];
        actualizarCarrito();
        formulario.reset();
        checkout.close();
        await Swal.fire({
            icon: "success", title: "¡Compra realizada!",
            text: `Pedido ${pedido.numero} · Total: ${formatearPrecio(total)} UYU. Operación simulada, sin cobros reales.`,
            confirmButtonText: "Seguir comprando"
        });
    } catch {
        await Swal.fire({ target: checkout, icon: "error", title: "No se pudo confirmar el guardado", text: "Tu carrito se mantiene. Revisá Mis pedidos antes de reintentar una simulación." });
    } finally {
        compraEnCurso = false;
        boton.disabled = false;
    }
}

function crearHistorial(pedidos) {
    const contenedor = document.createElement("div");
    contenedor.className = "pedido-historial";
    pedidos.forEach(pedido => {
        const articulo = document.createElement("article");
        const titulo = document.createElement("h3");
        titulo.textContent = pedido.numero || "Pedido";
        const detalle = document.createElement("p");
        detalle.textContent = `${new Date(pedido.fecha).toLocaleString("es-UY")} · ${pedido.departamento || ""} · ${pedido.metodoPago || ""}`;
        const productos = document.createElement("p");
        productos.textContent = (pedido.productos || []).map(item => `${item.cantidad} × ${item.nombre}`).join(" · ");
        const total = document.createElement("p");
        total.textContent = "Total: " + formatearPrecio(pedido.total || 0);
        articulo.append(titulo, detalle, productos, total);
        contenedor.append(articulo);
    });
    return contenedor;
}

async function mostrarPedidos() {
    if (accesoPedidos) { accesoPedidos.abrir(); return; }
    const pedidos = leerPedidos();
    if (!pedidos.length) {
        await Swal.fire({ icon: "info", title: "Sin pedidos", text: "Tus compras simuladas aparecerán aquí." });
        return;
    }
    const resultado = await Swal.fire({
        title: "Mis pedidos simulados", html: crearHistorial(pedidos),
        showDenyButton: true, confirmButtonText: "Cerrar", denyButtonText: "Borrar historial"
    });
    if (resultado.isDenied) {
        const confirmacion = await Swal.fire({
            icon: "warning", title: "¿Borrar historial?", showCancelButton: true,
            confirmButtonText: "Borrar", cancelButtonText: "Cancelar"
        });
        if (confirmacion.isConfirmed) {
            try {
                localStorage.removeItem(CLAVE_PEDIDOS);
                mostrarNotificacion("Historial eliminado");
            } catch {
                mostrarNotificacion("No se pudo borrar el historial", "error");
            }
        }
    }
}

export function inicializarCarrito() {
    elemento("btnCarrito").addEventListener("click", abrirCarrito);
    elemento("cerrarCarrito").addEventListener("click", () => panel.close());
    elemento("contenedorCarrito").addEventListener("click", evento => {
        const boton = evento.target.closest("[data-accion]");
        if (!boton) return;
        const { accion, id } = boton.dataset;
        if (accion === "sumar") cambiarCantidad(id, 1);
        if (accion === "restar") cambiarCantidad(id, -1);
        if (accion === "eliminar") eliminarProducto(id);
    });
    elemento("aplicarCupon").addEventListener("click", aplicarCupon);
    elemento("quitarCupon").addEventListener("click", quitarCupon);
    elemento("vaciarCarrito").addEventListener("click", vaciarCarrito);
    elemento("finalizarCompra").addEventListener("click", abrirCheckout);
    elemento("cerrarCheckout").addEventListener("click", volverCarrito);
    checkout.addEventListener("cancel", evento => {
        evento.preventDefault();
        if (!compraEnCurso) volverCarrito();
    });
    formulario.addEventListener("submit", confirmarCompra);
    elemento("verPedidos").addEventListener("click", mostrarPedidos);
}
