import { supabase } from '../supabase.js';

export async function servicesRoutes(fastify) {
  // GET /api/:studioId/services?category=wash
  fastify.get('/', async (request, reply) => {
    const { studioId } = request.params;
    const { category } = request.query;

    let query = supabase
      .from('services')
      .select('id, category, title, short_desc, duration, duration_slots, emoji, bg_gradient, featured, price_sedan, price_hatchback, price_crossover, price_suv, price_minivan, rating, reviews_count, sort_order')
      .eq('studio_id', studioId)
      .eq('is_active', true)
      .order('sort_order');

    if (category) query = query.eq('category', category);

    const { data, error } = await query;
    if (error) return reply.code(500).send({ error: error.message });

    return data || [];
  });

  // GET /api/:studioId/services/:id — детальная карточка + отзывы + галерея
  fastify.get('/:serviceId', async (request, reply) => {
    const { studioId, serviceId } = request.params;

    const { data: service, error } = await supabase
      .from('services')
      .select('*')
      .eq('id', serviceId)
      .eq('studio_id', studioId)
      .eq('is_active', true)
      .single();

    if (error || !service) return reply.code(404).send({ error: 'Service not found' });

    const [{ data: gallery }, { data: reviews }] = await Promise.all([
      supabase.from('gallery_images').select('image_url, sort_order').eq('service_id', serviceId).order('sort_order'),
      supabase.from('reviews').select('user_name, car_name, rating, text, created_at').eq('service_id', serviceId).eq('is_visible', true).order('created_at', { ascending: false }).limit(20),
    ]);

    return { ...service, gallery: gallery || [], reviews: reviews || [] };
  });
}
