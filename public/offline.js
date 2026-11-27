const status = document.getElementById("status");
const officialHosts = ["kronamusic.app", "www.kronamusic.app", "kronamusic.lovable.app"];
let returnUrl = "https://kronamusic.app/";
let checking = false;
let retryTimer;

window.kronaSetReturnUrl = (value) => {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && officialHosts.includes(url.hostname) && !url.username && !url.password) {
      returnUrl = url.href;
    }
  } catch { /* Keep the official start page for invalid destinations. */ }
  reconnect();
};

async function reconnect() {
  clearTimeout(retryTimer);
  if (checking || !navigator.onLine) return;
  checking = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    // A Wi-Fi connection alone does not guarantee internet access. Confirm the app is reachable.
    await fetch(returnUrl, { mode: "no-cors", cache: "no-store", credentials: "omit", signal: controller.signal });
    window.location.replace(returnUrl);
  } catch {
    if (status) status.textContent = "La conexión todavía no está disponible. Volveremos a intentarlo automáticamente.";
    retryTimer = setTimeout(reconnect, 5000);
  } finally {
    clearTimeout(timeout);
    checking = false;
  }
}

document.getElementById("retry")?.addEventListener("click", () => {
  if (!navigator.onLine) {
    if (status) status.textContent = "Todavía no hay conexión. Activa tus datos o el Wi-Fi.";
    return;
  }
  reconnect();
});
window.addEventListener("online", () => {
  if (status) status.textContent = "Conexión recuperada. Volviendo a KRONA…";
  reconnect();
});
window.addEventListener("offline", () => {
  clearTimeout(retryTimer);
  if (status) status.textContent = "Todavía no hay conexión. Activa tus datos o el Wi-Fi.";
});
window.addEventListener("pagehide", () => clearTimeout(retryTimer));