"use client";

import { useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { SelectField, TextAreaField, TextField, Toggle } from "@/components/ui/Field";
import { QUIZ_COLOR_CLASSES, QUIZ_SHAPE_LABEL, QuizShape } from "@/components/slides/QuizShape";
import { SlideFrame } from "@/components/slides/SlideFrame";
import { QUIZ_COLORS, QUIZ_SHAPES } from "@/lib/schemas/slides";
import { cn } from "@/lib/cn";

const SWATCHES = [
  { name: "brand", stops: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] },
  { name: "navy", stops: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] },
  { name: "green", stops: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] },
  { name: "amber", stops: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] },
  { name: "ink", stops: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] },
];

export function DesignSystem() {
  const [toggle, setToggle] = useState(true);
  const [confirm, setConfirm] = useState(false);
  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <div>
        <Logo />
        <h1 className="mt-4 text-3xl font-bold text-navy-900">Design system</h1>
        <p className="text-ink-500">Bricolage Grotesque for headings, Outfit for body text.</p>
      </div>

      <Card>
        <CardHeader
          title="Colours"
          description="MCCIA: blue #146CAA, deep blue #003961, green #18AB56 (amber only for warnings)"
        />
        <div className="space-y-3 p-5">
          {SWATCHES.map((s) => (
            <div key={s.name} className="flex flex-wrap items-center gap-1">
              <span className="w-14 text-sm font-medium">{s.name}</span>
              {s.stops.map((n) => (
                <span
                  key={n}
                  title={`${s.name}-${n}`}
                  className="h-9 w-14 rounded"
                  style={{ background: `var(--color-${s.name}-${n})` }}
                />
              ))}
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader title="Buttons and badges" />
        <div className="flex flex-wrap items-center gap-3 p-5">
          <Button>Primary</Button>
          <Button variant="navy">Navy</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Delete slide
          </Button>
          <Button loading>Saving</Button>
          <Button size="lg">Large</Button>
          <Badge>neutral</Badge>
          <Badge tone="green">live</Badge>
          <Badge tone="amber">walk-in</Badge>
          <Badge tone="navy">self-paced</Badge>
          <Badge tone="danger">revoked</Badge>
        </div>
      </Card>

      <Card>
        <CardHeader title="Form fields" />
        <div className="grid gap-5 p-5 md:grid-cols-2">
          <TextField label="Company name" placeholder="ABC Pvt Ltd" required />
          <TextField label="Mobile number" hint="10 digits, +91 is optional" inputMode="tel" />
          <TextField label="Email" error="Enter a valid email address" defaultValue="hr@abc" />
          <SelectField label="Delivery mode" defaultValue="in_person">
            <option value="in_person">In person</option>
            <option value="online">Online</option>
          </SelectField>
          <TextAreaField label="Speaker notes" placeholder="Notes only you can see" />
          <div className="space-y-4">
            <Toggle
              label="Allow walk-ins"
              hint="People not on the registration list can join with the code"
              checked={toggle}
              onChange={setToggle}
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="States" />
        <div className="grid gap-5 p-5 md:grid-cols-3">
          <div className="space-y-2">
            <Skeleton className="w-3/4" />
            <Skeleton className="w-1/2" />
            <Skeleton className="h-24" />
          </div>
          <EmptyState
            title="No programs yet"
            body="Create a program to add participants and sessions."
            action={<Button size="sm">New program</Button>}
          />
          <ErrorNotice message="We could not reach the server. Check your connection." onRetry={() => undefined} />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Quiz answer buttons"
          description="Colour and shape together, so colour-blind players can play."
        />
        <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {QUIZ_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              className={cn(
                "flex min-h-16 items-center gap-3 rounded-xl px-4 text-left text-lg font-semibold",
                QUIZ_COLOR_CLASSES[c],
              )}
            >
              <QuizShape shape={QUIZ_SHAPES[i]!} className="size-7" />
              <span>{QUIZ_SHAPE_LABEL[QUIZ_SHAPES[i]!]} answer</span>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {(["light", "navy"] as const).map((theme) => (
          <div key={theme}>
            <p className="mb-2 text-sm font-medium text-ink-600">Slide theme: {theme}</p>
            <SlideFrame theme={theme} className="rounded-xl shadow-(--shadow-card)">
              <p className="font-heading text-[2cqw] font-semibold tracking-widest text-(--slide-accent) uppercase">
                Rate the session
              </p>
              <h2 className="mt-[1cqw] text-[4.4cqw] leading-tight font-bold">Trainer&apos;s subject knowledge</h2>
              <div className="mt-auto space-y-[1.4cqw]">
                {[
                  ["Excellent", 62],
                  ["Good", 28],
                  ["Average", 10],
                ].map(([label, pct]) => (
                  <div key={label as string}>
                    <div className="flex justify-between text-[2.2cqw]">
                      <span>{label}</span>
                      <span className="text-(--slide-muted)">{pct}%</span>
                    </div>
                    <div className="mt-[0.5cqw] h-[2.2cqw] rounded-full bg-(--slide-track)">
                      <div className="h-full rounded-full bg-(--slide-bar)" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-[2cqw] text-[1.8cqw] text-(--slide-muted)">24 of 30 responded</p>
            </SlideFrame>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => setConfirm(false)}
        title="Delete this slide?"
        body="The slide and its settings will be removed from the deck. This cannot be undone."
        confirmLabel="Delete slide"
      />
    </main>
  );
}
