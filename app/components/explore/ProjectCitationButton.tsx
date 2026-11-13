"use client";

import { useState } from "react";
import { BibliographicCitationIcon } from "@/app/components/icons";
import TitleHoverTooltip from "./TitleHoverTooltip";

/**
 * Book icon and "Citation" label for a project's bibliographicCitation; hover shows the citation with a
 * "Click to copy" hint, click copies it and the label briefly reads "Copied!".
 * Greyed out and not clickable when the project has no citation.
 */
export default function ProjectCitationButton({ citation }: { citation: string | null | undefined }) {
	const [copied, setCopied] = useState(false);
	const text = citation?.trim();

	async function handleCopy() {
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch (err) {
			console.error("Failed to copy:", err);
		}
	}

	return (
		<TitleHoverTooltip tooltip={text ? `Click to copy citation: ${text}` : "No citation available"}>
			<button
				type="button"
				disabled={!text}
				onClick={handleCopy}
				aria-label={text ? "Copy project citation" : "No project citation available"}
				className="flex items-center gap-2 p-0 pb-1.5 transition-opacity enabled:cursor-pointer enabled:hover:opacity-70 disabled:cursor-not-allowed disabled:opacity-40"
			>
				<BibliographicCitationIcon className="h-8 w-8 shrink-0" />
				<span className="text-base font-medium text-primary select-none">{copied ? "Copied!" : "Citation"}</span>
			</button>
		</TitleHoverTooltip>
	);
}
