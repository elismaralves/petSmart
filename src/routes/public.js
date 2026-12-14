import { Router } from 'express';
import { z } from 'zod';
import { configured, supabase } from '../config/supabase.js';

export const publicRouter = Router();
const fail = (res, err) => res.status(500).json({ error: 'Não foi possível concluir a solicitação.' });

publicRouter.get('/catalog', async (_req, res) => {
  if (!configured) return res.json({ products: [], services: [], categories: [], campaigns: [], settings: {}, demo: true });
  const [products, services, categories, campaigns, settings] = await Promise.all([
    supabase.from('products').select('id,name,slug,description,price,image_url,is_featured,category_id').eq('is_active', true).order('is_featured', { ascending: false }),
    supabase.from('services').select('id,name,slug,description,price,duration_minutes,category_id').eq('is_active', true).order('name'),
    supabase.from('categories').select('id,name,category_type').eq('is_active', true).order('sort_order'),
    supabase.from('campaigns').select('id,title,description,starts_at,ends_at').eq('is_published', true).or(`starts_at.is.null,starts_at.lte.${new Date().toISOString()}`).or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`),
    supabase.from('store_settings').select('store_name,description,phone,whatsapp,email,address,booking_instructions,instagram_url,facebook_url').limit(1).maybeSingle()
  ]);
  if ([products, services, categories, campaigns, settings].some(x => x.error)) return fail(res);
  res.json({ products: products.data, services: services.data, categories: categories.data, campaigns: campaigns.data, settings: settings.data || {} });
});
publicRouter.get('/product/:slug', async (req,res) => {
  if (!configured) return res.status(503).json({error:'Catálogo indisponível.'});
  const {data,error}=await supabase.from('products').select('id,name,slug,description,price,image_url,category_id').eq('slug',req.params.slug).eq('is_active',true).maybeSingle();
  if(error)return fail(res,error);
  if(!data)return res.status(404).json({error:'Produto não encontrado.'});
  const {data:settings}=await supabase.from('store_settings').select('whatsapp').limit(1).maybeSingle();
  res.json({...data,whatsapp:settings?.whatsapp||null});
});

publicRouter.get('/faq', async (_req, res) => {
  if (!configured) return res.json({ items: [] });
  const { data, error } = await supabase.from('chatbot_faq').select('question,answer,keywords,related_product_id,related_service_id').eq('is_active', true).order('sort_order');
  if (error) return fail(res, error);
  res.json({ items: data });
});

publicRouter.get('/client-config', (_req, res) => {
  res.json({ supabaseUrl: process.env.SUPABASE_URL || '', supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '', timeZone: process.env.APP_TIMEZONE || 'America/Sao_Paulo' });
});

publicRouter.get('/availability', async (req, res) => {
  if (!configured) return res.status(503).json({ error: 'Disponibilidade indisponível até configurar o Supabase.' });
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).safeParse(req.query.date);
  if (!date.success) return res.status(400).json({ error: 'Informe uma data válida.' });
  const services = typeof req.query.services === 'string' ? req.query.services.split(',').filter(Boolean).slice(0, 4) : null;
  const { data, error } = await supabase.rpc('available_slots', { p_date: date.data, p_service_ids: services });
  if (error) return fail(res, error);
  res.json({ slots: data });
});

const bookingSchema = z.object({
  customer: z.object({ full_name: z.string().trim().min(2).max(120), email: z.string().trim().email().max(254), phone: z.string().trim().min(8).max(30), postal_code: z.string().trim().max(12).optional(), street: z.string().trim().max(150).optional(), street_number: z.string().trim().max(20).optional(), address_complement: z.string().trim().max(100).optional(), neighborhood: z.string().trim().max(100).optional(), city: z.string().trim().max(100).optional(), state: z.string().trim().max(2).optional(), accepts_marketing: z.boolean().default(false) }),
  pet: z.object({ name: z.string().trim().min(1).max(80), species: z.string().trim().min(2).max(50), size: z.enum(['pequeno','medio','grande','nao_informado']).default('nao_informado'), breed: z.string().trim().max(80).optional(), notes: z.string().trim().max(500).optional() }),
  service_ids: z.array(z.string().uuid()).min(1).max(4), starts_at: z.string().datetime(), customer_notes: z.string().trim().max(1000).optional()
});

publicRouter.post('/appointments', async (req, res) => {
  if (!configured) return res.status(503).json({ error: 'Agendamento indisponível até configurar o Supabase.' });
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Revise os campos informados.', fields: parsed.error.flatten().fieldErrors });
  // A RPC grava tudo numa transação e bloqueia horários simultâneos no banco.
  const { data, error } = await supabase.rpc('request_appointment', { p_payload: parsed.data });
  if (error) return res.status(error.code === 'P0001' ? 409 : 400).json({ error: error.code === 'P0001' ? 'Esse horário acabou de ficar indisponível. Escolha outro.' : 'Não foi possível registrar o pedido. Confira os dados e tente novamente.' });
  const {data:settings}=await supabase.from('store_settings').select('booking_instructions').limit(1).maybeSingle();
  res.status(201).json({ appointment: data, message: 'Solicitação registrada. A equipe entrará em contato para confirmar o atendimento.', instructions: settings?.booking_instructions || 'Aguarde o contato da equipe para confirmar este horário.' });
});
