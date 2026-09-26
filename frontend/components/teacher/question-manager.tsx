"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, HelpCircle, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { SelectField, TextField } from "@/components/shared/field";
import { FormAlert } from "@/components/auth/form-parts";
import type { QuestionType, TestQuestion } from "@/lib/types/teacher";
import { cn } from "@/lib/utils";

interface DraftOption {
  content: string;
  isCorrect: boolean;
}

interface DraftQuestion {
  prompt: string;
  questionType: QuestionType;
  marks: string;
  options: DraftOption[];
}

const BLANK: DraftQuestion = {
  prompt: "",
  questionType: "MCQ_SINGLE",
  marks: "1",
  options: [
    { content: "", isCorrect: true },
    { content: "", isCorrect: false },
    { content: "", isCorrect: false },
    { content: "", isCorrect: false },
  ],
};

/** True/False has fixed options; the teacher only picks which one is right. */
const TRUE_FALSE_OPTIONS = (correctIndex: number): DraftOption[] => [
  { content: "True", isCorrect: correctIndex === 0 },
  { content: "False", isCorrect: correctIndex === 1 },
];

export function QuestionManager({
  testId,
  questions,
  readOnly,
  readOnlyReason,
}: {
  testId: string;
  questions: TestQuestion[];
  readOnly: boolean;
  readOnlyReason?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TestQuestion | null>(null);
  const [draft, setDraft] = useState<DraftQuestion>({ ...BLANK });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TestQuestion | null>(null);
  const [reordering, setReordering] = useState(false);

  function openCreate() {
    setEditing(null);
    setDraft({ ...BLANK, options: BLANK.options.map((o) => ({ ...o })) });
    setError(null);
    setOpen(true);
  }

  function openEdit(question: TestQuestion) {
    setEditing(question);
    setDraft({
      prompt: question.prompt,
      questionType: question.question_type,
      marks: String(question.marks),
      options: question.options.map((o) => ({ content: o.content, isCorrect: o.is_correct })),
    });
    setError(null);
    setOpen(true);
  }

  function setOptionContent(index: number, content: string) {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.map((o, i) => (i === index ? { ...o, content } : o)),
    }));
  }

  /**
   * Drop one option.
   *
   * Refused below two, which is the minimum a multiple-choice question can
   * have, and if the correct answer is removed the first remaining option
   * inherits it — a question with no correct answer cannot be published, so
   * leaving it unset would produce a failure at publish time rather than here.
   */
  function removeOption(index: number) {
    setDraft((prev) => {
      if (prev.options.length <= 2) return prev;
      const options = prev.options.filter((_, i) => i !== index);
      if (!options.some((o) => o.isCorrect)) options[0] = { ...options[0], isCorrect: true };
      return { ...prev, options };
    });
  }

  function setCorrect(index: number) {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.map((o, i) => ({ ...o, isCorrect: i === index })),
    }));
  }

  function changeType(next: QuestionType) {
    setDraft((prev) => ({
      ...prev,
      questionType: next,
      options:
        next === "TRUE_FALSE"
          ? TRUE_FALSE_OPTIONS(prev.options.findIndex((o) => o.isCorrect) === 1 ? 1 : 0)
          : prev.options.length >= 2
            ? prev.options
            : BLANK.options.map((o) => ({ ...o })),
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    // Blank options are dropped rather than rejected, so a three-option
    // question does not require deleting the fourth field first.
    const options = draft.options
      .map((o) => ({ content: o.content.trim(), isCorrect: o.isCorrect }))
      .filter((o) => o.content.length > 0);

    if (options.length < 2) {
      setError("Add at least two options.");
      return;
    }
    if (options.filter((o) => o.isCorrect).length !== 1) {
      setError("Mark exactly one option as correct.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        editing
          ? `/api/teacher/tests/${testId}/questions/${editing.id}`
          : `/api/teacher/tests/${testId}/questions`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: draft.prompt,
            questionType: draft.questionType,
            marks: Number(draft.marks),
            options,
          }),
        },
      );
      const json = await res.json();

      if (!res.ok) {
        const fieldMsg = json.fieldErrors
          ? Object.values(json.fieldErrors as Record<string, string[]>)
              .flat()
              .join(" ")
          : null;
        setError(fieldMsg || json.message || "Something went wrong. Please try again.");
        return;
      }

      setOpen(false);
      toast.success(editing ? "Question updated" : "Question added");
      startTransition(() => router.refresh());
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(question: TestQuestion) {
    try {
      const res = await fetch(`/api/teacher/tests/${testId}/questions/${question.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Could not delete that question.");
        return;
      }
      toast.success("Question deleted");
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...questions];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];

    setReordering(true);
    try {
      const res = await fetch(`/api/teacher/tests/${testId}/questions/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionIds: next.map((q) => q.id) }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? "Could not reorder the questions.");
        return;
      }
      startTransition(() => router.refresh());
    } catch {
      toast.error("Network error. Please check your connection and try again.");
    } finally {
      setReordering(false);
    }
  }

  const busy = submitting || reordering || isPending;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-semibold">Questions</h2>
          <p className="text-xs text-muted-foreground">
            {questions.length} {questions.length === 1 ? "question" : "questions"} ·{" "}
            {questions.reduce((sum, q) => sum + q.marks, 0)} marks total
          </p>
        </div>
        {!readOnly && (
          <Button size="lg" onClick={openCreate} className="gap-1.5">
            <Plus className="size-4" aria-hidden />
            Add question
          </Button>
        )}
      </div>

      {readOnly && readOnlyReason && (
        <p className="rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
          {readOnlyReason}
        </p>
      )}

      {questions.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title="No questions yet"
          description="A test needs at least one question, each with a correct answer, before it can be published."
          variant="block"
          action={
            !readOnly ? (
              <Button size="lg" onClick={openCreate} className="gap-1.5">
                <Plus className="size-4" aria-hidden />
                Add question
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ol className="flex flex-col gap-3">
          {questions.map((question, index) => (
            <li
              key={question.id}
              className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold tabular-nums">
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-sm font-medium text-pretty">{question.prompt}</p>
                  <p className="text-xs text-muted-foreground">
                    {question.question_type === "TRUE_FALSE" ? "True / False" : "Multiple choice"} ·{" "}
                    {question.marks} {question.marks === 1 ? "mark" : "marks"}
                  </p>
                </div>

                {!readOnly && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-9 sm:size-7"
                      disabled={index === 0 || busy}
                      onClick={() => move(index, -1)}
                      aria-label={`Move question ${index + 1} up`}
                    >
                      <ChevronUp className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-9 sm:size-7"
                      disabled={index === questions.length - 1 || busy}
                      onClick={() => move(index, 1)}
                      aria-label={`Move question ${index + 1} down`}
                    >
                      <ChevronDown className="size-4" aria-hidden />
                    </Button>
                  </div>
                )}
              </div>

              <ul className="flex flex-col gap-1.5 pl-9">
                {question.options.map((option) => (
                  <li
                    key={option.id}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm",
                      option.is_correct
                        ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                        : "text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full border",
                        option.is_correct
                          ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-emerald-950"
                          : "border-border",
                      )}
                      aria-hidden
                    >
                      {option.is_correct && (
                        <svg viewBox="0 0 10 10" className="size-2.5 fill-current">
                          <path d="M8.2 2.2 3.9 6.5 1.8 4.4.8 5.4l3.1 3.1 5.3-5.3z" />
                        </svg>
                      )}
                    </span>
                    <span className="min-w-0 break-words">{option.content}</span>
                    {option.is_correct && <span className="sr-only">(correct answer)</span>}
                  </li>
                ))}
              </ul>

              {!readOnly && (
                <div className="flex justify-end gap-2 border-t border-border pt-3">
                  <Button variant="outline" size="sm" onClick={() => openEdit(question)}>
                    Edit
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setPendingDelete(question)}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        {/*
          Three rows: header, scrolling body, footer. The whole form used to be
          one `overflow-y-auto` box, which scrolled the title and the buttons
          out of view along with the fields — and because a box that scrolls on
          one axis will scroll on the other, an option row that could not shrink
          produced the horizontal scrollbar in the bug report.

          `min-h-0` is what actually lets the middle row scroll: without it a
          grid row refuses to shrink below its content and the box grows past
          the dialog instead.
        */}
        <DialogContent className="grid max-h-[min(90vh,44rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0 sm:max-w-xl">
          <DialogHeader className="gap-1.5 border-b border-border px-5 py-4">
            <DialogTitle>{editing ? "Edit question" : "Add question"}</DialogTitle>
            <DialogDescription>
              Mark exactly one option as the correct answer. Marks are added to the test total
              automatically.
            </DialogDescription>
          </DialogHeader>

          <form
            id="question-form"
            onSubmit={handleSubmit}
            noValidate
            // min-w-0 stops a wide child forcing the row wider than the dialog,
            // which is what put a scrollbar along the bottom.
            className="flex min-h-0 min-w-0 flex-col gap-5 overflow-y-auto px-5 py-5"
          >
            {error && <FormAlert message={error} />}

            <TextField
              label="Question"
              value={draft.prompt}
              onChange={(next) => setDraft((prev) => ({ ...prev, prompt: next }))}
              placeholder="What does ACID stand for in database systems?"
              required
            />

            <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
              <SelectField
                label="Type"
                value={draft.questionType}
                onChange={(next) => changeType(next as QuestionType)}
                required
                options={[
                  { value: "MCQ_SINGLE", label: "Multiple choice" },
                  { value: "TRUE_FALSE", label: "True / False" },
                ]}
              />
              <TextField
                label="Marks"
                type="number"
                value={draft.marks}
                onChange={(next) => setDraft((prev) => ({ ...prev, marks: next }))}
                required
              />
            </div>

            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-sm leading-none font-medium">
                <span>Options</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Select the correct answer
                </span>
              </legend>

              <div role="radiogroup" aria-label="Correct answer" className="flex flex-col gap-2">
                {draft.options.map((option, index) => (
                  // min-w-0 on the row and on the input wrapper: an <input> has
                  // an intrinsic width from its size attribute, and a flex item
                  // will not shrink below that unless told it may.
                  <div key={index} className="flex min-w-0 items-center gap-2">
                    <label
                      className={cn(
                        "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                        "has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                        // The correct option is tinted rather than only
                        // carrying a filled dot, so which answer is right is
                        // legible at a glance instead of needing a second look.
                        option.isCorrect
                          ? "border-primary/40 bg-primary/10"
                          : "border-input hover:bg-muted",
                        // The radio inside sets outline-none, so without this
                        // a keyboard user tabbing through the options to pick
                        // the correct answer sees no focus at all.
                        "has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      )}
                      title="Mark as the correct answer"
                    >
                      <input
                        type="radio"
                        name="correct-option"
                        checked={option.isCorrect}
                        onChange={() => setCorrect(index)}
                        className="size-4 accent-primary outline-none"
                      />
                      <span className="sr-only">Option {index + 1} is correct</span>
                    </label>

                    <Input
                      value={option.content}
                      onChange={(e) => setOptionContent(index, e.target.value)}
                      placeholder={`Option ${index + 1}`}
                      aria-label={`Option ${index + 1}`}
                      readOnly={draft.questionType === "TRUE_FALSE"}
                      className="h-9 w-full min-w-0 flex-1 read-only:text-muted-foreground"
                    />

                    {/* True/False has exactly two fixed options, and a
                        multiple-choice question needs at least two, so the
                        control is absent rather than present-and-disabled. */}
                    {draft.questionType === "MCQ_SINGLE" && draft.options.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => removeOption(index)}
                        aria-label={`Remove option ${index + 1}`}
                      >
                        <X className="size-4" aria-hidden />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {draft.questionType === "MCQ_SINGLE" && (
                <div className="mt-1 flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit gap-1.5"
                    disabled={draft.options.length >= 8}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        options: [...prev.options, { content: "", isCorrect: false }],
                      }))
                    }
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Add option
                  </Button>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {draft.options.length} of 8
                  </span>
                </div>
              )}
            </fieldset>
          </form>

          {/* Outside the scrolling form, so the actions stay put. `form=` keeps
              the submit button wired to it from here. */}
          {/* DialogFooter carries -mx-4/-mb-4 to bleed out of the dialog's own
              p-4; this dialog has none, so those are cancelled here. */}
          <DialogFooter className="mx-0 mb-0 rounded-b-xl px-5 py-4">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => setOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="question-form"
              size="lg"
              disabled={submitting}
              className="gap-2"
            >
              {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {editing ? "Save changes" : "Add question"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => !next && setPendingDelete(null)}
        title="Delete this question?"
        description="The question and its options will be permanently removed, and the test total will be recalculated."
        confirmLabel="Delete question"
        onConfirm={async () => {
          if (pendingDelete) await handleDelete(pendingDelete);
        }}
      />
    </div>
  );
}
