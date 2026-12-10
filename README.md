# IDE Frontend

Aplicación administrativa de la Infraestructura de Datos Espaciales. Inicia la sesión en Keycloak a través de FastAPI y no guarda los tokens del proveedor en el navegador.

El informe de esta fase está en [`docs/08_FASE_3_1_FRONTEND_INICIAL_AUTH.md`](../docs/08_FASE_3_1_FRONTEND_INICIAL_AUTH.md). El contrato de la cookie está en [`docs/07_FASE_2_6_AUTENTICACION_BFF.md`](../docs/07_FASE_2_6_AUTENTICACION_BFF.md).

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

Las pruebas no llaman a FastAPI, PostgreSQL ni Keycloak. La última corrida fue `28 passed`. Lint y la compilación de producción terminaron sin errores.
