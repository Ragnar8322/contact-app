import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DiaHorarioDialog from "@/components/schedules/DiaHorarioDialog";
import { horasNetasDia, type ScheduleNovedad, type ScheduleShift } from "@/types/schedules";

const turno = {
  id: "t1", schedule_id: "s1", agente_id: "a1", fecha: "2026-11-30", shift_type_id: null,
  hora_inicio: "07:30:00", hora_fin: "16:30:00", hora_almuerzo: "12:00:00", duracion_almuerzo: 60,
  duracion_breaks: 30, hora_break_manana: "09:30:00", hora_break_tarde: "15:00:00",
  tipo_actividad: "Tele", horas_dia: 7.5, observacion: null, created_at: "", updated_at: "",
} as unknown as ScheduleShift;

const nov = (over: Partial<ScheduleNovedad>): ScheduleNovedad => ({
  id: "n1", schedule_id: "s1", agente_id: "a1", fecha: "2026-11-30", tipo_novedad: "permiso_horas",
  descripcion: null, estado: "pendiente", revisado_por: null, hora_inicio_novedad: "10:00:00",
  hora_fin_novedad: "11:00:00", duracion_minutos: 60, es_dia_completo: false, created_at: "", updated_at: "",
  ...over,
});

describe("DiaHorarioDialog", () => {
  it("muestra apertura, almuerzo, breaks, cierre y total", () => {
    render(<DiaHorarioDialog fecha="2026-11-30" shift={turno} novedades={[]} onSolicitar={() => {}} onClose={() => {}} />);
    expect(screen.getByText("07:30")).toBeInTheDocument();
    expect(screen.getByText("12:00 – 13:00 (60 min)")).toBeInTheDocument();
    expect(screen.getByText("09:30 – 09:45 · 15:00 – 15:15")).toBeInTheDocument();
    expect(screen.getByText("16:30")).toBeInTheDocument();
    expect(screen.getByText("Total de horas").nextSibling).toHaveTextContent("7h 30min");
  });

  it("separa novedades solicitadas y aprobadas y descuenta solo las aprobadas", () => {
    const novedades = [
      nov({ id: "p", estado: "pendiente", tipo_novedad: "otro", duracion_minutos: 120 }),
      nov({ id: "a", estado: "aprobado" }),
    ];
    expect(horasNetasDia(turno, novedades)).toBe(6.5);
    render(<DiaHorarioDialog fecha="2026-11-30" shift={turno} novedades={novedades} onSolicitar={() => {}} onClose={() => {}} />);
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
    expect(screen.getByText("Aprobada")).toBeInTheDocument();
    expect(screen.getByText("Total de horas").nextSibling).toHaveTextContent("6h 30min");
  });

  it("una novedad aprobada de día completo deja el total en 0", () => {
    expect(horasNetasDia(turno, [nov({ estado: "aprobado", es_dia_completo: true, tipo_novedad: "incapacidad" })])).toBe(0);
  });

  it("el botón Solicitar novedad avisa", async () => {
    const onSolicitar = vi.fn();
    render(<DiaHorarioDialog fecha="2026-11-30" shift={turno} novedades={[]} onSolicitar={onSolicitar} onClose={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: /Solicitar novedad/ }));
    expect(onSolicitar).toHaveBeenCalled();
  });

  it("sin turno indica descanso", () => {
    render(<DiaHorarioDialog fecha="2026-12-06" novedades={[]} onSolicitar={() => {}} onClose={() => {}} />);
    expect(screen.getByText(/Descanso \/ sin turno/)).toBeInTheDocument();
  });
});
