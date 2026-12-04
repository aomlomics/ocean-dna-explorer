import { DeadValueEnum, DeadValues } from "@/types/enums";

// A submitter marks a field as not applicable with a dead value.
// Numbers and dates store that as a sentinel from DeadValueEnum (for example -9999).
// Strings store the phrase itself ("not applicable: control sample").
// null means the column was left blank. A real 0 is a measurement.

const DEAD_PHRASE_BY_LOWER = new Map(DeadValues.map((phrase) => [phrase.toLowerCase(), phrase]));

export const fieldLabelClass = "text-xs font-medium text-base-content/60";

export type Fact =
	| { kind: "empty" }
	| { kind: "dead"; label: string }
	| { kind: "number"; value: number }
	| { kind: "text"; value: string }
	| { kind: "date"; value: Date };

type SearchFilter = [string, string, string, string];

export type EnvMeasurement = {
	field: string;
	display: string;
	unit?: string;
	method?: { field: string; value: string };
};

export type EnvGroup = {
	title: string;
	items: EnvMeasurement[];
};

export type DeadGroup = {
	phrase: string;
	fields: string[];
};

type EnvGroupTitle = "Depth" | "Water and weather" | "Chemistry";

type EnvFieldDef = {
	field: string;
	group: EnvGroupTitle;
	/** Meters are encoded in the field name (*InMeters). Other units come from a companion column. */
	meters?: true;
	unitField?: string;
	methodField?: string;
};

const ENV_GROUPS: EnvGroupTitle[] = ["Depth", "Water and weather", "Chemistry"];

const ENV_FIELDS: EnvFieldDef[] = [
	{ field: "minimumDepthInMeters", group: "Depth", meters: true },
	{ field: "maximumDepthInMeters", group: "Depth", meters: true },
	{ field: "tot_depth_water_col", group: "Depth" },
	{ field: "elev", group: "Depth" },
	{ field: "samp_weather", group: "Water and weather" },
	{ field: "temp", group: "Water and weather" },
	{ field: "chlorophyll", group: "Water and weather" },
	{ field: "light_intensity", group: "Water and weather" },
	{ field: "ph", group: "Water and weather", methodField: "ph_meth" },
	{ field: "salinity", group: "Water and weather" },
	{ field: "suspend_part_matter", group: "Water and weather" },
	{ field: "tidal_stage", group: "Water and weather" },
	{ field: "turbidity", group: "Water and weather" },
	{ field: "water_current", group: "Water and weather" },
	{ field: "solar_irradiance", group: "Water and weather" },
	{ field: "wind_direction", group: "Water and weather" },
	{ field: "wind_speed", group: "Water and weather" },
	{ field: "misc_param", group: "Water and weather" },
	{ field: "diss_inorg_carb", group: "Chemistry", unitField: "diss_inorg_carb_unit" },
	{ field: "diss_inorg_nitro", group: "Chemistry", unitField: "diss_inorg_nitro_unit" },
	{ field: "diss_org_carb", group: "Chemistry", unitField: "diss_org_carb_unit" },
	{ field: "diss_org_nitro", group: "Chemistry", unitField: "diss_org_nitro_unit" },
	{ field: "diss_oxygen", group: "Chemistry", unitField: "diss_oxygen_unit" },
	{ field: "tot_diss_nitro", group: "Chemistry", unitField: "tot_diss_nitro_unit" },
	{ field: "tot_inorg_nitro", group: "Chemistry", unitField: "tot_inorg_nitro_unit" },
	{ field: "tot_nitro", group: "Chemistry", unitField: "tot_nitro_unit" },
	{ field: "tot_part_carb", group: "Chemistry", unitField: "tot_part_carb_unit" },
	{ field: "tot_org_carb", group: "Chemistry", unitField: "tot_org_carb_unit", methodField: "tot_org_c_meth" },
	{
		field: "tot_nitro_content",
		group: "Chemistry",
		unitField: "tot_nitro_content_unit",
		methodField: "tot_nitro_cont_meth"
	},
	{ field: "tot_carb", group: "Chemistry", unitField: "tot_carb_unit" },
	{ field: "part_org_carb", group: "Chemistry", unitField: "part_org_carb_unit" },
	{ field: "part_org_nitro", group: "Chemistry", unitField: "part_org_nitro_unit" },
	{ field: "nitrate", group: "Chemistry", unitField: "nitrate_unit" },
	{ field: "nitrite", group: "Chemistry", unitField: "nitrite_unit" },
	{ field: "nitro", group: "Chemistry", unitField: "nitro_unit" },
	{ field: "org_carb", group: "Chemistry", unitField: "org_carb_unit" },
	{ field: "org_matter", group: "Chemistry", unitField: "org_matter_unit" },
	{ field: "org_nitro", group: "Chemistry", unitField: "org_nitro_unit" },
	{ field: "ammonium", group: "Chemistry", unitField: "ammonium_unit" },
	{ field: "carbonate", group: "Chemistry", unitField: "carbonate_unit" },
	{ field: "hydrogen_ion", group: "Chemistry" },
	{ field: "nitrate_plus_nitrite", group: "Chemistry", unitField: "nitrate_plus_nitrite_unit" },
	{ field: "omega_arag", group: "Chemistry" },
	{ field: "pco2", group: "Chemistry", unitField: "pco2_unit" },
	{ field: "phosphate", group: "Chemistry", unitField: "phosphate_unit" },
	{ field: "pressure", group: "Chemistry", unitField: "pressure_unit" },
	{ field: "silicate", group: "Chemistry", unitField: "silicate_unit" },
	{ field: "tot_alkalinity", group: "Chemistry", unitField: "tot_alkalinity_unit" },
	{ field: "transmittance", group: "Chemistry", unitField: "transmittance_unit" }
];

function deadPhraseForSentinel(value: number): string | null {
	if (!Number.isInteger(value)) return null;
	const phrase = (DeadValueEnum as Record<number, string | undefined>)[value];
	return typeof phrase === "string" ? phrase : null;
}

function deadPhraseForString(value: string): string | null {
	const fromPhrase = DEAD_PHRASE_BY_LOWER.get(value.toLowerCase());
	if (fromPhrase) return fromPhrase;
	if (/^-?\d+$/.test(value)) {
		return deadPhraseForSentinel(Number(value));
	}
	return null;
}

export function classifyFact(value: unknown): Fact {
	if (value == null) return { kind: "empty" };

	if (typeof value === "number") {
		if (!Number.isFinite(value)) return { kind: "empty" };
		const phrase = deadPhraseForSentinel(value);
		if (phrase) return { kind: "dead", label: phrase };
		return { kind: "number", value };
	}

	if (value instanceof Date) {
		const time = value.getTime();
		if (Number.isNaN(time)) return { kind: "empty" };
		const phrase = deadPhraseForSentinel(time);
		if (phrase) return { kind: "dead", label: phrase };
		return { kind: "date", value };
	}

	if (typeof value === "string") {
		const trimmed = value.trim();
		if (!trimmed) return { kind: "empty" };
		const phrase = deadPhraseForString(trimmed);
		if (phrase) return { kind: "dead", label: phrase };
		return { kind: "text", value: trimmed };
	}

	return { kind: "empty" };
}

export function formatRealNumber(value: number): string {
	if (Object.is(value, -0) || value === 0) return "0";
	if (Number.isInteger(value)) return value.toString();
	return Number(value.toPrecision(8)).toString();
}

export function formatSampleDate(date: Date): string {
	const hasTime = date.getHours() !== 0 || date.getMinutes() !== 0 || date.getSeconds() !== 0;
	return date.toLocaleString("en-US", {
		weekday: "short",
		month: "short",
		day: "numeric",
		year: "numeric",
		...(hasTime ? { hour: "numeric", minute: "2-digit", timeZoneName: "short" } : {})
	});
}

export type DateLine = { field: string; text: string; muted: boolean };

function dateLine(field: string, fact: Fact): DateLine {
	if (fact.kind === "date") return { field, text: formatSampleDate(fact.value), muted: false };
	if (fact.kind === "dead") return { field, text: fact.label, muted: true };
	return { field, text: "—", muted: true };
}

export function describeEventDate(eventDate: Date, eventDateEnd: Date | null): DateLine[] {
	const start = classifyFact(eventDate);
	const end = classifyFact(eventDateEnd);
	if (start.kind === "date" && end.kind === "date") {
		return [
			{
				field: "eventDate",
				text: `${formatSampleDate(start.value)} – ${formatSampleDate(end.value)}`,
				muted: false
			}
		];
	}
	if (end.kind === "date") return [dateLine("eventDate", start), dateLine("eventDate_End_ODE", end)];
	return [dateLine("eventDate", start)];
}

export function categoryPillClass(category: string): string {
	const normalized = category.trim().toLowerCase();
	const base = "badge h-auto min-h-7 rounded-full border-0 px-3 py-1 text-sm font-semibold select-none wrap-anywhere";
	if (normalized === "sample") return `${base} badge-primary text-neutral-content`;
	if (normalized.startsWith("negative control")) return `${base} badge-warning text-warning-content`;
	if (normalized.startsWith("positive control")) return `${base} badge-success text-success-content`;
	if (normalized.startsWith("pcr standard")) return `${base} badge-secondary text-white`;
	return `${base} badge-neutral text-white`;
}

export function splitTerms(value: string): string[] {
	return value
		.split("|")
		.map((part) => part.trim())
		.filter(Boolean);
}

function sampleSearchHref(filters: SearchFilter[]): string {
	return `/search?table=sample&advanced=${encodeURIComponent(JSON.stringify(filters))}`;
}

export function expeditionSearchHref(projectId: string, expeditionId: string): string {
	return sampleSearchHref([
		["project_id", "equals", projectId],
		["expedition_id", "equals", expeditionId]
	]);
}

export function placeTermSearchHref(field: string, term: string): string {
	return sampleSearchHref([[field, "contains", term]]);
}

function sampleField(sample: object, field: string): unknown {
	return (sample as Record<string, unknown>)[field];
}

function measurementText(fact: Fact): string | null {
	if (fact.kind === "number") return formatRealNumber(fact.value);
	if (fact.kind === "text") return fact.value;
	return null;
}

function unitText(def: EnvFieldDef, sample: object): string | undefined {
	if (def.meters) return "m";
	if (!def.unitField) return undefined;
	const fact = classifyFact(sampleField(sample, def.unitField));
	if (fact.kind === "text") return fact.value;
	return undefined;
}

export function readEnvironment(sample: object): { groups: EnvGroup[]; dead: DeadGroup[] } {
	const grouped = new Map<EnvGroupTitle, EnvMeasurement[]>(ENV_GROUPS.map((title) => [title, []]));
	const deadEntries: { field: string; phrase: string }[] = [];

	for (const def of ENV_FIELDS) {
		const fact = classifyFact(sampleField(sample, def.field));
		const methodFact = def.methodField ? classifyFact(sampleField(sample, def.methodField)) : null;

		if (fact.kind === "dead") deadEntries.push({ field: def.field, phrase: fact.label });
		if (methodFact?.kind === "dead" && def.methodField) {
			deadEntries.push({ field: def.methodField, phrase: methodFact.label });
		}

		const display = measurementText(fact);
		const methodDisplay = methodFact ? measurementText(methodFact) : null;

		if (display) {
			const item: EnvMeasurement = { field: def.field, display };
			const unit = unitText(def, sample);
			if (unit) item.unit = unit;
			if (methodDisplay && def.methodField) item.method = { field: def.methodField, value: methodDisplay };
			grouped.get(def.group)!.push(item);
		} else if (methodDisplay && def.methodField) {
			grouped.get(def.group)!.push({ field: def.methodField, display: methodDisplay });
		}
	}

	const deadByPhrase = new Map<string, string[]>();
	for (const entry of deadEntries) {
		const fields = deadByPhrase.get(entry.phrase) ?? [];
		fields.push(entry.field);
		deadByPhrase.set(entry.phrase, fields);
	}

	return {
		groups: ENV_GROUPS.flatMap((title) => {
			const items = grouped.get(title) ?? [];
			return items.length ? [{ title, items }] : [];
		}),
		dead: Array.from(deadByPhrase, ([phrase, fields]) => ({ phrase, fields }))
	};
}
