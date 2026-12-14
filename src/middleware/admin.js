import { publicSupabase, supabase } from '../config/supabase.js';

export async function requireAdmin(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !publicSupabase || !supabase) return res.status(401).json({ error: 'Acesso administrativo requer autenticação.' });
  const { data: { user }, error } = await publicSupabase.auth.getUser(token);
  if (error || !user) return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  const { data: profile } = await supabase.from('admin_profiles').select('role').eq('user_id', user.id).maybeSingle();
  if (!profile || !['admin', 'staff'].includes(profile.role)) return res.status(403).json({ error: 'Usuário sem permissão administrativa.' });
  req.admin = user;
  next();
}
