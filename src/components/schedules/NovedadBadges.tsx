// Etiquetas de novedades aprobadas de un día: día completo en rojo, por horas en naranja,
// informativas (cambio de turno) en azul. Se usan en la grilla y en Mi Horario.
import { cn } from "@/lib/utils";
import { NOVEDAD_LABELS, type ScheduleNovedad } from "@/types/schedules";
import { Clock, ClipboardCheck } from "lucide-react";

export default function NovedadBadges({ novedades, className }: { novedades: ScheduleNovedad[]; className?: string }) {
  return (
    <>
      {novedades.map((n) => {
        const rango = n.hora_inicio_novedad && n.hora_fin_novedad
          ? `${n.hora_inicio_novedad.slice(0, 5)}–${n.hora_fin_novedad.slice(0, 5)}`
          : "";
        const texto = n.es_dia_completo ? "día completo" : rango;
        const clase = n.tipo_novedad === "cambio_turno"
          ? "bg-sky-100 text-sky-800"
          : n.es_dia_completo
            ? "bg-rose-100 text-rose-800"
            : "bg-orange-100 text-orange-700";
        return (
          <span
            key={n.id}
            title={`Novedad aprobada: ${NOVEDAD_LABELS[n.tipo_novedad]}${n.descripcion ? ` — ${n.descripcion}` : ""}`}
            className={cn("flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-medium truncate", clase, className)}
          >
            {n.es_dia_completo ? <ClipboardCheck className="h-2.5 w-2.5 shrink-0" /> : <Clock className="h-2.5 w-2.5 shrink-0" />}
            {NOVEDAD_LABELS[n.tipo_novedad]}{texto ? ` · ${texto}` : ""}
          </span>
        );
      })}
    </>
  );
}
