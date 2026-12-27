// Runs before the first paint. The app itself starts only after its language file has arrived
if (!location.pathname.startsWith("/demo")) {
  const theme = localStorage.getItem("resender.theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
}
