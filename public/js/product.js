const id = decodeURIComponent(
  location.pathname.split("/").filter(Boolean).at(-1) || "",
);
const host = document.querySelector("#product-detail");
const escapeHtml = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) =>
  n == null
    ? "Consulte"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(n);
try {
  const r = await fetch(`/api/public/product/${encodeURIComponent(id)}`),
    p = await r.json();
  if (!r.ok) throw Error(p.error);
  document.title = `${p.name} — PetSmart`;
  const wa = p.whatsapp
    ? `<a class="button button-dark" rel="noopener" target="_blank" href="https://wa.me/${p.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá! Tenho interesse em ${p.name}.`)}">Consultar pelo WhatsApp <span>↗</span></a>`
    : "";
  host.innerHTML = `<img src="${escapeHtml(p.image_url || "https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=1000&q=80")}" alt="${escapeHtml(p.name)}"><section><p class="eyebrow">ESCOLHIDO COM CARINHO</p><h1>${escapeHtml(p.name)}</h1><p class="product-price">${money(p.price)}</p><p>${escapeHtml(p.description || "Um cuidado especial para seu pet.")}</p><button class="button button-dark" id="add-product-cart">Adicionar ao carrinho</button> ${wa}<p id="product-cart-message" role="status"></p><a class="button button-dark" href="/#produtos">Voltar ao catálogo <span>↗</span></a></section>`;
  document.querySelector("#add-product-cart").addEventListener("click", (e) => {
    let cart = [];
    try {
      cart = JSON.parse(localStorage.getItem("petsmart_cart") || "[]");
    } catch {}
    const line = cart.find((x) => x.id === p.id);
    if (line) line.quantity = Math.min(99, (line.quantity || 0) + 1);
    else cart.push({ id: p.id, quantity: 1 });
    localStorage.setItem("petsmart_cart", JSON.stringify(cart));
    document.querySelector("#product-cart-message").textContent =
      "Adicionado. Volte ao catálogo para revisar o carrinho e enviar a seleção pelo WhatsApp.";
  });
} catch (e) {
  host.innerHTML = `<p class="empty-state">${escapeHtml(e.message || "Produto indisponível.")}</p>`;
}
