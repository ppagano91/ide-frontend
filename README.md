# IDE Frontend

Acceso público de la Infraestructura de Datos Espaciales y área de administración. La raíz se puede abrir sin sesión. `/admin` usa la cookie de FastAPI. El botón «Iniciar sesión» del encabezado abre el login del backend. Si la sesión termina, la administración vuelve a `/` y muestra «La sesión finalizó.». `/acceso` queda como respaldo. El navegador no guarda los tokens del proveedor.

El informe de publicación de datasets está en [`docs/18_FASE_5_2_PUBLICACION_DATASETS_GEOSERVER.md`](../docs/18_FASE_5_2_PUBLICACION_DATASETS_GEOSERVER.md). El informe de instancias GeoServer está en [`docs/17_FASE_5_1_INSTANCIAS_GEOSERVER.md`](../docs/17_FASE_5_1_INSTANCIAS_GEOSERVER.md). El informe de usuarios, perfiles y permisos está en [`docs/16_FASE_4_1_USUARIOS_PERFILES_PERMISOS.md`](../docs/16_FASE_4_1_USUARIOS_PERFILES_PERMISOS.md). El informe de datasets está en [`docs/15_FASE_4_GESTION_DATASETS.md`](../docs/15_FASE_4_GESTION_DATASETS.md). El de la consulta de registros está en [`docs/14_FASE_3_5_CONSULTA_REGISTROS_FRONTEND.md`](../docs/14_FASE_3_5_CONSULTA_REGISTROS_FRONTEND.md). El de la interfaz administrativa está en [`docs/13_FASE_3_4_2_MEJORAS_UI_UX.md`](../docs/13_FASE_3_4_2_MEJORAS_UI_UX.md). El de consolidación visual está en [`docs/12_FASE_3_4_1_CONSOLIDACION_UI_UX.md`](../docs/12_FASE_3_4_1_CONSOLIDACION_UI_UX.md). El de registro y columnas está en [`docs/11_FASE_3_4_REGISTRO_RECURSOS_COLUMNAS.md`](../docs/11_FASE_3_4_REGISTRO_RECURSOS_COLUMNAS.md). El de esquemas y descubrimiento está en [`docs/10_FASE_3_3_ESQUEMAS_DESCUBRIMIENTO.md`](../docs/10_FASE_3_3_ESQUEMAS_DESCUBRIMIENTO.md). El de conexiones está en [`docs/09_FASE_3_2_ADMINISTRACION_CONEXIONES.md`](../docs/09_FASE_3_2_ADMINISTRACION_CONEXIONES.md). El de la sesión inicial está en [`docs/08_FASE_3_1_FRONTEND_INICIAL_AUTH.md`](../docs/08_FASE_3_1_FRONTEND_INICIAL_AUTH.md). El contrato de la cookie está en [`docs/07_FASE_2_6_AUTENTICACION_BFF.md`](../docs/07_FASE_2_6_AUTENTICACION_BFF.md).

`/admin/conexiones` exige `data_sources:manage` y, en el detalle, habilita o deshabilita esquemas autorizados. `/admin/recursos` descubre tablas y vistas y, con `data_resources:manage`, registra una relación de forma explícita. El mismo permiso lista, verifica, activa y desactiva los recursos del catálogo. Consultar columnas pide `data_resources:discover`. Guardar preferencias y el SRID de visualización pide `data_resources:manage`. El descubrimiento no registra recursos por sí solo. `/admin/registros` exige `data_resources:discover` y lee las filas de un recurso registrado y activo. El mismo permiso lista y elige los recursos consultables; con `data_sources:manage` también se filtra por conexión. La consulta pagina, ordena y filtra con el endpoint existente y no modifica las filas. `/admin/datasets` exige `datasets:manage`. Permite crear un dataset inactivo y privado, editar su descripción y asociarlo con un recurso registrado. Con `publications:manage`, el detalle de un dataset activo y público permite publicarlo en un workspace existente de GeoServer y consultar los enlaces WMS y WFS. `/admin/geoserver` exige `geoserver:manage`. Permite registrar una instancia, verificar la conexión y consultar workspaces. `/admin/usuarios` exige `users:manage`. `/admin/perfiles` exige `profiles:manage`. Esas pantallas asignan perfiles y permisos. No hay formulario de contraseña.

## Requisitos

- Node.js 24.
- npm 11.
- El backend en `http://127.0.0.1:8000`, con la sesión BFF y `IDE_CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173`.

El frontend y el backend usan `127.0.0.1`. No hay que abrir uno en `localhost` y el otro en `127.0.0.1`.

## Configuración

`npm run dev` lee [`.env.development`](.env.development). Para otro entorno, copiar [`.env.example`](.env.example) a `.env`:

```powershell
Copy-Item .env.example .env
```

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Esa variable es el origen de FastAPI. No lleva ruta, usuario, contraseña, query ni fragmento. No se configura el client secret ni ningún token.

## Ejecución

Con el backend ya escuchando en `127.0.0.1:8000`:

```powershell
npm ci
npm run dev
```

Abrir `http://127.0.0.1:5173`. El puerto es fijo: si está ocupado, el proceso no elige otro.

## Pruebas

```powershell
npm test
npm run lint
npm run typecheck
npm run build
```

Las pruebas no llaman a FastAPI, PostgreSQL ni Keycloak, y no modifican conexiones, esquemas ni tablas geográficas. La última corrida fue `161 passed`. Lint, TypeScript y la compilación de producción terminaron sin errores.
