"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { MasonryPhotoAlbum, type Photo, type RenderImageContext, type RenderImageProps } from "react-photo-album";
import "react-photo-album/masonry.css";
import { fetchGbifCommonName, getScientificName } from "@/app/helpers/gbif";
import SpotlightCard, { DEFAULT_SPOTLIGHT_IMAGE, type SpotlightWithImage } from "./SpotlightCard";

/**
 * react-photo-album photo shape, extended with the full spotlight so a click
 * handler can recover the original data object from the clicked photo.
 */
type OrganismPhoto = Photo & { spotlight: SpotlightWithImage };

type PhotoSize = { width: number; height: number };

/**
 * Map spotlight data into the photo format the library accepts. The Image table
 * has no intrinsic image dimensions, so each tile starts as a square 800x800 and
 * switches to its measured size once the image has loaded in the browser.
 */
function toOrganismPhotos(spotlights: SpotlightWithImage[], sizesById: Record<number, PhotoSize>): OrganismPhoto[] {
	return spotlights.map((spotlight) => ({
		key: String(spotlight.id),
		src: spotlight.imageFileUrl_ODE || DEFAULT_SPOTLIGHT_IMAGE,
		width: sizesById[spotlight.id]?.width ?? 800,
		height: sizesById[spotlight.id]?.height ?? 800,
		alt: spotlight.commonName?.trim() || getScientificName(spotlight.taxonomy),
		spotlight
	}));
}

// Responsive masonry column count, driven by the library's measured container width.
// The grid now lives in a 2/3-width column, so we lean toward more, smaller tiles.
function masonryColumns(containerWidth: number): number {
	if (containerWidth < 400) return 2;
	if (containerWidth < 600) return 3;
	if (containerWidth < 900) return 4;
	return 5;
}

export default function FeaturedOrganisms({ spotlights }: { spotlights: SpotlightWithImage[] }) {
	// `null` until the user picks a tile; the detail panel falls back to `activeOrganism` below.
	const [selectedOrganism, setSelectedOrganism] = useState<SpotlightWithImage | null>(null);
	const [gbifCommonNamesById, setGbifCommonNamesById] = useState<Record<number, string>>({});
	const [sizesById, setSizesById] = useState<Record<number, PhotoSize>>({});

	// Map the spotlight data into react-photo-album's photo shape.
	const photos = useMemo(() => toOrganismPhotos(spotlights, sizesById), [spotlights, sizesById]);

	// Pick a random default once on the client so the detail panel is never empty.
	// Must be an effect: Math.random() during render fails the purity lint, and during SSR
	// it would mismatch the server HTML and the browser HTML.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setSelectedOrganism((current) => current ?? spotlights[Math.floor(Math.random() * spotlights.length)]!);
	}, []);

	// The spotlight shown in the detail panel. Falls back to the first entry during the
	// brief pre-mount window before the random default is applied.
	const activeOrganism = selectedOrganism ?? spotlights[0]!;

	// Spotlights without a submitted common name get one from GBIF.
	useEffect(() => {
		let cancelled = false;
		spotlights
			.filter((spotlight) => !spotlight.commonName?.trim())
			.forEach(async (spotlight) => {
				const name = await fetchGbifCommonName(getScientificName(spotlight.taxonomy));
				if (name && !cancelled) setGbifCommonNamesById((prev) => ({ ...prev, [spotlight.id]: name }));
			});
		return () => {
			cancelled = true;
		};
	}, [spotlights]);

	function getDisplayCommonName(spotlight: SpotlightWithImage): string {
		return spotlight.commonName?.trim() || gbifCommonNamesById[spotlight.id] || getScientificName(spotlight.taxonomy);
	}

	// Custom image renderer: inject the native Next.js Image into each masonry slot.
	// react-photo-album measures and sizes every tile for us, so we render the Image
	// with `fill` inside a relative, aspect-ratio box and let it cover the slot.
	function renderOrganismImage(
		{ alt, sizes }: RenderImageProps,
		{ photo, width, height }: RenderImageContext<OrganismPhoto>
	) {
		const isSelected = photo.spotlight.id === activeOrganism.id;
		const label = getDisplayCommonName(photo.spotlight);
		return (
			<div
				className={[
					"relative overflow-hidden rounded-xl bg-base-100/80",
					isSelected ? "ring-2 ring-primary ring-offset-2 ring-offset-base-200" : ""
				].join(" ")}
				style={{ width: "100%", aspectRatio: `${width} / ${height}` }}
			>
				<Image
					src={photo.src}
					alt={alt ?? ""}
					fill
					sizes={sizes}
					className="object-cover object-center"
					onLoad={(e) => {
						const id = photo.spotlight.id;
						const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
						setSizesById((prev) => (prev[id] ? prev : { ...prev, [id]: { width, height } }));
					}}
				/>
				{/* Always-visible common name across the bottom of every grid tile. */}
				<div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/40 to-transparent px-2 pb-1.5 pt-6">
					<p className="truncate text-center text-xs font-semibold text-white">{label}</p>
				</div>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-6 lg:flex-row">
			{/* Left: the trading card, centered against the fixed-height photo grid. */}
			<div className="lg:w-1/3 lg:self-center">
				<SpotlightCard
					key={activeOrganism.id}
					spotlight={activeOrganism}
					commonName={getDisplayCommonName(activeOrganism)}
				/>
			</div>

			{/* Right: the masonry grid (master list). */}
			<div className="lg:w-2/3">
				<div className="rounded-2xl bg-base-200 p-3 shadow-sm md:p-4">
					{/* Padding on all sides leaves room for the selected tile's ring, which the scroll box would otherwise clip. */}
					<div className="h-[75vh] overflow-y-auto p-1">
						<MasonryPhotoAlbum
							photos={photos}
							columns={masonryColumns}
							spacing={12}
							sizes={{
								size: "calc(100vw - 2rem)",
								sizes: [{ viewport: "(min-width: 1024px)", size: "60vw" }]
							}}
							render={{ image: renderOrganismImage }}
							onClick={({ photo }) => setSelectedOrganism(photo.spotlight)}
						/>
					</div>
				</div>
			</div>
		</div>
	);
}
