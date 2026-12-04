import Link from "next/link";
import { LocationIcon } from "@/app/components/icons";
import {
	classifyFact,
	type Fact,
	fieldLabelClass,
	formatRealNumber,
	placeTermSearchHref,
	splitTerms
} from "@/app/components/explore/sample/sampleFacts";

const SCALE_FIELDS = ["env_broad_scale", "env_local_scale", "env_medium"] as const;

function deadPhrase(fact: Fact): string | null {
	return fact.kind === "dead" ? fact.label : null;
}

export default function SampleLocationCard({
	geo_loc_name,
	env_broad_scale,
	env_local_scale,
	env_medium,
	decimalLatitude,
	decimalLongitude
}: {
	geo_loc_name: string;
	env_broad_scale: string | null;
	env_local_scale: string | null;
	env_medium: string | null;
	decimalLatitude: number | null;
	decimalLongitude: number | null;
}) {
	const place = classifyFact(geo_loc_name);
	const latitude = classifyFact(decimalLatitude);
	const longitude = classifyFact(decimalLongitude);
	const scales = { env_broad_scale, env_local_scale, env_medium };
	const realScales = SCALE_FIELDS.flatMap((field) => {
		const fact = classifyFact(scales[field]);
		return fact.kind === "text" ? [{ field, value: fact.value }] : [];
	});
	const deadFields = [
		{ field: "geo_loc_name", phrase: deadPhrase(place) },
		...SCALE_FIELDS.map((field) => ({ field, phrase: deadPhrase(classifyFact(scales[field])) })),
		{ field: "decimalLatitude", phrase: deadPhrase(latitude) },
		{ field: "decimalLongitude", phrase: deadPhrase(longitude) }
	].flatMap((entry) => (entry.phrase ? [{ field: entry.field, phrase: entry.phrase }] : []));
	const deadByPhrase = new Map<string, string[]>();
	for (const entry of deadFields) {
		const fields = deadByPhrase.get(entry.phrase) ?? [];
		fields.push(entry.field);
		deadByPhrase.set(entry.phrase, fields);
	}
	const showCoordinates = latitude.kind === "number" || longitude.kind === "number";

	return (
		<section className="flex h-full flex-col rounded-xl bg-base-200 p-6">
			<div className="flex items-center gap-2">
				<LocationIcon className="size-5! shrink-0 text-primary" />
				<h2 className="text-base font-semibold text-base-content/80 sm:text-lg">Location</h2>
			</div>

			{place.kind === "text" ? (
				<div className="mt-4 min-w-0">
					<h3 className="text-2xl font-bold leading-snug text-pretty">
						{splitTerms(place.value).map((term, index) => (
							<span key={`geo-${index}`}>
								{index > 0 ? <span className="text-base-content/40"> | </span> : null}
								<Link
									href={placeTermSearchHref("geo_loc_name", term)}
									title="Search samples where geo_loc_name contains this term"
									className="text-primary hover:underline wrap-anywhere"
								>
									{term}
								</Link>
							</span>
						))}
					</h3>
					<div className={`${fieldLabelClass} mt-1`}>geo_loc_name</div>
				</div>
			) : null}

			{showCoordinates ? (
				<dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2">
					{latitude.kind === "number" ? (
						<div className="min-w-0">
							<dd className="text-lg font-semibold tabular-nums text-base-content/85">
								{formatRealNumber(latitude.value)}
							</dd>
							<dt className={fieldLabelClass}>decimalLatitude</dt>
						</div>
					) : null}
					{longitude.kind === "number" ? (
						<div className="min-w-0">
							<dd className="text-lg font-semibold tabular-nums text-base-content/85">
								{formatRealNumber(longitude.value)}
							</dd>
							<dt className={fieldLabelClass}>decimalLongitude</dt>
						</div>
					) : null}
				</dl>
			) : null}

			{realScales.length > 0 ? (
				<dl className="mt-5 space-y-3">
					{realScales.map((scale) => (
						<div key={scale.field} className="min-w-0">
							<dt className={fieldLabelClass}>{scale.field}</dt>
							<dd className="mt-0.5 text-sm leading-snug">
								{splitTerms(scale.value).map((term, index) => (
									<span key={`${scale.field}-${index}`}>
										{index > 0 ? <span className="text-base-content/40"> | </span> : null}
										<Link
											href={placeTermSearchHref(scale.field, term)}
											title={`Search samples where ${scale.field} contains this term`}
											className="link link-primary link-hover wrap-anywhere"
										>
											{term}
										</Link>
									</span>
								))}
							</dd>
						</div>
					))}
				</dl>
			) : null}

			{deadByPhrase.size > 0 ? (
				<div className="mt-5 space-y-3">
					{Array.from(deadByPhrase, ([phrase, fields]) => (
						<div key={phrase}>
							<p className="text-sm italic text-base-content/60">{phrase}</p>
							<div className="mt-1.5 flex flex-wrap gap-1.5">
								{fields.map((field) => (
									<span
										key={field}
										className="rounded bg-base-100/50 px-2 py-0.5 text-xs text-base-content/65 break-all"
									>
										{field}
									</span>
								))}
							</div>
						</div>
					))}
				</div>
			) : null}
		</section>
	);
}
