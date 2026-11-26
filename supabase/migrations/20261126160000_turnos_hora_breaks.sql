-- Horario de los breaks por turno (varía por día y por persona; se elige al editar el turno).
-- Nulo = break sin hora definida. El generador no las asigna; se editan turno a turno.
ALTER TABLE public.schedule_shifts
  ADD COLUMN IF NOT EXISTS hora_break_manana time without time zone,
  ADD COLUMN IF NOT EXISTS hora_break_tarde  time without time zone;

COMMENT ON COLUMN public.schedule_shifts.hora_break_manana IS 'Hora de inicio del break de la mañana (15 min).';
COMMENT ON COLUMN public.schedule_shifts.hora_break_tarde  IS 'Hora de inicio del break de la tarde (15 min).';
