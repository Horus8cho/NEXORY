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
