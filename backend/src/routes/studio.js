import { supabase } from '../supabase.js';

export async function studioRoutes(fastify) {
  // GET /api/:studioId/studio — данные студии + баннеры главного экрана
  fastify.get('/', async (request, reply) => {
    const { studioId } = request.params;

    const { data: studio, error } = await supabase
      .from('studios')
      .select('id, name, tagline, phone, address, maps_url, logo_url, worked_count')
      .eq('id', studioId)
      .eq('is_active', true)
      .single();

    if (error || !studio) {
      return reply.code(404).send({ error: 'Studio not found' });
    }

    const { data: heroSlides } = await supabase
      .from('hero_slides')
      .select('stat, label, bg_gradient')
      .eq('studio_id', studioId)
      .order('sort_order');

    return { studio, heroSlides: heroSlides || [] };
  });
}
