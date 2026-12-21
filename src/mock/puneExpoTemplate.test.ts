/**
 * The "Pune Expo" template: the printed visitor feedback form, in the same order and wording, that works as an emailed
 * form (numbered questions, contract-valid) and whose answers read well for the Development Team.
 */
import { describe, expect, it } from "vitest";
import { endpoints } from "@/lib/contract/endpoints";
import { buildResponses } from "@/lib/devteam/responses";
import { FormFieldMeta } from "@/lib/schemas";
import { checkAnswer } from "./answers";
import { buildEventForm } from "./eventForm";
import { buildProductionSeed } from "./productionSeed";
import { PUNE_EXPO_TITLE } from "./puneExpoTemplate";
import { buildSeed } from "./seed";
import { deckSlides, slideOptions } from "./util";

function puneExpo() {
  const d = buildSeed();
  const deck = d.decks.find((x) => x.is_template && x.title === PUNE_EXPO_TITLE)!;
  return { d, deck, slides: deckSlides(d, deck.id) };
}

describe("the Pune Expo template", () => {
  it("is a self-paced feedback template named Pune Expo, listed after the two existing templates", () => {
    const { d, deck } = puneExpo();
    expect(deck).toMatchObject({ title: "Pune Expo", template_category: "feedback", default_pace_mode: "audience" });
    const templates = d.decks.filter((x) => x.is_template);
    expect(templates.map((x) => x.title)).toEqual([
      "Standard CBP Trainer Feedback",
      "Quiz template: Effective Communication",
      "Pune Expo",
    ]);
    // the emailed form on Vercel takes "the first feedback template": it must stay the standard one
    expect(d.decks.find((x) => x.is_template && x.template_category === "feedback")!.title).toBe(
      "Standard CBP Trainer Feedback",
    );
  });

  it("asks the printed questions, in the printed order and wording", () => {
    const { d, slides } = puneExpo();
    expect(slides.map((s) => [s.type, s.title])).toEqual([
      ["quick_form", "Your details"],
      ["multiple_choice", "What was your primary reason for visiting the Defence Expo?"],
      ["multiple_choice", "How did you hear about the Defence Expo?"],
      ["multiple_choice", "How would you rate your overall experience at the Defence Expo?"],
      ["open_ended", "Any suggestions or feedback?"],
    ]);
    const labels = (i: number) => slideOptions(d, slides[i]!.id).map((o) => o.label);
    expect(labels(0)).toEqual(["Name", "Company Name", "Contact Number", "Email"]);
    expect(labels(1)).toEqual(["Business Development", "Finding Suppliers", "Networking", "Research", "Other"]);
    expect(labels(2)).toEqual(["Social Media", "Word of Mouth", "Radio", "Hoardings", "Newspaper", "Other"]);
    expect(labels(3)).toEqual(["1 – Poor", "2 – Fair", "3 – Good", "4 – Very Good", "5 – Excellent"]);
  });

  it("gives the three tick-box questions one answer each, and requires Name, the three choices and nothing else", () => {
    const { d, slides } = puneExpo();
    for (const i of [1, 2, 3]) expect(slides[i]!.settings).toMatchObject({ required: true, multi_select: false });
    expect(slides[4]!.settings).toMatchObject({ required: false });
    const fields = slideOptions(d, slides[0]!.id).map((o) => FormFieldMeta.parse(o.meta));
    expect(fields.map((f) => [f.field_type, f.required])).toEqual([
      ["text", true],
      ["text", false],
      ["text", false],
      ["email", false],
    ]);
  });

  it("becomes a valid emailed form with five numbered questions", () => {
    const { d, deck } = puneExpo();
    const form = buildEventForm(d, d.programs[0]!, deck, 3172);
    expect(endpoints.eventFeedbackForm.response.safeParse(form).success).toBe(true);
    expect(form.title).toBe("Pune Expo");
    expect(form.screens.map((s) => s.question_id)).toEqual([1, 2, 3, 4, 5]);
    expect(form.screens.map((s) => s.required)).toEqual([true, true, true, true, false]);
  });

  it("reads well when a visitor's answers go to the Development Team", () => {
    const { d, deck, slides } = puneExpo();
    const form = buildEventForm(d, d.programs[0]!, deck, 3172);
    const pick = (slideIndex: number, label: string) => ({
      option_ids: [slideOptions(d, slides[slideIndex]!.id).find((o) => o.label === label)!.id],
    });
    const fieldId = (label: string) => slideOptions(d, slides[0]!.id).find((o) => o.label === label)!.id;
    const raw = [
      {
        fields: {
          [fieldId("Name")]: "Asha Rao",
          [fieldId("Company Name")]: "Rao Tools",
          [fieldId("Email")]: "asha@rao.example",
        },
      },
      pick(1, "Finding Suppliers"),
      pick(2, "Hoardings"),
      pick(3, "4 – Very Good"),
      { text: "More parking, please." },
    ];
    const answers: Record<string, Record<string, unknown>> = {};
    slides.forEach((slide, i) => {
      const checked = checkAnswer(slide, slideOptions(d, slide.id), raw[i]);
      expect(checked.ok, slide.title).toBe(true);
      if (checked.ok) answers[slide.id] = checked.answer;
    });
    const out = buildResponses(form, answers);
    expect(out.map((r) => r.question_id)).toEqual([1, 2, 3, 4, 5]);
    expect(out[0]!.answer).toBe("Name: Asha Rao; Company Name: Rao Tools; Email: asha@rao.example");
    expect(out.slice(1).map((r) => r.answer)).toEqual([
      "Finding Suppliers",
      "Hoardings",
      "4 – Very Good",
      "More parking, please.",
    ]);
  });

  it("refuses an email address that is not one, and a name-only details page is fine", () => {
    const { d, slides } = puneExpo();
    const opts = slideOptions(d, slides[0]!.id);
    const id = (l: string) => opts.find((o) => o.label === l)!.id;
    expect(checkAnswer(slides[0]!, opts, { fields: { [id("Name")]: "Asha", [id("Email")]: "not-an-email" } }).ok).toBe(
      false,
    );
    expect(checkAnswer(slides[0]!, opts, { fields: { [id("Name")]: "Asha" } }).ok).toBe(true);
  });

  it("is in a new real installation too, as the third starting template", () => {
    const d = buildProductionSeed({
      name: "Test Admin",
      email: "admin@example.com",
      password: "a-long-first-password",
    });
    expect(d.decks.filter((x) => x.is_template).map((x) => x.title)).toContain("Pune Expo");
    const deck = d.decks.find((x) => x.title === "Pune Expo")!;
    expect(d.slides.filter((s) => s.deck_id === deck.id)).toHaveLength(5);
    const slideIds = new Set(d.slides.filter((s) => s.deck_id === deck.id).map((s) => s.id));
    expect(d.slide_options.filter((o) => slideIds.has(o.slide_id)).length).toBe(4 + 5 + 6 + 5);
  });
});
