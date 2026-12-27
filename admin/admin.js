const $ = id => document.getElementById(id);
const formatos = new Intl.NumberFormat("es-UY",{style:"currency",currency:"UYU",maximumFractionDigits:0});
const dinero = monto => formatos.format(monto);
const dineroDetalle = monto => new Intl.NumberFormat("es-UY",{style:"currency",currency:"UYU",minimumFractionDigits:2,maximumFractionDigits:2}).format(monto);
const precioFinal = p => Math.round(p.precio - p.precio * (p.descuento / 100));
const costoValido = costo => costo !== null && costo !== undefined && costo !== "" && Number.isFinite(Number(costo));
function calcularMargen(final, costo) {
    if (!Number.isFinite(final) || final < 0 || !costoValido(costo) || Number(costo) < 0) return null;
    const diferencia = Math.round((final - Number(costo))*100)/100;
    return { diferencia, porcentaje: final===0?null:diferencia/final*100 };
}
let costos = new Map(), historial = [];
let cuentas = [], cuentasListas = false, seguimiento = [], seguimientoListo = false, historialSeguimiento = [];
const estadosSeguimiento = {pendiente:"Pendiente",confirmado:"Confirmado",preparando:"Preparando",enviado:"Enviado",entregado:"Entregado",cancelado:"Cancelado"};
const cuentaPorId = id => cuentas.find(c=>c.user_id===id);
let perfilesAdmin = new Map(), perfilesAdminListos = false;
function autorCambio(id) {
    if(!id)return "Cambio SQL";
    const perfil=perfilesAdmin.get(id), cuenta=cuentaPorId(id);
    const nombre=perfil?.nombre || cuenta?.email || (id===usuario?.id?usuario.email:null) || "Cuenta "+id.slice(0,8);
    return nombre + (perfil || cuenta?.es_admin || id===usuario?.id ? " · Administrador" : "");
}
const estadoPedido = p => seguimiento.find(s=>s.user_id===p.user_id&&s.numero===p.numero)?.estado || "pendiente";
let ofertas = [], ofertasListas = false, edicionOferta = null;
const BUCKET_IMAGENES = "nexory-productos";
const RUTA_LOCAL = /^\.\/assets\/img\/productos\/[A-Za-z0-9_-]+\.webp$/;
const RUTA_STORAGE = /^storage:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;
const MAX_IMAGEN = 1048576;
let imagenPendiente = null, urlPreview = null, revisionImagen = 0, convirtiendoImagen = false, mediaLista = false;
let edicionCosto = null, recargando = false;
let cliente, usuario, revision = 0, ocupado = false, autorizado = false;
let productos = [], cupones = [], pedidos = [], distribuidoras = [], revisiones = [], ajustes = null;
let edicionProducto = null, edicionCupon = null, edicionDistribuidora = null, tabActual = "resumen";
const titulos = {resumen:"Resumen",productos:"Productos e inventario",historial:"Historial de cambios",clientes:"Clientes",pedidos:"Pedidos",distribuidoras:"Distribuidoras",cotizaciones:"Cotizaciones de proveedores",cupones:"Cupones",ajustes:"Configuración"};
const mensaje = (texto="",error=false) => { $("mensaje").textContent=texto; $("mensaje").dataset.error=String(error); };
function nodo(tag,texto="",clase="") {
    const el=document.createElement(tag); el.textContent=String(texto ?? ""); if(clase) el.className=clase; return el;
}
function boton(texto,accion) {
    const el=nodo("button",texto); el.type="button"; el.addEventListener("click",accion); return el;
}
function estado(texto,activo=true) {return nodo("span",texto,"etiqueta"+(activo?"":" inactiva"));}
function vacio(contenedor,texto) {contenedor.replaceChildren(nodo("p",texto,"vacio"));}
function registro(titulo,detalle,acciones) {
    const elemento=nodo("article","","item"), datos=nodo("div"), botones=nodo("div","","acciones");
    datos.append(nodo("strong",titulo),nodo("p",detalle)); botones.append(...acciones); elemento.append(datos,botones); return elemento;
}
function bloquear(titulo,detalle) {
    revision++; autorizado=false; usuario=null; ocupado=false;
    productos=[];cupones=[];pedidos=[];distribuidoras=[];revisiones=[];ajustes=null;costos.clear();historial=[];perfilesAdmin.clear();perfilesAdminListos=false;$("estadoPerfilAdmin").textContent="";$("formPerfilAdmin").hidden=true;$("nombreAdmin").value="";cuentas=[];cuentasListas=false;seguimiento=[];seguimientoListo=false;historialSeguimiento=[];$("buscarClientes").value="";$("buscarPedidos").value="";$("filtroClientes").value="todos";$("filtroPedidos").value="todos";$("alertaPedidosDemo").hidden=true;ofertas=[];ofertasListas=false;edicionOferta=null;$("buscarOfertaProducto").value="";$("contenedorOfertas").hidden=true;$("estadoOfertas").textContent="";mediaLista=false;reiniciarImagen();edicionCosto=null;edicionProducto=null;edicionCupon=null;edicionDistribuidora=null;recargando=false;
    for(const id of ["tablaProductos","resumenPedidos","listaPedidos","listaCupones","listaDistribuidoras","listaHistorial","alertasStock","graficoActividad","proveedorCosto","productoOferta","proveedorOferta","tablaOfertas","resumenOfertas","tablaClientes","historialSeguimiento"]) $(id).replaceChildren();
    document.querySelectorAll("form").forEach(form=>{form.reset();if(form.id!=="formAjustes")form.hidden=true;});
    $("emailAdmin").textContent="";
    ["metProductos","metStock","metStockBajo","metPedidos","metClientes","costoPrecioFinal","costoMargen","costoPorcentaje","precioPreview","totalCuentas","totalConfirmados"].forEach(id=>$(id).textContent="—");
    $("panel").hidden=true; $("acceso").hidden=false; $("accesoTitulo").textContent=titulo; $("accesoMensaje").textContent=detalle; $("reintentar").hidden=false;
}
async function comprobar() {
    bloquear("Verificando acceso","Comprobando tu sesión y tus permisos…");
    const version=revision;
    try {
        if(!cliente) {
            const respuesta=await fetch("../data/auth.json",{cache:"no-store"});
            if(!respuesta.ok) throw Error("Falta auth.json");
            const {supabaseUrl,supabasePublishableKey}=await respuesta.json();
            const url=new URL(supabaseUrl);
            if(url.protocol!=="https:" || !url.hostname.endsWith(".supabase.co") || !supabasePublishableKey?.startsWith("sb_publishable_")) throw Error("Configuración incorrecta");
            const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.102.0/+esm");
            cliente=createClient(url.origin,supabasePublishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
            cliente.auth.onAuthStateChange((evento,sesion)=>{
                if(evento==="SIGNED_OUT" || (usuario && sesion?.user?.id!==usuario.id)) bloquear("Sesión cerrada","Volvé a la tienda para iniciar sesión.");
            });
        }
        const {data,error}=await cliente.auth.getUser();
        if(version!==revision)return;
        if(error || !data.user) return bloquear("Iniciá sesión","Ingresá a tu cuenta de Nexory desde la tienda.");
        const id=data.user.id;
        const permiso=await cliente.from("nexory_admins").select("user_id").eq("user_id",id).maybeSingle();
        if(version!==revision)return;
        if(permiso.error) return bloquear("No pudimos verificar permisos","Ejecutá la configuración V4 y V5 o comprobá la conexión.");
        if(!permiso.data) return bloquear("Acceso restringido","Esta cuenta no está autorizada para administrar Nexory.");
        usuario=data.user; autorizado=true;
        $("emailAdmin").textContent=usuario.email || "Administrador";
        $("acceso").hidden=true; $("panel").hidden=false;
        await recargar();
    } catch { if(version===revision) bloquear("No se pudo conectar","Revisá data/auth.json y tu conexión. No se cargaron datos privados."); }
}
async function consulta(query) {
    const {data,error}=await query;
    if(error) throw error;
    return data;
}
async function verificarPermiso() {
    if(!autorizado || !usuario) throw Error("Sin autorización");
    const permiso=await consulta(cliente.from("nexory_admins").select("user_id").eq("user_id",usuario.id).maybeSingle());
    if(!permiso) {bloquear("Acceso restringido","Tu cuenta ya no tiene permisos de administrador."); throw Error("Sin permiso");}
}
async function leerTodo(tabla,orden,asc=true) {
    const filas=[];
    for(let desde=0;;desde+=500) {
        let q=cliente.from(tabla).select("*");
        for(const campo of orden) q=q.order(campo,{ascending:asc});
        const pagina=await consulta(q.range(desde,desde+499));
        filas.push(...pagina);
        if(pagina.length<500) return filas;
    }
}
async function leerCuentas() {
    const filas=[];
    for(let desde=0;;desde+=500){
        const pagina=await consulta(cliente.rpc("nexory_listar_clientes").order("user_id").range(desde,desde+499));
        filas.push(...pagina);
        if(pagina.length<500)return filas;
    }
}
async function recargar() {
    if(recargando) return;
    const version=revision; recargando=true;
    $("panel").querySelectorAll("button").forEach(b=>b.disabled=true);
    mensaje("Actualizando panel…");
    try {
        await verificarPermiso();
        const [p,c,o,d,r,a,base,co,hi,media,of,cl,sg,hs,pa]=await Promise.all([
            leerTodo("nexory_productos",["id"]),leerTodo("nexory_cupones",["codigo"]),
            leerTodo("nexory_pedidos_demo",["created_at","user_id","numero"],false),leerTodo("nexory_distribuidoras",["id"]),
            leerTodo("nexory_revision_pedidos",["user_id","numero"]),consulta(cliente.from("nexory_ajustes").select("*").eq("id",1).single()),
            fetch("../data/productos.json").then(r=>{if(!r.ok)throw Error("JSON");return r.json();}),
            leerTodo("nexory_costos",["producto_id"]),
            consulta(cliente.from("nexory_historial_producto").select("*").order("fecha",{ascending:false}).order("id",{ascending:false}).limit(200)),
            consulta(cliente.from("nexory_imagenes").select("ruta").limit(1)).then(()=>true,()=>false),
            leerTodo("nexory_ofertas_proveedor",["producto_id","distribuidora_id"]).catch(()=>null),
            leerCuentas().catch(()=>null),
            leerTodo("nexory_seguimiento_demo",["user_id","numero"]).catch(()=>null),
            consulta(cliente.from("nexory_historial_seguimiento").select("*").order("fecha",{ascending:false}).order("id",{ascending:false}).limit(200)).catch(()=>null),
            leerTodo("nexory_perfiles_admin",["user_id"]).catch(()=>null)
        ]);
        if(version!==revision)return;
        [productos,cupones,pedidos,distribuidoras,revisiones,ajustes]=[p,c,o,d,r,a];
        costos=new Map(co.map(costo=>[costo.producto_id,costo])); historial=hi; mediaLista=media; ofertasListas=Array.isArray(of); ofertas=of??[]; cuentasListas=Array.isArray(cl);cuentas=cl??[];seguimientoListo=Array.isArray(sg)&&Array.isArray(hs);seguimiento=sg??[];historialSeguimiento=hs??[];perfilesAdminListos=Array.isArray(pa);perfilesAdmin=new Map((pa??[]).map(p=>[p.user_id,p]));
        $("categorias").replaceChildren(...base.categorias.map(({id,nombre})=>new Option(nombre,id)));
        renderizar(); mensaje(mediaLista?"":"Para subir imágenes, instalá el SQL 004. El resto del panel sigue disponible.");
    } catch {
        if(version===revision) {
            bloquear("Datos no disponibles","Revisá que los SQL V4 y V5 estén instalados y tu conexión sea correcta.");
        }
    } finally {
        if(version===revision) {
            recargando=false;
            $("panel").querySelectorAll("button").forEach(b=>b.disabled=ocupado);
        }
    }
}
function mostrarTab(tab) {
    if(!titulos[tab])return;
    tabActual=tab; $("titulo").textContent=titulos[tab];
    document.querySelectorAll("[data-tab]").forEach(b=>{b.classList.toggle("activo",b.dataset.tab===tab); b.setAttribute("aria-current",b.dataset.tab===tab?"page":"false");});
    document.querySelectorAll("[data-seccion]").forEach(s=>s.hidden=s.dataset.seccion!==tab);
}
function renderizar() {
    $("metProductos").textContent=productos.filter(p=>p.activo).length;
    $("metStock").textContent=productos.filter(p=>p.activo && p.stock===0).length;
    $("metStockBajo").textContent=productos.filter(esStockBajo).length;
    $("metPedidos").textContent=pedidos.length;
    $("metClientes").textContent=new Set(pedidos.map(p=>p.user_id)).size;
    renderProductos(); renderClientes();renderPedidos();renderDistribuidoras();renderCupones();renderAlertas();renderActividad();renderHistorial();renderSelectorOfertas();
    if(ajustes) completar($("formAjustes"),ajustes);
    renderPerfilAdmin();
}
function renderProductos() {
    const consulta=$("buscarProductos").value.trim().toLowerCase(), filtro=$("estadoProductos").value;
    const filas=productos.filter(p=>[p.nombre,p.marca,p.id].join(" ").toLowerCase().includes(consulta) &&
        (filtro==="todos" || filtro==="activos" && p.activo || filtro==="archivados" && !p.activo || filtro==="agotados" && p.activo && p.stock===0 || filtro==="bajo" && esStockBajo(p) || filtro==="alertas" && p.activo && (p.stock===0 || esStockBajo(p))));
    const tabla=$("tablaProductos");tabla.replaceChildren();
    if(!filas.length){const tr=nodo("tr"),td=nodo("td","Sin productos para este filtro");td.colSpan=6;tr.append(td);tabla.append(tr);return;}
    filas.forEach(p=>{
        const tr=nodo("tr"),td=nodo("td"),caja=nodo("div","","producto"),imagen=nodo("img"),texto=nodo("div");
        imagen.src=urlImagenAdmin(p.imagen);imagen.alt="";imagen.loading="lazy";imagen.addEventListener("error",()=>imagen.remove(),{once:true});
        texto.append(nodo("strong",p.nombre),nodo("small",p.marca+" · #"+p.id));caja.append(imagen,texto);td.append(caja);
        const precio=nodo("td",dinero(precioFinal(p)),"precio-celda"), stock=nodo("td",p.stock,"stock-celda"), margen=nodo("td","","margen-celda"), publicado=nodo("td"), accion=nodo("td"), grupo=nodo("div","","acciones");
        if(p.descuento>0) precio.append(nodo("small",dinero(p.precio)+" · -"+p.descuento+"%"));
        stock.append(nodo("small","Mín.: "+stockMinimo(p)));
        if(p.activo && p.stock===0) stock.classList.add("stock-agotado");
        else if(esStockBajo(p)) stock.classList.add("stock-bajo");
        const m=calcularMargen(precioFinal(p),costos.get(p.id)?.costo_unitario);
        margen.append(nodo("strong",m?dineroDetalle(m.diferencia):"Sin costo",m?(m.diferencia<0?"margen-negativo":"margen-positivo"):""));
        if(m)margen.append(nodo("small",m.porcentaje===null?"No aplicable":m.porcentaje.toFixed(1)+"%"));
        publicado.append(estado(p.activo?"Publicado":"Archivado",p.activo));
        grupo.append(boton("Editar",()=>abrirProducto(p)),boton("Costos",()=>abrirCostos(p)),boton("Cotizaciones",()=>irCotizaciones(p)),boton(p.activo?"Archivar":"Publicar",()=>cambiarPublicacion(p)));
        accion.append(grupo);tr.append(td,precio,stock,margen,publicado,accion);tabla.append(tr);
    });
}
function renderClientes() {
    const tabla=$("tablaClientes"); tabla.replaceChildren();
    $("totalCuentas").textContent=cuentasListas?cuentas.length:"—";
    $("totalConfirmados").textContent=cuentasListas?cuentas.filter(c=>c.confirmado).length:"—";
    $("estadoClientes").textContent=cuentasListas?"":"No se pudo cargar el registro. Instalá el SQL 006 y revisá la conexión.";
    if(!cuentasListas)return;
    const f=$("buscarClientes").value.toLowerCase().trim(),tipo=$("filtroClientes").value;
    const filas=cuentas.filter(c=>[c.email,c.user_id,perfilesAdmin.get(c.user_id)?.nombre].join(" ").toLowerCase().includes(f)&&(tipo==="todos"||(tipo==="clientes"&&!c.es_admin)||(tipo==="admins"&&c.es_admin)||(tipo==="confirmados"&&c.confirmado)));
    if(!filas.length){const tr=nodo("tr"),td=nodo("td","Sin cuentas para este filtro.");td.colSpan=5;tr.append(td);tabla.append(tr);return;}
    filas.forEach(c=>{
        const tr=nodo("tr"),id=nodo("td"),tipo=nodo("td"),accion=nodo("td"),cantidad=pedidos.filter(p=>p.user_id===c.user_id).length;
        id.append(nodo("strong",perfilesAdmin.get(c.user_id)?.nombre||c.email||"Sin correo"),nodo("small",c.user_id),nodo("small",c.confirmado?"Correo confirmado":"Correo sin confirmar"));
        if(perfilesAdmin.has(c.user_id))id.append(nodo("small",c.email||"Sin correo"));
        tipo.append(estado(c.es_admin?"Administrador":"Cliente",c.es_admin));
        accion.append(boton("Ver pedidos",()=>{mostrarTab("pedidos");$("buscarPedidos").value=c.user_id;$("filtroPedidos").value="todos";renderPedidos();}));
        tr.append(id,nodo("td",new Date(c.registrado_at).toLocaleDateString("es-UY")),tipo,nodo("td",cantidad),accion);tabla.append(tr);
    });
}
function renderPedidos() {
    const resumen=$("resumenPedidos"),lista=$("listaPedidos"),hist=$("historialSeguimiento");resumen.replaceChildren();lista.replaceChildren();hist.replaceChildren();
    $("estadoSeguimiento").textContent=seguimientoListo?"":"Seguimiento no disponible. Instalá el SQL 006. La revisión interna anterior sigue disponible.";
    const pendientes=pedidos.filter(p=>estadoPedido(p)==="pendiente").length;
    $("alertaPedidosDemo").hidden=!seguimientoListo||!pendientes;
    $("pendientesDemo").textContent=pendientes+" pedido(s) simulado(s) pendientes";
    const descripcion=p=>{
        const fecha=new Date(p.created_at).toLocaleString("es-UY");
        const total=Number.isFinite(p.detalle?.total)?dinero(p.detalle.total):"Sin importe válido";
        return fecha+" · "+total+" · Simulación";
    };
    pedidos.slice(0,5).forEach(p=>resumen.append(registro(p.numero,descripcion(p)+(seguimientoListo?" · "+estadosSeguimiento[estadoPedido(p)]:""),[])));
    if(!pedidos.length)vacio(resumen,"Todavía no hay simulaciones.");
    const f=$("buscarPedidos").value.toLowerCase().trim(),tipo=$("filtroPedidos").value;
    const filas=pedidos.filter(p=>[p.numero,p.user_id,cuentaPorId(p.user_id)?.email].join(" ").toLowerCase().includes(f)&&(tipo==="todos"||seguimientoListo&&tipo===estadoPedido(p)));
    if(!filas.length)vacio(lista,"No hay simulaciones para este filtro.");
    filas.forEach(p=>{
        const revisionGuardada=revisiones.find(r=>r.user_id===p.user_id && r.numero===p.numero)?.estado || "pendiente";
        const opciones=nodo("select");opciones.setAttribute("aria-label","Estado de revisión de "+p.numero);
        [["pendiente","Pendiente de revisión"],["revisado","Revisado"],["archivado","Archivado"]].forEach(([valor,etiqueta])=>opciones.add(new Option(etiqueta,valor)));
        opciones.value=revisionGuardada;
        const controles=[opciones,boton("Guardar revisión",()=>operar(async()=>{
            await consulta(cliente.from("nexory_revision_pedidos").upsert({user_id:p.user_id,numero:p.numero,estado:opciones.value},{onConflict:"user_id,numero"}).select().single());
        }))];
        if(seguimientoListo){
            const selector=nodo("select");selector.setAttribute("aria-label","Seguimiento simulado de "+p.numero);
            Object.entries(estadosSeguimiento).forEach(([valor,etiqueta])=>selector.add(new Option(etiqueta,valor)));
            selector.value=estadoPedido(p);
            const bloque=nodo("div","","seguimiento-controles");
            bloque.append(nodo("small","Seguimiento visible al cliente (simulación)"),selector,boton("Guardar seguimiento",()=>operar(async()=>{
                const elegido=selector.value;
                if(!Object.hasOwn(estadosSeguimiento,elegido))throw Error("Estado inválido");
                await consulta(cliente.from("nexory_seguimiento_demo").upsert({user_id:p.user_id,numero:p.numero,estado:elegido},{onConflict:"user_id,numero"}).select().single());
            })));controles.push(bloque);
        }
        const item=registro(p.numero,descripcion(p),controles);
        item.classList.add("pedido-admin");
        item.firstElementChild.append(nodo("p","Cuenta: "+(cuentaPorId(p.user_id)?.email||p.user_id)));
        if(seguimientoListo)item.firstElementChild.append(estado("Simulación · "+estadosSeguimiento[estadoPedido(p)],estadoPedido(p)!=="cancelado"));
        if(Array.isArray(p.detalle?.productos))p.detalle.productos.slice(0,50).forEach(prod=>{
            if(typeof prod?.nombre==="string")item.firstElementChild.append(nodo("p",prod.nombre+" × "+String(prod.cantidad)));
        });
        lista.append(item);
    });
    if(!seguimientoListo||!historialSeguimiento.length)return vacio(hist,"No hay cambios de seguimiento disponibles.");
    historialSeguimiento.forEach(h=>hist.append(registro(h.numero+" · "+estadosSeguimiento[h.anterior]+" → "+estadosSeguimiento[h.nuevo],new Date(h.fecha).toLocaleString("es-UY")+" · "+autorCambio(h.actor_id),[])));
}
$("buscarClientes").addEventListener("input",renderClientes);
$("filtroClientes").addEventListener("change",renderClientes);
$("buscarPedidos").addEventListener("input",renderPedidos);
$("filtroPedidos").addEventListener("change",renderPedidos);
$("irPendientesDemo").addEventListener("click",()=>{mostrarTab("pedidos");$("buscarPedidos").value="";$("filtroPedidos").value="pendiente";renderPedidos();});
function renderDistribuidoras() {
    const lista=$("listaDistribuidoras");lista.replaceChildren();
    if(!distribuidoras.length)return vacio(lista,"Aún no registraste distribuidoras.");
    distribuidoras.forEach(d=>lista.append(registro(d.nombre,[d.estado.replace("_"," "),d.contacto,d.notas].filter(Boolean).join(" · "),[boton("Editar",()=>abrirDistribuidora(d))])));
}
function renderCupones() {
    const lista=$("listaCupones");lista.replaceChildren();
    if(!cupones.length)return vacio(lista,"Aún no hay cupones.");
    cupones.forEach(c=>lista.append(registro(c.codigo,c.descuento+"% · Mínimo "+dinero(c.compra_minima)+" · "+(c.activo?"Activo":"Inactivo"),[boton("Editar",()=>abrirCupon(c)),boton(c.activo?"Desactivar":"Activar",()=>operar(async()=>{
        await consulta(cliente.from("nexory_cupones").update({activo:!c.activo}).eq("codigo",c.codigo).select().single());
    }))])));
}
function completar(form,datos) {
    for(const input of form.elements) {
        if(!input.name || !(input.name in datos))continue;
        if(input.type==="checkbox")input.checked=Boolean(datos[input.name]);else input.value=datos[input.name]??"";
    }
}
function abrirFormulario(id,datos) {const f=$(id);f.reset();if(datos)completar(f,datos);f.hidden=false;f.scrollIntoView({block:"start",behavior:"smooth"});}
function abrirProducto(p=null) {
    $("formCostos").hidden=true; edicionProducto=p?.id??null;
    $("tituloProducto").textContent=p?"Editar producto #"+p.id:"Nuevo producto";
    abrirFormulario("formProducto",p);reiniciarImagen();actualizarVistaRuta();actualizarPrecioPreview();
    if (p && RUTA_STORAGE.test(p.imagen)) cargarProcedencia(p.imagen);
    if (!mediaLista) estadoImagen("Para subir imágenes primero ejecutá 004_imagenes_storage.sql.",true);
}
function abrirDistribuidora(d=null) {edicionDistribuidora=d?.id??null;abrirFormulario("formDistribuidora",d);}
function abrirCupon(c=null) {edicionCupon=c?.codigo??null;abrirFormulario("formCupon",c);$("formCupon").elements.codigo.readOnly=Boolean(c);}
function recoger(form) {
    const datos={};
    for(const input of form.elements) {
        if(!input.name)continue;
        datos[input.name]=input.type==="checkbox"?input.checked:input.type==="number"?Number(input.value):input.value.trim();
    }
    return datos;
}
async function operar(accion,form=null) {
    if(ocupado||recargando||!autorizado)return;
    const version=revision; ocupado=true;
    $("panel").querySelectorAll("button").forEach(b=>b.disabled=true);
    mensaje("Guardando…");
    try {
        await verificarPermiso();
        if(version!==revision)return;
        await accion();
        if(version!==revision)return;
        if(form)form.hidden=true;
        await recargar();
        if(version===revision && !$("panel").hidden) mensaje("Cambios guardados.");
    } catch {if(version===revision)mensaje("No se pudo guardar. Revisá los campos, permisos y conexión.",true);}
    finally {if(version===revision){ocupado=false;$("panel").querySelectorAll("button").forEach(b=>b.disabled=false);}}
}
async function cambiarPublicacion(p) {
    if(!autorizado||ocupado||recargando)return;
    const version=revision;
    const r=await Swal.fire({titleText:p.activo?"¿Archivar producto?":"¿Publicar producto?",text:p.activo?"Dejará de aparecer en la tienda, pero conservará su ID.":"Volverá a aparecer en el catálogo.",icon:"question",showCancelButton:true,confirmButtonText:"Confirmar",cancelButtonText:"Cancelar"});
    if(r.isConfirmed&&version===revision)operar(async()=>{
        await consulta(cliente.from("nexory_productos").update({activo:!p.activo}).eq("id",p.id).select().single());
    });
}
$("formProducto").addEventListener("submit",async e=>{
    e.preventDefault();
    if (ocupado || recargando || !autorizado || convirtiendoImagen) return;
    const form=e.currentTarget, datos=recoger(form), id=edicionProducto, anterior=productos.find(p=>p.id===id);
    const pendiente=imagenPendiente, version=revision;
    if (!pendiente && !RUTA_LOCAL.test(datos.imagen) && !(anterior && datos.imagen===anterior.imagen && RUTA_STORAGE.test(datos.imagen))) {
        return estadoImagen("Elegí una foto o una ruta WebP local válida.",true);
    }
    let ficha=null;
    if(pendiente) {
        ficha={ruta:pendiente.ruta,tipo:$("tipoImagen").value,fuente:$("fuenteImagen").value.trim(),
            permiso:$("permisoImagen").value.trim(),credito:$("creditoImagen").value.trim(),
            bytes:pendiente.blob.size,ancho:pendiente.ancho,alto:pendiente.alto};
        if(!mediaLista || !$("confirmarImagen").checked || !["foto","ilustracion"].includes(ficha.tipo) || ficha.fuente.length<2 || ficha.permiso.length<2) {
            return estadoImagen("Completá fuente, permiso y confirmación de uso comercial.",true);
        }
    }
    $("archivoImagen").disabled=true;
    try {
        await operar(async()=>{
            if(pendiente) {
                await guardarFoto(pendiente,ficha,version);
                datos.imagen="storage:"+pendiente.ruta;
                datos.imagen_tipo=ficha.tipo;
                datos.imagen_credito=ficha.credito;
            } else if(RUTA_LOCAL.test(datos.imagen)) {
                const imagen=await fetch("../"+datos.imagen.slice(2),{method:"HEAD"});
                if(!imagen.ok || !imagen.headers.get("content-type")?.startsWith("image/")) {
                    estadoImagen("No se encontró la imagen local. Revisá la ruta.",true);throw Error("Archivo faltante");
                }
                if(mediaLista) {datos.imagen_tipo="local";datos.imagen_credito="";}
            } else {
                // Mantener la fotografía de Storage ya registrada y su crédito.
                if(mediaLista) {datos.imagen_tipo=anterior.imagen_tipo;datos.imagen_credito=anterior.imagen_credito;}
            }
            if(version!==revision)throw Error("Sesión cambiada");
            const tabla=cliente.from("nexory_productos");
            try {
                await consulta((id===null?tabla.insert(datos):tabla.update(datos).eq("id",id)).select().single());
            } catch(error) {
                if(version===revision && pendiente?.registrado)estadoImagen("La foto ya está subida y su ficha guardada. No se confirmó el producto; verificá los datos y reintentá sin cambiar la foto.",true);
                throw error;
            }
            if(version===revision)reiniciarImagen();
        },form);
    } finally {
        if(version===revision)$("archivoImagen").disabled=!mediaLista;
    }
});
$("formCupon").addEventListener("submit",e=>{
    e.preventDefault();const f=e.currentTarget,d=recoger(f),id=edicionCupon;
    if(!/^[A-Z0-9_-]{2,30}$/.test(d.codigo))return mensaje("El código debe tener de 2 a 30 letras mayúsculas, números, guiones o guiones bajos.",true);
    operar(async()=>{const tabla=cliente.from("nexory_cupones");await consulta((id===null?tabla.insert(d):tabla.update(d).eq("codigo",id)).select().single());},f);
});
$("formDistribuidora").addEventListener("submit",e=>{
    e.preventDefault();const f=e.currentTarget,d=recoger(f),id=edicionDistribuidora;
    operar(async()=>{const tabla=cliente.from("nexory_distribuidoras");await consulta((id===null?tabla.insert(d):tabla.update(d).eq("id",id)).select().single());},f);
});
function renderPerfilAdmin() {
    const perfil=perfilesAdmin.get(usuario?.id);
    $("formPerfilAdmin").hidden=!perfilesAdminListos;
    $("estadoPerfilAdmin").textContent=perfilesAdminListos?(perfil?"Nombre guardado para esta cuenta.":"Guardá tu nombre para identificar tus cambios."):"Instalá el SQL 007 o revisá la conexión para configurar tu nombre.";
    $("nombreAdmin").value=perfil?.nombre||"";
    $("emailAdmin").textContent=usuario?autorCambio(usuario.id):"";
}
$("formPerfilAdmin").addEventListener("submit",e=>{
    e.preventDefault();
    if(!perfilesAdminListos||!autorizado||!usuario||ocupado||recargando)return;
    const nombre=$("nombreAdmin").value.trim(),id=usuario.id;
    if(nombre.length<2||nombre.length>80)return mensaje("Ingresá un nombre de 2 a 80 caracteres.",true);
    operar(async()=>{
        await consulta(cliente.from("nexory_perfiles_admin").upsert({user_id:id,nombre},{onConflict:"user_id"}).select().single());
    });
});
$("formAjustes").addEventListener("submit",e=>{
    e.preventDefault();const d=recoger(e.currentTarget);operar(async()=>{await consulta(cliente.from("nexory_ajustes").update(d).eq("id",1).select().single());});
});
// V5: costos privados, alertas, margen bruto estimado e historial.
const stockMinimo = p => costos.get(p.id)?.stock_minimo ?? 5;
const esStockBajo = p => p.activo && p.stock > 0 && p.stock <= stockMinimo(p);

function renderAlertas() {
    const lista=$("alertasStock");
    const alertas=productos.filter(p=>p.activo && (p.stock===0 || esStockBajo(p))).sort((a,b)=>a.stock-b.stock || a.id-b.id);
    lista.replaceChildren();
    if(!alertas.length)return vacio(lista,"No hay productos por debajo de su stock mínimo.");
    alertas.slice(0,6).forEach(p=>{
        lista.append(registro(p.nombre,(p.stock===0?"Agotado":p.stock+" unidades disponibles")+" · Mínimo "+stockMinimo(p),
            [boton("Editar stock",()=>{mostrarTab("productos");abrirProducto(p);})]));
    });
    if(alertas.length>6)lista.append(nodo("p","Y "+(alertas.length-6)+" productos más. Consultá el inventario.","nota"));
}
function fechaLocal(fecha) {
    const partes = new Intl.DateTimeFormat("es-UY", {timeZone:"America/Montevideo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(fecha);
    return ["year","month","day"].map(tipo=>partes.find(p=>p.type===tipo)?.value).join("-");
}
function renderActividad() {
    const grafico=$("graficoActividad");grafico.replaceChildren();
    const ahora=new Date(), dias=[];
    for(let i=6;i>=0;i--) {
        const fecha=new Date(ahora.getTime()-i*86400000);
        dias.push({clave:fechaLocal(fecha),etiqueta:new Intl.DateTimeFormat("es-UY",{timeZone:"America/Montevideo",day:"2-digit",month:"2-digit"}).format(fecha),cantidad:0});
    }
    const porDia=new Map(dias.map(d=>[d.clave,d]));
    pedidos.forEach(p=>{const fecha=new Date(p.created_at);if(!Number.isFinite(fecha.getTime()))return;const dia=porDia.get(fechaLocal(fecha));if(dia)dia.cantidad++;});
    const maximo=Math.max(1,...dias.map(d=>d.cantidad));
    dias.forEach(d=>{
        const item=nodo("div","","grafico-dia"),columna=nodo("div","","grafico-columna"),barra=nodo("div","","grafico-barra");
        item.setAttribute("role","listitem");item.setAttribute("aria-label",d.etiqueta+": "+d.cantidad+" pedidos simulados");
        barra.style.height=(d.cantidad/maximo*100)+"%";columna.append(barra);
        item.append(nodo("strong",d.cantidad),columna,nodo("small",d.etiqueta));grafico.append(item);
    });
}
function renderHistorial() {
    const lista=$("listaHistorial"), filtro=$("buscarHistorial").value.toLowerCase().trim(), tipo=$("tipoHistorial").value;
    lista.replaceChildren();
    const filas=historial.filter(h=>[h.nombre_producto,h.producto_id].join(" ").toLowerCase().includes(filtro) &&
        (tipo==="todos" || h[tipo+"_anterior"]!==h[tipo+"_nuevo"]));
    if(!filas.length)return vacio(lista,"No hay cambios registrados para esta búsqueda.");
    filas.forEach(h=>{
        const item=nodo("article","","item"),texto=nodo("div"),cambios=nodo("div","","historial-cambios");
        texto.append(nodo("strong",h.nombre_producto+" · #"+h.producto_id),
            nodo("p",new Date(h.fecha).toLocaleString("es-UY",{timeZone:"America/Montevideo"})+(" · "+autorCambio(h.actor_id))));
        if(h.precio_anterior!==h.precio_nuevo)cambios.append(nodo("span","Precio: "+dinero(h.precio_anterior)+" → "+dinero(h.precio_nuevo)));
        if(h.descuento_anterior!==h.descuento_nuevo)cambios.append(nodo("span","Descuento: "+h.descuento_anterior+"% → "+h.descuento_nuevo+"%"));
        if(h.stock_anterior!==h.stock_nuevo)cambios.append(nodo("span","Stock: "+h.stock_anterior+" → "+h.stock_nuevo));
        texto.append(cambios);item.append(texto);lista.append(item);
    });
}
function actualizarPrecioPreview() {
    const f=$("formProducto"),p=f.elements.precio.value,d=f.elements.descuento.value;
    $("precioPreview").textContent=p!=="" && d!=="" && Number(p)>0 && Number(d)>=0 && Number(d)<=99
        ? dinero(precioFinal({precio:Number(p),descuento:Number(d)})) : "—";
}
function abrirCostos(p) {
    $("formProducto").hidden=true;reiniciarImagen();edicionCosto=p.id;
    $("tituloCostos").textContent="Costos y alertas · "+p.nombre;
    $("proveedorCosto").replaceChildren(new Option("Sin asignar",""),...distribuidoras.map(d=>new Option(d.nombre,d.id)));
    abrirFormulario("formCostos",{costo_unitario:null,stock_minimo:5,distribuidora_id:null,sku_proveedor:"",...(costos.get(p.id)||{})});
    actualizarMargen();
}
function actualizarMargen() {
    const p=productos.find(p=>p.id===edicionCosto);
    if(!p)return;
    const costo=$("formCostos").elements.costo_unitario.value, final=precioFinal(p);
    $("costoPrecioFinal").textContent=dinero(final);
    const m=calcularMargen(final,costo);
    $("costoMargen").textContent=m?dineroDetalle(m.diferencia):"Sin costo";
    $("costoPorcentaje").textContent=m?m.porcentaje===null?"No aplicable":m.porcentaje.toFixed(1)+"%":"—";
    for(const id of ["costoMargen","costoPorcentaje"]) {
        $(id).classList.toggle("margen-negativo",Boolean(m&&m.diferencia<0));
        $(id).classList.toggle("margen-positivo",Boolean(m&&m.diferencia>=0));
    }
}
$("formCostos").addEventListener("submit",e=>{
    e.preventDefault();const f=e.currentTarget,pid=edicionCosto,campos=f.elements;
    if(!productos.some(p=>p.id===pid)||!f.reportValidity())return;
    const datos={producto_id:pid,costo_unitario:campos.costo_unitario.value===""?null:Number(campos.costo_unitario.value),
        stock_minimo:Number(campos.stock_minimo.value),distribuidora_id:campos.distribuidora_id.value===""?null:Number(campos.distribuidora_id.value),sku_proveedor:campos.sku_proveedor.value.trim()};
    operar(async()=>{await consulta(cliente.from("nexory_costos").upsert(datos,{onConflict:"producto_id"}).select().single());},f);
});
$("formProducto").addEventListener("input",actualizarPrecioPreview);
$("formCostos").addEventListener("input",actualizarMargen);
$("buscarHistorial").addEventListener("input",renderHistorial);
$("tipoHistorial").addEventListener("change",renderHistorial);
$("irAlertas").addEventListener("click",()=>{mostrarTab("productos"); $("estadoProductos").value="alertas";$("buscarProductos").value="";renderProductos();});
$("actualizarPanel").addEventListener("click",()=>{if(!ocupado&&!recargando&&autorizado){$("formProducto").hidden=true;reiniciarImagen();$("formCostos").hidden=true;$("formOferta").hidden=true;recargar();}});
// V6: fotos optimizadas. No se envían archivos hasta guardar el producto.
function urlImagenAdmin(ruta) {
    if (RUTA_LOCAL.test(ruta)) return "../"+ruta.slice(2);
    if (RUTA_STORAGE.test(ruta) && cliente) return cliente.storage.from(BUCKET_IMAGENES).getPublicUrl(ruta.slice(8)).data.publicUrl;
    return "";
}
function estadoImagen(texto="",error=false) {
    $("estadoImagen").textContent=texto; $("estadoImagen").dataset.error=String(error);
}
function mostrarPreview(url) {
    const img=$("previewImagen");
    img.hidden=!url; $("previewVacio").hidden=Boolean(url);
    if(url)img.src=url;else img.removeAttribute("src");
}
function reiniciarImagen() {
    revisionImagen++; convirtiendoImagen=false; imagenPendiente=null;
    if(urlPreview){URL.revokeObjectURL(urlPreview);urlPreview=null;}
    $("archivoImagen").value="";$("archivoImagen").disabled=!mediaLista;
    $("rutaImagen").readOnly=false;
    $("fichaImagen").hidden=true;$("cancelarImagen").hidden=true;
    $("tipoImagen").value="foto";$("fuenteImagen").value="";$("permisoImagen").value="";$("creditoImagen").value="";$("confirmarImagen").checked=false;
    $("procedenciaActual").hidden=true;$("procedenciaActual").textContent="";
    mostrarPreview("");estadoImagen();
}
function actualizarVistaRuta() {
    if(imagenPendiente||convirtiendoImagen)return;
    const ruta=$("rutaImagen").value.trim(), anterior=productos.find(p=>p.id===edicionProducto);
    mostrarPreview(RUTA_LOCAL.test(ruta)||ruta===anterior?.imagen?urlImagenAdmin(ruta):"");
}
async function cargarProcedencia(ruta) {
    const version=revision, seleccion=revisionImagen;
    try {
        const ficha=await consulta(cliente.from("nexory_imagenes").select("tipo,fuente,permiso,credito").eq("ruta",ruta.slice(8)).maybeSingle());
        if(version!==revision||seleccion!==revisionImagen||!ficha)return;
        $("procedenciaActual").textContent="Imagen registrada · "+(ficha.tipo==="foto"?"Fotografía":"Ilustración original")+" · Fuente: "+ficha.fuente+" · Permiso: "+ficha.permiso+(ficha.credito?" · Crédito: "+ficha.credito:"");
        $("procedenciaActual").hidden=false;
    } catch { /* El producto conserva su referencia; la ficha no se modifica. */ }
}
async function comprobarFormato(archivo) {
    const bytes=new Uint8Array(await archivo.slice(0,12).arrayBuffer());
    const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    const png=[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
    const webp=String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
    return (jpeg&&archivo.type==="image/jpeg")||(png&&archivo.type==="image/png")||(webp&&archivo.type==="image/webp");
}
async function decodificarImagen(archivo) {
    if(typeof createImageBitmap==="function") {
        try {return await createImageBitmap(archivo);} catch { /* Fallback para navegadores con soporte parcial. */ }
    }
    const temporal=URL.createObjectURL(archivo);
    try {
        const img=new Image();
        await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("No se pudo leer la imagen"));img.src=temporal;});
        return img;
    } finally {URL.revokeObjectURL(temporal);}
}
async function optimizarImagen(archivo) {
    if(!archivo||archivo.size<=0||archivo.size>15*1024*1024||!await comprobarFormato(archivo))throw Error("Seleccioná un JPG, PNG o WebP válido de hasta 15 MB.");
    const imagen=await decodificarImagen(archivo);
    try {
        const ancho=imagen.naturalWidth||imagen.width, alto=imagen.naturalHeight||imagen.height;
        if(!ancho||!alto||ancho*alto>40000000)throw Error("La imagen supera las dimensiones permitidas (40 megapíxeles).");
        const canvas=document.createElement("canvas");
        const ctx=canvas.getContext("2d");
        if(!ctx)throw Error("Este navegador no puede optimizar imágenes.");
        for(const lado of [1200,900,650]) {
            const escala=Math.min(1,lado/Math.max(ancho,alto));
            canvas.width=Math.max(1,Math.round(ancho*escala));canvas.height=Math.max(1,Math.round(alto*escala));
            ctx.drawImage(imagen,0,0,canvas.width,canvas.height);
            for(const calidad of [0.86,0.74,0.60]) {
                const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",calidad));
                if(!blob||blob.type!=="image/webp")throw Error("Tu navegador no admite exportar WebP.");
                if(blob.size>0&&blob.size<=MAX_IMAGEN)return {blob,ancho:canvas.width,alto:canvas.height};
            }
        }
        throw Error("No se pudo reducir la imagen a 1 MB. Elegí una foto menos pesada.");
    } finally {if(typeof imagen.close==="function")imagen.close();}
}
$("archivoImagen").addEventListener("change",async e=>{
    if(!autorizado||ocupado||!mediaLista)return;
    const archivo=e.currentTarget.files[0]; if(!archivo)return;
    const version=revision;
    reiniciarImagen();
    const seleccion=revisionImagen;
    convirtiendoImagen=true;estadoImagen("Optimizando imagen…");
    try {
        const optimizada=await optimizarImagen(archivo);
        if(version!==revision||seleccion!==revisionImagen)return;
        if(!globalThis.crypto?.randomUUID)throw Error("Abrí Nexory con HTTPS o Live Server local.");
        imagenPendiente={...optimizada,ruta:crypto.randomUUID()+".webp",subido:false,registrado:null};
        urlPreview=URL.createObjectURL(optimizada.blob);mostrarPreview(urlPreview);
        $("fichaImagen").hidden=false;$("cancelarImagen").hidden=false;$("rutaImagen").readOnly=true;
        estadoImagen("WebP listo · "+optimizada.ancho+" × "+optimizada.alto+" px · "+Math.ceil(optimizada.blob.size/1024)+" KB. Se subirá al guardar el producto.");
    } catch(error) {
        if(version===revision&&seleccion===revisionImagen)estadoImagen(error.message||"No se pudo preparar la imagen.",true);
    } finally {
        if(version===revision&&seleccion===revisionImagen) {convirtiendoImagen=false; if(!imagenPendiente)actualizarVistaRuta();}
    }
});
$("previewImagen").addEventListener("error",()=>{mostrarPreview("");estadoImagen("No se pudo mostrar esta imagen. Revisá su ruta.",true);});
$("rutaImagen").addEventListener("input",actualizarVistaRuta);
$("cancelarImagen").addEventListener("click",()=>{if(ocupado)return;reiniciarImagen();actualizarVistaRuta();const p=productos.find(p=>p.id===edicionProducto);if(p&&RUTA_STORAGE.test(p.imagen))cargarProcedencia(p.imagen);});

async function guardarFoto(pendiente,ficha,version) {
    const mismaFicha=registro=>Object.keys(ficha).every(k=>registro[k]===ficha[k]);
    if(!pendiente.subido) {
        estadoImagen("Subiendo WebP a Supabase Storage…");
        const {error}=await cliente.storage.from(BUCKET_IMAGENES).upload(pendiente.ruta,pendiente.blob,{contentType:"image/webp",cacheControl:"3600",upsert:false});
        if(error){estadoImagen("No se confirmó la subida. Revisá Storage, los permisos y la conexión antes de volver a elegir el archivo.",true);throw error;}
        pendiente.subido=true;
    }
    if(version!==revision)throw Error("Sesión cambiada");
    if(pendiente.registrado&&!mismaFicha(pendiente.registrado)) {
        estadoImagen("La procedencia de esta foto ya fue registrada. Conservá sus datos o seleccioná una nueva imagen.",true);throw Error("Ficha inmutable");
    }
    if(!pendiente.registrado) {
        const tabla=cliente.from("nexory_imagenes");
        const existente=await consulta(tabla.select("*").eq("ruta",ficha.ruta).maybeSingle());
        if(existente&&!mismaFicha(existente)){estadoImagen("Ya existe una ficha distinta. Seleccioná otra imagen.",true);throw Error("Ficha distinta");}
        if(!existente)await consulta(cliente.from("nexory_imagenes").insert(ficha).select("ruta").single());
        pendiente.registrado={...ficha};
    }
    if(version!==revision)throw Error("Sesión cambiada");
    estadoImagen("Imagen y procedencia guardadas. Actualizando producto…");
}
// V7: comparación privada de cotizaciones y exportación local.
const monedaOferta = (valor, moneda) => new Intl.NumberFormat("es-UY",{style:"currency",currency:moneda,currencyDisplay:"code",minimumFractionDigits:2,maximumFractionDigits:2}).format(valor);
const estadosOferta = {referencia:"Sin confirmar",confirmada:"Confirmada",inactiva:"Inactiva"};
const proveedorDe = id => distribuidoras.find(d=>d.id===id);
const productoOfertado = () => productos.find(p=>p.id===Number($("productoOferta").value));
function renderSelectorOfertas(preferido=$("productoOferta").value) {
    $("contenedorOfertas").hidden=!ofertasListas;
    $("estadoOfertas").textContent=ofertasListas?"":"No se pudieron cargar las cotizaciones. Ejecutá el SQL 005 y revisá tu conexión.";
    const filtro=$("buscarOfertaProducto").value.trim().toLowerCase();
    const lista=productos.filter(p=>[p.id,p.nombre,p.marca].join(" ").toLowerCase().includes(filtro));
    $("productoOferta").replaceChildren(...lista.map(p=>new Option("#"+p.id+" · "+p.nombre+(p.activo?"":" (archivado)"),p.id)));
    if(lista.some(p=>String(p.id)===String(preferido))) $("productoOferta").value=preferido;
    renderOfertas();
}
function irCotizaciones(p) {
    if(!autorizado||ocupado||recargando)return;
    $("buscarOfertaProducto").value="";$("formOferta").hidden=true;
    mostrarTab("cotizaciones");renderSelectorOfertas(p.id);
}
function ofertasComparables(filas,moneda) {
    return filas.filter(o=>o.moneda===moneda && o.estado!=="inactiva" && costoValido(o.costo_unitario) && proveedorDe(o.distribuidora_id)?.estado!=="inactiva")
        .sort((a,b)=>Number(a.costo_unitario)-Number(b.costo_unitario)||a.distribuidora_id-b.distribuidora_id);
}
function renderOfertas() {
    const tabla=$("tablaOfertas"), resumen=$("resumenOfertas"),p=productoOfertado();
    tabla.replaceChildren();resumen.replaceChildren();
    if(!ofertasListas||!p)return;
    const filas=ofertas.filter(o=>o.producto_id===p.id);
    const actual=costos.get(p.id);
    for(const [titulo,valor] of [
        ["Precio final tienda",dinero(precioFinal(p))],
        ["Costo interno elegido",costoValido(actual?.costo_unitario)?dineroDetalle(actual.costo_unitario):"Sin costo"],
        ...["UYU","USD"].map(m=>["Menor costo registrado ("+m+")",ofertasComparables(filas,m).length?monedaOferta(ofertasComparables(filas,m)[0].costo_unitario,m):"Sin datos"])
    ]) {
        const card=nodo("div","","precio-preview oferta-indicador");card.append(nodo("span",titulo),nodo("strong",valor));resumen.append(card);
    }
    if(!filas.length){const tr=nodo("tr"),td=nodo("td","Todavía no hay cotizaciones para este producto.");td.colSpan=6;tr.append(td);tabla.append(tr);return;}
    filas.sort((a,b)=>a.moneda.localeCompare(b.moneda)|| (costoValido(a.costo_unitario)?Number(a.costo_unitario):Infinity)-(costoValido(b.costo_unitario)?Number(b.costo_unitario):Infinity)||a.distribuidora_id-b.distribuidora_id);
    filas.forEach(o=>{
        const d=proveedorDe(o.distribuidora_id),tr=nodo("tr"),proveedor=nodo("td"),margen=nodo("td"),estatus=nodo("td"),acciones=nodo("td"),grupo=nodo("div","","acciones");
        proveedor.append(nodo("strong",d?.nombre??"Distribuidora"),nodo("small",o.sku_proveedor||"Sin SKU"),nodo("small","Relación: "+(d?.estado??"—").replace("_"," ")));
        const m=o.moneda==="UYU"?calcularMargen(precioFinal(p),o.costo_unitario):null;
        margen.append(nodo("strong",m?dineroDetalle(m.diferencia):"—",m?(m.diferencia<0?"margen-negativo":"margen-positivo"):""));
        if(m)margen.append(nodo("small",m.porcentaje===null?"—":m.porcentaje.toFixed(1)+"%"));
        estatus.append(estado(estadosOferta[o.estado]??o.estado,o.estado==="confirmada"),nodo("small",o.fecha_cotizacion||"Sin fecha de cotización"));
        if(o.notas)estatus.append(nodo("small",o.notas));
        grupo.append(boton("Editar",()=>abrirOferta(o)));
        if(o.moneda==="UYU"&&costoValido(o.costo_unitario)&&o.estado==="confirmada"&&d?.estado==="autorizada") grupo.append(boton("Usar en costos",()=>{
            if(!autorizado||ocupado||recargando)return;
            mostrarTab("productos");abrirCostos(p);
            completar($("formCostos"),{costo_unitario:o.costo_unitario,distribuidora_id:o.distribuidora_id,sku_proveedor:o.sku_proveedor});
            actualizarMargen();mensaje("Cotización copiada al formulario. Revisá y guardá los costos si corresponde.");
        }));
        acciones.append(grupo);
        tr.append(proveedor,nodo("td",costoValido(o.costo_unitario)?monedaOferta(o.costo_unitario,o.moneda):"Sin costo"),nodo("td",o.stock_proveedor??"No informado"),margen,estatus,acciones);tabla.append(tr);
    });
}
function abrirOferta(o=null) {
    if(!autorizado||ocupado||recargando||!ofertasListas)return;
    const p=productoOfertado();if(!p)return mensaje("Seleccioná un producto.",true);
    const disponibles=o?distribuidoras.filter(d=>d.id===o.distribuidora_id):distribuidoras.filter(d=>d.estado!=="inactiva"&&!ofertas.some(x=>x.producto_id===p.id&&x.distribuidora_id===d.id));
    if(!disponibles.length)return mensaje("Registrá otra distribuidora o editá una cotización existente.",true);
    edicionOferta={producto_id:p.id,distribuidora_id:o?.distribuidora_id??null};
    $("proveedorOferta").replaceChildren(...disponibles.map(d=>new Option(d.nombre,d.id)));
    $("proveedorOferta").disabled=Boolean(o);
    $("tituloOferta").textContent=(o?"Editar":"Nueva")+" cotización · "+p.nombre;
    abrirFormulario("formOferta",o);
}
$("formOferta").addEventListener("submit",e=>{
    e.preventDefault();const f=e.currentTarget,ed=edicionOferta,campos=f.elements;
    if(!ed||!ofertasListas||!f.reportValidity())return;
    const datos={producto_id:ed.producto_id,distribuidora_id:ed.distribuidora_id??Number(campos.distribuidora_id.value),
        sku_proveedor:campos.sku_proveedor.value.trim(),moneda:campos.moneda.value,
        costo_unitario:campos.costo_unitario.value===""?null:Number(campos.costo_unitario.value),
        stock_proveedor:campos.stock_proveedor.value===""?null:Number(campos.stock_proveedor.value),
        estado:campos.estado.value,fecha_cotizacion:campos.fecha_cotizacion.value||null,notas:campos.notas.value.trim()};
    if(datos.estado==="confirmada"&&(!datos.fecha_cotizacion||datos.costo_unitario===null))return mensaje("Para confirmar, ingresá fecha y costo de la cotización.",true);
    operar(async()=>{const t=cliente.from("nexory_ofertas_proveedor");
        const q=ed.distribuidora_id===null?t.insert(datos):t.update(datos).eq("producto_id",ed.producto_id).eq("distribuidora_id",ed.distribuidora_id);
        await consulta(q.select().single());
    },f);
});
$("buscarOfertaProducto").addEventListener("input",()=>{$("formOferta").hidden=true;renderSelectorOfertas();});
$("productoOferta").addEventListener("change",()=>{$("formOferta").hidden=true;renderOfertas();});
$("nuevaOferta").addEventListener("click",()=>abrirOferta());
function celdaCSV(valor) {
    if(valor===null||valor===undefined)return '""';
    let texto=String(valor);
    // Los valores de texto pueden venir de proveedores: evitar fórmulas en Excel.
    if(typeof valor==="string"&&/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(texto))texto="'"+texto;
    return '"'+texto.replaceAll('"','""')+'"';
}
async function descargarCSV(nombre,cabecera,obtenerFilas) {
    if(!autorizado||ocupado||recargando)return;
    const version=revision;
    try {
        await verificarPermiso();if(version!==revision||!autorizado)return;
        const csv=[cabecera,...obtenerFilas()].map(f=>f.map(celdaCSV).join(";")).join("\r\n");
        const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
        const a=nodo("a");a.href=url;a.download=nombre+"-"+fechaLocal(new Date())+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        mensaje("Archivo CSV generado. Contiene datos internos; guardalo de forma privada.");
    }catch{if(version===revision)mensaje("No se pudo exportar.",true);}
}
$("exportarInventario").addEventListener("click",()=>descargarCSV("nexory-inventario",
    ["ID","Producto","Marca","Categoría","Publicado","Precio original UYU","Descuento %","Precio final UYU","Stock tienda","Stock mínimo","Costo interno UYU","Margen bruto UYU","Margen %","Distribuidora preferida","SKU"],
    ()=>productos.map(p=>{const c=costos.get(p.id),m=calcularMargen(precioFinal(p),c?.costo_unitario);
        return [p.id,p.nombre,p.marca,p.categoria,p.activo?"Sí":"No",p.precio,p.descuento,precioFinal(p),p.stock,stockMinimo(p),costoValido(c?.costo_unitario)?Number(c.costo_unitario):null,m?.diferencia,m?.porcentaje==null?null:Number(m.porcentaje.toFixed(2)),proveedorDe(c?.distribuidora_id)?.nombre??"",c?.sku_proveedor??""];
    })));
$("exportarOfertas").addEventListener("click",()=>{if(!ofertasListas)return mensaje("Cotizaciones no disponibles.",true);
    descargarCSV("nexory-cotizaciones",["ID producto","Producto","Distribuidora","SKU","Moneda","Costo unitario","Stock proveedor","Estado","Fecha cotización","Fecha actualización","Notas"],
    ()=>ofertas.map(o=>[o.producto_id,productos.find(p=>p.id===o.producto_id)?.nombre,proveedorDe(o.distribuidora_id)?.nombre,o.sku_proveedor,o.moneda,costoValido(o.costo_unitario)?Number(o.costo_unitario):null,o.stock_proveedor,o.estado,o.fecha_cotizacion,o.actualizado_at,o.notas]));
});
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>mostrarTab(b.dataset.tab)));
document.querySelectorAll("[data-ir]").forEach(b=>b.addEventListener("click",()=>mostrarTab(b.dataset.ir)));
document.querySelectorAll("[data-cerrar]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.cerrar==="formProducto")reiniciarImagen();$(b.dataset.cerrar).hidden=true;}));
$("buscarProductos").addEventListener("input",renderProductos);$("estadoProductos").addEventListener("change",renderProductos);
$("nuevoProducto").addEventListener("click",()=>abrirProducto());$("nuevaDistribuidora").addEventListener("click",()=>abrirDistribuidora());$("nuevoCupon").addEventListener("click",()=>abrirCupon());
$("reintentar").addEventListener("click",comprobar);
$("salir").addEventListener("click",async()=>{try{const {error}=await cliente.auth.signOut({scope:"local"});if(error)throw error;bloquear("Sesión cerrada","Volvé a la tienda para ingresar.");}catch{mensaje("No se pudo cerrar sesión.",true);}});
comprobar();
