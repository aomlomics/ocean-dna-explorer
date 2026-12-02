"use client";

import Image from "next/image";
import Link from "next/link";
import { Fredoka } from "next/font/google";
import { type ReactNode, useEffect, useState } from "react";
import { exploreUrl } from "@/app/helpers/utils";
import { fetchGbifIucnStatus, getScientificName } from "@/app/helpers/gbif";
import { getImageAttributionDetails, ImageAttributionIcon, type SpotlightImage } from "./ImageAttribution";
import type { TaxonomySpotlightModel } from "@/app/generated/prisma/models";

export type SpotlightWithImage = TaxonomySpotlightModel & { Image?: SpotlightImage };

export const DEFAULT_SPOTLIGHT_IMAGE = "/images/featured_organisms/lanternfish.webp";

const nameFont = Fredoka({ subsets: ["latin"], weight: ["500", "600"], display: "swap" });

type CardAccent = { light: string; mid: string; dark: string };

//foil colors per iucn status, so the card's edge works like a conservation "rarity" tier. unevaluated taxa use the site's blues
const OCEAN_ACCENT: CardAccent = { light: "#b8d9f0", mid: "#64abdc", dark: "#233d7f" };
const EXTINCT_ACCENT: CardAccent = { light: "#d4c6ee", mid: "#8f78c8", dark: "#44307a" };
const IUCN_ACCENT: Record<string, CardAccent> = {
	"Least Concern": { light: "#b5e0cc", mid: "#4aa37f", dark: "#1f5c47" },
	"Near Threatened": { light: "#d6e5a8", mid: "#9ab94a", dark: "#51661f" },
	Vulnerable: { light: "#f0dcaa", mid: "#d1a23c", dark: "#7a5614" },
	Endangered: { light: "#f0c9a6", mid: "#d98a45", dark: "#8a4417" },
	"Critically Endangered": { light: "#efb6bd", mid: "#cf5a68", dark: "#7d1f33" },
	"Extinct in the Wild": EXTINCT_ACCENT,
	Extinct: EXTINCT_ACCENT
};

//solid plate shared by the name plate and the description box so they match
const PANEL_CLASS = "rounded-[2.2cqw] bg-[#1a2336]";

//text size for the description box, picked by length
//each cutoff is below what that size can hold, so the text always fits
//class names are written out in full because tailwind only generates classes it finds as complete strings
function getDescriptionTextSize(description: string): string {
	if (description.length <= 130) return "text-[6cqw]";
	if (description.length <= 190) return "text-[5cqw]";
	if (description.length <= 250) return "text-[4.4cqw]";
	return "text-[3.8cqw]";
}

//foil gradient shared by the card's outer edge and the art window's border
const foilGradient = (accent: CardAccent) =>
	`linear-gradient(145deg, ${accent.light} 0%, ${accent.mid} 22%, ${accent.dark} 48%, ${accent.mid} 74%, ${accent.light} 100%)`;

//pills stay in the card's navy so they read as labels on the face, not bright stickers.
//the iucn dot is the only tier color on a pill
const PILL_FILL = "#2a364c";
const PILL_TEXT = "#dce6f1";

function CardChip({ children, className = "" }: { children: ReactNode; className?: string }) {
	return (
		<span
			className={`${nameFont.className} inline-flex min-w-0 max-w-full items-center gap-[1.3cqw] whitespace-nowrap rounded-full px-[2.6cqw] py-[1cqw] text-[2.5cqw] font-semibold uppercase leading-none tracking-[0.12em] ${className}`}
			style={{ backgroundColor: PILL_FILL, color: PILL_TEXT }}
		>
			{children}
		</span>
	);
}

//foil edge, a dark hairline, then the card face. used by both sides of the card
function FoilFrame({
	accent,
	faceClassName,
	children
}: {
	accent: CardAccent;
	faceClassName: string;
	children: ReactNode;
}) {
	return (
		<div
			className="h-full w-full rounded-[5.5cqw] p-[1.8cqw]"
			style={{
				background: foilGradient(accent),
				boxShadow: `0 6px 18px -6px rgba(0,0,0,0.6), 0 0 18px -6px ${accent.mid}66`
			}}
		>
			<div className="h-full w-full rounded-[4.2cqw] bg-[#070d1a] p-[0.45cqw]">
				<div className={`relative h-full w-full overflow-hidden rounded-[3.8cqw] ${faceClassName}`}>{children}</div>
			</div>
		</div>
	);
}

function CardFront({
	spotlight,
	commonName,
	accent,
	iucnStatus
}: {
	spotlight: SpotlightWithImage;
	commonName: string;
	accent: CardAccent;
	iucnStatus?: string;
}) {
	const [imageFailed, setImageFailed] = useState(false);

	return (
		<FoilFrame
			accent={accent}
			faceClassName="bg-[radial-gradient(120%_55%_at_50%_0%,rgba(100,171,220,0.22),transparent_62%),linear-gradient(180deg,#192136_0%,#0f172a_100%)]"
		>
			<div className="flex h-full flex-col gap-[0.6cqw] px-[3cqw] py-[2cqw]">
				{/* name plate: common name + scientific name (left), ode logo (right) */}
				<div className={`flex shrink-0 items-center gap-[2.5cqw] px-[3cqw] py-[1.8cqw] ${PANEL_CLASS}`}>
					<div className="min-w-0 flex-1">
						<h3
							className={`${nameFont.className} truncate text-[6.6cqw] font-semibold leading-[1.1] text-white [text-shadow:0_0.3cqw_0_rgba(0,0,0,0.45)]`}
						>
							{commonName}
						</h3>
						<p className="truncate text-[3.8cqw] italic leading-snug text-slate-300">
							{getScientificName(spotlight.taxonomy)}
						</p>
					</div>
					<Image
						src="/images/ode_logo_clean.svg"
						alt=""
						width={40}
						height={40}
						className="h-[12.5cqw] w-[12.5cqw] shrink-0"
					/>
				</div>

				{/* art window, foil edged */}
				<div
					className="aspect-video w-full shrink-0 rounded-[2.2cqw] p-[0.6cqw]"
					style={{ background: foilGradient(accent) }}
				>
					<div className="relative h-full w-full overflow-hidden rounded-[1.6cqw] bg-black/50">
						{imageFailed ? (
							<div className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-sky-900/70 to-indigo-900/70 text-[14cqw] font-semibold text-white/85">
								{commonName.charAt(0).toUpperCase()}
							</div>
						) : (
							<Image
								src={spotlight.imageFileUrl_ODE || DEFAULT_SPOTLIGHT_IMAGE}
								alt={commonName}
								fill
								sizes="(max-width: 1024px) 100vw, 420px"
								className="object-cover object-center"
								onError={() => setImageFailed(true)}
							/>
						)}
						{/* vignette and a glass glare across the top left */}
						<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_100%_at_50%_40%,transparent_55%,rgba(2,8,26,0.55)_100%),linear-gradient(120deg,rgba(255,255,255,0.16)_0%,transparent_35%)]" />
					</div>
				</div>

				{/*
				 * description box (the "attack text" area). takes all the height the other parts leave over, so its the
				 * same size for every spotlight. shorter descriptions get larger text so they fill it, longer ones get
				 * smaller text. overflow-hidden only matters for old descriptions over the length limit, so one huge
				 * description cant push the art and footer out of the card
				 */}
				{/* top margin leaves room above the box for the chips that sit on its top edge */}
				<div className={`relative mt-[4cqw] min-h-0 flex-1 ${PANEL_CLASS}`}>
					{/* faint ode logo watermark behind the text */}
					<div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2.2cqw]">
						<Image
							src="/images/ode_logo_clean.svg"
							alt=""
							width={200}
							height={200}
							className="absolute bottom-[-16cqw] right-[-14cqw] h-[64cqw] w-[64cqw] opacity-[0.18]"
						/>
					</div>
					{/* chips on the top edge of the description box: title, then iucn status */}
					<div className="absolute left-[2cqw] top-0 z-10 flex max-w-[calc(100%-4cqw)] -translate-y-1/2 items-center gap-[1.8cqw]">
						<CardChip className="shrink-0">Field notes</CardChip>
						<CardChip className="min-w-0">
							<span className="shrink-0">IUCN</span>
							<span className="h-[1.7cqw] w-[1.7cqw] shrink-0 rounded-full" style={{ backgroundColor: accent.mid }} />
							<span className="min-w-0 truncate normal-case tracking-normal">{iucnStatus ?? "Loading..."}</span>
						</CardChip>
					</div>
					{/*
					 * the chips hang halfway below the top edge, so this padding clears that overhang
					 * and then leaves open space before the description starts
					 */}
					<div className="relative h-full overflow-hidden px-[3cqw] pb-[2.8cqw] pt-[6.4cqw]">
						<p
							className={`wrap-break-word leading-[1.4] text-slate-200 ${getDescriptionTextSize(spotlight.description)}`}
						>
							{spotlight.description}
						</p>
					</div>
				</div>

				{/* footer stamps: source project (left), website (right). same chip as field notes */}
				<div className="mt-[2.4cqw] flex shrink-0 items-center justify-between gap-[2cqw]">
					<CardChip className="min-w-0 max-w-[56%]">
						<span className="shrink-0">Project</span>
						<span className="min-w-0 truncate normal-case tracking-normal">{spotlight.project_id}</span>
					</CardChip>
					{/* qr code placeholder, taxonomy page qr link will render here later */}
					<CardChip className="shrink-0">
						<span className="normal-case tracking-normal">oceandnaexplorer.org</span>
					</CardChip>
				</div>
			</div>

			{/* holographic sheen that sweeps across the card on hover */}
			<div className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(115deg,transparent_20%,rgba(255,60,170,0.4)_34%,rgba(60,220,255,0.42)_48%,rgba(255,235,80,0.36)_62%,transparent_76%)] bg-size-[300%_300%] bg-position-[0%_0%] opacity-0 mix-blend-color-dodge transition-[background-position,opacity] duration-1000 group-hover:bg-position-[100%_100%] group-hover:opacity-100" />
		</FoilFrame>
	);
}

//back of the card, ode logo with the site address
function CardBack({ accent }: { accent: CardAccent }) {
	return (
		<FoilFrame accent={accent} faceClassName="flex flex-col items-center bg-[#0f172a] pb-[10cqw]">
			<Image
				src="/images/ode_logo_clean.svg"
				alt=""
				width={200}
				height={200}
				className="my-auto h-[42cqw] w-[42cqw]"
			/>
			<div className={`${nameFont.className} relative flex flex-col items-center gap-[1.2cqw]`}>
				<span className="text-[2.6cqw] font-semibold uppercase tracking-widest text-slate-400">Explore more at</span>
				<span className="text-[5cqw] font-medium tracking-wide" style={{ color: accent.light }}>
					oceandnaexplorer.org
				</span>
			</div>
		</FoilFrame>
	);
}

export default function SpotlightCard({
	spotlight,
	commonName
}: {
	spotlight: SpotlightWithImage;
	commonName: string;
}) {
	const [flipped, setFlipped] = useState(false);
	//undefined while the gbif lookup is running
	const [iucnStatus, setIucnStatus] = useState<string>();
	const scientificName = getScientificName(spotlight.taxonomy);
	const accent = IUCN_ACCENT[iucnStatus ?? ""] ?? OCEAN_ACCENT;

	useEffect(() => {
		let cancelled = false;
		fetchGbifIucnStatus(scientificName).then((status) => {
			if (!cancelled) setIucnStatus(status ?? "Not Evaluated");
		});
		return () => {
			cancelled = true;
		};
	}, [scientificName]);

	return (
		<div className="flex flex-col items-center">
			{/* TODO: assigned to Bayden. the card jumps 1px when you hover it, this is a bug in daisyUI hover-3d. need to find a fix or workaround */}
			{/*
			 * daisyUI hover-3d tilts its first child using the 8 empty hover zone divs layered on top,
			 * so nothing inside the card face can be clickable, hoverable, or scrollable.
			 * the slide-in stays on the card. the taxonomy link and photo credit below are outside it, so they stay put
			 */}
			<div
				className="hover-3d group z-2 w-full max-w-140 animate-card-swap cursor-pointer"
				role="button"
				tabIndex={0}
				aria-pressed={flipped}
				aria-label={`${commonName} trading card. Press to flip.`}
				onClick={() => setFlipped((f) => !f)}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						setFlipped((f) => !f);
					}
				}}
			>
				{/*
				 * hover-3d clips its first child (overflow: hidden), and a rotating card's near edge grows past its box
				 * under perspective. the padding gives it room so the flip and the shadow arent cut off.
				 * that box is now bigger than the card, so hover-3d's own rectangular shine (::before) and hover outline
				 * are turned off, the card has its own holographic sheen
				 */}
				<div className="p-[5%] outline-none before:hidden">
					{/*
					 * the card is a container query root with a fixed 5:7 ratio, and everything inside is sized in cqw
					 * (% of the card's width), so the whole card scales as one piece. colors are fixed (not theme tokens)
					 * and always dark to match the site's dark theme, so it looks the same in light and dark mode
					 */}
					<div className="@container aspect-5/7 w-full perspective-[3000px]">
						{/* flipper, rotates 180deg on Y to swap the front for the back. both faces hide their reverse side */}
						<div
							className={`relative h-full w-full transform-3d transition-transform duration-700 ${flipped ? "rotate-y-180" : ""}`}
						>
							<div className="absolute inset-0 backface-hidden">
								<CardFront spotlight={spotlight} commonName={commonName} accent={accent} iucnStatus={iucnStatus} />
							</div>
							<div className="absolute inset-0 rotate-y-180 backface-hidden">
								<CardBack accent={accent} />
							</div>
						</div>
					</div>
				</div>
				{Array.from({ length: 8 }, (_, i) => (
					<div key={i} />
				))}
			</div>

			{/* photo credit is outside the card face because hover-3d blocks hovering inside it */}
			<div className="mt-4 flex w-full flex-wrap items-center justify-center gap-3">
				<Link href={exploreUrl({ table: "taxonomy", taxonomy: spotlight.taxonomy })} className="btn btn-primary btn-sm">
					View taxonomy
				</Link>
				<ImageAttributionIcon attribution={getImageAttributionDetails(spotlight.Image)} fallbackTitle={commonName} />
			</div>
		</div>
	);
}
