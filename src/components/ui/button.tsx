"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps, MouseEvent } from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "type-label min-target inline-flex max-w-full min-w-0 items-center justify-center gap-2 rounded-lg text-center disabled:pointer-events-none disabled:opacity-60 aria-disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-action text-on-action hover:bg-pressed",
        outline: "border border-border bg-surface text-text hover:bg-canvas",
        ghost: "text-action underline underline-offset-4 hover:text-pressed",
        link: "px-0 text-action underline underline-offset-4 hover:text-pressed",
      },
      size: {
        default: "px-[12px] min-[480px]:px-4",
        sm: "px-[8px] min-[480px]:px-3",
        lg: "px-[16px] min-[480px]:px-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    busy?: boolean;
  };

function Button({
  className,
  variant,
  size,
  asChild = false,
  busy = false,
  disabled = false,
  onClick,
  onClickCapture,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  const inactive = Boolean(disabled || busy);
  const content = busy && !asChild ? (
    <>
      <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      {children}
    </>
  ) : (
    children
  );

  const handleClickCapture = (event: MouseEvent<HTMLButtonElement>) => {
    onClickCapture?.(event);
    if (!event.defaultPrevented && inactive) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (inactive) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  return (
    <Comp
      data-slot="button"
      aria-busy={busy || undefined}
      aria-disabled={inactive || undefined}
      disabled={asChild ? undefined : Boolean(disabled)}
      onClickCapture={handleClickCapture}
      onClick={handleClick}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {content}
    </Comp>
  );
}

export { Button, buttonVariants };
