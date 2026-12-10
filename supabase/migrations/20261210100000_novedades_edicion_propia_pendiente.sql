-- Un agente puede editar sus propias novedades mientras estén pendientes
-- (antes de que un supervisor o admin las apruebe o rechace).
-- * La política exige que la fila sea suya y siga pendiente, antes y después del cambio:
--   así no puede aprobarse a sí mismo ni tocar novedades ya resueltas.
-- * Un trigger impide que quien no es admin/supervisor cambie el horario al que pertenece,
--   la persona o quién la revisó.

CREATE POLICY "novedades_update_propia_pendiente" ON "public"."schedule_novedades"
  FOR UPDATE TO "authenticated"
  USING (
    "agente_id" = (SELECT "auth"."uid"())
    AND "estado" = 'pendiente'
  )
  WITH CHECK (
    "agente_id" = (SELECT "auth"."uid"())
    AND "estado" = 'pendiente'
  );

CREATE OR REPLACE FUNCTION "public"."novedades_proteger_campos"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
DECLARE
  _rol text;
BEGIN
  -- Sin usuario de sesión (service role, migraciones): no se restringe
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN NEW;
  END IF;

  _rol := public.get_user_role((SELECT auth.uid()));
  IF _rol IN ('admin', 'supervisor') THEN
    RETURN NEW;
  END IF;

  NEW.schedule_id  := OLD.schedule_id;
  NEW.agente_id    := OLD.agente_id;
  NEW.revisado_por := OLD.revisado_por;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_novedades_proteger_campos"
  BEFORE UPDATE ON "public"."schedule_novedades"
  FOR EACH ROW EXECUTE FUNCTION "public"."novedades_proteger_campos"();
