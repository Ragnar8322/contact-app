// ============================================================
// MÓDULO HORARIOS — Tipos e interfaces TypeScript
// No importa nada de módulos externos para no romper el build.
// ============================================================

import type { RoleName } from "@/contexts/AuthContext";

// ------------------------------------------------------------
// Actividades (columnas de la malla real CCB)
// ------------------------------------------------------------
export type TipoActividad =
  | "GAP"
  | "Tele"
  | "Calidad"
  | "Apoyo"
  | "VIP"
  | "Descanso"
  | "Vacaciones"
  | "Incapacidad"
  | "No_aplica";

export type EstadoSchedule = "borrador" | "publicado";

export type TipoNovedad =
  | "incapacidad"
  | "permiso_remunerado"
  | "permiso_no_remunerado"
  | "permiso_horas"
  | "vacaciones"
  | "calamidad"
  | "cambio_turno"
  | "otro";

export type EstadoNovedad = "pendiente" | "aprobado" | "rechazado";

// ------------------------------------------------------------
// shift_types
// ------------------------------------------------------------
export interface ShiftType {
  id: number;
  campana_id: string;
  nombre: string;
  hora_inicio: string;   // "HH:MM"
  hora_fin: string;      // "HH:MM"
  color: string;
  activo: boolean;
  created_at: string;
}

// ------------------------------------------------------------
// schedules (semana × campaña)
// ------------------------------------------------------------
export interface Schedule {
  id: string;
  campana_id: string;
  semana_inicio: string;  // "YYYY-MM-DD" (lunes)
  semana_fin: string;     // "YYYY-MM-DD" (domingo)
  estado: EstadoSchedule;
  creado_por: string | null;
  created_at: string;
  updated_at: string;
}

// ------------------------------------------------------------
// schedule_shifts (turno por agente × día)
// ------------------------------------------------------------
export interface ScheduleShift {
  id: string;
  schedule_id: string;
  agente_id: string;
  fecha: string;           // "YYYY-MM-DD"
  shift_type_id: number | null;
  hora_inicio: string | null;    // "HH:MM"
  hora_fin: string | null;       // "HH:MM"
  hora_almuerzo: string | null;  // "HH:MM"
  duracion_almuerzo: number;     // minutos
  duracion_breaks: number;       // minutos totales de break (0 = sin breaks)
  hora_break_manana: string | null;  // "HH:MM" inicio del break (15 min)
  hora_break_tarde: string | null;   // "HH:MM" inicio del break (15 min)
  tipo_actividad: TipoActividad;
  horas_dia: number | null;
  observacion: string | null;
  created_at: string;
  updated_at: string;
  // join opcional con profiles
  agente?: {
    nombre: string;
    user_id: string;
  };
}

// ------------------------------------------------------------
// schedule_novedades
// ------------------------------------------------------------
export interface ScheduleNovedad {
  id: string;
  schedule_id: string;
  agente_id: string;
  fecha: string;
  tipo_novedad: TipoNovedad;
  descripcion: string | null;
  estado: EstadoNovedad;
  revisado_por: string | null;
  // Campos para novedades parciales por horas (bloques de 15 min)
  hora_inicio_novedad: string | null;  // "HH:MM"
  hora_fin_novedad:    string | null;  // "HH:MM"
  duracion_minutos:    number | null;
  es_dia_completo:     boolean;
  created_at: string;
  updated_at: string;
  // join opcional con profiles (panel de aprobaciones)
  agente?: { nombre: string; user_id: string };
}

// ------------------------------------------------------------
// Payloads para mutaciones (Fases 5+)
// ------------------------------------------------------------
export interface CreateSchedulePayload {
  campana_id: string;
  semana_inicio: string;
  semana_fin: string;
}

export interface UpsertShiftPayload {
  schedule_id: string;
  agente_id: string;
  fecha: string;
  shift_type_id?: number;
  hora_inicio?: string;
  hora_fin?: string;
  hora_almuerzo?: string;
  duracion_almuerzo?: number;
  duracion_breaks?: number;
  hora_break_manana?: string | null;
  hora_break_tarde?: string | null;
  tipo_actividad?: TipoActividad;
  horas_dia?: number;
  observacion?: string;
}

export interface CreateNovedadPayload {
  schedule_id: string;
  agente_id: string;
  fecha: string;
  tipo_novedad: TipoNovedad;
  descripcion?: string;
  es_dia_completo: boolean;
  hora_inicio_novedad?: string | null;
  hora_fin_novedad?: string | null;
  /** Solo admin/supervisor: registro manual con estado definido. Por defecto "pendiente". */
  estado?: EstadoNovedad;
}

// ------------------------------------------------------------
// Helpers de UI
// ------------------------------------------------------------

/** Retorna true si el rol puede gestionar el módulo completo */
export function canManageSchedules(roles: RoleName[]): boolean {
  return roles.some(r => (["admin", "supervisor", "gerente"] as RoleName[]).includes(r));
}

/** Retorna true si el rol solo puede ver su propio turno */
export function isAgentView(roles: RoleName[]): boolean {
  return roles.includes("agent") && !canManageSchedules(roles);
}

/** Semana ISO: dado un Date, retorna el lunes de esa semana */
export function getWeekStart(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // lunes como inicio
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Dado un lunes, retorna el domingo de esa semana */
export function getWeekEnd(monday: Date): Date {
  const d = new Date(monday);
  d.setDate(d.getDate() + 6);
  return d;
}

/** Formatea Date → "YYYY-MM-DD" en hora local (toISOString usaría UTC y podría correr el día) */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Convierte horas decimales (8.5) → "8h 30min" */
export function formatHoras(horas: number | null | undefined): string {
  if (horas == null) return "—";
  const h = Math.floor(horas);
  const m = Math.round((horas - h) * 60);
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

/** Horas netas del día: horas del turno menos las novedades aprobadas (día completo => 0). */
export function horasNetasDia(shift: ScheduleShift | undefined, novedades: ScheduleNovedad[]): number {
  const base = shift?.horas_dia ?? 0;
  if (base <= 0) return 0;
  const aprobadas = novedades.filter((n) => n.estado === "aprobado" && n.tipo_novedad !== "cambio_turno");
  if (aprobadas.some((n) => n.es_dia_completo)) return 0;
  const restar = aprobadas.reduce((acc, n) => acc + (n.duracion_minutos ?? 0) / 60, 0);
  return Math.max(0, base - restar);
}

/** Color de badge según tipo actividad */
export const ACTIVIDAD_COLORS: Record<TipoActividad, string> = {
  GAP:          "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  Tele:         "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200",
  Calidad:      "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  Apoyo:        "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200",
  VIP:          "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  Descanso:     "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
  Vacaciones:   "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
  Incapacidad:  "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  No_aplica:    "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

/** Texto visible para cada tipo de actividad (el valor guardado puede tener "_") */
export const ACTIVIDAD_LABELS: Record<TipoActividad, string> = {
  GAP:         "GAP",
  Tele:        "Tele",
  Calidad:     "Calidad",
  Apoyo:       "Apoyo",
  VIP:         "VIP",
  Descanso:    "Descanso",
  Vacaciones:  "Vacaciones",
  Incapacidad: "Incapacidad",
  No_aplica:   "No aplica",
};

export function actividadLabel(tipo: string | null | undefined): string {
  if (!tipo) return "—";
  return ACTIVIDAD_LABELS[tipo as TipoActividad] ?? tipo.replace(/_/g, " ");
}

/** Label legible para tipo novedad */
export const NOVEDAD_LABELS: Record<TipoNovedad, string> = {
  incapacidad:            "Incapacidad",
  permiso_remunerado:     "Permiso remunerado",
  permiso_no_remunerado:  "Permiso no remunerado",
  permiso_horas:          "Permiso por horas",
  vacaciones:             "Vacaciones",
  calamidad:              "Calamidad",
  cambio_turno:           "Cambio de turno",
  otro:                   "Otro",
};

/** Tipos de novedad que siempre son día completo */
export const NOVEDADES_DIA_COMPLETO: TipoNovedad[] = [
  "incapacidad", "vacaciones", "calamidad",
];

/** Genera opciones de tiempo en bloques de 15 min para un rango dado */
export function generarOpcionesHora(
  inicio = "07:00",
  fin = "18:00"
): string[] {
  const opciones: string[] = [];
  const [ih, im] = inicio.split(":").map(Number);
  const [fh, fm] = fin.split(":").map(Number);
  let minutos = ih * 60 + im;
  const maxMinutos = fh * 60 + fm;
  while (minutos <= maxMinutos) {
    const h = String(Math.floor(minutos / 60)).padStart(2, "0");
    const m = String(minutos % 60).padStart(2, "0");
    opciones.push(`${h}:${m}`);
    minutos += 15;
  }
  return opciones;
}
