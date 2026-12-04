import Link from "next/link";
import {
	categoryPillClass,
	classifyFact,
	describeEventDate,
	expeditionSearchHref
} from "@/app/components/explore/sample/sampleFacts";

export function SampleCategoryBadge({ samp_category }: { samp_category: string }) {
	return (
		<span className={categoryPillClass(samp_category)} title={`samp_category: ${samp_category}`}>
			{samp_category}
		</span>
	);
}

export default function SampleHeaderMeta({
	neg_cont_type,
	pos_cont_type,
	eventDate,
	eventDateEnd,
	expedition_id,
	project_id
}: {
	neg_cont_type: string | null;
	pos_cont_type: string | null;
	eventDate: Date;
	eventDateEnd: Date | null;
	expedition_id: string;
	project_id: string;
}) {
	const subtypes = [
		{ field: "neg_cont_type", fact: classifyFact(neg_cont_type) },
		{ field: "pos_cont_type", fact: classifyFact(pos_cont_type) }
	].flatMap(({ field, fact }) => (fact.kind === "text" ? [{ field, value: fact.value }] : []));
	const dates = describeEventDate(eventDate, eventDateEnd);

	return (
		<div className="mt-2 space-y-1 text-sm text-base-content/80">
			<div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
				{dates.map((line) => (
					<div key={line.field}>
						<span className="font-medium text-base-content/70">{line.field}: </span>
						<span className={line.muted ? "italic text-base-content/60" : "font-medium text-base-content"}>
							{line.text}
						</span>
					</div>
				))}

				<div>
					<span className="font-medium text-base-content/70">expedition_id: </span>
					<Link
						href={expeditionSearchHref(project_id, expedition_id)}
						className="link link-primary link-hover font-medium"
						title="Search samples from this expedition in this project"
					>
						{expedition_id}
					</Link>
				</div>
			</div>

			{subtypes.length > 0 ? (
				<div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
					{subtypes.map((subtype) => (
						<div key={subtype.field}>
							<span className="font-medium text-base-content/70">{subtype.field}: </span>
							<span>{subtype.value}</span>
						</div>
					))}
				</div>
			) : null}
		</div>
	);
}
