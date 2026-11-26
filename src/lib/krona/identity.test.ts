import { describe, expect, it } from "vitest";
import { emptyProfile, registrationError, userHandle } from "./identity";

describe("Perfiles propios", () => {
  it("deriva el @ del nombre elegido, no de una identidad predeterminada", () => {
    expect(userHandle("Sebastián Rodriguez")).toBe("@sebastianrodriguez");
    expect(userHandle("@sol_urbano")).toBe("@sol_urbano");
  });
  it("exige que el usuario escriba su descripción", () => {
    expect(registrationError("Sol", " ")).not.toBeNull();
    expect(registrationError("Sol", "Rap desde Caracas")).toBeNull();
  });
  it("no hereda fotos, enlaces o datos de otra cuenta", () => {
    const profile = emptyProfile("Sol", "Mi música");
    expect(profile).toMatchObject({
      name: "Sol",
      handle: "@sol",
      bio: "Mi música",
      city: "",
      links: { bandlab: "", spotify: "", instagram: "", youtube: "", tiktok: "" },
    });
    expect(profile.avatar).toBeUndefined();
    expect(profile.banner).toBeUndefined();
  });
});
