// Served only by the isolated loopback demo process, which generates its own credentials.
const root = document.getElementById("root");
root.innerHTML =
  '<section class="nexus-demo-loading"><strong>NEXUS</strong><p>Opening Samira’s demo workspace…</p><small>Fictional data · Changes reset when the demo server restarts</small></section>';
try {
  const cached = JSON.parse(localStorage.account || "null");
  if (
    cached?.vault?.id !== demo.owner ||
    !(await fetch("/api/sessions?owner=" + demo.owner)).ok
  ) {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: demo.email, password: demo.password }),
    });
    if (!response.ok) throw Error();
    localStorage.account = JSON.stringify(await response.json());
  }
  const observer = new MutationObserver(() => {
    const input = document.querySelector(".gate input[name=pass]");
    if (!input) return;
    observer.disconnect();
    input.value = demo.pass;
    input.form.requestSubmit();
  });
  observer.observe(root, { childList: true, subtree: true });
  await import(demo.bundle);
} catch {
  root.textContent =
    "Unable to open the demo. Wait a minute, then refresh this tab.";
}
