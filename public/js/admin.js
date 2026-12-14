const $ = (s) => document.querySelector(s);
let token = "",
  settings = {};
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      // ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
      //   c
      // ],
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "'" })[
        c
      ],
  );





let currentResourceRows = []; // Guarda os registros carregados para preencher o formulário
let editingProductId = null;  // Guarda o ID do produto quando estiver editando
let editingServiceId = null;  // Guarda o ID do serviço quando estiver editando



  





function makeSlug(text) {
  const base = String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
  return `${base}-${Date.now().toString().slice(-4)}`;
}

async function getConfig() {
  settings = await fetch("/api/public/client-config").then((r) => r.json());
  const card = document.createElement("section");
  card.className = "admin-card";
  card.innerHTML =
    '<div class="admin-title"><div><p class="eyebrow">CUPONS</p><h2>Itens aplicáveis</h2></div></div><form id="coupon-link-form" class="coupon-link-form"><label>UUID do cupom<input name="coupon_id" required></label><label>Tipo<select name="type"><option value="produto">Produto</option><option value="servico">Serviço</option></select></label><label>UUID do item<input name="item_id" required></label><button class="button button-dark">Vincular item</button><div id="coupon-link-message" role="status"></div></form><div id="coupon-links"></div>';
  $("#dashboard-view").append(card);
  $("#coupon-link-form [name=coupon_id]").addEventListener(
    "change",
    loadCouponLinks,
  );
  $("#coupon-link-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      id = f.get("coupon_id"),
      msg = $("#coupon-link-message");
    try {
      await authFetch(`/api/admin/coupons/${id}/items`, {
        method: "POST",
        body: JSON.stringify({
          type: f.get("type"),
          item_id: f.get("item_id"),
        }),
      });
      msg.textContent = "Item vinculado.";
      e.currentTarget.elements.item_id.value = "";
      await loadCouponLinks();
    } catch (err) {
      msg.textContent = err.message;
    }
  });
  $("#coupon-links").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-unlink]");
    if (!b) return;
    const f = new FormData($("#coupon-link-form")),
      id = f.get("coupon_id");
    try {
      await authFetch(
        `/api/admin/coupons/${id}/items/${b.dataset.type}/${b.dataset.unlink}`,
        { method: "DELETE" },
      );
      await loadCouponLinks();
    } catch (err) {
      $("#coupon-link-message").textContent = err.message;
    }
  });
}

async function loadCouponLinks() {
  const id = $("#coupon-link-form [name=coupon_id]").value.trim(),
    host = $("#coupon-links");
  if (!id) {
    host.innerHTML = "";
    return;
  }
  try {
    const links = await authFetch(`/api/admin/coupons/${id}/items`);
    host.innerHTML =
      [
        ...links.products.map((x) => ({
          id: x.product_id,
          name: x.products?.name,
          type: "produto",
        })),
        ...links.services.map((x) => ({
          id: x.service_id,
          name: x.services?.name,
          type: "servico",
        })),
      ]
        .map(
          (x) =>
            `<div class="resource-item"><span>${esc(x.name || x.id)} <small>(${x.type})</small></span><button data-type="${x.type}" data-unlink="${esc(x.id)}">Desvincular</button></div>`,
        )
        .join("") || '<p class="admin-empty">Nenhum item vinculado.</p>';
  } catch (e) {
    host.textContent = e.message;
  }
}

async function authFetch(url, options = {}) {
  const r = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  if (r.status === 401) {
    logout();
    throw Error("Sessão expirada. Entre novamente.");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw Error(data?.error || "Falha ao carregar.");
  return data;
}

async function login(e) {
  e.preventDefault();
  $("#login-message").textContent = "Validando acesso…";
  const d = new FormData(e.currentTarget);
  try {
    const r = await fetch(
      `${settings.supabaseUrl}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: {
          apikey: settings.supabaseAnonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: d.get("email"),
          password: d.get("password"),
        }),
      },
    );
    const data = await r.json();
    if (!r.ok) throw Error("E-mail ou senha inválidos.");
    token = data.access_token;
    $("#login-view").hidden = true;
    $("#dashboard-view").hidden = false;
    $("#logout").hidden = false;
    await refreshAll();
  } catch (err) {
    $("#login-message").textContent = err.message;
  }
}

function logout() {
  token = "";
  $("#login-view").hidden = false;
  $("#dashboard-view").hidden = true;
  $("#logout").hidden = true;
}

async function populateCategories() {
  try {
    const categories = await authFetch("/api/admin/resources/categories");
    const optionsHtml =
      '<option value="">Sem categoria</option>' +
      categories
        .map(
          (c) =>
            `<option value="${esc(c.id)}">${esc(c.name || c.title || c.id)}</option>`,
        )
        .join("");
    if ($("#prod-category-select"))
      $("#prod-category-select").innerHTML = optionsHtml;
    if ($("#serv-category-select"))
      $("#serv-category-select").innerHTML = optionsHtml;
  } catch (_) {}
}


function toggleCadastroForm(table) {
  const prodForm = $('#product-form');
  const servForm = $('#service-form');
  const jsonForm = $('#resource-form');
  $('#resource-message').textContent = '';

  if (prodForm) prodForm.style.display = (table === 'products') ? 'flex' : 'none';
  if (servForm) servForm.style.display = (table === 'services') ? 'flex' : 'none';
  if (jsonForm) jsonForm.style.display = (table !== 'products' && table !== 'services') ? 'block' : 'none';
}



async function refreshAll() {
  try {
    const [dash, rows] = await Promise.all([
      authFetch("/api/admin/dashboard"),
      authFetch("/api/admin/appointments"),
    ]);
    $("#stats").innerHTML = [
      ["Atendimentos hoje", dash.today],
      ["Próximos atendimentos", dash.upcoming],
      ["Cancelamentos", dash.cancelled],
      ["Serviços em destaque", esc(dash.top_services?.[0]?.name || "—")],
    ]
      .map(
        ([a, b]) =>
          `<article class="stat-card"><span>${a}</span><strong>${b}</strong></article>`,
      )
      .join("");

    $("#appointments").innerHTML = rows.length
      ? rows
          .map(
            (a) =>
              `<tr data-id="${esc(a.id)}"><td>${new Date(a.starts_at).toLocaleString("pt-BR")}</td><td>${esc(a.customers?.full_name || "—")}<br>${esc(a.customers?.phone || "")}</td><td>${esc(a.pets?.name || "—")} · ${esc(a.pets?.species || "")}</td><td>${(a.appointment_services || []).map((x) => esc(x.services?.name)).join(", ")}</td><td><select data-status aria-label="Status do atendimento"><option value="agendado" ${a.status === "agendado" ? "selected" : ""}>Agendado</option><option value="em_andamento" ${a.status === "em_andamento" ? "selected" : ""}>Em andamento</option><option value="concluido" ${a.status === "concluido" ? "selected" : ""}>Concluído</option><option value="cancelado" ${a.status === "cancelado" ? "selected" : ""}>Cancelado</option></select></td><td><textarea data-notes aria-label="Notas internas">${esc(a.internal_notes || "")}</textarea></td><td><button data-save>Salvar</button></td></tr>`,
          )
          .join("")
      : '<tr><td colspan="7">Nenhum agendamento encontrado.</td></tr>';

    await populateCategories();
    await loadResource();
  } catch (e) {
    $("#login-message").textContent = e.message;
  }
}







// let currentResourceRows = [];
// let editingProductId = null;
// let editingServiceId = null; // Guarda o ID do serviço em edição

async function loadResource() {
  const table = $("#resource-select").value;
  toggleCadastroForm(table);

  // Reseta edição de Produtos
  editingProductId = null;
  const btnSubmitProd = $("#product-form")?.querySelector('button[type="submit"]');
  if (btnSubmitProd) btnSubmitProd.textContent = "Salvar produto";
  const btnCancelProd = $("#btn-cancel-product-edit");
  if (btnCancelProd) btnCancelProd.style.display = "none";

  // Reseta edição de Serviços
  editingServiceId = null;
  const btnSubmitServ = $("#service-form")?.querySelector('button[type="submit"]');
  if (btnSubmitServ) btnSubmitServ.textContent = "Salvar serviço";
  const btnCancelServ = $("#btn-cancel-service-edit");
  if (btnCancelServ) btnCancelServ.style.display = "none";

  try {
    const rows = await authFetch(`/api/admin/resources/${table}`);
    currentResourceRows = rows;

    $("#resource-list").innerHTML = rows.length
      ? rows
          .map((row) => {
            const label = esc(
              row.name ||
                row.question ||
                row.title ||
                row.code ||
                row.store_name ||
                row.reason ||
                `${row.weekday ?? ""} ${row.opens_at || ""}` ||
                row.id,
            );

            // Deixa o nome clicável e esconde o ID para Produtos e Serviços
            if (table === "products" || table === "services") {
              return `<article class="resource-item">
                <span data-edit="${esc(row.id)}" style="cursor: pointer;" title="Clique para editar">${label}</span>
                <button data-delete="${esc(row.id)}" aria-label="Remover registro">Remover</button>
              </article>`;
            }

            return `<article class="resource-item">
              <span>${label}</span>
              <button data-delete="${esc(row.id)}" aria-label="Remover registro">Remover</button>
            </article>`;
          })
          .join("")
      : '<p class="admin-empty">Nenhum registro cadastrado.</p>';
  } catch (e) {
    $("#resource-list").textContent = e.message;
  }
}







// async function loadResource() {
//   const table = $("#resource-select").value;
//   toggleCadastroForm(table);

//   // Reseta o modo de edição sempre que recarregar a lista
//   editingProductId = null;
//   const btnSubmit = $("#product-form")?.querySelector('button[type="submit"]');
//   if (btnSubmit) btnSubmit.textContent = "Salvar produto";

//   const btnCancel = $("#btn-cancel-product-edit");
//   // if (btnCancel) btnCancel.hidden = true;
//   if (btnCancel) btnCancel.style.display = "none";

//   try {
//     const rows = await authFetch(`/api/admin/resources/${table}`);
//     currentResourceRows = rows; // Salva a lista na memória

//     $("#resource-list").innerHTML = rows.length
//       ? rows
//           .map((row) => {
//             const label = esc(
//               row.name ||
//                 row.question ||
//                 row.title ||
//                 row.code ||
//                 row.store_name ||
//                 row.reason ||
//                 `${row.weekday ?? ""} ${row.opens_at || ""}` ||
//                 row.id,
//             );

//             // Se for produto, deixa o nome clicável para edição e remove o <small>${row.id}</small>
//             if (table === "products") {
//               return `<article class="resource-item">
//                 <span data-edit="${esc(row.id)}" style="cursor: pointer;" title="Clique para editar">${label}</span>
//                 <button data-delete="${esc(row.id)}" aria-label="Remover registro">Remover</button>
//               </article>`;
//             }

//             // Para as outras tabelas, mantém o padrão
//             return `<article class="resource-item">
//               <span>${label}</span>
//               <button data-delete="${esc(row.id)}" aria-label="Remover registro">Remover</button>
//             </article>`;
//           })
//           .join("")
//       : '<p class="admin-empty">Nenhum registro cadastrado.</p>';
//   } catch (e) {
//     $("#resource-list").textContent = e.message;
//   }
// }














// function preencherFormularioProduto(produto) {
//   const form = $("#product-form");
//   if (!form || !produto) return;

//   editingProductId = produto.id;

//   form.elements.name.value = produto.name || "";
//   if (form.elements.category_id)
//     form.elements.category_id.value = produto.category_id || "";
//   if (form.elements.price)
//     form.elements.price.value = produto.price ?? "";
//   if (form.elements.stock_quantity)
//     form.elements.stock_quantity.value = produto.stock_quantity ?? "";
//   if (form.elements.description)
//     form.elements.description.value = produto.description || "";
//   if (form.elements.image_url)
//     form.elements.image_url.value = produto.image_url || "";
//   if (form.elements.is_active)
//     form.elements.is_active.checked = Boolean(produto.is_active);
//   if (form.elements.is_featured)
//     form.elements.is_featured.checked = Boolean(produto.is_featured);

//   if ($("#prod-img-preview")) {
//     $("#prod-img-preview").src =
//       produto.image_url || "/images/placeholder-produto.png";
//   }

//   const btnSubmit = form.querySelector('button[type="submit"]');
//   if (btnSubmit) btnSubmit.textContent = "Salvar alterações";
//   $("#resource-message").textContent = `Editando: ${produto.name}`;
// }



function preencherFormularioProduto(produto) {
  const form = $("#product-form");
  if (!form || !produto) return;

  editingProductId = produto.id;

  form.elements.name.value = produto.name || "";
  if (form.elements.category_id)
    form.elements.category_id.value = produto.category_id || "";
  if (form.elements.price)
    form.elements.price.value = produto.price ?? "";
  if (form.elements.stock_quantity)
    form.elements.stock_quantity.value = produto.stock_quantity ?? "";
  if (form.elements.description)
    form.elements.description.value = produto.description || "";
  if (form.elements.image_url)
    form.elements.image_url.value = produto.image_url || "";
  if (form.elements.is_active)
    form.elements.is_active.checked = Boolean(produto.is_active);
  if (form.elements.is_featured)
    form.elements.is_featured.checked = Boolean(produto.is_featured);

  if ($("#prod-img-preview")) {
    $("#prod-img-preview").src =
      produto.image_url || "/images/placeholder-produto.png";
  }

  // const btnSubmit = form.querySelector('button[type="submit"]');
  // if (btnSubmit) {
  //   btnSubmit.textContent = "Salvar alterações";

  //   // Cria o botão "Cancelar edição" ao lado do botão de salvar, se ainda não existir
  //   let btnCancel = $("#btn-cancel-product-edit");
  //   if (!btnCancel) {
  //     btnCancel = document.createElement("button");
  //     btnCancel.type = "button";
  //     btnCancel.id = "btn-cancel-product-edit";
  //     btnCancel.className = "button"; // Mantém o estilo padrão dos botões do seu painel
  //     btnCancel.textContent = "Cancelar edição";
  //     btnCancel.style.marginLeft = "8px";
  //     btnCancel.addEventListener("click", cancelarEdicaoProduto);
  //     btnSubmit.after(btnCancel);
  //   }
  //   btnCancel.hidden = false;
  // }



  const btnSubmit = form.querySelector('button[type="submit"]');
  if (btnSubmit) {
    btnSubmit.textContent = "Salvar alterações";

    let btnCancel = $("#btn-cancel-product-edit");
    if (!btnCancel) {
      // Cria um container para deixar os dois botões lado a lado
      const btnGroup = document.createElement("div");
      btnGroup.style.display = "flex";
      btnGroup.style.gap = "10px";
      btnGroup.style.alignItems = "center";

      // Insere o container no lugar do btnSubmit e move o btnSubmit para dentro dele
      btnSubmit.parentNode.insertBefore(btnGroup, btnSubmit);
      btnGroup.appendChild(btnSubmit);

      // Cria o botão Cancelar copiando o formato arredondado do botão Salvar
      btnCancel = document.createElement("button");
      btnCancel.type = "button";
      btnCancel.id = "btn-cancel-product-edit";
      btnCancel.className = btnSubmit.className; // Herda a borda arredondada e o tamanho exato
      btnCancel.textContent = "Cancelar edição";
      // btnCancel.style.backgroundColor = "#e5e5e0"; // Cinza/bege neutro que combina com seu fundo
      // btnCancel.style.color = "#2c3e35";           // Texto escuro legível
      btnCancel.addEventListener("click", cancelarEdicaoProduto);

      btnCancel.style.backgroundColor = "#fff0e5"; // Alaranjado bem clarinho (pêssego suave)
      btnCancel.style.color = "#8a3c08";           // Marrom alaranjado escuro para ótimo contraste
      btnCancel.style.border = "1px solid #f5cba7"; // Borda sutil no mesmo tom (opcional)

      btnGroup.appendChild(btnCancel);
    }
    // btnCancel.hidden = false;

    btnCancel.style.display = "inline-flex";

  }





  $("#resource-message").textContent = `Editando: ${produto.name}`;
}





function cancelarEdicaoProduto() {
  const form = $("#product-form");
  if (!form) return;

  editingProductId = null;
  form.reset();


  if ($("#prod-img-preview")) {
    $("#prod-img-preview").src = "/images/placeholder-produto.png";
  }

  const btnSubmit = form.querySelector('button[type="submit"]');
  if (btnSubmit) btnSubmit.textContent = "Salvar produto";

  // const btnCancel = $("#btn-cancel-product-edit");
  // if (btnCancel) btnCancel.hidden = true;


  const btnCancel = $("#btn-cancel-product-edit");
  if (btnCancel) btnCancel.style.display = "none";


  $("#resource-message").textContent = "";
}













function cancelarEdicaoServico() {
  const form = $("#service-form");
  if (!form) return;

  editingServiceId = null;
  form.reset();

  const btnSubmit = form.querySelector('button[type="submit"]');
  if (btnSubmit) btnSubmit.textContent = "Salvar serviço";

  const btnCancel = $("#btn-cancel-service-edit");
  if (btnCancel) btnCancel.style.display = "none";

  $("#resource-message").textContent = "";
}

function preencherFormularioServico(servico) {
  const form = $("#service-form");
  if (!form || !servico) return;

  editingServiceId = servico.id;

  form.elements.name.value = servico.name || "";
  if (form.elements.category_id)
    form.elements.category_id.value = servico.category_id || "";
  if (form.elements.price)
    form.elements.price.value = servico.price ?? "";
  if (form.elements.duration_minutes)
    form.elements.duration_minutes.value = servico.duration_minutes ?? "";
  if (form.elements.description)
    form.elements.description.value = servico.description || "";
  if (form.elements.image_url)
    form.elements.image_url.value = servico.image_url || "";
  if (form.elements.is_active)
    form.elements.is_active.checked = Boolean(servico.is_active);
  if (form.elements.is_featured)
    form.elements.is_featured.checked = Boolean(servico.is_featured);

  const btnSubmit = form.querySelector('button[type="submit"]');
  if (btnSubmit) {
    btnSubmit.textContent = "Salvar alterações";

    let btnCancel = $("#btn-cancel-service-edit");
    if (!btnCancel) {
      const btnGroup = document.createElement("div");
      btnGroup.style.display = "flex";
      btnGroup.style.gap = "10px";
      btnGroup.style.alignItems = "center";

      btnSubmit.parentNode.insertBefore(btnGroup, btnSubmit);
      btnGroup.appendChild(btnSubmit);

      btnCancel = document.createElement("button");
      btnCancel.type = "button";
      btnCancel.id = "btn-cancel-service-edit";
      btnCancel.className = btnSubmit.className;
      btnCancel.textContent = "Cancelar edição";
      btnCancel.style.backgroundColor = "#fde8d7";
      btnCancel.style.color = "#8a3c08";
      btnCancel.style.border = "1px solid #f5cba7";
      btnCancel.addEventListener("click", cancelarEdicaoServico);

      btnGroup.appendChild(btnCancel);
    }
    btnCancel.style.display = "inline-flex";
  }

  $("#resource-message").textContent = `Editando: ${servico.name}`;
}











$("#prod-image-url")?.addEventListener("input", (e) => {
  const img = $("#prod-img-preview");
  if (img) img.src = e.target.value.trim() || "/images/placeholder-produto.png";
});

$("#product-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = $("#resource-message");
  const f = new FormData(form);
  const name = f.get("name").trim();

  const payload = {
    name,
    slug: makeSlug(name),
    category_id: f.get("category_id") || null,
    price: f.get("price") !== "" ? Number(f.get("price")) : null,
    stock_quantity:
      f.get("stock_quantity") !== ""
        ? parseInt(f.get("stock_quantity"), 10)
        : null,
    description: f.get("description").trim() || null,
    image_url: f.get("image_url").trim() || null,
    is_active: form.elements.is_active.checked,
    is_featured: form.elements.is_featured.checked,
  };

  try {
    // Se estiver editando usa PATCH/PUT com o ID; se for novo usa POST
    const url = editingProductId
      ? `/api/admin/resources/products/${editingProductId}`
      : "/api/admin/resources/products";
    const method = editingProductId ? "PATCH" : "POST";

    await authFetch(url, {
      method,
      body: JSON.stringify(payload),
    });

    msg.textContent = editingProductId
      ? "Produto atualizado com sucesso."
      : "Produto cadastrado com sucesso.";

    editingProductId = null;
    form.reset();

    if ($("#prod-img-preview"))
      $("#prod-img-preview").src = "/images/placeholder-produto.png";

    await loadResource();
  } catch (err) {
    msg.textContent = err.message;
  }
});






// $("#service-form")?.addEventListener("submit", async (e) => {
//   e.preventDefault();
//   const form = e.currentTarget;
//   const msg = $("#resource-message");
//   const f = new FormData(form);
//   const name = f.get("name").trim();

//   const payload = {
//     name,
//     slug: makeSlug(name),
//     category_id: f.get("category_id") || null,
//     price: Number(f.get("price")),
//     duration_minutes: parseInt(f.get("duration_minutes"), 10),
//     description: f.get("description").trim() || null,
//     image_url: f.get("image_url").trim() || null,
//     is_active: form.elements.is_active.checked,
//     is_featured: form.elements.is_featured.checked,
//   };

//   try {
//     await authFetch("/api/admin/resources/services", {
//       method: "POST",
//       body: JSON.stringify(payload),
//     });
//     msg.textContent = "Serviço cadastrado com sucesso.";
//     form.reset();
//     await loadResource();
//   } catch (err) {
//     msg.textContent = err.message;
//   }
// });









$("#service-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = $("#resource-message");
  const f = new FormData(form);
  const name = f.get("name").trim();

  const payload = {
    name,
    slug: makeSlug(name),
    category_id: f.get("category_id") || null,
    price: Number(f.get("price")),
    duration_minutes: parseInt(f.get("duration_minutes"), 10),
    description: f.get("description").trim() || null,
    image_url: f.get("image_url").trim() || null,
    is_active: form.elements.is_active.checked,
    is_featured: form.elements.is_featured.checked,
  };

  try {
    const url = editingServiceId
      ? `/api/admin/resources/services/${editingServiceId}`
      : "/api/admin/resources/services";
    const method = editingServiceId ? "PATCH" : "POST";

    await authFetch(url, {
      method,
      body: JSON.stringify(payload),
    });

    msg.textContent = editingServiceId
      ? "Serviço atualizado com sucesso."
      : "Serviço cadastrado com sucesso.";

    editingServiceId = null;
    form.reset();

    const btnCancel = $("#btn-cancel-service-edit");
    if (btnCancel) btnCancel.style.display = "none";

    await loadResource();
  } catch (err) {
    msg.textContent = err.message;
  }
});















$("#login-form").addEventListener("submit", login);
$("#logout").addEventListener("click", logout);
$("#refresh").addEventListener("click", refreshAll);
$("#resource-select").addEventListener("change", loadResource);

$("#appointments").addEventListener("click", async (e) => {
  const tr = e.target.closest("tr");
  if (!tr || !e.target.matches("[data-save]")) return;
  try {
    await authFetch(`/api/admin/appointments/${tr.dataset.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: tr.querySelector("[data-status]").value,
        internal_notes: tr.querySelector("[data-notes]").value,
      }),
    });
    e.target.textContent = "Salvo";
    setTimeout(() => (e.target.textContent = "Salvar"), 1200);
  } catch (err) {
    alert(err.message);
  }
});






$("#resource-list").addEventListener("click", async (e) => {
  // 1. Verifica se clicou no NOME do produto para editar
  // const editId = e.target.dataset.edit;
  // if (editId) {
  //   const produto = currentResourceRows.find((r) => String(r.id) === String(editId));
  //   preencherFormularioProduto(produto);
  //   return;
  // }
  const editId = e.target.dataset.edit;
  if (editId) {
    const registro = currentResourceRows.find((r) => String(r.id) === String(editId));
    const table = $("#resource-select").value;
    if (table === "products") preencherFormularioProduto(registro);
    if (table === "services") preencherFormularioServico(registro);
    return;
  }












  // 2. Verifica se clicou no botão REMOVER
  const id = e.target.dataset.delete;
  if (!id) return;
  if (!confirm("Remover este registro?")) return;
  try {
    await authFetch(
      `/api/admin/resources/${$("#resource-select").value}/${id}`,
      { method: "DELETE" },
    );
    await loadResource();
  } catch (err) {
    $("#resource-message").textContent = err.message;
  }
});


$("#resource-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("#resource-message");
  try {
    const payload = JSON.parse($("#resource-json").value);
    await authFetch(`/api/admin/resources/${$("#resource-select").value}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    msg.textContent = "Registro criado.";
    await loadResource();
  } catch (err) {
    msg.textContent =
      err instanceof SyntaxError
        ? "JSON inválido. Confira a sintaxe."
        : err.message;
  }
});

getConfig();


