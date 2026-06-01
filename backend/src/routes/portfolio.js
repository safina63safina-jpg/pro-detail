import { supabase } from '../supabase.js';

export async function portfolioRoutes(fastify) {
  // GET /api/:studioId/portfolio?category=polish
  fastify.get('/', async (request, reply) => {
    const { studioId } = request.params;
    const { category } = request.query;

    let query = supabase
      .from('portfolio')
      .select('id, service_category, car_name, label, before_url, after_url')
      .eq('studio_id', studioId)
      .order('sort_order');

    if (category) query = query.eq('service_category', category);

    const { data, error } = await query;
    if (error) return reply.code(500).send({ error: error.message });

    return data || [];
  });
}
