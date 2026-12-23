import { useEffect, useState } from "react";

/** New panel features waiting for approval: shown only after opening the panel once with ?preview=1 (?preview=0 hides). */
export function usePreview() {
  const [on, setOn] = useState(() => {
    try { return sessionStorage.getItem("kb-preview") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("preview");
      if (q === "1") sessionStorage.setItem("kb-preview", "1");
      if (q === "0") sessionStorage.removeItem("kb-preview");
      setOn(sessionStorage.getItem("kb-preview") === "1");
    } catch {}
  }, []);
  return on;
}
