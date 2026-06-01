-- RPC-функции (вызываются через supabase.rpc())
-- Запустить в: Supabase Dashboard → SQL Editor

-- Увеличивает счётчик выполненных работ студии на 1
CREATE OR REPLACE FUNCTION increment_worked_count(studio_id_param UUID)
RETURNS VOID AS $$
  UPDATE studios SET worked_count = worked_count + 1 WHERE id = studio_id_param;
$$ LANGUAGE SQL SECURITY DEFINER;
