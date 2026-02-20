(function () {
"use strict";

/* Plugin TCP desde Capacitor (en app nativa). Sin bundler no podemos usar import. */
var TcpSocket = (typeof window !== "undefined" && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.TcpSocket)
    ? window.Capacitor.Plugins.TcpSocket
    : {
        connect: function () { return Promise.reject(new Error("Ejecuta la app en el celular (Capacitor)")); },
        send: function () { return Promise.reject(); },
        read: function () { return Promise.reject(); },
        disconnect: function () { return Promise.reject(); }
    };

var statusEl = document.getElementById("status");
var searchBtn = document.getElementById("searchBtn");
var connectBtn = document.getElementById("connectBtn");
var disconnectBtn = document.getElementById("disconnectBtn");
var connectionSection = document.getElementById("connectionSection");
var manualConfigBlock = document.getElementById("manualConfigBlock");
var toggleManualBtn = document.getElementById("toggleManualBtn");
var ipInput = document.getElementById("obdIp");
var portInput = document.getElementById("obdPort");

var clientId = null;
var readIntervalId = null;

var ConnectionState = {
    DISCONNECTED: "disconnected",
    SEARCHING: "searching",
    CONNECTING: "connecting",
    CONNECTED: "connected",
    FAILED: "failed",
};
var connectionState = ConnectionState.DISCONNECTED;
var statusDetail = "";

/* ==============================
   UI: ACTUALIZAR ESTADO DE CONEXIÓN
============================== */

function updateConnectionUI() {
    if (!statusEl) return;

    const states = {
        [ConnectionState.DISCONNECTED]: {
            text: "Desconectado",
            className: "status-disconnected",
        },
        [ConnectionState.SEARCHING]: {
            text: "Buscando escáner…" + (statusDetail ? " " + statusDetail : ""),
            className: "status-connecting",
        },
        [ConnectionState.CONNECTING]: {
            text: "Conectando…",
            className: "status-connecting",
        },
        [ConnectionState.CONNECTED]: {
            text: "Conectado al escáner OBD",
            className: "status-connected",
        },
        [ConnectionState.FAILED]: {
            text: "Error de conexión",
            className: "status-failed",
        },
    };

    const s = states[connectionState] || states[ConnectionState.DISCONNECTED];
    statusEl.textContent = connectionState === ConnectionState.SEARCHING && statusDetail
        ? "Buscando escáner… " + statusDetail
        : s.text;
    statusEl.className = "status " + s.className;

    if (searchBtn) {
        searchBtn.disabled =
            connectionState === ConnectionState.CONNECTING ||
            connectionState === ConnectionState.SEARCHING;
        searchBtn.textContent =
            connectionState === ConnectionState.SEARCHING
                ? "Buscando…"
                : connectionState === ConnectionState.CONNECTING
                ? "Conectando…"
                : "Buscar y conectar";
    }

    if (connectBtn) {
        connectBtn.disabled = connectionState === ConnectionState.CONNECTING;
        connectBtn.textContent =
            connectionState === ConnectionState.CONNECTING
                ? "Conectando…"
                : "Conectar con IP manual";
    }

    if (disconnectBtn) {
        disconnectBtn.style.display =
            connectionState === ConnectionState.CONNECTED ? "inline-block" : "none";
    }

    if (connectionSection) {
        connectionSection.classList.toggle(
            "is-connected",
            connectionState === ConnectionState.CONNECTED
        );
    }
}

function setState(state) {
    connectionState = state;
    updateConnectionUI();
}

function toggleManualConfig() {
    if (!manualConfigBlock || !toggleManualBtn) return;
    const show = manualConfigBlock.style.display !== "block";
    manualConfigBlock.style.display = show ? "block" : "none";
    toggleManualBtn.textContent = show ? "Ocultar IP manual" : "Usar IP manual";
}

/* ==============================
   CONECTAR / DESCONECTAR ELM327 WIFI
============================== */

function getConnectionConfig() {
    const ip = (ipInput && ipInput.value.trim()) || "192.168.0.10";
    const port = (portInput && portInput.value.trim()) || "35000";
    return { ip, port: parseInt(port, 10) || 35000 };
}

/* Direcciones y puertos habituales de adaptadores ELM327 WiFi */
var OBD_CANDIDATES = [
    { ip: "192.168.0.10", port: 35000 },
    { ip: "192.168.0.10", port: 23 },
    { ip: "192.168.4.1", port: 35000 },
    { ip: "192.168.4.1", port: 23 },
    { ip: "192.168.1.1", port: 35000 },
    { ip: "192.168.1.1", port: 23 },
    { ip: "192.168.0.1", port: 35000 },
    { ip: "192.168.0.1", port: 23 },
];

function looksLikeELM327(response) {
    if (!response || typeof response !== "string") return false;
    const r = response.toUpperCase();
    return r.includes("ELM327") || r.includes("OK") || r.includes(">") || /\bAT[IZ]\b/.test(r);
}

/** Intenta conectar a (ip, port) y verificar con ATI que es un ELM327. Devuelve true si quedó conectado. */
async function tryConnectAndVerify(ip, port) {
    try {
        const result = await TcpSocket.connect({ ipAddress: ip, port });
        clientId = result.client;
        await delay(150);
        await TcpSocket.send({ client: clientId, data: "ATI\r", encoding: "utf8" });
        await delay(400);
        const res = await TcpSocket.read({
            client: clientId,
            expectLen: 256,
            timeout: 2,
            encoding: "utf8",
        });
        const text = (res && res.result) || "";
        if (looksLikeELM327(text)) return true;
        await TcpSocket.disconnect({ client: clientId });
        clientId = null;
        return false;
    } catch (e) {
        if (clientId !== null) {
            try { await TcpSocket.disconnect({ client: clientId }); } catch (_) {}
            clientId = null;
        }
        return false;
    }
}

/** Búsqueda dinámica: prueba candidatos hasta encontrar un ELM327. */
async function findAndConnectOBD() {
    if (connectionState === ConnectionState.SEARCHING || connectionState === ConnectionState.CONNECTING) return;
    if (clientId !== null) return;

    setState(ConnectionState.SEARCHING);
    statusDetail = "";
    updateConnectionUI();

    for (const { ip, port } of OBD_CANDIDATES) {
        statusDetail = ip + ":" + port;
        updateConnectionUI();

        const ok = await tryConnectAndVerify(ip, port);
        if (ok) {
            statusDetail = "";
            setState(ConnectionState.CONNECTED);
            await initELM();
            startReading();
            return;
        }
        await delay(200);
    }

    statusDetail = "";
    clientId = null;
    setState(ConnectionState.FAILED);
}

/** Conexión manual con IP/puerto indicados en el formulario. */
async function connectOBD() {
    if (connectionState === ConnectionState.CONNECTING || connectionState === ConnectionState.SEARCHING) return;
    if (clientId !== null) return;

    setState(ConnectionState.CONNECTING);
    const { ip, port } = getConnectionConfig();

    try {
        const result = await TcpSocket.connect({
            ipAddress: ip,
            port: port,
        });

        clientId = result.client;
        setState(ConnectionState.CONNECTED);

        await initELM();
        startReading();
    } catch (err) {
        console.error("OBD connection error:", err);
        clientId = null;
        setState(ConnectionState.FAILED);
    }
}

async function disconnectOBD() {
    if (clientId === null) return;

    stopReading();
    try {
        await TcpSocket.disconnect({ client: clientId });
    } catch (e) {
        console.warn("Disconnect warning:", e);
    }
    clientId = null;
    setState(ConnectionState.DISCONNECTED);
}

/* ==============================
   ENVIAR COMANDO Y LEER RESPUESTA (API real del plugin)
============================== */

async function send(cmd) {
    if (clientId === null) return;
    const data = cmd + "\r";
    await TcpSocket.send({
        client: clientId,
        data: data,
        encoding: "utf8",
    });
}

async function readResponse() {
    if (clientId === null) return "";
    try {
        const result = await TcpSocket.read({
            client: clientId,
            expectLen: 512,
            timeout: 3,
            encoding: "utf8",
        });
        return result.result || "";
    } catch (e) {
        return "";
    }
}

async function sendAndRead(cmd) {
    await send(cmd);
    await delay(80);
    return readResponse();
}

/* ==============================
   INICIALIZAR ELM327
============================== */

async function initELM() {
    await sendAndRead("ATZ");
    await delay(1200);
    await sendAndRead("ATE0");
    await sendAndRead("ATL0");
    await sendAndRead("ATS0");
    await sendAndRead("ATH0");
    await sendAndRead("ATSP0");
}

/* ==============================
   BUCLE DE LECTURA (RPM, TEMP, ETC.)
============================== */

function startReading() {
    stopReading();
    readIntervalId = setInterval(async () => {
        if (clientId === null) return;
        try {
            await send("010C");
            await delay(60);
            const r1 = await readResponse();
            if (r1) parseOBD(r1);

            await send("0105");
            await delay(60);
            const r2 = await readResponse();
            if (r2) parseOBD(r2);

            await send("015C");
            await delay(60);
            const r3 = await readResponse();
            if (r3) parseOBD(r3);
        } catch (e) {
            console.warn("Read loop error:", e);
        }
    }, 1000);
}

function stopReading() {
    if (readIntervalId !== null) {
        clearInterval(readIntervalId);
        readIntervalId = null;
    }
}

/* ==============================
   PARSEAR RESPUESTAS OBD
   El ELM327 puede devolver con espacios (41 0C 1A F8) o sin (410C1AF8).
   Extraemos solo hex y buscamos el PID para sacar los bytes de datos.
============================== */

function onlyHex(str) {
    if (typeof str !== "string") return "";
    return str.replace(/[^0-9A-Fa-f]/g, "").toUpperCase();
}

/** Busca el PID (ej. "410C") y devuelve los N bytes siguientes (cada byte = 2 hex chars). */
function getDataBytes(hexStr, pid, numBytes) {
    var idx = hexStr.indexOf(pid);
    if (idx < 0) return null;
    var start = idx + pid.length;
    var needed = numBytes * 2;
    if (start + needed > hexStr.length) return null;
    var bytes = [];
    for (var i = 0; i < numBytes; i++) {
        var b = parseInt(hexStr.substr(start + i * 2, 2), 16);
        if (isNaN(b)) return null;
        bytes.push(b);
    }
    return bytes;
}

function parseOBD(data) {
    var hex = onlyHex(data);

    /* RPM: PID 0x0C, 2 bytes A,B → rpm = (A*256+B)/4 */
    var rpmBytes = getDataBytes(hex, "410C", 2);
    if (rpmBytes && rpmBytes.length === 2) {
        var rpm = (rpmBytes[0] * 256 + rpmBytes[1]) / 4;
        if (isFinite(rpm) && rpm >= 0 && rpm <= 20000) {
            var el = document.getElementById("rpmValue");
            if (el) el.textContent = Math.round(rpm);
        }
    }

    /* Coolant temp: PID 0x05, 1 byte → temp = byte - 40 */
    var coolBytes = getDataBytes(hex, "4105", 1);
    if (coolBytes && coolBytes.length === 1) {
        var temp = coolBytes[0] - 40;
        if (isFinite(temp) && temp >= -40 && temp <= 215) {
            updateTemp("coolantTemp", temp);
        }
    }

    /* Oil temp: PID 0x5C, 1 byte → temp = byte - 40 */
    var oilBytes = getDataBytes(hex, "415C", 1);
    if (oilBytes && oilBytes.length === 1) {
        var temp = oilBytes[0] - 40;
        if (isFinite(temp) && temp >= -40 && temp <= 215) {
            updateTemp("oilTemp", temp);
        }
    }
}

/* ==============================
   TEMPERATURAS Y ALERTA
============================== */

function updateTemp(id, temp) {
    var el = document.getElementById(id);
    if (!el) return;
    if (!isFinite(temp) || temp < -40 || temp > 215) return;
    var box = el.parentElement;
    el.textContent = Math.round(temp) + " °C";

    el.style.color = "#00ff00";
    if (box) box.style.boxShadow = "0 0 25px #00ff00";
    if (temp >= 90) {
        el.style.color = "#ffaa00";
        if (box) box.style.boxShadow = "0 0 25px orange";
    }
    if (temp >= 105) {
        el.style.color = "red";
        if (box) box.style.boxShadow = "0 0 45px red";
        overheatAlert();
    }
}

function overheatAlert() {
    if (navigator.vibrate) navigator.vibrate(400);
}

function delay(ms) {
    return new Promise((res) => setTimeout(res, ms));
}

/* Enlazar botones (evita problemas con module + onclick en WebView) */
function initButtons() {
    if (searchBtn) searchBtn.addEventListener("click", findAndConnectOBD);
    if (disconnectBtn) disconnectBtn.addEventListener("click", disconnectOBD);
    if (toggleManualBtn) toggleManualBtn.addEventListener("click", toggleManualConfig);
    if (connectBtn) connectBtn.addEventListener("click", connectOBD);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { initButtons(); updateConnectionUI(); });
} else {
    initButtons();
    updateConnectionUI();
}

})();
