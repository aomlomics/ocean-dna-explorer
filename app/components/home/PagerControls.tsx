"use client";

import type { ReactNode } from "react";

/**
 * Back/forward arrows with a counter in between. Used by every pager on the homepage so they look and behave the same.
 * The arrows and the counter have fixed sizes so the controls never move when clicked.
 */
export default function PagerControls({
	label,
	prevLabel,
	nextLabel,
	canPrev,
	canNext,
	onPrev,
	onNext,
	children
}: {
	label: string;
	prevLabel: string;
	nextLabel: string;
	canPrev: boolean;
	canNext: boolean;
	onPrev: () => void;
	onNext: () => void;
	/** Counter text, e.g. "3 / 10" */
	children: ReactNode;
}) {
	return (
		<div className="flex h-10 items-center justify-center gap-2" role="group" aria-label={label}>
			<button
				type="button"
				onClick={onPrev}
				disabled={!canPrev}
				aria-label={prevLabel}
				// Tailwind v4 resets buttons to the default cursor, so the pointer cursor has to be explicit.
				className="btn btn-circle btn-ghost cursor-pointer text-primary disabled:cursor-not-allowed disabled:text-base-content/25"
			>
				<Chevron direction="left" />
			</button>
			{/* Fixed width + tabular numbers so the counter takes the same space on every page. */}
			<span className="w-28 text-center text-base font-semibold tabular-nums text-base-content" aria-live="polite">
				{children}
			</span>
			<button
				type="button"
				onClick={onNext}
				disabled={!canNext}
				aria-label={nextLabel}
				className="btn btn-circle btn-ghost cursor-pointer text-primary disabled:cursor-not-allowed disabled:text-base-content/25"
			>
				<Chevron direction="right" />
			</button>
		</div>
	);
}

function Chevron({ direction }: { direction: "left" | "right" }) {
	return (
		<svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
			<path strokeLinecap="round" strokeLinejoin="round" d={direction === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
		</svg>
	);
}
