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
let edicionCosto = null, recargando = false;
let cliente, usuario, revision = 0, ocupado = false, autorizado = false;
let productos = [], cupones = [], pedidos = [], distribuidoras = [], revisiones = [], ajustes = null;
let edicionProducto = null, edicionCupon = null, edicionDistribuidora = null, tabActual = "resumen";
const titulos = {resumen:"Resumen",productos:"Productos e inventario",historial:"Historial de cambios",pedidos:"Pedidos",distribuidoras:"Distribuidoras",cupones:"Cupones",ajustes:"Configuración"};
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
    productos=[];cupones=[];pedidos=[];distribuidoras=[];revisiones=[];ajustes=null;costos.clear();historial=[];edicionCosto=null;edicionProducto=null;edicionCupon=null;edicionDistribuidora=null;recargando=false;
    for(const id of ["tablaProductos","resumenPedidos","listaPedidos","listaCupones","listaDistribuidoras","listaHistorial","alertasStock","graficoActividad","proveedorCosto"]) $(id).replaceChildren();
    document.querySelectorAll("form").forEach(form=>{form.reset();if(form.id!=="formAjustes")form.hidden=true;});
    $("emailAdmin").textContent="";
    ["metProductos","metStock","metStockBajo","metPedidos","metClientes","costoPrecioFinal","costoMargen","costoPorcentaje","precioPreview"].forEach(id=>$(id).textContent="—");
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
async function recargar() {
    if(recargando) return;
    const version=revision; recargando=true;
    $("panel").querySelectorAll("button").forEach(b=>b.disabled=true);
    mensaje("Actualizando panel…");
    try {
        await verificarPermiso();
        const [p,c,o,d,r,a,base,co,hi]=await Promise.all([
            leerTodo("nexory_productos",["id"]),leerTodo("nexory_cupones",["codigo"]),
            leerTodo("nexory_pedidos_demo",["created_at","user_id","numero"],false),leerTodo("nexory_distribuidoras",["id"]),
            leerTodo("nexory_revision_pedidos",["user_id","numero"]),consulta(cliente.from("nexory_ajustes").select("*").eq("id",1).single()),
            fetch("../data/productos.json").then(r=>{if(!r.ok)throw Error("JSON");return r.json();}),
            leerTodo("nexory_costos",["producto_id"]),
            consulta(cliente.from("nexory_historial_producto").select("*").order("fecha",{ascending:false}).order("id",{ascending:false}).limit(200))
        ]);
        if(version!==revision)return;
        [productos,cupones,pedidos,distribuidoras,revisiones,ajustes]=[p,c,o,d,r,a];
        costos=new Map(co.map(costo=>[costo.producto_id,costo])); historial=hi;
        $("categorias").replaceChildren(...base.categorias.map(({id,nombre})=>new Option(nombre,id)));
        renderizar(); mensaje();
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
    renderProductos(); renderPedidos();renderDistribuidoras();renderCupones();renderAlertas();renderActividad();renderHistorial();
    if(ajustes) completar($("formAjustes"),ajustes);
}
function renderProductos() {
    const consulta=$("buscarProductos").value.trim().toLowerCase(), filtro=$("estadoProductos").value;
    const filas=productos.filter(p=>[p.nombre,p.marca,p.id].join(" ").toLowerCase().includes(consulta) &&
        (filtro==="todos" || filtro==="activos" && p.activo || filtro==="archivados" && !p.activo || filtro==="agotados" && p.activo && p.stock===0 || filtro==="bajo" && esStockBajo(p) || filtro==="alertas" && p.activo && (p.stock===0 || esStockBajo(p))));
    const tabla=$("tablaProductos");tabla.replaceChildren();
    if(!filas.length){const tr=nodo("tr"),td=nodo("td","Sin productos para este filtro");td.colSpan=6;tr.append(td);tabla.append(tr);return;}
    filas.forEach(p=>{
        const tr=nodo("tr"),td=nodo("td"),caja=nodo("div","","producto"),imagen=nodo("img"),texto=nodo("div");
        imagen.src="../"+p.imagen.replace(/^\.\//,"");imagen.alt="";imagen.loading="lazy";imagen.addEventListener("error",()=>imagen.remove(),{once:true});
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
        grupo.append(boton("Editar",()=>abrirProducto(p)),boton("Costos",()=>abrirCostos(p)),boton(p.activo?"Archivar":"Publicar",()=>cambiarPublicacion(p)));
        accion.append(grupo);tr.append(td,precio,stock,margen,publicado,accion);tabla.append(tr);
    });
}
function renderPedidos() {
    const resumen=$("resumenPedidos"),lista=$("listaPedidos");resumen.replaceChildren();lista.replaceChildren();
    if(!pedidos.length){vacio(resumen,"Todavía no hay simulaciones.");vacio(lista,"Todavía no hay simulaciones.");return;}
    const descripcion=p=>{
        const fecha=new Date(p.created_at).toLocaleString("es-UY");
        const total=Number.isFinite(p.detalle?.total)?dinero(p.detalle.total):"Sin importe válido";
        return fecha+" · "+total+" · Simulación";
    };
    pedidos.slice(0,5).forEach(p=>resumen.append(registro(p.numero,descripcion(p),[])));
    pedidos.forEach(p=>{
        const revisionGuardada=revisiones.find(r=>r.user_id===p.user_id && r.numero===p.numero)?.estado || "pendiente";
        const opciones=nodo("select");opciones.setAttribute("aria-label","Estado de revisión de "+p.numero);
        [["pendiente","Pendiente de revisión"],["revisado","Revisado"],["archivado","Archivado"]].forEach(([valor,etiqueta])=>opciones.add(new Option(etiqueta,valor)));
        opciones.value=revisionGuardada;
        const item=registro(p.numero,descripcion(p),[opciones,boton("Guardar estado",()=>operar(async()=>{
            await consulta(cliente.from("nexory_revision_pedidos").upsert({user_id:p.user_id,numero:p.numero,estado:opciones.value},{onConflict:"user_id,numero"}).select().single());
        }))]);
        if(Array.isArray(p.detalle?.productos))p.detalle.productos.slice(0,50).forEach(prod=>{
            if(typeof prod?.nombre==="string")item.firstElementChild.append(nodo("p",prod.nombre+" × "+String(prod.cantidad)));
        });
        lista.append(item);
    });
}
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
function abrirProducto(p=null) {$("formCostos").hidden=true;edicionProducto=p?.id??null;$("tituloProducto").textContent=p?"Editar producto #"+p.id:"Nuevo producto";abrirFormulario("formProducto",p); actualizarPrecioPreview();}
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
$("formProducto").addEventListener("submit",e=>{
    e.preventDefault();const form=e.currentTarget,datos=recoger(form),id=edicionProducto;
    if(!/^\.\/assets\/img\/productos\/[A-Za-z0-9_-]+\.webp$/.test(datos.imagen))return mensaje("Ingresá una ruta WebP local válida.",true);
    const version=revision;
    operar(async()=>{
        const imagen=await fetch("../"+datos.imagen.slice(2),{method:"HEAD"});
        if(!imagen.ok || !imagen.headers.get("content-type")?.startsWith("image/"))throw Error("Archivo de imagen faltante");
        if(version!==revision) throw Error("Sesión cambiada");
        const tabla=cliente.from("nexory_productos");
        await consulta((id===null?tabla.insert(datos):tabla.update(datos).eq("id",id)).select().single());
    },form);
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
            nodo("p",new Date(h.fecha).toLocaleString("es-UY",{timeZone:"America/Montevideo"})+(h.actor_id?" · Cuenta autorizada":" · Cambio SQL")));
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
    $("formProducto").hidden=true;edicionCosto=p.id;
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
$("actualizarPanel").addEventListener("click",()=>{if(!ocupado&&!recargando&&autorizado){$("formProducto").hidden=true;$("formCostos").hidden=true;recargar();}});
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>mostrarTab(b.dataset.tab)));
document.querySelectorAll("[data-ir]").forEach(b=>b.addEventListener("click",()=>mostrarTab(b.dataset.ir)));
document.querySelectorAll("[data-cerrar]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.cerrar).hidden=true));
$("buscarProductos").addEventListener("input",renderProductos);$("estadoProductos").addEventListener("change",renderProductos);
$("nuevoProducto").addEventListener("click",()=>abrirProducto());$("nuevaDistribuidora").addEventListener("click",()=>abrirDistribuidora());$("nuevoCupon").addEventListener("click",()=>abrirCupon());
$("reintentar").addEventListener("click",comprobar);
$("salir").addEventListener("click",async()=>{try{const {error}=await cliente.auth.signOut({scope:"local"});if(error)throw error;bloquear("Sesión cerrada","Volvé a la tienda para ingresar.");}catch{mensaje("No se pudo cerrar sesión.",true);}});
comprobar();
