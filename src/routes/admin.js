import { Router } from "express";
import { supabase } from "../config/supabase.js";
import { requireAdmin } from "../middleware/admin.js";
import { z } from "zod";

export const adminRouter = Router();
adminRouter.use(requireAdmin);
// A lista fixa evita que nomes de tabela vindos do cliente virem consultas arbitrárias.
const resources = {
  products: {
    fields: [
      "category_id",
      "name",
      "slug",
      "description",
      "price",
      "image_url",
      "is_active",
      "is_featured",
      "stock_quantity",
    ],
    required: ["name", "slug"],
  },
  services: {
    fields: [
      "category_id",
      "name",
      "slug",
      "description",
      "price",
      "duration_minutes",
      "image_url",
      "is_active",
      "is_featured",
    ],
    required: ["name", "slug", "price", "duration_minutes"],
  },
  categories: {
    fields: ["name", "description", "category_type", "is_active", "sort_order"],
    required: ["name", "category_type"],
  },
  chatbot_faq: {
    fields: [
      "question",
      "answer",
      "keywords",
      "related_product_id",
      "related_service_id",
      "is_active",
      "sort_order",
    ],
    required: ["question", "answer"],
  },
  campaigns: {
    fields: [
      "title",
      "description",
      "coupon_id",
      "starts_at",
      "ends_at",
      "is_published",
    ],
    required: ["title"],
  },
  coupons: {
    fields: [
      "code",
      "description",
      "discount_percent",
      "starts_at",
      "expires_at",
      "max_uses",
      "is_active",
    ],
    required: ["discount_percent"],
  },
  business_hours: {
    fields: ["weekday", "opens_at", "closes_at", "is_closed"],
    required: ["weekday", "opens_at", "closes_at"],
  },
  blocked_periods: {
    fields: ["starts_at", "ends_at", "reason"],
    required: ["starts_at", "ends_at"],
  },
  store_settings: {
    fields: [
      "store_name",
      "description",
      "phone",
      "whatsapp",
      "email",
      "address",
      "booking_instructions",
      "instagram_url",
      "facebook_url",
      "logo_url",
    ],
    required: ["store_name"],
  },
};
const payloadFor = (table, body, partial = false) => {
  const schema = Object.hasOwn(resources, table) ? resources[table] : null;
  if (!schema || !body || typeof body !== "object" || Array.isArray(body))
    return null;
  const keys = Object.keys(body);
  if (
    !keys.length ||
    keys.some((k) => !schema.fields.includes(k)) ||
    (!partial && schema.required.some((k) => body[k] === undefined))
  )
    return null;
  return Object.fromEntries(keys.map((k) => [k, body[k]]));
};
const uuid = z.string().uuid();
adminRouter.get("/coupons/:id/items", async (req, res) => {
  if (!uuid.safeParse(req.params.id).success)
    return res.status(400).json({ error: "ID de cupom inválido." });
  const [products, services] = await Promise.all([
    supabase
      .from("coupon_products")
      .select("product_id,products(name)")
      .eq("coupon_id", req.params.id),
    supabase
      .from("coupon_services")
      .select("service_id,services(name)")
      .eq("coupon_id", req.params.id),
  ]);
  if (products.error || services.error)
    return res
      .status(500)
      .json({ error: "Não foi possível listar os itens do cupom." });
  res.json({ products: products.data, services: services.data });
});
adminRouter.post("/coupons/:id/items", async (req, res) => {
  if (
    !uuid.safeParse(req.params.id).success ||
    !uuid.safeParse(req.body.item_id).success ||
    !["produto", "servico"].includes(req.body.type)
  )
    return res
      .status(400)
      .json({ error: "Informe o cupom, tipo e item válidos." });
  const table =
      req.body.type === "produto" ? "coupon_products" : "coupon_services",
    column = req.body.type === "produto" ? "product_id" : "service_id";
  const { data, error } = await supabase
    .from(table)
    .insert({ coupon_id: req.params.id, [column]: req.body.item_id })
    .select("*")
    .single();
  if (error)
    return res
      .status(400)
      .json({
        error:
          "Vínculo não criado. Confira se o cupom e o item existem e se já não estão vinculados.",
      });
  res.status(201).json(data);
});
adminRouter.delete("/coupons/:id/items/:type/:itemId", async (req, res) => {
  if (
    !uuid.safeParse(req.params.id).success ||
    !uuid.safeParse(req.params.itemId).success ||
    !["produto", "servico"].includes(req.params.type)
  )
    return res.status(400).json({ error: "Identificadores inválidos." });
  const table =
      req.params.type === "produto" ? "coupon_products" : "coupon_services",
    column = req.params.type === "produto" ? "product_id" : "service_id";
  const { error } = await supabase
    .from(table)
    .delete()
    .eq("coupon_id", req.params.id)
    .eq(column, req.params.itemId);
  if (error)
    return res
      .status(400)
      .json({ error: "Não foi possível remover o vínculo." });
  res.status(204).end();
});
adminRouter.get("/resources/:table", async (req, res) => {
  const table = req.params.table,
    config = resources[table];
  if (!Object.hasOwn(resources, table))
    return res.status(404).json({ error: "Recurso não disponível." });
  const orderColumn =
    table === "store_settings"
      ? "updated_at"
      : table === "coupons"
        ? "id"
        : "created_at";
  const { data, error } = await supabase
    .from(table)
    .select("*")
    .order(orderColumn, { ascending: false })
    .limit(200);
  if (error)
    return res
      .status(500)
      .json({ error: "Não foi possível listar os registros." });
  res.json(data);
});
adminRouter.post("/resources/:table", async (req, res) => {
  const table = req.params.table,
    payload = payloadFor(table, req.body);
  if (!payload)
    return res
      .status(400)
      .json({ error: "Dados inválidos para este cadastro." });
  if (table === "store_settings") {
    const { data: existing } = await supabase
      .from(table)
      .select("id")
      .limit(1)
      .maybeSingle();
    if (existing) {
      const { data, error } = await supabase
        .from(table)
        .update(payload)
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error)
        return res
          .status(400)
          .json({ error: "Não foi possível atualizar os dados da loja." });
      return res.json(data);
    }
  }
  const { data, error } = await supabase
    .from(table)
    .insert(payload)
    .select("*")
    .single();
  if (error)
    return res
      .status(400)
      .json({
        error: "Não foi possível criar o registro. Revise os campos e valores.",
      });
  res.status(201).json(data);
});

adminRouter.patch("/resources/:table/:id", async (req, res) => {
  const payload = payloadFor(req.params.table, req.body, true);
  if (!payload)
    return res
      .status(400)
      .json({ error: "Dados inválidos para esta alteração." });
  const { data, error } = await supabase
    .from(req.params.table)
    .update(payload)
    .eq("id", req.params.id)
    .select("*")
    .single();
  if (error)
    return res
      .status(400)
      .json({ error: "Não foi possível atualizar o registro." });
  res.json(data);
});
adminRouter.delete("/resources/:table/:id", async (req, res) => {
  if (!Object.hasOwn(resources, req.params.table))
    return res.status(404).json({ error: "Recurso não disponível." });
  const { error } = await supabase
    .from(req.params.table)
    .delete()
    .eq("id", req.params.id);
  if (error)
    return res
      .status(400)
      .json({ error: "Não foi possível remover o registro." });
  res.status(204).end();
});
adminRouter.get("/dashboard", async (_req, res) => {
  const { data, error } = await supabase.rpc("admin_dashboard");
  if (error)
    return res
      .status(500)
      .json({ error: "Não foi possível carregar o painel." });
  res.json(data);
});
adminRouter.get("/appointments", async (req, res) => {
  const { data, error } = await supabase
    .from("appointments")
    .select(
      "id,starts_at,ends_at,status,customer_notes,internal_notes,customers(full_name,email,phone),pets(name,species),appointment_services(services(name),price_at_booking)",
    )
    .order("starts_at")
    .limit(200);
  if (error)
    return res
      .status(500)
      .json({ error: "Não foi possível carregar os agendamentos." });
  res.json(data);
});
adminRouter.patch("/appointments/:id", async (req, res) => {
  const allowed = ["agendado", "em_andamento", "concluido", "cancelado"];
  const update = {};
  if (allowed.includes(req.body.status)) update.status = req.body.status;
  if (typeof req.body.internal_notes === "string")
    update.internal_notes = req.body.internal_notes.slice(0, 2000);
  if (!Object.keys(update).length)
    return res.status(400).json({ error: "Nenhuma alteração válida." });
  const { data, error } = await supabase
    .from("appointments")
    .update(update)
    .eq("id", req.params.id)
    .select("id,status,internal_notes")
    .single();
  if (error)
    return res
      .status(400)
      .json({ error: "Não foi possível atualizar o agendamento." });
  res.json(data);
});
