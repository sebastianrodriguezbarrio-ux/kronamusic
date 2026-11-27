import { useEffect, useState } from "react";

export const CONNECTION_REQUIRED = "Necesitas conexión a internet para realizar esta acción";

export function hasConnection() {
  return typeof navigator === "undefined" || navigator.onLine;
}

export function useConnection() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(hasConnection());
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}