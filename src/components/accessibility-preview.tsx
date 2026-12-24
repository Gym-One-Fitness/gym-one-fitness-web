"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status-message";
import { TextField } from "@/components/ui/text-field";

const formSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Enter your email address")
    .refine(
      (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      "Enter a valid email address",
    ),
});

type FormValues = z.infer<typeof formSchema>;

export function AccessibilityPreview() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: "" },
    mode: "onSubmit",
  });
  const { ref: emailRef, ...emailField } = register("email");

  const onSubmit = (values: FormValues) => {
    setSubmittedEmail(values.email);
  };

  const onInvalid = () => {
    setFocus("email");
  };

  return (
    <section aria-labelledby="preview-heading" className="flex flex-col gap-[24px] sm:gap-6">
      <div className="flex flex-col gap-2">
        <p className="type-hint font-medium uppercase tracking-wide text-muted">
          Accessible component preview
        </p>
        <h2 id="preview-heading" className="type-label text-text">
          Forms and status feedback
        </h2>
        <p className="type-body max-w-2xl text-muted">
          Fictional controls using the shared tokens. Nothing is sent, stored or connected to
          sign-in.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-[24px] sm:gap-6 lg:grid-cols-2">
        <form
          noValidate
          aria-labelledby="preview-form-heading"
          onSubmit={handleSubmit(onSubmit, onInvalid)}
          className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-[16px] sm:p-6"
        >
          <div className="flex flex-col gap-1">
            <h3 id="preview-form-heading" className="type-label text-text">
              Sign-in form preview
            </h3>
            <p className="type-hint text-muted">
              Demonstrates validation errors, label association and focus handling.
            </p>
          </div>
          <TextField
            {...emailField}
            inputRef={emailRef}
            onChange={(event) => {
              emailField.onChange(event);
              if (submittedEmail) setSubmittedEmail(null);
            }}
            label="Email address"
            type="email"
            inputMode="email"
            autoComplete="off"
            hint="Use a fictional address. Nothing is sent or stored."
            error={errors.email?.message}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit">Preview sign-in</Button>
          </div>
          {submittedEmail ? (
            <StatusMessage
              tone="success"
              title="Preview complete"
              description="No sign-in request was sent. This form is a fictional component preview."
            />
          ) : null}
        </form>

        <RetryPreview />
      </div>
    </section>
  );
}

function RetryPreview() {
  const [state, setState] = useState<"error" | "success">("error");
  const resultRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (state === "success") {
      resultRef.current?.focus();
    }
  }, [state]);

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-[16px] sm:p-6">
      <div className="flex flex-col gap-1">
        <h3 className="type-label text-text">Retry feedback preview</h3>
        <p className="type-hint text-muted">
          Demonstrates an error announcement and where focus moves after a retry.
        </p>
      </div>
      {state === "error" ? (
        <StatusMessage
          tone="error"
          title="We couldn’t load the preview."
          description="Check your connection and try again."
          action={
            <Button type="button" onClick={() => setState("success")}>
              Try again
            </Button>
          }
        />
      ) : (
        <StatusMessage
          tone="success"
          titleId="retry-preview-result"
          titleRef={resultRef}
          title="Preview loaded"
          description="The retry action completed without making a network request."
        />
      )}
    </div>
  );
}
