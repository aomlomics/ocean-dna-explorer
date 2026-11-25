"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { MasonryPhotoAlbum, type Photo, type RenderImageContext, type RenderImageProps } from "react-photo-album";
import "react-photo-album/masonry.css";
import { fetchGbifCommonName, getScientificName } from "@/app/helpers/gbif";
import SpotlightCard, { DEFAULT_SPOTLIGHT_IMAGE, type SpotlightWithImage } from "./SpotlightCard";

//photo shape for react-photo-album, with the full spotlight attached so a click can get the data back
type OrganismPhoto = Photo & { spotlight: SpotlightWithImage };

type PhotoSize = { width: number; height: number };

//maps spotlights into the format the grid library accepts
//the Image table has no dimensions, so tiles start as 800x800 squares and switch to the measured size once the image loads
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

//column count based on the width of the grid container
//grid is in a 3/5 width column, so lean toward more, smaller tiles
function masonryColumns(containerWidth: number): number {
	if (containerWidth < 400) return 2;
	if (containerWidth < 600) return 3;
	if (containerWidth < 900) return 4;
	return 5;
}

export default function FeaturedOrganisms({ spotlights }: { spotlights: SpotlightWithImage[] }) {
	//null until a tile is picked, the detail panel falls back to activeOrganism below
	const [selectedOrganism, setSelectedOrganism] = useState<SpotlightWithImage | null>(null);
	const [gbifCommonNamesById, setGbifCommonNamesById] = useState<Record<number, string>>({});
	const [sizesById, setSizesById] = useState<Record<number, PhotoSize>>({});

	//spotlights in the shape react-photo-album wants
	const photos = useMemo(() => toOrganismPhotos(spotlights, sizesById), [spotlights, sizesById]);

	//pick a random default so the detail panel is never empty
	//has to be an effect, Math.random() in render fails the purity lint and would mismatch the server html
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setSelectedOrganism((current) => current ?? spotlights[Math.floor(Math.random() * spotlights.length)]!);
	}, []);

	//spotlight shown in the detail panel, the first one until the random default is set
	const activeOrganism = selectedOrganism ?? spotlights[0]!;

	//spotlights without a common name get one from gbif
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

	//renders the next Image inside each masonry slot
	//the library sizes every tile, so the Image uses fill inside a relative aspect-ratio box and covers the slot
	//hover: tile gets a lighter version of the selected ring
	//no zoom / transform on hover, tiles sit on fractional pixels so a transform makes them shift 1px
	function renderOrganismImage(
		{ alt, sizes }: RenderImageProps,
		{ photo, width, height }: RenderImageContext<OrganismPhoto>
	) {
		const isSelected = photo.spotlight.id === activeOrganism.id;
		const label = getDisplayCommonName(photo.spotlight);
		return (
			<div
				className={[
					"relative overflow-hidden rounded-xl bg-base-100/80 transition-shadow duration-200",
					isSelected
						? "ring-2 ring-primary ring-offset-2 ring-offset-base-200"
						: "hover:ring-2 hover:ring-primary/50 hover:ring-offset-2 hover:ring-offset-base-200"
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
				{/* common name across the bottom of every tile */}
				<div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/40 to-transparent px-2 pb-1.5 pt-6">
					<p className="truncate text-center text-xs font-semibold text-white">{label}</p>
				</div>
			</div>
		);
	}

	return (
		<div className="flex flex-col gap-6 lg:flex-row">
			{/* left: trading card, centered against the photo grid */}
			<div className="lg:w-2/5 lg:self-center">
				{/* key remounts the card on every selection, which replays its fade in */}
				<SpotlightCard
					key={activeOrganism.id}
					spotlight={activeOrganism}
					commonName={getDisplayCommonName(activeOrganism)}
				/>
			</div>

			{/* right: masonry grid */}
			<div className="lg:w-3/5">
				<div className="rounded-2xl bg-base-200 p-3 shadow-sm md:p-4">
					{/* padding leaves room for the selected tile's ring, the scroll box would clip it otherwise */}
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
