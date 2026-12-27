# NEXORY — Simulador de compra

Aplicación educativa de JavaScript. No cobra dinero ni tramita pedidos reales.

## Ejecutar
Abrir la carpeta del proyecto en VS Code y ejecutar index.html con Live Server (o cualquier servidor HTTP estático). No abrir por file:// porque fetch necesita HTTP. Se necesita conexión para SweetAlert2, Bootstrap Icons y las fuentes de Google. El catálogo y las imágenes son locales.

## Comprar
1. Agregar productos desde el catálogo.
2. Abrir el carrito. Cambiar cantidades dentro del stock o eliminar productos.
3. Opcional: ingresar NEXORY10, BIENVENIDA5, GAMER15 (mínimo $3.000) o VIP20 (mínimo $10.000). Los cupones vienen de productos.json.
4. Finalizar compra. Usar datos de prueba, por ejemplo Cliente Ejemplo, cliente@example.com, 099000000, Calle Ejemplo 123, Montevideo.
5. Seleccionar un medio de pago simulado. No se solicitan datos bancarios ni se envía información a ningún servidor.
6. Confirmar el pedido. El carrito se vacía. En el pie de página, Mis pedidos simulados permite ver o borrar el historial.

Envío de $250 UYU, gratuito desde $5.000 UYU sobre el subtotal con descuento de productos y cupón. Si una modificación de cantidades invalida un cupón, el descuento deja de aplicarse.

El historial persiste en localStorage: número, fecha, productos, importes, departamento y método de pago. No se almacena el nombre, email, teléfono ni dirección.

## Pruebas sugeridas
- Buscar, filtrar, ordenar, marcar favoritos y recargar.
- Intentar sumar unidades más allá del stock.
- Probar cupones válidos e inválidos; cambiar cantidades y verificar los totales.
- Cancelar una confirmación y verificar que el carrito no se pierda.
- Confirmar una compra ficticia, verificar el historial y vaciarlo.
- Desconectar temporalmente productos.json y usar Reintentar.
- Probar en celular.

## Imágenes
Consultar assets/creditos-imagenes.md y assets/creditos-imagenes.csv. Las referencias genéricas están rotuladas como no oficiales.

# Versión de desarrollo comercial — Cuentas (V2)

Se conservan los tres archivos JavaScript, el catálogo JSON, las cincuenta imágenes, el carrito, los cupones, los favoritos y el checkout educativo. La nueva pantalla **Mi cuenta** se abre desde el icono de usuario del encabezado o desde el pie de página. Incluye ingreso, registro, recuperación de contraseña, edición de nombre y cierre de sesión. Los botones para enviar datos permanecen deshabilitados hasta que se configure Supabase.

## Configurar Supabase Auth (solo entorno de pruebas inicialmente)

1. Crea un proyecto de prueba en https://supabase.com/dashboard. No necesitas crear tablas para este primer módulo: el nombre se guarda como metadato de Supabase Auth.
2. En el panel del proyecto, copia la Project URL (con formato https://tu-proyecto.supabase.co) y la **Publishable key** (empieza por sb_publishable_). Completa exclusivamente los dos campos de `data/auth.json`:

   ```json
   {
     "supabaseUrl": "https://TU-PROYECTO.supabase.co",
     "supabasePublishableKey": "sb_publishable_TU_CLAVE_PUBLICA"
   }
   ```

   Nunca coloques claves secretas, service_role, contraseñas del proveedor o claves de cobro en este archivo ni en GitHub. La clave publicable está destinada al frontend; las futuras tablas privadas requieren políticas RLS y las operaciones sensibles irán en el backend.
3. En Authentication > Providers habilita Email/Password, registro y confirmación de correo. En Authentication > URL Configuration añade exactamente la URL de Live Server usada para index.html (por ejemplo, http://127.0.0.1:5500/index.html); configura Site URL y añade también la URL HTTPS de Nexory cuando la alojes. Si tu servidor muestra otra ruta, usa esa ruta exacta.
4. En Auth comprueba la política de contraseña (mínimo 10 caracteres tanto en el servicio como en el formulario) y las limitaciones de correo. El correo integrado de prueba puede estar restringido; antes del lanzamiento configura un servicio SMTP propio y verifica las plantillas.
5. Abre Live Server, registra una cuenta de prueba y confirma el mensaje de correo. Después prueba el ingreso, el cambio de nombre, cerrar sesión y recuperar la clave en el mismo navegador. El SDK de Supabase conserva su propia sesión; la contraseña no se almacena por código de Nexory.
6. Los pedidos, datos de envío y favoritos NO se sincronizan con la cuenta. No hay pagos reales, órdenes al proveedor ni base de datos comercial. No uses datos de clientes reales todavía. Para producción faltan políticas de privacidad, autorización, servidor de pedidos, webhook de pagos y pruebas de seguridad.

Documentación oficial:
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/getting-started/api-keys

## Próxima fase
Guardar datos privados de los clientes bajo RLS y asociar pedidos/favoritos a su ID de usuario. Crear el panel de administración mediante roles verificados desde el servidor. La importación de inventario se hará con el catálogo autorizado del proveedor tras conocer las condiciones comerciales.

# V3 — Panel de cliente (instrucciones vigentes)

## Actualización desde V2

1. Conservá una copia de tu proyecto V2 (incluido `data/auth.json`).
2. Descomprimí V3 en una carpeta nueva. Copiá **tu archivo de configuración operativo** `data/auth.json` a la carpeta `data/` de V3. Este ZIP trae solo `data/auth.example.json` vacío para no sobrescribir tu configuración. Nunca copies una clave secreta o contraseña de la base de datos.
3. En tu proyecto **NEXORY de Supabase**, abrí SQL Editor > New query. Copiá el contenido completo de `supabase/001_cuenta_cliente.sql` y pulsá Run. Se crean tres tablas privadas con permisos explícitos para authenticated y políticas RLS por usuario. El script no elimina usuarios ni sus datos; usalo únicamente en el proyecto de prueba de Nexory.
4. Iniciá Live Server desde la raíz de V3. Conservá la URL previamente configurada en Supabase o actualizá Site URL y las URLs permitidas si cambió.
5. Probá la lista de comprobaciones de abajo antes de publicar.

## Qué cambia

- Perfil: nombre, apellido y teléfono en metadatos de Supabase Auth (no sirven para determinar permisos).
- Direcciones: crear, consultar, actualizar y eliminar registros propios. Usá datos ficticios.
- Favoritos: se sincronizan al iniciar sesión y al modificarlos. Los de invitado se conservan en el navegador y no se migran automáticamente.
- Pedidos: el checkout firmado añade una simulación al historial de esa cuenta. El historial local de invitado sigue aparte. El carrito y los cupones continúan en localStorage, compartidos por el navegador.
- Seguridad: recuperación de contraseña por correo. No hay cambios en los usuarios Auth existentes.
- No se realizan cobros, reservas de stock, facturas ni envíos reales. Los importes de las simulaciones los controla el navegador; no son órdenes comerciales confiables. Para producción se requiere un backend de pedidos y pagos, comprobación de stock/precios, privacidad y pruebas de seguridad.

## Pruebas con tu proyecto Supabase

- Ingresá con tu cuenta V2, modificá el perfil y recargá.
- Creá una dirección ficticia, editala, recargá y eliminala.
- Agregá un favorito desde el catálogo y quitalo desde Mi cuenta. Reingresá para verificar persistencia.
- Confirmá una compra ficticia y revisá Mis pedidos después de recargar.
- Cerrá sesión y verificá que solo se vean favoritos e historial de invitado. Probá otra cuenta confirmada permitida por tu configuración de correo: no debe ver ninguna dirección, favorito ni pedido de la primera.
- En SQL Editor/Database verificá que las tres tablas tengan RLS activado. Probá las políticas con dos sesiones reales, no con el rol administrador del SQL Editor, que puede omitir RLS.
- Probá el enlace de cambio de contraseña y el cierre de sesión.
- Verificá una falla de red: no debe mostrarse una dirección o compra como guardada sin confirmación.

Se comprobó la sintaxis de JS y las rutas del paquete. No se accedió al proyecto remoto ni se ejecutó este SQL allí. El paso de pruebas reales queda pendiente.

# V4 — Panel de administración de Nexory (entorno de pruebas)

Este paquete nuevo conserva V3 e incorpora un dashboard separado en `admin/index.html`, destinado al propietario/administradores. Se agrega un cuarto JS separado para esta nueva fase comercial. Conservá tu entrega académica original si necesitás mantener el límite de tres archivos JS.

## Instalar, en este orden
1. Conservá una copia de V3 y sus configuraciones. En Supabase, ya debe estar instalado `001_cuenta_cliente.sql`. No hace falta ejecutarlo de nuevo si V3 funcionaba.
2. En SQL Editor > New query, pegá todo el contenido de `supabase/002_panel_admin.sql` y ejecutalo. El aviso de operaciones destructivas puede surgir por DROP POLICY/REVOKE; no hay DROP TABLE ni eliminación de registros. Esto crea las tablas de V4, añade políticas y carga el catálogo inicial (50 productos), cupones y ajustes; si se repite no sobrescribe las filas existentes.
3. Para autorizar **solo tu cuenta**, abrí Authentication > Users, buscá tu usuario confirmado y copiá su User UID (UUID). Ejecutá en una consulta nueva **reemplazando el texto por ese UUID exacto**:

   ```sql
   insert into public.nexory_admins (user_id)
   values ('REEMPLAZAR-POR-TU-USER-UID'::uuid)
   on conflict (user_id) do nothing;
   ```

   No incluyas el UID de otra persona por error. Nunca permitas que un cliente se asigne este rol desde el navegador. Para revocar un rol, el propietario realiza la operación en SQL Editor con el UUID correspondiente.
4. Descomprimí V4 en una carpeta nueva y copiá desde V3 **tu archivo data/auth.json** a `data/auth.json`. El ZIP no incluye credenciales y no sobrescribe el archivo existente. No copies contraseñas de base de datos, service_role o claves secretas.
5. Abrí Live Server desde la raíz del proyecto. Si cambia el origen o la URL, revisá las URLs de retorno de Supabase. Ingresá con tu cuenta. En Mi cuenta aparecerá Panel de administración cuando se verifique el permiso. También podés visitar `/admin/`: sin sesión o sin permiso se deniega el acceso.

## Catálogo y cambios
- data/catalogo.json selecciona la fuente. V4 viene con `{"fuente":"supabase"}` y requiere que los pasos anteriores estén completos. El catálogo carga productos activos, cupones activos y ajustes desde la Data API pública con la clave publicable. Si falla, presenta error de carga: no muestra stock desactualizado silenciosamente.
- Para una prueba local sin Supabase, podés elegir `{"fuente":"local"}`; en ese modo los cambios del administrador no se reflejan en el catálogo local. Volvé a la fuente supabase para la prueba integrada.
- Para publicar un producto, agregá primero una fotografía autorizada WebP en assets/img/productos/ y desplegá el archivo junto a la tienda. El campo de imagen valida ruta y archivo presente; no es un gestor de subida. Conservá registro de fuentes y permisos de imágenes. Las imágenes de referencia genérica conservan su rotulado.
- Archivar un producto lo oculta y conserva su ID. El inventario es de prueba; las compras simuladas no descuentan/reservan stock. Los cupones se activan/desactivan y los ajustes de envío se reflejan al recargar la tienda.
- El estado de pedidos es una revisión interna, independiente del pedido original; solo pendiente, revisado o archivado. No hay despachos, ni datos bancarios, ni facturación, ni órdenes reales.
- Distribuidoras: registro privado manual de contactos y estado. No incluye integración con API, stock real ni credenciales. No guardes secretos en notas. El dashboard presenta clientes con simulaciones, no el total de usuarios ni ventas reales.

## Verificaciones de permisos antes de lanzar
- Inicio de sesión: contraseña incorrecta rechazada (prueba de autenticación, no de autorización).
- Una cuenta normal debe poder leer el catálogo activo, pero /admin/ debe mostrar Acceso restringido. La cuenta normal no debe poder insertar/editar productos, cupones, ajustes, distribuidoras, revisiones ni administradores a través de la API.
- Dos cuentas normales distintas deben ver solamente sus propias direcciones, favoritos y pedidos. La cuenta administradora tiene acceso de lectura a pedidos simulados para revisión, no a direcciones de otros usuarios. Probar con sesiones separadas; Table Editor con postgres no prueba el aislamiento.
- Cambiá un precio, stock, cupón o envío desde el panel, recargá la tienda y verificá el cambio. Archivá un producto, comprobá que desaparece y volvé a publicarlo.
- Probá las direcciones con datos ficticios, ejemplos, alta, edición y borrado.
- Verificá carpeta y rutas en móvil y escritorio.
- Se validó el código y el paquete localmente; falta ejecutar y probar el SQL en tu proyecto y comprobar estas políticas en vivo. Para producción sigue siendo necesario un backend de pedidos, precios, stock y pagos verificados, integración autorizada de proveedores y revisión de seguridad/privacidad.

Referencias: https://supabase.com/docs/guides/database/postgres/row-level-security y https://supabase.com/docs/guides/getting-started/api-keys

# V5 — Inventario, costos privados e historial

## Actualizar desde V4 (no reinstalar)
1. Conservá la carpeta de V4 y el archivo operativo `data/auth.json`. La base Supabase ya contiene tu catálogo modificado, usuarios y permisos.
2. En Supabase SQL Editor creá una nueva consulta. Pegá **todo el archivo `supabase/003_inventario_privado.sql`**, ejecutalo y esperá el mensaje de éxito. No hace falta volver a ejecutar 001 ni 002. La migración no importa productos ni cambia precios/stock existentes.
3. Descomprimí V5 en una carpeta nueva, copiá el `data/auth.json` operativo desde V4 a la nueva carpeta data/, abrí Live Server en la raíz y recargá con Ctrl + F5. Si usás la misma URL local, iniciá sesión como antes. Tu rol administrador no cambia.
4. Ingresá a Mi cuenta > Panel de administración. Si el panel informa Datos no disponibles, revisá si se ejecutó 003.

## Funcionalidades nuevas
- En el resumen, las alertas incluyen los productos activos agotados y con stock bajo; stock bajo significa mayor que cero pero menor o igual al mínimo. El mínimo por defecto es 5, configurable por producto. No hay alertas por correo ni stock real de proveedores.
- En Productos, el precio final es idéntico al de la tienda y el editor se abre antes de la tabla con vista previa del descuento.
- Acción **Costos** por producto: registra costo unitario UYU, distribuidora existente, SKU de proveedor y stock mínimo. El costo puede quedar vacío (desconocido); cero es un costo válido explícito. No se asignan costos ficticios ni proveedores sin datos. Los campos se guardan aparte, en una tabla de acceso exclusivamente administrativo con RLS.
- Margen bruto estimado: precio de venta redondeado menos costo unitario; porcentaje = margen / precio final × 100, no aplicable si el precio final es cero. Comparar costo y precio sobre la misma base fiscal. No contempla cupones, envíos, impuestos, comisiones, gastos, devoluciones ni representa ganancias netas. El costo y el margen no se entregan al catálogo público.
- Historial: a partir de la instalación, cada modificación de precio, descuento o stock se guarda automáticamente en la misma transacción del producto. No se reconstruyen los cambios anteriores, incluido el cambio de precio probado en V4. Se muestran los últimos 200 registros y se pueden filtrar. El historial es de solo lectura desde la aplicación, incluso para administradores. La base de datos/propietario sigue teniendo acceso administrativo.
- Gráfico: conteo de pedidos simulados de los últimos siete días según la zona horaria de Montevideo. No representa ventas reales.
- Esta versión conserva los formularios de direcciones, los favoritos, los pedidos simulados y el catálogo de V4. La carga directa de nuevas imágenes y la integración de APIs de proveedores quedan pendientes.

## Pruebas de aceptación (usar solo datos ficticios)
- Cambiá temporalmente el precio o stock de un producto, guardá, verificá el nuevo valor, revisá Historial de cambios y restaurá el valor original. Deberían aparecer dos cambios.
- Registrá un mínimo mayor que el stock positivo y verificá el contador y filtro de alertas. Restauralo.
- Ingresá costo de prueba 1800 en un producto de precio 2495 con 10% de descuento: precio final 2246; margen 446,00 y 19,9%. Eliminá el costo dejando el campo vacío; debe indicar Sin costo y no $0.
- Abrí la tienda en incógnito: debe cargar los productos activos y no debe permitir ver el panel sin iniciar sesión. Repetí con una cuenta normal no autorizada.
- Con dos sesiones, probá que una cuenta sin rol no pueda leer/escribir nexory_costos ni leer/editar nexory_historial_producto a través de la Data API. Incluso el administrador no tiene permisos de insertar/editar directamente el historial. No validar RLS con el rol postgres del Table Editor.
- Comprueba la edición de direcciones, favoritos y pedidos simulados ya existentes.
- Los archivos JS y rutas se validan localmente y el dashboard se prueba con datos simulados; la migración y permisos deben verificarse contra tu Supabase. No hay pagos, automatización de compras a terceros ni despacho.

Documentación de seguridad: https://supabase.com/docs/guides/database/functions y https://supabase.com/docs/guides/database/postgres/row-level-security.

# V6 — Subida de imágenes a Supabase Storage

## Instalación sin perder datos
1. Conservá una copia de tu V5 y el archivo operativo data/auth.json. Si ya funciona V5 no vuelvas a ejecutar 001, 002 ni 003.
2. En Supabase, SQL Editor > nueva consulta (+), pegá **todo** el archivo supabase/004_imagenes_storage.sql y ejecutalo. El aviso de DROP POLICY / DROP CONSTRAINT corresponde a la sustitución de políticas y de una restricción de imagen; no elimina filas, productos ni usuarios.
3. En Storage verificá el bucket **nexory-productos**: público, tipo image/webp, límite 1 MiB. Las imágenes de productos se entregan por URL pública (cualquiera con el enlace puede verlas, incluso después de archivar). Solo administradores tienen permiso para subir/listar desde la app; no hay permisos de sobrescritura o borrado desde el navegador. No subas datos personales.
4. Descomprimí V6 en una carpeta nueva. Copiá tu data/auth.json operativo de V5 a data/auth.json de V6. Abrí Live Server y actualizá con Ctrl + F5. Conservá la URL anterior si es posible. El panel sigue funcionando en modo V5 para productos locales si 004 aún no está listo; no permite nuevas subidas.
5. Ingresá a Mi cuenta > Panel de administración > Productos.

## Cómo añadir o reemplazar una imagen
- Seleccioná Editar o Nuevo producto. En Imagen del producto, elegí un archivo propio/autorizado JPG, PNG o WebP (máximo 15 MB). Se genera una versión estática WebP reducida a como máximo 1200 px de lado y 1 MiB. Si el archivo tenía animación se conserva un único fotograma; no es un editor de animaciones.
- Validamos la firma del archivo y el MIME en el navegador; el bucket limita tipo declarado y tamaño. Para producción, validar el contenido también desde un backend. Usá fotografías autorizadas del modelo exacto, no sustituciones. Para productos ficticios propios, seleccioná Ilustración original: el catálogo muestra esa indicación. No subas fotos de personas/documentos.
- Completá la fuente/autor, permiso/licencia y, si la autorización lo requiere, un crédito público. Indicá expresamente que tenés derechos de uso comercial. La comprobación de permisos corresponde al administrador; el software no verifica licencias con terceros.
- Revisá la miniatura y el tamaño. La imagen NO se sube hasta Guardar producto. Se usa un UUID nuevo por archivo, sin sobreescritura, y la procedencia se conserva en nexory_imagenes (solo admins). El dato público del catálogo contiene únicamente el identificador de la foto, tipo y crédito.
- Si no elegís un archivo nuevo, se conserva la imagen actual. Las 50 fotos anteriores siguen en assets/img/productos/ con sus nombres y créditos originales, no se han subido de manera automática.
- Una vez que se guarda la foto y el producto, volvés a la tienda y recargás. Aparece la imagen nueva y conserva el mismo ID de producto, precio, stock, historial, etc.
- Si falla una subida o actualización, no se borra/reemplaza automáticamente la imagen anterior. Puede quedar un archivo sin asociar (Storage y la base no forman una sola transacción); revisá el catálogo y Storage antes de limpiar archivos desde el dashboard. Si la ficha ya está guardada, podés reintentar guardar el mismo producto con la misma imagen y procedencia. No borres archivos utilizados por productos. La app no incluye un borrado masivo.
- No se puede almacenar una URL de otro dominio como imagen: solo ruta local válida o identificador de archivo de este bucket. Si querés corregir un crédito de una fotografía ya registrada, subí una versión nueva con los datos correctos.

## Pruebas de aceptación
- Abrí el panel con tu cuenta admin y seleccioná una imagen ficticia/apropiada para un producto de prueba. Verificá que la vista previa funcione sin subir nada; cancelá y asegurate de conservar la imagen previa.
- Seleccioná de nuevo el archivo, completá fuente y licencia, guardá. Verificá el nuevo archivo WebP (1 MiB o menos), la fila de procedencia, el catálogo y el carrito. Prueba con un producto de prueba sin publicar primero; los bytes aun así son públicos por URL.
- Abrí la URL de una imagen desde ventana incógnita: debe mostrarse. Como visitante y como cliente normal, verificá que el panel deniegue acceso y que la API de Storage deniegue subidas/listado; que tampoco se puedan leer las fichas privadas.
- Probá un archivo no permitido, una imagen grande, cancelación, una falla de red y una edición que conserva la foto.
- No se cambia la lógica de pedidos simulados ni los datos existentes. Las modificaciones de proveedores por producto, clientes y exportaciones quedan para próximos pasos. No se conectan pagos ni APIs de distribuidoras.

Referencias de Storage: https://supabase.com/docs/guides/storage/buckets/fundamentals ; https://supabase.com/docs/guides/storage/security/access-control ; https://supabase.com/docs/guides/storage/buckets/creating-buckets.

# V7 — Cotizaciones de múltiples distribuidoras

## Actualizar desde V6
1. Hacer una copia de seguridad de la carpeta V6 y de `data/auth.json`. El ZIP no contiene auth.json, solo auth.example.json. No sustituir credenciales ni agregar claves privadas al frontend.
2. Copiar los archivos del ZIP sobre la carpeta actual. No eliminar imágenes locales propias ni otros archivos personalizados.
3. En Supabase, abrir SQL Editor, una consulta nueva, pegar **solo** `supabase/005_cotizaciones_proveedores.sql` completo y ejecutar Run. No repetir las migraciones anteriores. Se importan como referencias los costos que ya tenían distribuidora asignada; no se sobrescriben cotizaciones existentes.
4. Abrir /admin/ con Live Server, Ctrl+F5 e ingresar con una cuenta administradora.

## Flujo
- Distribuidoras: registrar el contacto (por ejemplo, Unicom en contacto mientras no haya autorización) y otro proveedor si corresponde.
- Productos > Cotizaciones o menú Cotizaciones: elegir producto, añadir una cotización por distribuidora, guardar. Costo y stock vacíos significan desconocido. Confirmar solo si se recibió una cotización con fecha y costo. Inactivar referencias antiguas; no se borran.
- Comparar costos en la misma moneda y base impositiva; los mínimos incluyen referencias no confirmadas, pero excluyen cotizaciones/proveedores inactivos. Revisar vigencia, stock y condiciones manualmente. No se aplica tipo de cambio USD/UYU.
- "Usar en costos" aparece solo para cotizaciones confirmadas en UYU de proveedores autorizados. Copia datos al formulario V5 (sin modificar el umbral de stock). Revisar y guardar de manera explícita. No modifica precios de venta ni stock público.
- Productos > Exportar inventario CSV y Cotizaciones > Exportar cotizaciones CSV: exporta todo el conjunto cargado, no solo el filtro actual. UTF-8 BOM, separador punto y coma, sin datos de clientes. Los CSV contienen información privada comercial; no publicar. En Excel, importar desde Datos > Desde texto/CSV, seleccionando UTF-8 y punto y coma; columnas SKU como texto.
- La tabla nueva tiene RLS y permisos explícitos: solo administradores pueden leer, insertar y actualizar cotizaciones. No hay permisos de borrado para clientes web.

## Pruebas de instalación
- Usar distribuidoras ficticias y un producto archivado; agregar dos cotizaciones UYU de referencia y verificar el menor costo. Añadir una USD en otro proveedor y verificar que no se compare con pesos.
- Probar stock informado 0 y costo vacío. Guardar una cotización confirmada solo con fecha y costo. Editar e inactivar una oferta. Recargar y comprobar persistencia.
- Verificar que el catálogo público, fotos, stock, precio, carrito y pedidos demo no cambiaron.
- Probar exportación y comprobar que un usuario no administrador no pueda ingresar ni consultar la tabla nueva.
- Las cotizaciones son datos introducidos manualmente; no hay integración con proveedores, compras reales, pagos ni despacho automático. Antes de habilitar comercio real se requiere resolver condiciones de reventa, acuerdos, impuestos, pagos y checkout de servidor.

# V8 — Clientes, seguimiento de pedidos e identificación de administradores

Actualizar desde V7: respaldar carpeta local y conservar data/auth.json; copiar el ZIP sobre el proyecto (no borrar imágenes propias). Abrir SQL Editor de Supabase y ejecutar solo supabase/006_clientes_y_seguimiento.sql, entero, después de 005. No repetir otros SQL ni volver a conceder permisos: se conservan ambas cuentas de administrador. Ctrl+F5 en tienda y /admin/.

- Clientes muestra las cuentas registradas, el correo, fecha, confirmación, rol actual y cantidad de simulaciones. El RPC de lectura comprueba autorización dentro de la base y devuelve exclusivamente esos datos de identificación (no contraseñas, dirección, teléfono ni tokens). La lista se carga paginada.
- Pedidos permite buscar por número, correo o UID y filtrar por seguimiento de prueba. Se mantiene la revisión interna existente (pendiente/revisado/archivado).
- Seguimiento independiente: pendiente, confirmado, preparando, enviado, entregado, cancelado. Son estados **simulados**, modificables para practicar; no representan transacciones. El cliente puede consultar el estado de su propia simulación desde Mi cuenta > Pedidos > Actualizar. No puede modificarlo. La alerta de pendientes es un indicador al cargar/actualizar el panel, no una notificación por correo ni en tiempo real.
- El historial de seguimiento se registra atómicamente con el cambio y muestra el correo actual de la cuenta que modificó el estado si sigue existiendo; cuando no es posible resolverlo, se muestra un identificador abreviado. El historial de inventario anterior también usa el actor_id existente. No se almacenan contraseñas ni snapshots de correos en auditoría.
- Ambos administradores conservan los mismos permisos. No se añadieron roles secundarios ni panel de administración de permisos.
- No se usa el total enviado por el cliente para ningún cobro, cálculo de ventas real o pedido comercial. No hay cambios en precios, stock, compras, proveedores ni despachos por guardar seguimiento.

Prueba: desde una cuenta normal crear simulación, ingresar como administrador, buscar el usuario y abrir sus pedidos, guardar "Preparando", verificar en historial el correo del administrador. Entrar como cliente y refrescar Mis pedidos, debe aparecer el seguimiento de prueba. Repetir con la segunda cuenta administradora. Confirmar que otro cliente no pueda ver la simulación, editar seguimiento ni obtener el registro de clientes. Verificar que stock, precio, fotos y cotizaciones anteriores se mantienen. Un cliente normal no debe tener acceso a /admin/. Para comprobar permisos en el entorno real, usar cuentas de prueba, nunca claves privilegiadas en navegador.

## V8.1 — Nombre visible de administradores
Actualizar sobre V8 conservando data/auth.json y archivos propios. Ejecutar solamente supabase/007_nombres_administradores.sql en SQL Editor; no modifica permisos, pedidos ni usuarios existentes. Refrescar /admin/ (Ctrl+F5). Entrar a Configuración > Mi perfil de administrador > Guardar mi nombre. Cada administrador debe guardar su propio nombre desde su cuenta. Volver al historial: las filas anteriores con su actor_id se resuelven con el nombre actual de la cuenta, seguido de Administrador. El nombre también aparece en el encabezado y el registro de clientes. No es una firma inmutable: los cambios de nombre se reflejan retrospectivamente y si se retira el permiso se elimina el perfil asociado; el historial original conserva el UUID. Si falta un perfil, se conserva el correo/ID como respaldo. La tabla es privada con RLS: solo administradores leen perfiles y cada cuenta solo crea/edita el suyo. No otorga roles.
Si el listado Clientes V8 está vacío o muestra un error, comprobar por separado que 006_clientes_y_seguimiento.sql se ejecutó correctamente. Los nombres V8.1 no dependen de esa consulta.

## V8.2 — Navegación en pantallas pequeñas
Sin migración SQL nueva. Actualizar conservando data/auth.json y archivos personalizados. En el catálogo, tocar una tarjeta de categoría elimina búsquedas, marca, filtro de ofertas/favoritos anteriores (sin cambiar favoritos guardados ni el orden elegido), aplica la categoría y en ancho hasta 992 px lleva al contador inmediatamente anterior a los productos; en escritorio mantiene la navegación al inicio del catálogo. El contador identifica la categoría seleccionada. El logo y los enlaces Inicio llevan a la posición vertical cero con un clic o toque (no al encabezado sticky). Comprobar en celular y PC, incluso tras desplazarse muy abajo y al cambiar de categoría con filtros previos.

## V8.3 — Favoritos
Sin SQL nuevo. El corazón del encabezado abre siempre «Mis favoritos», limpiando filtros previos, ocultando el buscador y desplazándose al contador justo antes de las tarjetas. La vista reutiliza las tarjetas del catálogo, sin modificar los favoritos guardados. Si la cuenta no ha sincronizado aún, muestra el estado de carga/error y permite reintentar. Al volver al catálogo, entrar a Productos, buscar o seleccionar una categoría, vuelve la vista normal. En Mi cuenta > Favoritos, «Ver favoritos en catálogo» abre la misma colección. No se modifican las reglas de autenticación ni la base de datos.

## V8.4 — Búsqueda global
Sin SQL nuevo. Al escribir o editar una búsqueda no vacía, se seleccionan todas las categorías y marcas y se desactivan las vistas de ofertas y favoritos. El orden elegido se conserva. Las tarjetas pierden su selección anterior; se renderizan las coincidencias de todo el catálogo. Luego pueden elegirse filtros manuales para acotar los resultados. Al cambiar de nuevo el texto, vuelve la búsqueda global. No se alteran favoritos guardados, carrito ni datos de Supabase. Conservar data/auth.json y archivos personalizados.
