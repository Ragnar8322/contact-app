import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import TurnoCell from "@/components/schedules/TurnoCell";
import type { ScheduleNovedad, ScheduleShift } from "@/types/schedules";

const turno = {
  id: "t1", schedule_id: "s1", agente_id: "a1", fecha: "2026-12-16", shift_type_id: null,
  hora_inicio: "07:30:00", hora_fin: "16:30:00", hora_almuerzo: null, duracion_almuerzo: 60,
  duracion_breaks: 0, hora_break_manana: null, hora_break_tarde: null,
  tipo_actividad: "Tele", horas_dia: 8, observacion: null, created_at: "", updated_at: "",
} as unknown as ScheduleShift;

const nov = (over: Partial<ScheduleNovedad>): ScheduleNovedad => ({
  id: "n1", schedule_id: "s1", agente_id: "a1", fecha: "2026-12-16", tipo_novedad: "permiso_horas",
  descripcion: null, estado: "aprobado", revisado_por: "u2", hora_inicio_novedad: "10:00:00",
  hora_fin_novedad: "11:00:00", duracion_minutos: 60, es_dia_completo: false, created_at: "", updated_at: "",
  ...over,
});

describe("TurnoCell con novedades aprobadas", () => {
  it("muestra el permiso por horas y descuenta las horas del turno", () => {
    render(<TurnoCell shift={turno} novedades={[nov({})]} />);
    expect(screen.getByText(/Permiso por horas · 10:00–11:00/)).toBeInTheDocument();
    expect(screen.getByText("8h")).toHaveClass("line-through");
    expect(screen.getByText(/7h$/)).toBeInTheDocument();
  });

  it("una novedad de día completo se ve sobre el turno y deja las horas en 0", () => {
    render(<TurnoCell shift={turno} novedades={[nov({ tipo_novedad: "incapacidad", es_dia_completo: true, hora_inicio_novedad: null, hora_fin_novedad: null })]} />);
    expect(screen.getByText("Incapacidad")).toBeInTheDocument();
    expect(screen.getByText("Día completo")).toBeInTheDocument();
    // El turno original queda tachado y las horas en 0
    expect(screen.getByText(/Tele 07:30–16:30/)).toHaveClass("line-through");
    expect(screen.getByText(/0h$/)).toBeInTheDocument();
  });

  it("un día sin turno también muestra la novedad aprobada", () => {
    render(<TurnoCell novedades={[nov({ tipo_novedad: "vacaciones", es_dia_completo: true })]} />);
    expect(screen.getByText(/Vacaciones · día completo/)).toBeInTheDocument();
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("sin novedades no cambia nada", () => {
    render(<TurnoCell shift={turno} />);
    expect(screen.getByText("8h")).not.toHaveClass("line-through");
  });
});
