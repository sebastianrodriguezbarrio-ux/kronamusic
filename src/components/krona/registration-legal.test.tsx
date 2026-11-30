import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthSheet, LoginScreen } from "./cloud";

const mocks = vi.hoisted(() => ({ signUp: vi.fn(), signIn: vi.fn() }));
vi.mock("@/lib/krona/store", () => ({ useKrona: () => ({
  signUp: mocks.signUp, signIn: mocks.signIn, authReady: true, authOpen: true, setAuthOpen: vi.fn(),
}) }));
vi.mock("./ui", async original => ({
  ...await original<typeof import("./ui")>(),
  Sheet: ({ children, footer }: { children: import("react").ReactNode; footer: import("react").ReactNode }) => <div>{children}{footer}</div>,
}));
beforeEach(() => { mocks.signUp.mockReset().mockResolvedValue(null); });
afterEach(cleanup);

describe.each([ ["pantalla inicial", LoginScreen], ["menú de cuenta", AuthSheet] ] as const)("Consentimiento en %s", (_, Form) => {
  it("rechaza el registro sin las confirmaciones y las entrega por separado al crear cuenta", async () => {
    render(<Form />);
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    fireEvent.change(screen.getByLabelText("Nombre de usuario"), { target: { value: "Sol urbano" } });
    fireEvent.change(screen.getByLabelText("Tu descripción"), { target: { value: "Rap desde Caracas" } });
    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "sol@example.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "test-only-password" } });
    const submit = () => fireEvent.submit(screen.getByLabelText("Correo").closest("form") ?? document.createElement("form"));
    submit();
    expect(mocks.signUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Acepto los Términos/ }));
    submit();
    expect(mocks.signUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /He leído la Política/ }));
    submit();
    expect(mocks.signUp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /Tengo al menos 13 años/ }));
    submit();
    await waitFor(() => expect(mocks.signUp).toHaveBeenCalledWith("sol@example.test", "test-only-password", "Sol urbano", "Rap desde Caracas", null, { terms: true, privacy: true, age: true }));
  });
});