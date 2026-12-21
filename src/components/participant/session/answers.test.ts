/**
 * The quick form on a phone (Pune Expo "Your details"): what the visitor typed is cleaned, and a missing name or a
 * mistyped email stops them there with a clear message, rather than the details being refused later by the server.
 */
import { describe, expect, it } from "vitest";
import type { ParticipantSlide } from "@/lib/schemas";
import { finishAnswer } from "./answers";

const field = (id: string, label: string, field_type: string, required: boolean) => ({
  id,
  position: 0,
  label,
  image_url: null,
  kind: "form_field" as const,
  meta: { field_type, required, choices: [], placeholder: "" },
});

const slide = {
  id: "s",
  position: 0,
  type: "quick_form",
  title: "Your details",
  description: null,
  image_url: null,
  layout: "default",
  settings: { required: true },
  time_limit_sec: null,
  options: [
    field("name", "Name", "text", true),
    field("co", "Company Name", "text", false),
    field("mail", "Email", "email", false),
  ],
} as unknown as ParticipantSlide;

describe("quick form answers", () => {
  it("keeps what was typed, trimmed, and drops empty fields", () => {
    expect(finishAnswer(slide, { fields: { name: "  Asha Rao ", co: "   ", mail: "asha@rao.example " } })).toEqual({
      answer: { fields: { name: "Asha Rao", mail: "asha@rao.example" } },
    });
  });

  it("asks for the required name, also when only spaces were typed", () => {
    expect(finishAnswer(slide, { fields: { co: "Rao Tools" } })).toEqual({ problem: "Name: Required" });
    expect(finishAnswer(slide, { fields: { name: "   " } })).toEqual({ problem: "Name: Required" });
  });

  it("stops on an email address that is not one, and accepts an empty optional email", () => {
    expect(finishAnswer(slide, { fields: { name: "Asha", mail: "not-an-email" } })).toEqual({
      problem: "Email: Enter a valid email address",
    });
    expect(finishAnswer(slide, { fields: { name: "Asha", mail: "asha@rao" } })).toHaveProperty("problem");
    expect(finishAnswer(slide, { fields: { name: "Asha" } })).toEqual({ answer: { fields: { name: "Asha" } } });
  });
});
