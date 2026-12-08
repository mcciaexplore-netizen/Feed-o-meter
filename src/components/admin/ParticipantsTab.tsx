"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { programsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { LinkStatus, Program, ProgramParticipant } from "@/lib/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { formatDateTime } from "@/lib/format";
import { formatMobile } from "@/lib/rules/mobile";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Badge, Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { SelectField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { AddParticipantDialog } from "./AddParticipantDialog";
import { ImportParticipantsDialog } from "./ImportParticipantsDialog";
import { SearchInput, Table, Td, Th, errorMessage, useCopy } from "./common";

const LINK_LABEL: Record<LinkStatus, string> = {
  not_sent: "Not sent",
  sent: "Sent",
  opened: "Opened",
  expired: "Expired",
  revoked: "Stopped",
};
const LINK_TONE = { not_sent: "neutral", sent: "navy", opened: "green", expired: "amber", revoked: "danger" } as const;

type Filter = "all" | "review" | "walkins" | "not_opened" | "wrong" | "join_code";
const FILTERS: Record<Filter, { label: string; test(p: ProgramParticipant): boolean }> = {
  all: { label: "Everyone", test: () => true },
  review: { label: "Needs review", test: (p) => p.needs_review },
  walkins: { label: "Walk-ins", test: (p) => p.enrolment_source === "walk_in" },
  not_opened: {
    label: "Link not opened",
    test: (p) => p.enrolment_source === "registration" && (p.link_status === "not_sent" || p.link_status === "sent"),
  },
  wrong: { label: "Wrong link reported", test: (p) => !!p.wrong_person_reported_at },
  join_code: { label: "Used the join code", test: (p) => !!p.join_code_used_at },
};

export function ParticipantsTab({ program }: { program: Program }) {
  const { can } = useAuth();
  const canManage = can("super_admin", "admin");
  const qc = useQueryClient();
  const toast = useToast();
  const { copy } = useCopy();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [regen, setRegen] = useState<ProgramParticipant | null>(null);
  const [linking, setLinking] = useState<ProgramParticipant | null>(null);
  const [adding, setAdding] = useState<"one" | "import" | null>(null);
  const list = useQuery({
    queryKey: qk.programParticipants(program.id),
    queryFn: () => programsApi.participants(program.id),
  });
  const all = useMemo(() => list.data?.items ?? [], [list.data]);
  const byId = useMemo(() => new Map(all.map((p) => [p.participant.id, p])), [all]);
  // who is already in the program, so a list that includes them again updates them instead of adding them twice
  const enrolledPeople = useMemo(
    () =>
      all
        .filter((p) => p.link_status !== "revoked" && !p.linked_into_participant_id)
        .map((p) => ({ name: p.participant.full_name, mobile: p.participant.mobile })),
    [all],
  );
  const needle = q.trim().toLowerCase();
  const rows = all
    .filter(FILTERS[filter].test)
    .filter(
      (p) =>
        !needle ||
        p.participant.full_name.toLowerCase().includes(needle) ||
        p.participant.mobile.includes(needle.replace(/\D/g, "") || "§") ||
        (p.participant.employee_code ?? "").toLowerCase().includes(needle),
    )
    .sort(
      (a, b) =>
        Number(b.needs_review) - Number(a.needs_review) ||
        a.participant.full_name.localeCompare(b.participant.full_name),
    );

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: qk.programParticipants(program.id) });
    void qc.invalidateQueries({ queryKey: qk.program(program.id) });
  };
  const regenerate = useMutation({
    mutationFn: (pp: ProgramParticipant) => programsApi.regenerateToken(program.id, pp.participant.id),
    onSuccess: (res) => {
      invalidate();
      setRegen(null);
      void copy(res.link.link_url, "New link copied. Send it to the participant.");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const keepWalkin = useMutation({
    mutationFn: (pp: ProgramParticipant) => programsApi.markReviewed(program.id, pp.participant.id),
    onSuccess: () => {
      invalidate();
      toast("Kept as a walk-in");
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  function copyAll() {
    const active = all.filter(
      (p) => p.enrolment_source === "registration" && p.link_status !== "revoked" && p.link_status !== "expired",
    );
    const text = [
      "Name\tMobile\tLink",
      ...active.map((p) => `${p.participant.full_name}\t${p.participant.mobile}\t${p.link_url}`),
    ].join("\n");
    void copy(text, `${active.length} links copied (paste into a spreadsheet)`);
  }

  if (list.isError) return <ErrorNotice message={errorMessage(list.error)} onRetry={() => void list.refetch()} />;

  return (
    <Card>
      <div className="flex flex-wrap items-end gap-3 border-b border-ink-100 p-4">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Name, mobile or employee code"
          label="Search participants"
          className="w-full max-w-xs"
        />
        <SelectField
          label="Show"
          value={filter}
          onChange={(e) => setFilter(e.target.value as Filter)}
          wrapperClassName="w-52"
        >
          {(Object.keys(FILTERS) as Filter[]).map((k) => (
            <option key={k} value={k}>
              {FILTERS[k].label} ({all.filter(FILTERS[k].test).length})
            </option>
          ))}
        </SelectField>
        <div className="ml-auto flex flex-wrap gap-2">
          {canManage && (
            <>
              <Button variant="secondary" onClick={() => setAdding("one")}>
                Add person
              </Button>
              <Button variant="secondary" onClick={() => setAdding("import")}>
                Import list
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={copyAll} disabled={!all.length}>
            Copy all links
          </Button>
        </div>
      </div>
      <p className="border-b border-ink-100 bg-ink-50 px-4 py-2 text-xs text-ink-600">
        Participants come from the registration portal, or you can add them here by hand or from an Excel or CSV list.
        Each person has a personal link; it is their identity, so send it only to them.
      </p>
      {list.isPending ? (
        <div className="space-y-3 p-5">
          <Skeleton className="w-2/3" />
          <Skeleton className="w-1/2" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={all.length ? "Nobody matches" : "No participants yet"}
          body={
            all.length
              ? "Try another search or filter."
              : "They appear here once the registration portal sends them, or add them with Add person or Import list."
          }
        />
      ) : (
        <Table>
          <thead className="border-b border-ink-100">
            <tr>
              <Th>Participant</Th>
              <Th>Mobile</Th>
              <Th>Department</Th>
              <Th>Link</Th>
              <Th>Notes</Th>
              <Th className="text-right">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {rows.map((p) => {
              const linkedTo = p.linked_into_participant_id ? byId.get(p.linked_into_participant_id) : undefined;
              return (
                <tr key={p.id} className={cn(p.needs_review && "bg-amber-50/60", linkedTo && "text-ink-500")}>
                  <Td>
                    <span className={cn("font-medium", linkedTo ? "text-ink-500" : "text-navy-900")}>
                      {p.participant.full_name}
                    </span>
                    <span className="block text-xs text-ink-500">
                      {[p.participant.employee_code, p.participant.designation].filter(Boolean).join(" · ") ||
                        (p.enrolment_source === "walk_in" ? "Walk-in" : "")}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">{formatMobile(p.participant.mobile)}</Td>
                  <Td>{p.participant.department ?? "–"}</Td>
                  <Td>
                    {p.enrolment_source === "registration" ? (
                      <Badge tone={LINK_TONE[p.link_status]}>{LINK_LABEL[p.link_status]}</Badge>
                    ) : (
                      <span className="text-xs text-ink-500">Joined with code</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {p.needs_review && <Badge tone="amber">Needs review: shared mobile</Badge>}
                      {p.enrolment_source === "walk_in" && !p.needs_review && !linkedTo && <Badge>Walk-in</Badge>}
                      {linkedTo && <Badge tone="green">Linked to {linkedTo.participant.full_name}</Badge>}
                      {p.wrong_person_reported_at && <Badge tone="danger">Wrong link reported</Badge>}
                      {p.join_code_used_at && p.enrolment_source === "registration" && (
                        <Badge tone="navy">
                          <span title={formatDateTime(p.join_code_used_at)}>Used join code</span>
                        </Badge>
                      )}
                    </div>
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    {p.enrolment_source === "registration" ? (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void copy(p.link_url, "Link copied")}
                          aria-label={`Copy link for ${p.participant.full_name}`}
                        >
                          Copy link
                        </Button>
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setRegen(p)}
                            aria-label={`New link for ${p.participant.full_name}`}
                          >
                            New link
                          </Button>
                        )}
                      </>
                    ) : (
                      canManage &&
                      !linkedTo && (
                        <>
                          <Button
                            size="sm"
                            variant={p.needs_review ? "primary" : "ghost"}
                            onClick={() => setLinking(p)}
                          >
                            Link to participant
                          </Button>
                          {p.needs_review && (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={keepWalkin.isPending && keepWalkin.variables?.id === p.id}
                              onClick={() => keepWalkin.mutate(p)}
                            >
                              Keep as walk-in
                            </Button>
                          )}
                        </>
                      )
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      <ConfirmDialog
        open={!!regen}
        onCancel={() => setRegen(null)}
        onConfirm={() => regen && regenerate.mutate(regen)}
        loading={regenerate.isPending}
        title={`New link for ${regen?.participant.full_name ?? ""}?`}
        body="The current link stops working straight away. The new link is copied so you can send it to this person. Their earlier answers stay with them."
        confirmLabel="Make a new link"
      />
      {linking && (
        <LinkWalkinDialog
          program={program}
          walkin={linking}
          all={all}
          onClose={() => setLinking(null)}
          onDone={invalidate}
        />
      )}
      {adding === "one" && (
        <AddParticipantDialog program={program} existing={enrolledPeople} onClose={() => setAdding(null)} />
      )}
      {adding === "import" && (
        <ImportParticipantsDialog program={program} existing={enrolledPeople} onClose={() => setAdding(null)} />
      )}
    </Card>
  );
}

function LinkWalkinDialog({
  program,
  walkin,
  all,
  onClose,
  onDone,
}: {
  program: Program;
  walkin: ProgramParticipant;
  all: ProgramParticipant[];
  onClose(): void;
  onDone(): void;
}) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const candidates = all.filter(
    (p) => p.enrolment_source === "registration" && p.link_status !== "revoked" && !p.linked_into_participant_id,
  );
  const sameMobile = candidates.filter((p) => p.participant.mobile === walkin.participant.mobile);
  const needle = q.trim().toLowerCase();
  const others = candidates
    .filter((p) => p.participant.mobile !== walkin.participant.mobile)
    .filter(
      (p) =>
        needle.length >= 2 &&
        (p.participant.full_name.toLowerCase().includes(needle) ||
          p.participant.mobile.includes(needle.replace(/\D/g, "") || "§") ||
          (p.participant.employee_code ?? "").toLowerCase().includes(needle)),
    )
    .slice(0, 8);
  const target = candidates.find((p) => p.participant.id === chosen);
  const link = useMutation({
    mutationFn: () => programsApi.linkWalkin(program.id, walkin.participant.id, chosen!),
    onSuccess: (r) => {
      onDone();
      const dropped = r.dropped_duplicate_responses
        ? ` ${r.dropped_duplicate_responses} duplicate answer${r.dropped_duplicate_responses > 1 ? "s were" : " was"} not moved because ${target?.participant.full_name} had already answered.`
        : "";
      toast(
        `Linked. ${r.moved_responses} answer${r.moved_responses === 1 ? "" : "s"} moved to ${target?.participant.full_name}.${dropped}`,
      );
      onClose();
    },
  });

  const Option = ({ p }: { p: ProgramParticipant }) => (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg p-3 ring-1",
        chosen === p.participant.id ? "bg-brand-50 ring-brand-500" : "ring-ink-200 hover:bg-ink-50",
      )}
    >
      <input
        type="radio"
        name="link-target"
        className="mt-1 accent-brand-500"
        checked={chosen === p.participant.id}
        onChange={() => setChosen(p.participant.id)}
      />
      <span className="text-sm">
        <span className="font-medium text-navy-900">{p.participant.full_name}</span>
        <span className="block text-ink-500">
          {formatMobile(p.participant.mobile)}
          {p.participant.employee_code && ` · ${p.participant.employee_code}`}
          {p.participant.department && ` · ${p.participant.department}`}
        </span>
      </span>
    </label>
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title="Link walk-in to a registered participant"
      className="max-w-lg"
      description={
        <>
          <strong>{walkin.participant.full_name}</strong> joined with the code using{" "}
          {formatMobile(walkin.participant.mobile)}
          {walkin.join_code_used_at && <> on {formatDateTime(walkin.join_code_used_at)}</>}. Their answers will move to
          the person you choose, and their phone will carry on as that person.
        </>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => link.mutate()} disabled={!chosen} loading={link.isPending}>
            {target ? `Link to ${target.participant.full_name}` : "Link"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {sameMobile.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink-800">Registered with the same mobile number</p>
            {sameMobile.map((p) => (
              <Option key={p.id} p={p} />
            ))}
          </div>
        )}
        <div className="space-y-2">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Search someone else by name, mobile or code"
            label="Search registered participants"
          />
          {others.map((p) => (
            <Option key={p.id} p={p} />
          ))}
          {needle.length >= 2 && others.length === 0 && <p className="text-sm text-ink-500">Nobody else matches.</p>}
        </div>
        <p className="text-xs text-ink-500">
          If they both answered the same question, the registered person&apos;s own answer is kept. The change is
          recorded in the audit log.
        </p>
        {link.isError && <ErrorNotice title="Not linked" message={errorMessage(link.error)} />}
      </div>
    </Dialog>
  );
}
