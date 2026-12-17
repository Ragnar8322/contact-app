// Celda individual de la grilla: muestra hora inicio-fin, tipo, almuerzo y novedades.
// v2: renderiza sub-bloques de almuerzo (variable) y bloque de novedad por horas.
import { cn } from "@/lib/utils";
import {
  ACTIVIDAD_COLORS, TipoActividad, ScheduleShift, ScheduleNovedad,
  NOVEDAD_LABELS, actividadLabel, horasNetasDia,
} from "@/types/schedules";
import NovedadBadges from "./NovedadBadges";
import { Utensils, Clock, Coffee, ClipboardCheck } from "lucide-react";

interface Props {
  shift?: ScheduleShift;
  editable?: boolean;
  /** Novedades APROBADAS de esa persona en ese día (antes, durante o después de publicar el horario). */
  novedades?: ScheduleNovedad[];
  onClick?: (shift?: ScheduleShift) => void;
  /** Agente y día de la celda, para lectores de pantalla (p. ej. "Ana Pérez, lunes 16 mar") */
  label?: string;
}

/** Botón cuando la celda es editable (Tab + Enter/Espacio); div cuando es solo lectura. */
function CellShell({ editable, label, onActivate, className, children }: {
  editable: boolean;
  label: string;
  onActivate: () => void;
  className: string;
  children: React.ReactNode;
}) {
  if (!editable) return <div className={className}>{children}</div>;
  return (
    <button
      type="button"
      onClick={onActivate}
      aria-label={label}
      className={cn(
        className,
        "w-full text-left cursor-pointer transition-[opacity,transform] duration-100 hover:opacity-80 active:scale-[0.97]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        "motion-reduce:transition-none motion-reduce:active:scale-100"
      )}
    >
      {children}
    </button>
  );
}

export default function TurnoCell({ shift, editable = false, novedades = [], onClick, label = "" }: Props) {
  const hayNovedades = novedades.length > 0;

  if (!shift) {
    return (
      <CellShell
        editable={editable}
        label={`Asignar turno: ${label}`}
        onActivate={() => onClick?.(undefined)}
        className={cn(
          "flex items-center justify-center rounded-md text-xs",
          hayNovedades
            ? "min-h-16 flex-col gap-0.5 px-2 py-1 border bg-muted/40"
            : "h-16 border border-dashed text-muted-foreground",
          editable && "justify-center text-center hover:bg-accent"
        )}
      >
        {hayNovedades ? (
          <NovedadBadges novedades={novedades} />
        ) : editable ? "+ Asignar" : "—"}
      </CellShell>
    );
  }

  const colorClass = ACTIVIDAD_COLORS[shift.tipo_actividad as TipoActividad];
  if (colorClass === undefined && import.meta.env.DEV) {
    console.warn(
      `[TurnoCell] tipo_actividad desconocido: "${shift.tipo_actividad}". Agregar a ACTIVIDAD_COLORS.`
    );
  }

  // Compatibilidad: permisos por horas guardados solo como observación ("Permiso 10:00–11:00")
  const novedadObservacion = !hayNovedades && shift.observacion?.startsWith("Permiso ")
    ? shift.observacion.replace("Permiso ", "")
    : "";

  // Horas netas: descuenta las novedades aprobadas (día completo => 0)
  const horasNetas = hayNovedades ? horasNetasDia(shift, novedades) : (shift.horas_dia ?? 0);

  // Novedad de día completo: la celda se muestra como novedad (legible y del mismo alto que las demás);
  // el turno original queda como una línea tachada.
  const novedadDia = novedades.find((n) => n.es_dia_completo && n.tipo_novedad !== "cambio_turno");
  if (novedadDia) {
    const otras = novedades.filter((n) => n.id !== novedadDia.id);
    return (
      <CellShell
        editable={editable}
        label={`Editar turno: ${label}, ${NOVEDAD_LABELS[novedadDia.tipo_novedad]} (novedad aprobada)`}
        onActivate={() => onClick?.(shift)}
        className="flex min-h-16 flex-col justify-start gap-0.5 rounded-md border border-rose-300 bg-rose-100 px-2 py-1 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100"
      >
        <span
          className="flex items-center gap-1 font-semibold truncate"
          title={`Novedad aprobada: ${NOVEDAD_LABELS[novedadDia.tipo_novedad]}${novedadDia.descripcion ? ` — ${novedadDia.descripcion}` : ""}`}
        >
          <ClipboardCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
          {NOVEDAD_LABELS[novedadDia.tipo_novedad]}
        </span>
        <span className="text-[11px]">Día completo</span>
        {shift.hora_inicio && shift.hora_fin && (
          <span className="text-[11px] line-through opacity-75 truncate">
            {actividadLabel(shift.tipo_actividad)} {shift.hora_inicio.slice(0, 5)}–{shift.hora_fin.slice(0, 5)}
          </span>
        )}
        {otras.length > 0 && <NovedadBadges novedades={otras} />}
        <span className="mt-auto font-medium">
          {shift.horas_dia != null && shift.horas_dia > 0 && (
            <span className="line-through opacity-70 mr-1">{shift.horas_dia}h</span>
          )}
          0h
        </span>
      </CellShell>
    );
  }

  return (
    <CellShell
      editable={editable}
      label={`Editar turno: ${label}, ${actividadLabel(shift.tipo_actividad)}`}
      onActivate={() => onClick?.(shift)}
      className={cn(
        "flex min-h-16 flex-col justify-start rounded-md px-2 py-1 text-xs gap-0.5",
        colorClass ?? "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
      )}
    >
      {/* Actividad + horas */}
      <span className="font-semibold truncate">{actividadLabel(shift.tipo_actividad)}</span>
      {shift.hora_inicio && shift.hora_fin && (
        <span className="opacity-90">
          {shift.hora_inicio.slice(0, 5)} – {shift.hora_fin.slice(0, 5)}
        </span>
      )}

      {/* Almuerzo variable */}
      {shift.hora_almuerzo && shift.duracion_almuerzo > 0 && (
        <span className="flex items-center gap-0.5 opacity-90 text-[11px]">
          <Utensils className="h-2.5 w-2.5 shrink-0" />
          {shift.hora_almuerzo.slice(0, 5)} ({shift.duracion_almuerzo}m)
        </span>
      )}

      {/* Breaks (pausas) */}
      {shift.duracion_breaks > 0 && (
        <span className="flex items-center gap-0.5 opacity-90 text-[11px]">
          <Coffee className="h-2.5 w-2.5 shrink-0" />
          {[shift.hora_break_manana, shift.hora_break_tarde].filter(Boolean).length > 0
            ? `Break ${[shift.hora_break_manana, shift.hora_break_tarde].filter(Boolean).map((h) => h!.slice(0, 5)).join(" · ")}`
            : `Breaks ${shift.duracion_breaks}m`}
        </span>
      )}

      {/* Novedades aprobadas del día */}
      {hayNovedades && <NovedadBadges novedades={novedades} />}
      {novedadObservacion && (
        <span className="flex items-center gap-0.5 text-[10px] bg-orange-100 text-orange-700 rounded px-1 py-0.5 truncate">
          <Clock className="h-2.5 w-2.5 shrink-0" />
          Permiso {novedadObservacion}
        </span>
      )}

      {shift.horas_dia != null && shift.horas_dia > 0 && (
        <span className="opacity-90 mt-auto">
          {horasNetas !== shift.horas_dia && (
            <span className="line-through opacity-70 mr-1">{shift.horas_dia}h</span>
          )}
          {Math.round(horasNetas * 100) / 100}h
        </span>
      )}
    </CellShell>
  );
}
