# CARGA SEGURA

Plataforma de trazabilidad de envíos y pagos para transporte de carga, sobre el corredor real **Bogotá–Cartagena** (el mismo corredor del proyecto Ruta-E del Ministerio de Transporte). Incluye una pasarela de pago simulada con tarjeta, QR y billetera digital — con los mismos estados que manejan pasarelas reales colombianas: aprobado, rechazado, pendiente, y verificación OTP.

## Estructura

```
carga-segura/
├── backend/
│   ├── server.js        # API de envíos + pasarela de pago simulada
│   ├── package.json
│   └── .env.example
└── frontend/
    └── index.html        # Mapa de ruta, rastreo y checkout
```

## Cómo correrlo

### 1. Backend

```bash
cd backend
npm install
npm start
```

Deberías ver:

```
CARGA SEGURA backend escuchando en http://localhost:3002
```

No necesita credenciales — la pasarela de pago es simulada.

### 2. Frontend

**Importante:** no abras `index.html` con doble clic — se carga como `file://` y el navegador bloquea las llamadas al backend. Sirve la carpeta con un servidor local:

```bash
cd frontend
npx serve .
```

Abre la URL que te dé (típicamente `http://localhost:3000`) — no el archivo directo.

> Alternativa sin Node: `python -m http.server 3000` desde `frontend/`.

## Cómo probarlo

El backend arranca con **2 envíos de demostración ya creados** (los verás en la consola al iniciar, con sus códigos `CS-XXXXXX`). Cópialos y pégalos en "Rastrear envío" para ver el mapa de ruta con el camión avanzando por el corredor.

Para probar el flujo completo:
1. Ve a **"Nuevo envío"**, llena el formulario y presiona "Calcular tarifa y continuar"
2. Elige un método de pago:
   - **Tarjeta**: ~85% de probabilidad de aprobación (simula un gateway real), el resto se reparte entre "fondos insuficientes" y "requiere OTP"
   - **QR**: queda "pendiente" hasta que presionas "Ya escaneé y pagué"
   - **Billetera digital**: mismo flujo que tarjeta
3. Si te pide **código OTP**, el código de prueba siempre es `000000`
4. Con el pago aprobado, ve a "Rastrear envío", busca tu código, y usa **"Simular avance de estado"** para ver el camión moverse por el mapa

## Decisiones de arquitectura

- **Almacenamiento en memoria**: a propósito, para que el proyecto corra sin instalar una base de datos. Se pierde al reiniciar el servidor — el siguiente paso natural sería agregar PostgreSQL o SQLite.
- **Pasarela simulada, no una integración real**: reproducimos los mismos *estados* (aprobado / rechazado / pendiente / OTP) que manejan pasarelas reales como ADDI o Mercado Pago, sin necesidad de credenciales de un proveedor real. Para producción, cada método (`card`, `qr`, `wallet`) se reemplazaría por la llamada real al SDK del proveedor correspondiente.
- **CORS habilitado en el backend**: por eso el frontend puede consultar `localhost:3002` sin bloqueos, a diferencia de llamar directo a una API externa de terceros.

## Siguientes pasos posibles

- Persistir envíos y pagos en una base de datos real
- Agregar autenticación (login de transportador / cliente)
- Reemplazar el checkout simulado por una integración real con Mercado Pago o ADDI
- Notificaciones por WhatsApp/correo en cada cambio de estado

---

*Proyecto de portafolio. La pasarela de pago es una simulación con fines demostrativos — no procesa dinero real.*
