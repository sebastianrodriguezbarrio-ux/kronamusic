const status = document.getElementById("status");
document.getElementById("retry")?.addEventListener("click", () => {
  if (!navigator.onLine) {
    if (status) status.textContent = "Todavía no hay conexión. Activa tus datos o el Wi-Fi.";
    return;
  }
  window.location.replace("https://kronamusic.app");
});
window.addEventListener("online", () => {
  if (status) status.textContent = "Conexión recuperada. Toca Reintentar para volver a KRONA.";
});
window.addEventListener("offline", () => {
  if (status) status.textContent = "Todavía no hay conexión. Activa tus datos o el Wi-Fi.";
});