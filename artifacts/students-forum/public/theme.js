// تطبيق المظهر قبل أول رسم، ومزامنته بين النوافذ
(() => {
  const key = "tollab.theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  let preference;
  try { preference = localStorage.getItem(key); } catch {}
  function apply() {
    const dark = preference === "dark" || (preference !== "light" && system.matches);
    document.documentElement.classList.toggle("dark", dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#171c15" : "#405530");
    window.dispatchEvent(new Event("tollab-theme"));
  }
  window.addEventListener("tollab-toggle", () => {
    preference = document.documentElement.classList.contains("dark") ? "light" : "dark";
    try { localStorage.setItem(key, preference); } catch {}
    apply();
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) {
      preference = event.newValue;
      apply();
    }
  });
  apply();
  system.addEventListener?.("change", apply);
})();
