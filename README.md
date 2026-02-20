# OBD Racing Dashboard

Dashboard OBD para escáner ELM327 por WiFi. App híbrida: **PWA** (instalable en el navegador) y **Capacitor** (app nativa iOS/Android con conexión TCP al adaptador).

## Requisitos

- Node.js (v16+)
- Para app nativa: Xcode (iOS), Android Studio (Android)

## Instalación

```bash
npm install
```

## Uso

### PWA (navegador / instalable)

Sirve la carpeta `www` por HTTPS o localhost y abre la URL en el navegador. Para que persista en el iPhone al añadir a pantalla de inicio, despliega primero (ver [DEPLOY.md](DEPLOY.md)).

```bash
npx serve www
# Abre http://localhost:3000 (o la IP que indique)
```

### App nativa (conexión OBD real)

1. Conecta el móvil al WiFi del escáner ELM327.
2. Sincroniza y abre el proyecto nativo:

```bash
npx cap sync
npx cap open ios     # o: npx cap open android
```

3. En la app: **Buscar y conectar** (prueba IPs habituales) o **Usar IP manual** si conoces la IP del adaptador.

## Estructura

- `www/` — Código web (HTML, CSS, JS), PWA (manifest, service worker, iconos)
- `ios/`, `android/` — Proyectos nativos Capacitor
- [DEPLOY.md](DEPLOY.md) — Cómo desplegar la PWA (Vercel/Netlify) para que persista

## Licencia

ISC
# obs-scan
