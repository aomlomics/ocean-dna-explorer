"use client";

import { useRef, useState } from "react";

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
	const [query, setQuery] = useState(value);
	// Last value from the parent, so a rank change or form reset can update the text without wiping an in-progress search.
	const [trackedValue, setTrackedValue] = useState(value);
	const queryRef = useRef(value);

	if (trackedValue !== value) {
		setTrackedValue(value);
		if (value && value !== queryRef.current.trim()) {
			queryRef.current = value;
			setQuery(value);
		} else if (!value && queryRef.current === trackedValue) {
			queryRef.current = "";
			setQuery("");
		}
	}

	function updateQuery(nextQuery: string) {
		queryRef.current = nextQuery;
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
				value={query}
				required={required}
				disabled={disabled}
				autoComplete="off"
				onChange={(e) => updateQuery(e.currentTarget.value)}
				onBlur={() => {
					// queryRef is already the clicked option. Otherwise put the last real selection back.
					const exact = options.find((option) => option === queryRef.current.trim());
					const next = exact ?? value;
					queryRef.current = next;
					setQuery(next);
				}}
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
