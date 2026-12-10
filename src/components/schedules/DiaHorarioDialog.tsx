// Vista rápida (pop up) del detalle de un día del horario publicado, para el agente.
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Coffee, Clock, LogIn, LogOut, Pencil, Plus, Utensils } from "lucide-react";
import {
  ACTIVIDAD_COLORS, NOVEDAD_LABELS, actividadLabel, formatHoras, horasNetasDia,
  type EstadoNovedad, type ScheduleNovedad, type ScheduleShift, type TipoActividad,
} from "@/types/schedules";
import { cn } from "@/lib/utils";

interface Props {
  /** "YYYY-MM-DD" */
  fecha: string;
  shift?: ScheduleShift;
  /** Novedades propias de ese día */
  novedades: ScheduleNovedad[];
  onSolicitar: () => void;
  /** Editar una novedad propia pendiente */
  onEditar?: (n: ScheduleNovedad) => void;
  onClose: () => void;
}

const ESTADO_CLASS: Record<EstadoNovedad, string> = {
  pendiente: "bg-yellow-100 text-yellow-800 border-yellow-300",
  aprobado:  "bg-green-100 text-green-800 border-green-300",
  rechazado: "bg-red-100 text-red-800 border-red-300",
};
const ESTADO_LABEL: Record<EstadoNovedad, string> = {
  pendiente: "Pendiente", aprobado: "Aprobada", rechazado: "Rechazada",
};

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

function sumarMin(hhmmStr: string, min: number): string {
  const [h, m] = hhmmStr.split(":").map(Number);
  const t = h * 60 + m + min;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

function FilaHora({ icon, label, valor }: { icon: React.ReactNode; label: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground" aria-hidden="true">{icon}</span>
      <span className="text-muted-foreground w-28 shrink-0">{label}</span>
      <span className="font-medium">{valor}</span>
    </div>
  );
}

function ListaNovedades({ titulo, items, onEditar }: {
  titulo: string; items: ScheduleNovedad[]; onEditar?: (n: ScheduleNovedad) => void;
}) {
  return (
    <div className="space-y-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{titulo}</h3>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">Ninguna.</p>
      ) : (
        items.map((n) => (
          <div key={n.id} className="flex flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm">
            <Badge variant="outline" className="text-xs">{NOVEDAD_LABELS[n.tipo_novedad]}</Badge>
            <span className="text-xs text-muted-foreground">
              {n.es_dia_completo
                ? "Día completo"
                : n.hora_inicio_novedad && n.hora_fin_novedad
                  ? `${hhmm(n.hora_inicio_novedad)} – ${hhmm(n.hora_fin_novedad)}${n.duracion_minutos ? ` (${n.duracion_minutos} min)` : ""}`
                  : null}
            </span>
            {n.descripcion && <span className="text-xs text-muted-foreground truncate max-w-[180px]">— {n.descripcion}</span>}
            <span className={cn("ml-auto text-xs font-medium border rounded px-1.5 py-0.5", ESTADO_CLASS[n.estado])}>
              {ESTADO_LABEL[n.estado]}
            </span>
            {onEditar && n.estado === "pendiente" && (
              <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => onEditar(n)}
                title="Editar novedad" aria-label="Editar novedad">
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default function DiaHorarioDialog({ fecha, shift, novedades, onSolicitar, onEditar, onClose }: Props) {
  const fechaLabel = new Date(fecha + "T12:00:00").toLocaleDateString("es-CO", {
    weekday: "long", day: "numeric", month: "long",
  });

  const productivo = !!shift?.hora_inicio && !!shift?.hora_fin;
  const solicitadas = novedades.filter((n) => n.estado === "pendiente");
  const aprobadas   = novedades.filter((n) => n.estado === "aprobado");
  const rechazadas  = novedades.filter((n) => n.estado === "rechazado");

  const totalTurno = shift?.horas_dia ?? 0;
  const neto = horasNetasDia(shift, novedades);
  const descuento = Math.max(0, totalTurno - neto);

  const breaks = [hhmm(shift?.hora_break_manana), hhmm(shift?.hora_break_tarde)].filter(Boolean) as string[];
  const hayBreaks = (shift?.duracion_breaks ?? 0) > 0;
  const colorClass = shift
    ? (ACTIVIDAD_COLORS[shift.tipo_actividad as TipoActividad] ?? "bg-gray-100 text-gray-700")
    : "";

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span className="capitalize">{fechaLabel}</span>
            {shift && (
              <Badge variant="outline" className={cn("text-xs border-current", colorClass)}>
                {actividadLabel(shift.tipo_actividad)}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>Detalle de tu horario publicado</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!shift ? (
            <p className="text-sm text-muted-foreground">Descanso / sin turno programado.</p>
          ) : !productivo ? (
            <p className="text-sm text-muted-foreground">
              {actividadLabel(shift.tipo_actividad)}: día sin horario de trabajo.
              {shift.observacion ? ` ${shift.observacion}` : ""}
            </p>
          ) : (
            <div className="space-y-2">
              <FilaHora icon={<LogIn className="h-4 w-4" />} label="Apertura" valor={hhmm(shift.hora_inicio)} />
              <FilaHora
                icon={<Utensils className="h-4 w-4" />}
                label="Almuerzo"
                valor={
                  shift.duracion_almuerzo > 0
                    ? shift.hora_almuerzo
                      ? `${hhmm(shift.hora_almuerzo)} – ${sumarMin(hhmm(shift.hora_almuerzo)!, shift.duracion_almuerzo)} (${shift.duracion_almuerzo} min)`
                      : `${shift.duracion_almuerzo} min (sin hora definida)`
                    : "Sin almuerzo"
                }
              />
              {hayBreaks && (
                <FilaHora
                  icon={<Coffee className="h-4 w-4" />}
                  label="Breaks"
                  valor={
                    breaks.length > 0
                      ? breaks.map((b) => `${b} – ${sumarMin(b, 15)}`).join(" · ")
                      : `${shift.duracion_breaks} min (sin hora definida)`
                  }
                />
              )}
              <FilaHora icon={<LogOut className="h-4 w-4" />} label="Cierre" valor={hhmm(shift.hora_fin)} />
            </div>
          )}

          <Separator />

          <ListaNovedades titulo="Novedades solicitadas (pendientes)" items={solicitadas} onEditar={onEditar} />
          <ListaNovedades titulo="Novedades aprobadas" items={aprobadas} />
          {rechazadas.length > 0 && <ListaNovedades titulo="Novedades rechazadas" items={rechazadas} />}

          <Separator />

          <div className="space-y-1 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground">Horas del turno</span>
              <span className="ml-auto font-medium">{formatHoras(totalTurno)}</span>
            </div>
            {descuento > 0 && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="w-4" />
                <span>Descuento por novedades aprobadas</span>
                <span className="ml-auto">− {formatHoras(descuento)}</span>
              </div>
            )}
            <div className="flex items-center gap-2 font-semibold">
              <span className="w-4" />
              <span>Total de horas</span>
              <span className="ml-auto">{formatHoras(neto)}</span>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose}>Cerrar</Button>
          <Button onClick={onSolicitar} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Solicitar novedad
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
