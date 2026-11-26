-- Breaks configurables de 15 minutos (mañana y tarde) en los turnos.
-- * schedule_shifts.duracion_breaks: minutos TOTALES de break del turno (0 = sin breaks).
-- * Las horas netas descuentan almuerzo y breaks.
-- * El generador recibe la duración de cada break (0 = desactivado). Lunes a viernes lleva dos
--   breaks (mañana y tarde); el sábado (08:00-12:00) lleva uno solo, el de la mañana.
-- * El tope de 42 h netas semanales se calcula con las horas ya descontadas los breaks.
-- Se crean sobrecargas de 8 parámetros SIN valores por defecto (para no chocar con las de 7);
-- la de 7 parámetros del generador delega con breaks = 0.

ALTER TABLE public.schedule_shifts
  ADD COLUMN IF NOT EXISTS duracion_breaks integer NOT NULL DEFAULT 0
  CHECK (duracion_breaks >= 0);

COMMENT ON COLUMN public.schedule_shifts.duracion_breaks IS
  'Minutos totales de break (pausas) del turno; ya descontados de horas_dia.';

CREATE OR REPLACE FUNCTION "public"."_generate_schedule_impl"(
  "_schedule_id" "uuid",
  "_hora_inicio" time without time zone,
  "_hora_fin" time without time zone,
  "_dia_libre_base" integer,
  "_duracion_almuerzo" integer,
  "_skip_existing" boolean,
  "_tipo_actividad" "text",
  "_duracion_break" integer
) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  _campana_id    uuid;
  _semana_inicio date;
  _estado        text;
  _agente        record;
  _dow           int;
  _fecha         date;
  _generados     int := 0;
  _jornada_horas numeric;
  _sab_horas     numeric;
  _rows_affected int;
  _nov_tipo      text;
  _tipo          text;
  _hi            time;
  _hf            time;
  _horas         numeric;
  _alm           int;
  _brk           int;
  _obs           text;
  _forzar        boolean;
  _n_lv          int;
  _n_sab         int;
  _planificado   numeric;
  _recorte_min   int;
  c_sab_inicio   constant time    := '08:00';
  c_sab_fin      constant time    := '12:00';
  c_tope_semanal constant numeric := 42;
BEGIN
  IF _duracion_break IS NULL OR _duracion_break < 0 OR _duracion_break > 60 THEN
    RAISE EXCEPTION 'duracion_break inválida: % (usa 0 a 60 minutos)', _duracion_break;
  END IF;

  SELECT campana_id, semana_inicio, estado
    INTO _campana_id, _semana_inicio, _estado
    FROM public.schedules
   WHERE id = _schedule_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Schedule no encontrado: %', _schedule_id;
  END IF;

  IF _estado != 'borrador' THEN
    RAISE EXCEPTION 'Solo se puede generar sobre un schedule en estado borrador';
  END IF;

  IF _tipo_actividad NOT IN ('GAP','Tele','Calidad','Apoyo','VIP') THEN
    RAISE EXCEPTION 'tipo_actividad inválido: %. Usa: GAP, Tele, Calidad, Apoyo, VIP', _tipo_actividad;
  END IF;

  -- Horas netas: jornada - almuerzo - 2 breaks (L-V); sábado: 4 h - 1 break
  _jornada_horas := (EXTRACT(EPOCH FROM (_hora_fin - _hora_inicio)) / 3600.0)
                    - (_duracion_almuerzo::numeric / 60.0)
                    - (2 * _duracion_break::numeric / 60.0);
  _sab_horas := (EXTRACT(EPOCH FROM (c_sab_fin - c_sab_inicio)) / 3600.0)
                - (_duracion_break::numeric / 60.0);

  FOR _agente IN
    SELECT p.user_id, p.nombre
      FROM public.perfil_campanas pc
      JOIN public.profiles p  ON p.user_id = pc.user_id
      JOIN public.user_roles r ON r.id = p.role_id
     WHERE pc.campana_id = _campana_id
       AND r.name IN ('agent', 'supervisor')
       AND p.activo
     ORDER BY p.nombre
  LOOP
    SELECT count(*) FILTER (WHERE d < 5), count(*) FILTER (WHERE d = 5)
      INTO _n_lv, _n_sab
      FROM generate_series(0, 5) AS d
     WHERE d <> _dia_libre_base
       AND NOT EXISTS (
         SELECT 1 FROM public.schedule_novedades n
          WHERE n.schedule_id = _schedule_id
            AND n.agente_id   = _agente.user_id
            AND n.fecha       = _semana_inicio + d
            AND n.estado      = 'aprobado'
            AND n.es_dia_completo
            AND n.tipo_novedad NOT IN ('permiso_horas', 'cambio_turno')
       );

    _planificado := _n_lv * _jornada_horas + _n_sab * _sab_horas;
    _recorte_min := 0;
    IF _planificado > c_tope_semanal AND _n_lv > 0 THEN
      _recorte_min := CEIL(((_planificado - c_tope_semanal) * 60.0 / _n_lv) / 15.0)::int * 15;
    END IF;

    FOR _dow IN 0..6 LOOP
      _fecha := _semana_inicio + _dow;

      SELECT n.tipo_novedad
        INTO _nov_tipo
        FROM public.schedule_novedades n
       WHERE n.schedule_id = _schedule_id
         AND n.agente_id   = _agente.user_id
         AND n.fecha       = _fecha
         AND n.estado      = 'aprobado'
         AND n.es_dia_completo
         AND n.tipo_novedad NOT IN ('permiso_horas', 'cambio_turno')
       ORDER BY n.created_at DESC
       LIMIT 1;

      _forzar := false;
      _hi := NULL; _hf := NULL; _horas := 0; _alm := 0; _brk := 0; _obs := NULL;

      IF _nov_tipo IS NOT NULL THEN
        _forzar := true;
        _tipo := CASE _nov_tipo
                   WHEN 'incapacidad' THEN 'Incapacidad'
                   WHEN 'vacaciones'  THEN 'Vacaciones'
                   ELSE 'No_aplica'
                 END;
        _obs := 'Novedad: ' || CASE _nov_tipo
                   WHEN 'incapacidad'           THEN 'incapacidad'
                   WHEN 'vacaciones'            THEN 'vacaciones'
                   WHEN 'permiso_remunerado'    THEN 'permiso remunerado'
                   WHEN 'permiso_no_remunerado' THEN 'permiso no remunerado'
                   WHEN 'calamidad'             THEN 'calamidad'
                   ELSE 'otro'
                 END;
      ELSIF _dow = _dia_libre_base THEN
        _tipo := 'Descanso';
      ELSIF _dow = 5 THEN
        _tipo  := _tipo_actividad;
        _hi    := c_sab_inicio;
        _hf    := c_sab_fin;
        _horas := ROUND(_sab_horas, 2);
        _alm   := 0;
        _brk   := _duracion_break;
      ELSE
        _tipo  := _tipo_actividad;
        _hi    := _hora_inicio;
        _hf    := _hora_fin - make_interval(mins => _recorte_min);
        _horas := ROUND(_jornada_horas - _recorte_min / 60.0, 2);
        _alm   := _duracion_almuerzo;
        _brk   := 2 * _duracion_break;
      END IF;

      IF _skip_existing AND NOT _forzar THEN
        INSERT INTO public.schedule_shifts (
          schedule_id, agente_id, fecha,
          tipo_actividad, hora_inicio, hora_fin,
          horas_dia, duracion_almuerzo, duracion_breaks, observacion
        ) VALUES (
          _schedule_id, _agente.user_id, _fecha,
          _tipo, _hi, _hf, _horas, _alm, _brk, _obs
        )
        ON CONFLICT (schedule_id, agente_id, fecha) DO NOTHING;
      ELSE
        INSERT INTO public.schedule_shifts (
          schedule_id, agente_id, fecha,
          tipo_actividad, hora_inicio, hora_fin,
          horas_dia, duracion_almuerzo, duracion_breaks, observacion
        ) VALUES (
          _schedule_id, _agente.user_id, _fecha,
          _tipo, _hi, _hf, _horas, _alm, _brk, _obs
        )
        ON CONFLICT (schedule_id, agente_id, fecha) DO UPDATE
          SET tipo_actividad    = EXCLUDED.tipo_actividad,
              hora_inicio       = EXCLUDED.hora_inicio,
              hora_fin          = EXCLUDED.hora_fin,
              horas_dia         = EXCLUDED.horas_dia,
              duracion_almuerzo = EXCLUDED.duracion_almuerzo,
              duracion_breaks   = EXCLUDED.duracion_breaks,
              observacion       = EXCLUDED.observacion;
      END IF;

      GET DIAGNOSTICS _rows_affected = ROW_COUNT;
      _generados := _generados + _rows_affected;
    END LOOP;
  END LOOP;

  RETURN _generados;
END;
$$;

-- La sobrecarga de 7 parámetros delega (sin breaks)
CREATE OR REPLACE FUNCTION "public"."_generate_schedule_impl"(
  "_schedule_id" "uuid",
  "_hora_inicio" time without time zone DEFAULT '07:00:00'::time without time zone,
  "_hora_fin" time without time zone DEFAULT '18:00:00'::time without time zone,
  "_dia_libre_base" integer DEFAULT 6,
  "_duracion_almuerzo" integer DEFAULT 60,
  "_skip_existing" boolean DEFAULT true,
  "_tipo_actividad" "text" DEFAULT 'Tele'::"text"
) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  RETURN public._generate_schedule_impl(
    _schedule_id, _hora_inicio, _hora_fin, _dia_libre_base,
    _duracion_almuerzo, _skip_existing, _tipo_actividad, 0
  );
END;
$$;

CREATE OR REPLACE FUNCTION "public"."generate_schedule"(
  "_schedule_id" "uuid",
  "_hora_inicio" time without time zone,
  "_hora_fin" time without time zone,
  "_dia_libre_base" integer,
  "_duracion_almuerzo" integer,
  "_skip_existing" boolean,
  "_tipo_actividad" "text",
  "_duracion_break" integer
) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  PERFORM public.assert_schedule_manager();
  RETURN public._generate_schedule_impl(
    _schedule_id, _hora_inicio, _hora_fin, _dia_libre_base,
    _duracion_almuerzo, _skip_existing, _tipo_actividad, _duracion_break
  );
END;
$$;

REVOKE ALL ON FUNCTION public._generate_schedule_impl(uuid,time without time zone,time without time zone,integer,integer,boolean,text,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_schedule(uuid,time without time zone,time without time zone,integer,integer,boolean,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_schedule(uuid,time without time zone,time without time zone,integer,integer,boolean,text,integer) TO authenticated;
