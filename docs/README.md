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
