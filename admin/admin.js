const $ = id => document.getElementById(id);
const formatos = new Intl.NumberFormat("es-UY",{style:"currency",currency:"UYU",maximumFractionDigits:0});
const dinero = monto => formatos.format(monto);
let cliente, usuario, revision = 0, ocupado = false, autorizado = false;
let productos = [], cupones = [], pedidos = [], distribuidoras = [], revisiones = [], ajustes = null;
let edicionProducto = null, edicionCupon = null, edicionDistribuidora = null, tabActual = "resumen";
const titulos = {resumen:"Resumen",productos:"Productos e inventario",pedidos:"Pedidos",distribuidoras:"Distribuidoras",cupones:"Cupones",ajustes:"Configuración"};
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
    productos=[];cupones=[];pedidos=[];distribuidoras=[];revisiones=[];ajustes=null;
    for(const id of ["tablaProductos","resumenPedidos","listaPedidos","listaCupones","listaDistribuidoras"]) $(id).replaceChildren();
    document.querySelectorAll("form").forEach(form=>form.reset());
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
        if(permiso.error) return bloquear("No pudimos verificar permisos","Ejecutá la configuración V4 o comprobá la conexión.");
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
    const version=revision;
    mensaje("Actualizando panel…");
    try {
        await verificarPermiso();
        const [p,c,o,d,r,a,base]=await Promise.all([
            leerTodo("nexory_productos",["id"]),leerTodo("nexory_cupones",["codigo"]),
            leerTodo("nexory_pedidos_demo",["created_at","user_id","numero"],false),leerTodo("nexory_distribuidoras",["id"]),
            leerTodo("nexory_revision_pedidos",["user_id","numero"]),consulta(cliente.from("nexory_ajustes").select("*").eq("id",1).single()),
            fetch("../data/productos.json").then(r=>{if(!r.ok)throw Error("JSON");return r.json();})
        ]);
        if(version!==revision)return;
        [productos,cupones,pedidos,distribuidoras,revisiones,ajustes]=[p,c,o,d,r,a];
        $("categorias").replaceChildren(...base.categorias.map(({id,nombre})=>new Option(nombre,id)));
        renderizar(); mensaje();
    } catch {
        if(version===revision) {
            mensaje("No pudimos actualizar los datos. Volvé a intentar.",true);
            $("panel").hidden=true; $("acceso").hidden=false; $("accesoTitulo").textContent="Datos no disponibles";
            $("accesoMensaje").textContent="Revisá que el SQL V4 esté instalado y tu conexión sea correcta."; $("reintentar").hidden=false;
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
    $("metPedidos").textContent=pedidos.length;
    $("metClientes").textContent=new Set(pedidos.map(p=>p.user_id)).size;
    renderProductos(); renderPedidos();renderDistribuidoras();renderCupones();
    if(ajustes) completar($("formAjustes"),ajustes);
}
function renderProductos() {
    const consulta=$("buscarProductos").value.trim().toLowerCase(), filtro=$("estadoProductos").value;
    const filas=productos.filter(p=>[p.nombre,p.marca,p.id].join(" ").toLowerCase().includes(consulta) &&
        (filtro==="todos" || filtro==="activos" && p.activo || filtro==="archivados" && !p.activo || filtro==="agotados" && p.activo && p.stock===0));
    const tabla=$("tablaProductos");tabla.replaceChildren();
    if(!filas.length){const tr=nodo("tr"),td=nodo("td","Sin productos para este filtro");td.colSpan=5;tr.append(td);tabla.append(tr);return;}
    filas.forEach(p=>{
        const tr=nodo("tr"),td=nodo("td"),caja=nodo("div","","producto"),imagen=nodo("img"),texto=nodo("div");
        imagen.src="../"+p.imagen.replace(/^\.\//,"");imagen.alt="";imagen.loading="lazy";imagen.addEventListener("error",()=>imagen.remove(),{once:true});
        texto.append(nodo("strong",p.nombre),nodo("small",p.marca+" · #"+p.id));caja.append(imagen,texto);td.append(caja);
        const precio=nodo("td",dinero(p.precio)), stock=nodo("td",p.stock), publicado=nodo("td"), accion=nodo("td"), grupo=nodo("div","","acciones");
        publicado.append(estado(p.activo?"Publicado":"Archivado",p.activo));
        grupo.append(boton("Editar",()=>abrirProducto(p)),boton(p.activo?"Archivar":"Publicar",()=>cambiarPublicacion(p)));
        accion.append(grupo);tr.append(td,precio,stock,publicado,accion);tabla.append(tr);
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
function abrirProducto(p=null) {edicionProducto=p?.id??null;$("tituloProducto").textContent=p?"Editar producto #"+p.id:"Nuevo producto";abrirFormulario("formProducto",p);}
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
    if(ocupado||!autorizado)return;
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
    if(!autorizado||ocupado)return;
    const version=revision;
    const r=await Swal.fire({titleText:p.activo?"¿Archivar producto?":"¿Publicar producto?",text:p.activo?"Dejará de aparecer en la tienda, pero conservará su ID.":"Volverá a aparecer en el catálogo.",icon:"question",showCancelButton:true,confirmButtonText:"Confirmar",cancelButtonText:"Cancelar"});
    if(r.isConfirmed&&version===revision)operar(async()=>{
        await consulta(cliente.from("nexory_productos").update({activo:!p.activo}).eq("id",p.id).select().single());
    });
}
$("formProducto").addEventListener("submit",e=>{
    e.preventDefault();const form=e.currentTarget,datos=recoger(form),id=edicionProducto;
    if(!/^\.\/assets\/img\/productos\/[A-Za-z0-9_-]+\.webp$/.test(datos.imagen))return mensaje("Ingresá una ruta WebP local válida.",true);
    operar(async()=>{
        const imagen=await fetch("../"+datos.imagen.slice(2),{method:"HEAD"});
        if(!imagen.ok || !imagen.headers.get("content-type")?.startsWith("image/"))throw Error("Archivo de imagen faltante");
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
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>mostrarTab(b.dataset.tab)));
document.querySelectorAll("[data-ir]").forEach(b=>b.addEventListener("click",()=>mostrarTab(b.dataset.ir)));
document.querySelectorAll("[data-cerrar]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.cerrar).hidden=true));
$("buscarProductos").addEventListener("input",renderProductos);$("estadoProductos").addEventListener("change",renderProductos);
$("nuevoProducto").addEventListener("click",()=>abrirProducto());$("nuevaDistribuidora").addEventListener("click",()=>abrirDistribuidora());$("nuevoCupon").addEventListener("click",()=>abrirCupon());
$("reintentar").addEventListener("click",comprobar);
$("salir").addEventListener("click",async()=>{try{const {error}=await cliente.auth.signOut({scope:"local"});if(error)throw error;bloquear("Sesión cerrada","Volvé a la tienda para ingresar.");}catch{mensaje("No se pudo cerrar sesión.",true);}});
comprobar();
