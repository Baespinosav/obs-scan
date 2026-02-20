# PWA: que persista en el iPhone

Si añades la app a la pantalla de inicio **desde el servidor local** (por ejemplo `http://192.168.x.x:3000`), el acceso que guarda el iPhone es esa URL. **Cuando cierras la terminal, ese servidor deja de existir** y la app deja de cargar.

Para que la PWA **persista** y funcione aunque cierres el ordenador:

1. **Sube la app a una URL fija (HTTPS).**
2. **Abre esa URL en Safari en el iPhone** y luego “Añadir a la pantalla de inicio”.
3. A partir de ahí la app se carga desde esa URL y el **service worker** la guarda en caché, así que también funcionará **offline** después del primer uso.

## Opción A: Vercel (recomendado)

1. Crea una cuenta en [vercel.com](https://vercel.com).
2. Instala Vercel CLI: `npm i -g vercel`
3. En la raíz del proyecto:
   ```bash
   vercel
   ```
4. Sigue los pasos (enlace con GitHub opcional). Te dará una URL tipo `https://obd-app-xxx.vercel.app`.
5. En el **iPhone**, abre esa URL en **Safari** → Compartir → **“Añadir a la pantalla de inicio”**.

## Opción B: Netlify

1. Cuenta en [netlify.com](https://netlify.com).
2. Arrastra la carpeta **`www`** a [app.netlify.com/drop](https://app.netlify.com/drop) o conecta el repo y pon **Directorio de publicación**: `www`.
3. Usa la URL que te den (ej. `https://random-name.netlify.app`) y en el iPhone: Safari → Compartir → Añadir a la pantalla de inicio.

## Resumen

| Dónde añades la PWA | ¿Persiste al cerrar la terminal? |
|--------------------|-----------------------------------|
| URL local (`http://tu-pc:3000`) | No, esa URL deja de funcionar |
| URL desplegada (Vercel/Netlify) | Sí, y además puede usarse offline |

La conexión OBD (WiFi/ELM327) **solo funciona en la app nativa** (Capacitor) en el móvil; en la PWA la pantalla se verá igual pero no podrás conectar al escáner.
