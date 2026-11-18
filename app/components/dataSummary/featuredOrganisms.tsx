"use client";

import Image from "next/image";
import Link from "next/link";
import { Fredoka } from "next/font/google";
import { PhotoIcon } from "@/app/components/icons";
import { exploreUrl } from "@/app/helpers/utils";
import { useEffect, useMemo, useState } from "react";
import { MasonryPhotoAlbum, type Photo, type RenderImageContext, type RenderImageProps } from "react-photo-album";
import "react-photo-album/masonry.css";
import type { TaxonomySpotlightModel } from "@/app/generated/prisma/models";
import type { AttributionModel, ImageModel } from "@/app/generated/prismaImages/models";

export type SpotlightWithImage = TaxonomySpotlightModel & {
	Image?: ImageModel & { Attribution: AttributionModel | null };
};

function cleanAttributionValue(value: string | undefined): string | undefined {
	const normalized = value?.trim();
	return normalized ? normalized : undefined;
}

const DEFAULT_IMAGE_SRC = "/images/featured_organisms/lanternfish.webp";

const nameFont = Fredoka({ subsets: ["latin"], weight: ["500", "600"], display: "swap" });

type CardAccent = { light: string; mid: string; dark: string; glow: string; dot: string };

/** Card foil colors per IUCN status, so the card's edge doubles as a conservation "rarity" tier. */
const OCEAN_ACCENT: CardAccent = {
	light: "#c6e5f8",
	mid: "#64abdc",
	dark: "#233d7f",
	glow: "rgba(100,171,220,0.55)",
	dot: "#94a3b8"
};

const IUCN_ACCENT: Record<string, CardAccent> = {
	"Least Concern": {
		light: "#bbf7d0",
		mid: "#34d399",
		dark: "#047857",
		glow: "rgba(52,211,153,0.5)",
		dot: "#34d399"
	},
	"Near Threatened": {
		light: "#ecfccb",
		mid: "#a3e635",
		dark: "#4d7c0f",
		glow: "rgba(163,230,53,0.5)",
		dot: "#a3e635"
	},
	Vulnerable: {
		light: "#fef3c7",
		mid: "#fbbf24",
		dark: "#b45309",
		glow: "rgba(251,191,36,0.55)",
		dot: "#fbbf24"
	},
	Endangered: {
		light: "#fed7aa",
		mid: "#fb923c",
		dark: "#c2410c",
		glow: "rgba(251,146,60,0.55)",
		dot: "#fb923c"
	},
	"Critically Endangered": {
		light: "#fecdd3",
		mid: "#fb7185",
		dark: "#be123c",
		glow: "rgba(251,113,133,0.6)",
		dot: "#fb7185"
	},
	"Extinct in the Wild": {
		light: "#e9d5ff",
		mid: "#a78bfa",
		dark: "#5b21b6",
		glow: "rgba(167,139,250,0.55)",
		dot: "#a78bfa"
	},
	Extinct: {
		light: "#e9d5ff",
		mid: "#a78bfa",
		dark: "#5b21b6",
		glow: "rgba(167,139,250,0.55)",
		dot: "#a78bfa"
	}
};

/** GBIF `distributions[].threatStatus` vocabulary, ordered from least to most severe. */
const GBIF_THREAT_LABELS: [string, string][] = [
	["NOT_EVALUATED", "Not Evaluated"],
	["DATA_DEFICIENT", "Data Deficient"],
	["LEAST_CONCERN", "Least Concern"],
	["NEAR_THREATENED", "Near Threatened"],
	["VULNERABLE", "Vulnerable"],
	["ENDANGERED", "Endangered"],
	["CRITICALLY_ENDANGERED", "Critically Endangered"],
	["EXTINCT_IN_THE_WILD", "Extinct in the Wild"],
	["EXTINCT", "Extinct"]
];

const gbifCommonNameCache = new Map<number, string | null>();
const gbifKeyByNameCache = new Map<string, number | null>();

function isEnglishLanguage(language: string | undefined): boolean {
	const lang = (language ?? "").trim().toLowerCase();
	if (!lang) return false;
	if (lang === "en" || lang === "eng" || lang === "english") return true;
	return lang.startsWith("en-") || lang.startsWith("en_") || lang.startsWith("eng-") || lang.startsWith("eng_");
}

function scoreEnglishVernacular(row: {
	vernacularName?: string;
	country?: string;
	preferred?: boolean;
	isPreferredName?: boolean;
}): number {
	const name = row.vernacularName?.trim() ?? "";
	if (!name) return -Infinity;
	let score = 0;
	if (row.preferred || row.isPreferredName) score += 40;
	if (["US", "GB", "CA", "AU", "NZ"].includes((row.country ?? "").toUpperCase())) score += 25;
	if (/^[A-Za-z][A-Za-z\s-]*$/.test(name)) score += 5;
	return score;
}

async function resolveGbifTaxonKeyFromName(name: string): Promise<number | null> {
	const key = name.trim();
	if (!key) return null;
	if (gbifKeyByNameCache.has(key)) return gbifKeyByNameCache.get(key) ?? null;
	try {
		const matchUrl = new URL("https://api.gbif.org/v1/species/match");
		matchUrl.searchParams.set("name", key);
		const res = await fetch(matchUrl.toString());
		if (!res.ok) {
			gbifKeyByNameCache.set(key, null);
			return null;
		}
		const json = (await res.json()) as { usageKey?: number; speciesKey?: number; acceptedUsageKey?: number };
		const resolved = json.usageKey ?? json.speciesKey ?? json.acceptedUsageKey ?? null;
		const numeric = resolved != null ? Number(resolved) : null;
		const out = Number.isFinite(numeric) ? (numeric as number) : null;
		gbifKeyByNameCache.set(key, out);
		return out;
	} catch {
		gbifKeyByNameCache.set(key, null);
		return null;
	}
}

async function fetchGbifCommonName(taxonKey: number): Promise<string | null> {
	try {
		const res = await fetch(`https://api.gbif.org/v1/species/${taxonKey}/vernacularNames?limit=80`);
		if (!res.ok) return null;
		const json = (await res.json()) as {
			results?: {
				vernacularName?: string;
				language?: string;
				country?: string;
				preferred?: boolean;
				isPreferredName?: boolean;
			}[];
		};
		const rows = Array.isArray(json?.results) ? json.results : [];
		const englishRows = rows.filter((r) => isEnglishLanguage(r.language) && r.vernacularName?.trim());
		if (!englishRows.length) return null;
		englishRows.sort((a, b) => {
			const scoreDiff = scoreEnglishVernacular(b) - scoreEnglishVernacular(a);
			if (scoreDiff !== 0) return scoreDiff;
			return (a.vernacularName ?? "").localeCompare(b.vernacularName ?? "");
		});
		return englishRows[0]?.vernacularName?.trim() || null;
	} catch {
		return null;
	}
}

/** Returns the most severe IUCN category GBIF reports for the taxon, or null if none. */
async function fetchGbifIucnStatus(taxonKey: number): Promise<string | null> {
	try {
		const res = await fetch(`https://api.gbif.org/v1/species/${taxonKey}/distributions?limit=200`);
		if (!res.ok) return null;
		const json = (await res.json()) as { results?: { threatStatus?: string }[] };
		const statuses = new Set(
			(json.results ?? []).map((r) => (r.threatStatus ?? "").trim().toUpperCase().replace(/\s+/g, "_"))
		);
		const worst = GBIF_THREAT_LABELS.findLast(([status]) => statuses.has(status));
		return worst ? worst[1] : null;
	} catch {
		return null;
	}
}

/** Scientific name is the last rank of the taxonomy path (e.g. "...;Mola;Mola_mola;" -> "Mola mola"). */
function getScientificName(taxonomy: string): string {
	const lastRank = taxonomy.split(";").findLast((rank) => rank.trim());
	return lastRank?.trim().replace(/_/g, " ") || taxonomy;
}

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
		src: spotlight.imageFileUrl_ODE || DEFAULT_IMAGE_SRC,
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

	useEffect(() => {
		let cancelled = false;

		async function loadMissingCommonNames() {
			const targets = spotlights.filter((spotlight) => {
				const hasLocalCommonName = Boolean(spotlight.commonName?.trim());
				const alreadyLoaded = Boolean(gbifCommonNamesById[spotlight.id]);
				return !hasLocalCommonName && !alreadyLoaded;
			});
			if (!targets.length) return;

			const resolvedEntries = await Promise.all(
				targets.map(async (spotlight): Promise<[number, string | null]> => {
					const taxonKey = await resolveGbifTaxonKeyFromName(getScientificName(spotlight.taxonomy));
					if (!taxonKey) return [spotlight.id, null];
					if (gbifCommonNameCache.has(taxonKey)) {
						return [spotlight.id, gbifCommonNameCache.get(taxonKey) ?? null];
					}
					const gbifName = await fetchGbifCommonName(taxonKey);
					gbifCommonNameCache.set(taxonKey, gbifName);
					return [spotlight.id, gbifName];
				})
			);

			if (cancelled) return;
			setGbifCommonNamesById((prev) => {
				const next = { ...prev };
				let changed = false;
				for (const [id, commonName] of resolvedEntries) {
					if (commonName?.trim()) {
						const normalized = commonName.trim();
						if (next[id] !== normalized) {
							next[id] = normalized;
							changed = true;
						}
					}
				}
				return changed ? next : prev;
			});
		}

		void loadMissingCommonNames();
		return () => {
			cancelled = true;
		};
	}, [gbifCommonNamesById]);

	function getDisplayCommonName(spotlight: SpotlightWithImage): string {
		const local = spotlight.commonName?.trim();
		if (local) return local;
		const fromGbif = gbifCommonNamesById[spotlight.id]?.trim();
		if (fromGbif) return fromGbif;
		return getScientificName(spotlight.taxonomy);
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
				<SelectedOrganismCard
					key={activeOrganism.id}
					spotlight={activeOrganism}
					resolvedCommonName={getDisplayCommonName(activeOrganism)}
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

/**
 * Text size tier for the description box, chosen by length. Each cutoff sits below the number of
 * characters that tier's box can hold, so the text always fits. Class names are written out in full
 * because Tailwind only generates classes it can find as complete strings in the source.
 */
function getDescriptionTextSize(description: string): string {
	if (description.length <= 130) return "text-[6cqw]";
	if (description.length <= 190) return "text-[5cqw]";
	if (description.length <= 250) return "text-[4.4cqw]";
	return "text-[3.8cqw]";
}

function SelectedOrganismCard({
	spotlight,
	resolvedCommonName
}: {
	spotlight: SpotlightWithImage;
	resolvedCommonName: string;
}) {
	const [imageFailed, setImageFailed] = useState(false);
	// `undefined` while the GBIF lookup is in flight.
	const [iucnStatus, setIucnStatus] = useState<string>();
	const commonName = resolvedCommonName;
	const scientificName = getScientificName(spotlight.taxonomy);
	const imageSrc = spotlight.imageFileUrl_ODE || DEFAULT_IMAGE_SRC;
	const accent = IUCN_ACCENT[iucnStatus ?? ""] ?? OCEAN_ACCENT;
	const imageAttribution = getImageAttributionDetails(spotlight);
	const taxonomyHref = exploreUrl({ table: "taxonomy", taxonomy: spotlight.taxonomy });

	useEffect(() => {
		let cancelled = false;
		(async () => {
			const taxonKey = await resolveGbifTaxonKeyFromName(scientificName);
			const status = taxonKey ? await fetchGbifIucnStatus(taxonKey) : null;
			if (!cancelled) setIucnStatus(status ?? "Not Evaluated");
		})();
		return () => {
			cancelled = true;
		};
	}, [scientificName]);

	return (
		<div className="flex flex-col items-center">
			{/*
			 * daisyUI hover-3d tilts its first child using the 8 empty hover-zone divs layered on top,
			 * so nothing inside the card face can be clickable, hoverable, or scrollable.
			 */}
			<div className="hover-3d group z-2 w-full max-w-md">
				{/*
				 * The card is a container query root with a fixed 5:7 ratio, and everything inside is sized in cqw
				 * (% of the card's width). The whole card therefore scales as one piece, so every card has the same
				 * proportions at any screen size. Colors are fixed (not theme tokens) so it reads as a physical card
				 * in both light and dark mode.
				 */}
				<div className="@container aspect-5/7 w-full">
					{/* Foil frame: the card's outer edge, tinted by IUCN status like a rarity tier. */}
					<div
						className="h-full w-full rounded-[5.5cqw] p-[1.8cqw]"
						style={{
							background: `linear-gradient(145deg, ${accent.light} 0%, ${accent.mid} 22%, ${accent.dark} 48%, ${accent.mid} 74%, ${accent.light} 100%)`,
							boxShadow: `0 14px 45px -12px rgba(0,0,0,0.6), 0 0 32px -8px ${accent.glow}`
						}}
					>
						{/* Hairline between the foil and the card face. */}
						<div className="h-full w-full rounded-[4.2cqw] bg-[#040a1a] p-[0.45cqw]">
							{/* Card face: deep-ocean gradient. */}
							<div className="relative h-full w-full overflow-hidden rounded-[3.8cqw] bg-[linear-gradient(180deg,#14306b_0%,#0b1c47_42%,#060d24_100%)]">
								{/* Backdrop: soft light from the top, drifting bubbles, and waves along the bottom. */}
								<svg
									viewBox="0 0 100 140"
									preserveAspectRatio="xMidYMid slice"
									className="pointer-events-none absolute inset-0 h-full w-full"
									aria-hidden
								>
									<defs>
										<radialGradient id="spotlight-card-glow" cx="50%" cy="0%" r="75%">
											<stop offset="0%" stopColor="#64abdc" stopOpacity="0.38" />
											<stop offset="100%" stopColor="#64abdc" stopOpacity="0" />
										</radialGradient>
									</defs>
									<rect width="100" height="140" fill="url(#spotlight-card-glow)" />
									<g fill="none" stroke="#7dbae5" strokeWidth="0.35" opacity="0.28">
										<path d="M0 121 Q12.5 115 25 121 T50 121 T75 121 T100 121" />
										<path d="M0 127 Q12.5 121 25 127 T50 127 T75 127 T100 127" />
										<path d="M0 133 Q12.5 127 25 133 T50 133 T75 133 T100 133" />
									</g>
									<g fill="none" stroke="#ffffff" strokeWidth="0.3" opacity="0.35">
										<circle cx="6" cy="38" r="1.6" />
										<circle cx="94" cy="52" r="1" />
										<circle cx="92" cy="28" r="2.2" />
										<circle cx="4" cy="86" r="1.2" />
										<circle cx="96" cy="98" r="1.8" />
										<circle cx="9" cy="114" r="1.4" />
										<circle cx="88" cy="112" r="1" />
									</g>
								</svg>

								<div className="relative z-10 flex h-full flex-col gap-[2.2cqw] p-[3cqw]">
									{/* Name plate: common name + scientific name (left), ODE logo medallion (right). */}
									<div
										className="relative flex shrink-0 items-center gap-[2.5cqw] overflow-hidden rounded-[2.2cqw] border border-l-[1cqw] border-white/20 px-[3cqw] py-[1.8cqw] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_0.6cqw_1.6cqw_rgba(0,0,0,0.35)]"
										style={{
											background: "linear-gradient(105deg, #1f4797 0%, #183a80 50%, #11295c 100%)",
											borderLeftColor: accent.mid
										}}
									>
										<div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-white/15 to-transparent" />
										<div className="relative min-w-0 flex-1">
											<h3
												className={`${nameFont.className} truncate text-[6.6cqw] font-semibold leading-[1.1] text-white [text-shadow:0_0.3cqw_0_rgba(0,0,0,0.45)]`}
											>
												{commonName}
											</h3>
											<p className="truncate text-[3.8cqw] italic leading-snug text-[#a9d2f0]">{scientificName}</p>
										</div>
										<div
											className="relative flex h-[12.5cqw] w-[12.5cqw] shrink-0 items-center justify-center rounded-full p-[0.5cqw]"
											style={{
												background: `linear-gradient(145deg, ${accent.light}, ${accent.mid} 55%, ${accent.dark})`,
												boxShadow: `0 0 2.4cqw -0.4cqw ${accent.glow}`
											}}
										>
											<Image
												src="/images/ode_logo_clean.svg"
												alt=""
												width={40}
												height={40}
												className="h-full w-full rounded-full bg-[#0a1a42]"
											/>
										</div>
									</div>

									{/* Art window: foil-edged, with viewfinder corners, the IUCN status, and the specimen number. */}
									<div
										className="aspect-video w-full shrink-0 rounded-[2cqw] p-[0.6cqw]"
										style={{
											background: `linear-gradient(135deg, ${accent.light}, ${accent.mid} 45%, ${accent.dark})`
										}}
									>
										<div className="relative h-full w-full overflow-hidden rounded-[1.5cqw] bg-black/50">
											{imageFailed ? (
												<div className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-sky-900/70 to-indigo-900/70 text-[14cqw] font-semibold text-white/85">
													{commonName.charAt(0).toUpperCase()}
												</div>
											) : (
												<Image
													src={imageSrc}
													alt={commonName}
													fill
													sizes="(max-width: 1024px) 100vw, 420px"
													className="object-cover object-center"
													onError={() => setImageFailed(true)}
												/>
											)}
											{/* Vignette and a glass glare across the top-left. */}
											<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_100%_at_50%_40%,transparent_55%,rgba(2,8,26,0.55)_100%),linear-gradient(120deg,rgba(255,255,255,0.16)_0%,transparent_35%)]" />
											<span className="pointer-events-none absolute left-[1.6cqw] top-[1.6cqw] h-[3cqw] w-[3cqw] border-l-[0.4cqw] border-t-[0.4cqw] border-white/70" />
											<span className="pointer-events-none absolute right-[1.6cqw] top-[1.6cqw] h-[3cqw] w-[3cqw] border-r-[0.4cqw] border-t-[0.4cqw] border-white/70" />
											<span className="pointer-events-none absolute bottom-[1.6cqw] left-[1.6cqw] h-[3cqw] w-[3cqw] border-b-[0.4cqw] border-l-[0.4cqw] border-white/70" />
											<span className="pointer-events-none absolute bottom-[1.6cqw] right-[1.6cqw] h-[3cqw] w-[3cqw] border-b-[0.4cqw] border-r-[0.4cqw] border-white/70" />
											<div
												className={`${nameFont.className} absolute bottom-[2.2cqw] left-[5.6cqw] flex items-center gap-[1.4cqw] rounded-full bg-black/60 px-[2.4cqw] py-[1cqw] text-[3.2cqw] leading-none text-white backdrop-blur-sm`}
											>
												<span className="text-white/60">IUCN</span>
												<span
													className="h-[2cqw] w-[2cqw] rounded-full"
													style={{ backgroundColor: accent.dot, boxShadow: `0 0 1.6cqw ${accent.dot}` }}
												/>
												<span>{iucnStatus ?? "Loading..."}</span>
											</div>
											<div
												className={`${nameFont.className} absolute right-[5.6cqw] top-[2.2cqw] rounded-full bg-black/60 px-[2.4cqw] py-[1cqw] text-[3cqw] leading-none text-white/80 backdrop-blur-sm`}
											>
												No. {String(spotlight.id).padStart(3, "0")}
											</div>
										</div>
									</div>

									{/*
									 * Description box (the "attack text" area). It takes all the height the other parts leave over, so it
									 * is the same size for every spotlight. Shorter descriptions get larger text so they fill it, longer
									 * ones get smaller text. overflow-hidden only matters for legacy descriptions over the length limit,
									 * so one oversized description can't push the art and footer out of the card.
									 */}
									<div className="relative min-h-0 flex-1 rounded-[2.2cqw] bg-linear-to-b from-[#f6fafe] to-[#d3e5f3] shadow-[inset_0_0_0_0.4cqw_rgba(255,255,255,0.75),inset_0_1px_5px_rgba(15,23,42,0.3)]">
										{/* Faint ODE logo watermark behind the text. */}
										<div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2.2cqw]">
											<Image
												src="/images/ode_logo_clean.svg"
												alt=""
												width={120}
												height={120}
												className="absolute bottom-[-6cqw] right-[-6cqw] h-[38cqw] w-[38cqw] opacity-[0.08]"
											/>
										</div>
										<div
											className={`${nameFont.className} absolute left-[3.5cqw] top-0 z-10 -translate-y-1/2 rounded-full px-[2.6cqw] py-[0.9cqw] text-[2.6cqw] font-semibold uppercase leading-none tracking-widest text-[#06122e] shadow-[0_0.3cqw_1cqw_rgba(0,0,0,0.4)]`}
											style={{ background: `linear-gradient(90deg, ${accent.light}, ${accent.mid})` }}
										>
											Field notes
										</div>
										<div className="relative h-full overflow-hidden p-[3cqw] pt-[3.4cqw]">
											<p
												className={`wrap-break-word leading-[1.4] text-[#0f1d3d] ${getDescriptionTextSize(spotlight.description)}`}
											>
												{spotlight.description}
											</p>
										</div>
									</div>

									{/* Footer: source project (left), website (right). */}
									<div className="flex shrink-0 items-center justify-between gap-[2cqw] px-[1cqw] text-[3.2cqw] leading-none">
										<span className="truncate text-[#a9d2f0]">
											<span
												className={`${nameFont.className} mr-[1.2cqw] text-[2.6cqw] font-semibold uppercase tracking-widest`}
												style={{ color: accent.light }}
											>
												Project
											</span>
											<span className="font-semibold text-white/90">{spotlight.project_id}</span>
										</span>
										{/* QR code placeholder: taxonomy-page QR link will render here later. */}
										<span
											className={`${nameFont.className} shrink-0 font-medium`}
											style={{ color: accent.light }}
										>
											oceandnaexplorer.org
										</span>
									</div>
								</div>

								{/* Holographic sheen that sweeps across the card on hover. */}
								<div className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(115deg,transparent_20%,rgba(255,60,170,0.4)_34%,rgba(60,220,255,0.42)_48%,rgba(255,235,80,0.36)_62%,transparent_76%)] bg-size-[300%_300%] bg-position-[0%_0%] opacity-0 mix-blend-color-dodge transition-[background-position,opacity] duration-1000 group-hover:bg-position-[100%_100%] group-hover:opacity-100" />
							</div>
						</div>
					</div>
				</div>
				<div></div>
				<div></div>
				<div></div>
				<div></div>
				<div></div>
				<div></div>
				<div></div>
				<div></div>
			</div>

			{/* Photo credit lives outside the card face because hover-3d blocks hovering inside it. */}
			<div className="mt-4 flex w-full flex-wrap items-center justify-center gap-3">
				<Link href={taxonomyHref} className="btn btn-primary btn-sm">
					View taxonomy
				</Link>
				<ImageAttributionIcon attribution={imageAttribution} fallbackTitle={commonName} />
			</div>
		</div>
	);
}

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

function getImageAttributionDetails(spotlight: SpotlightWithImage): ImageAttributionDetails {
	const image = spotlight.Image;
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

function ImageAttributionIcon({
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
							<p>
								<a
									className="link link-primary break-all"
									href={attribution.attributionUrl}
									target="_blank"
									rel="noreferrer"
								>
									{attribution.attributionUrl}
								</a>
							</p>
						) : null}
						{attribution.imageSourceUrl ? (
							<p>
								<a
									className="link link-primary break-all"
									href={attribution.imageSourceUrl}
									target="_blank"
									rel="noreferrer"
								>
									{attribution.imageSourceUrl}
								</a>
							</p>
						) : null}
						{licenseText ? (
							<p>
								{attribution.licenseUrl ? (
									<a
										className="link link-primary break-all"
										href={attribution.licenseUrl}
										target="_blank"
										rel="noreferrer"
									>
										{licenseText}
									</a>
								) : (
									licenseText
								)}
							</p>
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
