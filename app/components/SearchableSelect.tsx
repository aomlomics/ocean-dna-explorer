"use client";

import { useState } from "react";

// Text only counts as a selection when it exactly matches an option. Anything else is reported as "".
export default function SearchableSelect({
	options,
	value,
	onChange,
	placeholder,
	required = false,
	disabled = false,
	emptyMessage = "No matches",
	className = "w-full"
}: {
	options: readonly string[];
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	required?: boolean;
	disabled?: boolean;
	emptyMessage?: string;
	className?: string;
}) {
	// What the user is typing. Only meaningful while the input is focused (open).
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);

	// One source of truth at a time: the parent's value when closed, the in-progress search while open.
	// This means a rank change or form reset from the parent shows up automatically, with nothing to sync.
	const displayed = open ? query : value;

	function updateQuery(nextQuery: string) {
		setQuery(nextQuery);
		const exact = options.find((option) => option === nextQuery.trim());
		onChange(exact ?? "");
	}

	const trimmed = query.trim();
	// Nothing typed, or the text is already the selected option: show every option. Otherwise filter.
	const matches =
		!trimmed || trimmed === value
			? options
			: options.filter((option) => option.toLowerCase().includes(trimmed.toLowerCase()));

	return (
		<div className={`dropdown ${className}`}>
			<input
				className="input w-full"
				placeholder={placeholder}
				value={displayed}
				required={required}
				disabled={disabled}
				autoComplete="off"
				onFocus={() => {
					// Start the search from the current selection so every option is listed until the user types.
					setQuery(value);
					setOpen(true);
				}}
				onChange={(e) => updateQuery(e.currentTarget.value)}
				// Closing drops the typed text. The input goes back to showing value, which is the last real selection
				// (or "" if the typed text never matched an option).
				onBlur={() => setOpen(false)}
			/>
			<ul className="dropdown-content menu bg-base-200 rounded-box z-50 mt-1 max-h-60 w-full flex-nowrap overflow-y-auto shadow-sm">
				{matches.length ? (
					matches.map((option) => (
						<li key={option}>
							<button
								type="button"
								className="break-all"
								onMouseDown={(e) => {
									// Don't blur the input yet, or the menu closes and this click never fires.
									e.preventDefault();
								}}
								onClick={() => {
									updateQuery(option);
									(document.activeElement as HTMLElement | null)?.blur();
								}}
							>
								{option}
							</button>
						</li>
					))
				) : (
					<li className="px-4 py-2 text-base-content/60">{emptyMessage}</li>
				)}
			</ul>
		</div>
	);
}
