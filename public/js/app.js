const $ = (s, root = document) => root.querySelector(s);
const money = (n) =>
  n == null
    ? "Consulte"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(n);
const state = {
  products: [],
  services: [],
  categories: [],
  faq: [],
  settings: {},
  category: "Todas",
  timeZone: "America/Sao_Paulo",
  cart: [],
};
try {
  state.cart = JSON.parse(localStorage.getItem("petsmart_cart") || "[]").filter(
    (x) =>
      typeof x.id === "string" &&
      Number.isInteger(x.quantity) &&
      x.quantity > 0 &&
      x.quantity <= 99,
  );
} catch {
  state.cart = [];
}
const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Não foi possível concluir.");
  return body;
}
function renderProducts() {
  const query = $("#product-search").value.trim().toLocaleLowerCase("pt-BR");
  const list = state.products.filter(
    (p) =>
      (state.category === "Todas" || p.category?.name === state.category) &&
      `${p.name} ${p.description || ""}`
        .toLocaleLowerCase("pt-BR")
        .includes(query),
  );
  $("#product-list").innerHTML = list.length
    ? list
        .map(
          (p) =>
            `<article class="product-card"><img loading="lazy" src="${escapeHtml(p.image_url || "https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=600&q=80")}" alt="${escapeHtml(p.name)}"><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description || "Um cuidado especial para seu pet.")}</p><div class="product-bottom"><strong>${money(p.price)}</strong><a href="/produto/${encodeURIComponent(p.slug)}" aria-label="Ver ${escapeHtml(p.name)}">Ver detalhes ↗</a><button type="button" data-add-cart="${escapeHtml(p.id)}">Adicionar</button></div></article>`,
        )
        .join("")
    : '<p class="empty-state">Não encontramos produtos com esse filtro.</p>';
}
function renderFilters() {
  const cats = [
    "Todas",
    ...new Set(state.products.map((p) => p.category?.name).filter(Boolean)),
  ];
  $("#category-filters").innerHTML = cats
    .map(
      (c) =>
        `<button type="button" class="filter-chip" aria-pressed="${c === state.category}" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`,
    )
    .join("");
}
function renderServices() {
  const host = $("#service-list");
  host.innerHTML = state.services.length
    ? state.services
        .map(
          (s, i) =>
            `<article class="service-card"><span class="service-icon" aria-hidden="true">${["✳", "♡", "✦"][i % 3]}</span><p class="eyebrow">${escapeHtml(state.categories.find((c) => c.id === s.category_id)?.name || "SERVIÇO")}</p><h3>${escapeHtml(s.name)}</h3><p>${escapeHtml(s.description || "Um cuidado feito com atenção e carinho.")}</p><div class="service-meta"><strong>${money(s.price)}</strong><span>${s.duration_minutes} min</span></div></article>`,
        )
        .join("")
    : '<p class="empty-state">Os serviços serão publicados em breve. Entre em contato para saber mais.</p>';
  $("#booking-services").innerHTML =
    state.services
      .map(
        (s) =>
          `<label class="service-option"><input type="checkbox" name="service_ids" value="${s.id}"><span>${escapeHtml(s.name)} · ${money(s.price)}</span></label>`,
      )
      .join("") || '<p class="empty-state">Nenhum serviço disponível.</p>';
}
function setupSettings() {
  const s = state.settings;
  if (s.store_name) {
    document.title = `${s.store_name} — cuidado que aproxima`;
    $(".brand").textContent = s.store_name;
  }
  if (s.description) $(".hero-text").textContent = s.description;
  if (s.whatsapp) {
    const digits = s.whatsapp.replace(/\D/g, "");
    const a = $("#whatsapp-link");
    a.href = `https://wa.me/${digits}`;
    a.setAttribute(
      "aria-label",
      "Conversar com a equipe pelo WhatsApp (abre em nova aba)",
    );
  } else $("#whatsapp-link").hidden = true;
  const contacts = [
    s.phone && `Telefone: ${s.phone}`,
    s.email && `E-mail: ${s.email}`,
    s.address,
  ].filter(Boolean);
  $("#contact-copy").textContent = contacts.length
    ? contacts.join(" · ")
    : "Fale com a nossa equipe para encontrar o melhor cuidado.";
  renderCart();
}
function persistCart() {
  try {
    localStorage.setItem("petsmart_cart", JSON.stringify(state.cart));
  } catch {}
  renderCart();
}
function renderCart() {
  if (!$("#cart-items")) return;
  const items = state.cart
    .map((line) => ({
      ...line,
      product: state.products.find((p) => p.id === line.id),
    }))
    .filter((x) => x.product);
  $("#cart-count").textContent = items.reduce((n, x) => n + x.quantity, 0);
  $("#cart-empty").hidden = items.length > 0;
  $("#cart-items").innerHTML = items
    .map(
      (x) =>
        `<article class="cart-item"><div><strong>${escapeHtml(x.product.name)}</strong><span>${money(x.product.price)}</span></div><div class="cart-actions"><button type="button" data-cart-change="-1" data-id="${escapeHtml(x.id)}" aria-label="Diminuir quantidade de ${escapeHtml(x.product.name)}">−</button><span>${x.quantity}</span><button type="button" data-cart-change="1" data-id="${escapeHtml(x.id)}" aria-label="Aumentar quantidade de ${escapeHtml(x.product.name)}">+</button><button type="button" data-cart-remove="${escapeHtml(x.id)}" aria-label="Remover ${escapeHtml(x.product.name)}">Remover</button></div></article>`,
    )
    .join("");
  const known = items.every((x) => Number.isFinite(Number(x.product.price))),
    total = items.reduce(
      (sum, x) => sum + (Number(x.product.price) || 0) * x.quantity,
      0,
    );
  $("#cart-total").textContent = known ? money(total) : "Consulte";
  const wa = state.settings.whatsapp?.replace(/\D/g, "");
  const link = $("#cart-whatsapp");
  link.hidden = !wa || !items.length;
  $("#cart-contact-note").textContent =
    !wa && items.length
      ? "O WhatsApp da loja ainda não foi configurado. Entre em contato pelos canais publicados."
      : "";
  if (wa && items.length) {
    const lines = items
      .map(
        (x) =>
          `• ${x.product.name} (${x.quantity}x) — ${money(x.product.price)}`,
      )
      .join("\n");
    const message = `Olá! Gostaria de consultar estes produtos:\n${lines}\nTotal estimado: ${known ? money(total) : "consulte os valores"}.`;
    link.href = `https://wa.me/${wa}?text=${encodeURIComponent(message)}`;
  }
}
$("#cart-toggle").addEventListener("click", () => $("#cart-panel").showModal());
$("#cart-close").addEventListener("click", () => $("#cart-panel").close());
$("#cart-panel").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) e.currentTarget.close();
});
$("#cart-panel").addEventListener("click", (e) => {
  const id = e.target.dataset.cartRemove,
    change = Number(e.target.dataset.cartChange);
  if (id) {
    state.cart = state.cart.filter((x) => x.id !== id);
    persistCart();
  } else if (change) {
    const line = state.cart.find((x) => x.id === e.target.dataset.id);
    if (line) {
      line.quantity += change;
      if (line.quantity < 1) state.cart = state.cart.filter((x) => x !== line);
      persistCart();
    }
  }
});


//Gemini - zERA O CARRINHO
$("#cart-whatsapp").addEventListener("click", () => {
  if (!state.cart.length) return;
  setTimeout(() => {
    state.cart = [];
    persistCart();
    $("#cart-panel").close();
  }, 250);
});



const cepInput = $("#booking-form [name=postal_code]");

if (cepInput) {
  cepInput.addEventListener("input", async (e) => {
    let cep = e.target.value.replace(/\D/g, "").slice(0, 8);
    e.target.value = cep.length > 5 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep;

    if (cep.length !== 8) return;

    const form = $("#booking-form");
    const street = form.querySelector("[name=street]");
    const neighborhood = form.querySelector("[name=neighborhood]");
    const city = form.querySelector("[name=city]");
    const state = form.querySelector("[name=state]");
    const number = form.querySelector("[name=street_number]");

    try {
      // Atenção à barra final em /json/
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();

      if (data.erro) {
        alert("CEP não encontrado. Verifique o número digitado.");
        return;
      }

      if (street) street.value = data.logradouro || "";
      if (neighborhood) neighborhood.value = data.bairro || "";
      if (city) city.value = data.localidade || "";
      if (state) state.value = data.uf || "";

      if (number) number.focus();
    } catch (err) {
      // Agora vai mostrar o motivo real no Console (F12)
      console.error("Erro detalhado ao consultar o CEP:", err);
    }
  });
}






$("#product-list").addEventListener("click", (e) => {
  const id = e.target.closest("[data-add-cart]")?.dataset.addCart;
  if (!id) return;
  const line = state.cart.find((x) => x.id === id);
  if (line) line.quantity = Math.min(99, line.quantity + 1);
  else state.cart.push({ id, quantity: 1 });
  persistCart();
  $("#cart-toggle").focus();
});
async function load() {
  try {
    const [data, config] = await Promise.all([
      api("/api/public/catalog"),
      api("/api/public/client-config"),
    ]);
    state.timeZone = config.timeZone || state.timeZone;
    state.products = data.products || [];
    state.services = data.services || [];
    state.categories = data.categories || [];
    state.settings = data.settings || {};
    state.products = state.products.map((p) => ({
      ...p,
      category: state.categories.find((c) => c.id === p.category_id),
    }));
    renderFilters();
    renderProducts();
    renderServices();
    setupSettings();
    const campaign = data.campaigns?.[0];
    if (campaign) {
      $("#campaign-copy").textContent = campaign.description || campaign.title;
      $("#campaign-copy").setAttribute(
        "aria-label",
        "Campanha publicada: " + campaign.title,
      );
    }
  } catch {
    $("#product-list").innerHTML =
      '<p class="empty-state">Catálogo indisponível no momento. Tente novamente mais tarde.</p>';
    $("#service-list").innerHTML =
      '<p class="empty-state">Serviços indisponíveis no momento.</p>';
  }
}
$("#category-filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-category]");
  if (!b) return;
  state.category = b.dataset.category;
  renderFilters();
  renderProducts();
});
$("#product-search").addEventListener("input", renderProducts);
function dateInZone(date) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: state.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const v = Object.fromEntries(p.map((x) => [x.type, x.value]));
  return `${v.year}-${v.month}-${v.day}`;
}
function timeInZoneToIso(date, time) {
  const guess = Date.parse(`${date}T${time}:00Z`),
    p = new Intl.DateTimeFormat("en-CA", {
      timeZone: state.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(guess)),
    v = Object.fromEntries(p.map((x) => [x.type, x.value])),
    localized = Date.UTC(
      +v.year,
      +v.month - 1,
      +v.day,
      +v.hour,
      +v.minute,
      +v.second,
    );
  return new Date(guess - (localized - guess)).toISOString();
}
$("#booking-form [name=date]").min = dateInZone(new Date());



//gemini
async function loadSlots() {
  const date = $("#booking-form [name=date]").value,
    ids = Array.from(
      document.querySelectorAll("[name=service_ids]:checked"),
    ).map((x) => x.value),
    select = $("#booking-time");
  if (!date) return;
  select.disabled = true;
  select.innerHTML = '<option value="">Buscando horários…</option>';
  try {
    const qs = new URLSearchParams({ date });
    if (ids.length) qs.set("services", ids.join(","));
    const { slots } = await api(`/api/public/availability?${qs}`);
    select.innerHTML = slots.length
      ? '<option value="">Selecione um horário</option>' +
        slots.map((x) => `<option value="${x.slot}">${x.slot}</option>`).join("")
      : '<option value="">Sem horários disponíveis</option>';
    select.disabled = !slots.length;
  } catch (err) {
    select.innerHTML = `<option value="">${escapeHtml(err.message)}</option>`;
  }
}



$("#booking-form [name=date]").addEventListener("change", loadSlots);
$("#booking-services").addEventListener("change", loadSlots);
$("#booking-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = $("#booking-message");
  const d = new FormData(form);
  const services = d.getAll("service_ids");
  if (!services.length || services.length > 4) {
    msg.className = "form-message error";
    msg.textContent = "Selecione de um a quatro serviços.";
    return;
  }
  msg.className = "form-message";
  msg.textContent = "Enviando solicitação…";
  const date = d.get("date"),
    time = d.get("time");
  const starts_at = timeInZoneToIso(date, time);
  const customer = {
    full_name: d.get("full_name"),
    email: d.get("email"),
    phone: d.get("phone"),
    accepts_marketing: d.has("accepts_marketing"),
  };
  for (const key of [
    "postal_code",
    "street",
    "street_number",
    "address_complement",
    "neighborhood",
    "city",
    "state",
  ])
    if (d.get(key)) customer[key] = d.get(key);
  const pet = {
    name: d.get("pet_name"),
    species: d.get("species"),
    size: d.get("size"),
  };
  for (const key of ["breed"]) if (d.get(key)) pet[key] = d.get(key);
  const payload = {
    customer,
    pet,
    service_ids: services,
    starts_at,
    customer_notes: d.get("customer_notes") || undefined,
  };
  try {
    const result = await api("/api/public/appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    msg.className = "form-message success";
    msg.textContent = [result.message, result.instructions]
      .filter(Boolean)
      .join(" ");
    form.reset();
    $("#booking-time").disabled = true;
    $("#booking-time").innerHTML =
      '<option value="">Escolha uma data primeiro</option>';
  } catch (err) {
    msg.className = "form-message error";
    msg.textContent = err.message;
  }
});
const chat = $("#chat-panel");
$("#chat-launcher").addEventListener("click", async () => {
  chat.hidden = !chat.hidden;
  if (!chat.hidden) {
    try {
      state.faq = (await api("/api/public/faq")).items;
    } catch {
      state.faq = [];
    }
    $("#chat-input").focus();
  }
});
$("#chat-close").addEventListener("click", () => (chat.hidden = true));
$("#chat-send").addEventListener("click", answer);
$("#chat-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") answer();
});
function answer() {
  const input = $("#chat-input"),
    query = input.value.trim().toLocaleLowerCase("pt-BR");
  if (!query) return;
  const match = state.faq.find((f) =>
    [f.question, ...(f.keywords || [])].some(
      (k) =>
        query.includes(String(k).toLocaleLowerCase("pt-BR")) ||
        String(k).toLocaleLowerCase("pt-BR").includes(query),
    ),
  );
  const content = $("#chat-content");
  const p = document.createElement("p");
  p.className = "chat-answer";
  p.textContent = match
    ? match.answer
    : "Ainda não tenho essa resposta cadastrada. Use o contato com a equipe para receber ajuda.";
  content.append(p);
  if (match?.related_product_id) {
    const a = document.createElement("a"),
      product = state.products.find((x) => x.id === match.related_product_id);
    a.href = product
      ? `/produto/${encodeURIComponent(product.slug)}`
      : "#produtos";
    a.textContent = " Ver produto";
    p.append(a);
  }
  if (match?.related_service_id) {
    const a = document.createElement("a");
    a.href = "#servicos";
    a.textContent = " Ver serviços";
    p.append(a);
  }
  if (!match) {
    const a = document.createElement("a");
    a.href = state.settings.whatsapp
      ? $("#whatsapp-link").href
      : state.settings.email
        ? `mailto:${encodeURIComponent(state.settings.email)}`
        : "#contato";
    a.textContent = " Conversar com a equipe";
    if (state.settings.whatsapp) {
      a.target = "_blank";
      a.rel = "noopener";
    }
    p.append(a);
  }
  input.value = "";
  content.scrollTop = content.scrollHeight;
}
$(".menu-toggle").addEventListener("click", (e) => {
  const nav = $("#main-nav"),
    open = e.currentTarget.getAttribute("aria-expanded") === "true";
  e.currentTarget.setAttribute("aria-expanded", String(!open));
  nav.classList.toggle("open", !open);
});
$("#main-nav").addEventListener("click", (e) => {
  if (e.target.closest("a")) {
    $(".menu-toggle").setAttribute("aria-expanded", "false");
    $("#main-nav").classList.remove("open");
  }
});
$("#year").textContent = new Date().getFullYear();
renderCart();
load();
