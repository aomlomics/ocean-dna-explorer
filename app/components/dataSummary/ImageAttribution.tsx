"use client";

import { type ReactNode, useState } from "react";
import { PhotoIcon } from "@/app/components/icons";
import type { AttributionModel, ImageModel } from "@/app/generated/prismaImages/models";

export type SpotlightImage = ImageModel & { Attribution: AttributionModel | null };

type ImageAttributionDetails = {
	title?: string;
	names?: string;
	institution?: string;
	attributionUrl?: string;
	imageSourceUrl?: string;
	licenseName?: string;
	licenseUrl?: string;
	location?: string;
	imageName?: string;
	legacyText?: string;
	isMissing?: boolean;
};

function cleanAttributionValue(value: string | undefined): string | undefined {
	const normalized = value?.trim();
	return normalized ? normalized : undefined;
}

export function getImageAttributionDetails(image: SpotlightImage | undefined): ImageAttributionDetails {
	const attribution = image?.Attribution;
	const details: ImageAttributionDetails = {
		title: cleanAttributionValue(attribution?.attributionTitle),
		names: cleanAttributionValue(attribution?.attributionNames.join(", ")),
		institution: cleanAttributionValue(attribution?.attributionInstitution ?? undefined),
		attributionUrl: cleanAttributionValue(attribution?.attributionUrl ?? undefined),
		licenseName: cleanAttributionValue(image?.license ?? undefined),
		location: cleanAttributionValue(image?.location ?? undefined),
		imageName: cleanAttributionValue(image?.name ?? undefined)
	};
	const hasStructuredValues = Object.values(details).some(Boolean);
	if (hasStructuredValues) {
		return details;
	}
	return {
		legacyText: "Attribution details coming soon.",
		isMissing: true
	};
}

function LinkLine({ href, children }: { href: string; children: ReactNode }) {
	return (
		<p>
			<a className="link link-primary break-all" href={href} target="_blank" rel="noreferrer">
				{children}
			</a>
		</p>
	);
}

/** Photo icon that shows the image's credit and license details in a popover on hover. */
export function ImageAttributionIcon({
	attribution,
	fallbackTitle
}: {
	attribution: ImageAttributionDetails;
	fallbackTitle: string;
}) {
	const [hover, setHover] = useState(false);
	const combinedCredit = [attribution.names, attribution.institution].filter(Boolean).join(" - ");
	const licenseText = attribution.licenseName ?? attribution.licenseUrl;
	const headline = attribution.imageName ?? attribution.title ?? fallbackTitle;

	return (
		<div className="relative" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
			<div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-base-100/70 border-2 border-primary backdrop-blur flex items-center justify-center shadow-sm">
				<PhotoIcon />
			</div>
			{hover ? (
				<div className="absolute z-20 bottom-full right-0 w-72 max-w-[86vw] rounded-lg border border-base-200 bg-base-100/95 p-2.5 text-xs text-base-content shadow-lg backdrop-blur">
					<div className="space-y-1.5 wrap-break-word">
						<p className="font-semibold">{headline}</p>
						{attribution.title ? <p>{attribution.title}</p> : null}
						{combinedCredit ? <p>{combinedCredit}</p> : null}
						{attribution.location ? <p>{attribution.location}</p> : null}
						{attribution.attributionUrl ? (
							<LinkLine href={attribution.attributionUrl}>{attribution.attributionUrl}</LinkLine>
						) : null}
						{attribution.imageSourceUrl ? (
							<LinkLine href={attribution.imageSourceUrl}>{attribution.imageSourceUrl}</LinkLine>
						) : null}
						{licenseText ? (
							attribution.licenseUrl ? (
								<LinkLine href={attribution.licenseUrl}>{licenseText}</LinkLine>
							) : (
								<p>{licenseText}</p>
							)
						) : null}
						{attribution.legacyText ? (
							<p className={attribution.isMissing ? "text-base-content/70 italic" : undefined}>
								{attribution.legacyText}
							</p>
						) : null}
					</div>
				</div>
			) : null}
		</div>
	);
}
