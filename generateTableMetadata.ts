import * as PrismaZodTypes from "./prisma/generated/zod";
import type { ZodEnum, ZodObject, ZodType } from "zod";
import type { Prisma } from "./app/generated/prisma/browser";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

type ModelName = Prisma.ModelName;

type RelationMetadata = Readonly<{
	field: string;
	table: ModelName;
	type: "one-to-one" | "one-to-many" | "many-to-one" | "many-to-many";
}>;

type RelationPaths = Partial<
	Record<Uncapitalize<ModelName> | ModelName, readonly [RelationMetadata, ...RelationMetadata[]]>
>;

type TableMetadataValue = Readonly<{
	plural: string;
	description: string;
	schema: Readonly<ZodObject<Record<string, any>>>;
	enumSchema: Readonly<ZodEnum<Record<string, string>>>;
	relations: readonly RelationMetadata[];
	relationPaths: Readonly<RelationPaths>;
	titleField: string | readonly string[];
	subFields?: readonly string[];
	fieldOrder?: readonly string[];
}>;

function uncapitalizeTable(table: ModelName) {
	return (table.charAt(0).toLowerCase() + table.slice(1)) as Uncapitalize<ModelName>;
}

function capitalizeTable(table: Uncapitalize<ModelName>) {
	return (table.charAt(0).toUpperCase() + table.slice(1)) as ModelName;
}

const TableMetadata = {
	project: {
		plural: "Projects",
		description:
			"Research initiatives collecting eDNA samples, with metadata on study design, objectives, and participating institutions.",
		schema: PrismaZodTypes.ProjectSchema,
		enumSchema: PrismaZodTypes.ProjectScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.ProjectWithRelationsSchema,
		titleField: "project_id",
		subFields: [
			"Samples",
			"Libraries",
			"Analyses",
			"project_name",
			"study_factor",
			"institution",
			"project_contact",
			"sample_type"
		],
		fieldOrder: [
			"project_name",
			"project_contact",
			"institution",
			"institutionID",
			"recordedBy",
			"recordedByID",
			"study_factor",
			"assay_type"
		]
	},
	sample: {
		plural: "Samples",
		description:
			"Environmental material samples, such as water or soil, collected for Analysis with metadata on collection, environmental conditions, storage, and processing methods.",
		schema: PrismaZodTypes.SampleSchema,
		enumSchema: PrismaZodTypes.SampleScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.SampleWithRelationsSchema,
		titleField: ["project_id", "samp_name"],
		subFields: ["Libraries", "Taxonomies", "geo_loc_name"],
		fieldOrder: [
			"samp_name",
			"eventDate",
			"decimalLatitude",
			"decimalLongitude",
			"minimumDepthInMeters",
			"maximumDepthInMeters",
			"tot_depth_water_col",
			"geo_loc_name",
			"env_broad_scale",
			"env_local_scale",
			"env_medium",
			"samp_category",
			"neg_cont_type",
			"pos_cont_type",
			"expedition_id",
			"line_id",
			"station_id",
			"serial_number"
		]
	},
	assay: {
		plural: "Assays",
		description:
			"Molecular targets, primer sequences, primer references, and expected amplicon sizes for specific molecular Analyses.",
		schema: PrismaZodTypes.AssaySchema,
		enumSchema: PrismaZodTypes.AssayScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.AssayWithRelationsSchema,
		titleField: "assay_name",
		subFields: [
			"AssayPreps",
			"Analyses",
			"pcr_primer_name_forward",
			"pcr_primer_forward",
			"pcr_primer_name_reverse",
			"pcr_primer_reverse"
		]
	},
	assayPrep: {
		plural: "AssayPreps",
		description:
			"Protocol-specific details describing the laboratory procedures used to perform an Assay, such as the chemicals, instruments, and conditions employed for Sample processing and sequencing.",
		schema: PrismaZodTypes.AssayPrepSchema,
		enumSchema: PrismaZodTypes.AssayPrepScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.AssayPrepWithRelationsSchema,
		titleField: ["project_id", "assay_name"],
		fieldOrder: [
			"assay_type",
			"thermocycler",
			"commercial_mm",
			"custom_mm",
			"pcr_cond",
			"amplificationReactionVolume",
			"assay_validation",
			"pcr_primer_vol_forward",
			"pcr_primer_vol_reverse",
			"pcr_primer_conc_forward",
			"pcr_primer_conc_reverse",
			"probe_seq",
			"probe_conc",
			"pcr_dna_vol",
			"pcr_rep",
			"pcr_cycles"
		]
	},
	library: {
		plural: "Libraries",
		description:
			"Collections of sequencing library molecular preparation details (PCR amplification and indexing), the sequencing instrumentation and run parameters, and metadata for the generated DNA sequence files.",
		schema: PrismaZodTypes.LibrarySchema,
		enumSchema: PrismaZodTypes.LibraryScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.LibraryWithRelationsSchema,
		titleField: ["project_id", "lib_id"],
		subFields: ["Sample", "assay_name", "seq_run_id"],
		fieldOrder: [
			"samp_name",
			"seq_run_id",
			"platform",
			"instrument",
			"seq_kit",
			"lib_layout",
			"input_read_count",
			"lib_conc",
			"lib_conc_unit",
			"phix_perc"
		]
	},
	analysis: {
		plural: "Analyses",
		description:
			"Bioinformatic processing runs that convert raw sequence data into Occurrences (counts) of Features (DNA sequences), documenting all parameters and methods used.",
		schema: PrismaZodTypes.AnalysisSchema,
		enumSchema: PrismaZodTypes.AnalysisScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.AnalysisWithRelationsSchema,
		titleField: ["project_id", "analysis_run_name"],
		subFields: ["assay_name", "Assignments", "TaxonomicHierarchies", "trusted"]
	},
	occurrence: {
		plural: "Occurrences",
		description:
			"Individual detection records linking samples to specific Features (DNA sequences), including their quantified abundance as determined by the Analysis of sequencing data.",
		schema: PrismaZodTypes.OccurrenceSchema,
		enumSchema: PrismaZodTypes.OccurrenceScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.OccurrenceWithRelationsSchema,
		titleField: ["project_id", "analysis_run_name", "lib_id", "featureid"],
		subFields: ["Analysis", "Library", "organismQuantity"]
	},
	assignment: {
		plural: "Assignments",
		description:
			"Taxonomic assignments for each Feature (DNA sequence) to a specific organism, including the confidence of the assignment.",
		schema: PrismaZodTypes.AssignmentSchema,
		enumSchema: PrismaZodTypes.AssignmentScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.AssignmentWithRelationsSchema,
		titleField: ["project_id", "analysis_run_name", "featureid"],
		subFields: ["Analysis", "taxonomy", "Confidence"]
	},
	feature: {
		plural: "Features",
		description:
			"Unique DNA sequences (e.g., ASVs) found in Samples, typically representing distinct organisms, with their taxonomic classifications.",
		schema: PrismaZodTypes.FeatureSchema,
		enumSchema: PrismaZodTypes.FeatureScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.FeatureWithRelationsSchema,
		titleField: "featureid",
		subFields: ["Samples", "dna_sequence", "sequenceLength_ODE"]
	},
	taxonomy: {
		plural: "Taxonomies",
		description: "The scientific classification of organisms into a hierarchical system.",
		schema: PrismaZodTypes.TaxonomySchema,
		enumSchema: PrismaZodTypes.TaxonomyScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.TaxonomyWithRelationsSchema,
		titleField: "taxonomy",
		subFields: ["Samples", "TaxonomicHierarchies"]
	},
	taxonomicHierarchy: {
		plural: "TaxonomicHierarchies",
		description: "The way an individual Analysis has classified a Taxonomy into the hierarchical ranks.",
		schema: PrismaZodTypes.TaxonomicHierarchySchema,
		enumSchema: PrismaZodTypes.TaxonomicHierarchyScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.TaxonomicHierarchyWithRelationsSchema,
		titleField: ["rankOrder", "taxonomy"],
		subFields: ["Analyses", "Samples"]
	},
	// non-data tables
	taxonomicBackbone: {
		plural: "TaxonomicBackbones",
		description: "",
		schema: PrismaZodTypes.TaxonomicBackboneSchema,
		enumSchema: PrismaZodTypes.TaxonomicBackboneScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.TaxonomicBackboneWithRelationsSchema,
		titleField: "rankOrder"
	},
	taxonomySpotlight: {
		plural: "TaxonomySpotlights",
		description: "",
		schema: PrismaZodTypes.TaxonomySpotlightSchema,
		enumSchema: PrismaZodTypes.TaxonomySpotlightScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.TaxonomySpotlightWithRelationsSchema,
		titleField: ["project_id", "taxonomy"]
	},
	tag: {
		plural: "Tags",
		description: "",
		schema: PrismaZodTypes.TagSchema,
		enumSchema: PrismaZodTypes.TagScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.TagWithRelationsSchema,
		titleField: "tagName"
	},
	alphaDiversity: {
		plural: "AlphaDiversities",
		description: "",
		schema: PrismaZodTypes.AlphaDiversitySchema,
		enumSchema: PrismaZodTypes.AlphaDiversityScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.AlphaDiversityWithRelationsSchema,
		titleField: "id"
	},
	alphaDiversityIndex: {
		plural: "AlphaDiversityIndexes",
		description: "",
		schema: PrismaZodTypes.AlphaDiversityIndexSchema,
		enumSchema: PrismaZodTypes.AlphaDiversityIndexScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.AlphaDiversityIndexWithRelationsSchema,
		titleField: "id"
	},
	blastQuery: {
		plural: "BlastQueries",
		description: "",
		schema: PrismaZodTypes.BlastQuerySchema,
		enumSchema: PrismaZodTypes.BlastQueryScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.BlastQueryWithRelationsSchema,
		titleField: "id"
	},
	blastQueryResult: {
		plural: "BlastQueryResults",
		description: "",
		schema: PrismaZodTypes.BlastQueryResultSchema,
		enumSchema: PrismaZodTypes.BlastQueryResultScalarFieldEnumSchema,
		relationsSchema: PrismaZodTypes.BlastQueryResultWithRelationsSchema,
		titleField: "id",
		fieldOrder: [
			"percentIdentity",
			"eValue",
			"alignmentLength",
			"bitScore",
			"mismatches",
			"queryStart",
			"gapOpens",
			"subjectStart"
		]
	}
} as Record<
	Uncapitalize<ModelName>,
	Omit<TableMetadataValue, "relations" | "relationPaths"> & {
		relationsSchema?: ZodType<any>;
		relations?: TableMetadataValue["relations"];
		relationPaths?: TableMetadataValue["relationPaths"];
	}
>;

const TableNames = Object.keys(TableMetadata) as Readonly<Uncapitalize<ModelName>[]>;
const NonDataTableNames = [
	"taxonomicBackbone",
	"taxonomySpotlight",
	"tag",
	"alphaDiversity",
	"alphaDiversityIndex",
	"blastQuery",
	"blastQueryResult"
];

//assemble relation metadata
function getRelations(fields: string[], relationsSchema: ZodType<any>) {
	const fieldsSet = new Set(fields);
	return Object.keys((relationsSchema as ZodObject<any>).shape).filter((f) => !fieldsSet.has(f));
}
const relations = Object.entries(TableMetadata).reduce(
	(acc, [table, meta]) => ({ ...acc, [table]: getRelations(meta.enumSchema.options, meta.relationsSchema!) }),
	{} as Record<Uncapitalize<ModelName>, string[]>
);

for (const table of TableNames) {
	delete TableMetadata[table].relationsSchema;
	TableMetadata[table].relations = relations[table].map((rel) => {
		let type = "" as "one-to-one" | "one-to-many" | "many-to-one" | "many-to-many";
		let relationTable = "" as ModelName;

		//self
		if (rel.charAt(0).toLowerCase() + rel.slice(1) in relations) {
			//singular
			const lowercaseRelation = uncapitalizeTable(rel as ModelName);
			relationTable = rel as ModelName;

			//other
			if (relations[lowercaseRelation].some((f) => f.charAt(0).toLowerCase() + f.slice(1) === table)) {
				//singular
				type = "one-to-one";
			} else {
				//plural
				type = "many-to-one";
			}
		} else {
			//plural
			const lowercaseRelation = Object.entries(TableMetadata).find(
				(e) => e[1].plural === rel
			)![0] as Uncapitalize<ModelName>;
			relationTable = capitalizeTable(lowercaseRelation);

			//other
			if (relations[lowercaseRelation].some((t) => t.charAt(0).toLowerCase() + t.slice(1) === table)) {
				//singular
				type = "one-to-many";
			} else {
				//plural
				type = "many-to-many";
			}
		}

		return { field: rel, table: relationTable, type };
	});
}

const pathPriorities = {
	Project: {
		default: ["Analysis"]
	},
	Analysis: {
		default: ["TaxonomicHierarchy"],
		Sample: ["Library"]
	},
	Taxonomy: {
		default: ["Analysis", "TaxonomicHierarchy"]
	},
	TaxonomicHierarchy: {
		default: ["Analysis"]
	},
	AlphaDiversityIndex: {
		default: ["AlphaDiversity"]
	}
} as Record<ModelName, Record<ModelName | "default", ModelName[]>>;

//assemble relational path metadata
function getRelationPath(start: Uncapitalize<ModelName>, target: Uncapitalize<ModelName>) {
	const queue = [[capitalizeTable(start), []]] as [ModelName, ModelName[]][];
	const visited = new Set() as Set<ModelName>;

	const capsTarget = capitalizeTable(target);
	while (queue.length) {
		const [curr, [...path]] = queue.shift()!;
		path.push(curr);

		if (curr === capsTarget) {
			if (!path.length) {
				return;
			}

			//convert to path of relation metadata
			const pathRelations = [] as RelationMetadata[];
			path.reduce((prev, t) => {
				pathRelations.push(TableMetadata[uncapitalizeTable(prev)].relations!.find((rel) => rel.table === t)!);
				return t;
			});
			return pathRelations as [RelationMetadata, ...RelationMetadata[]];
		}

		if (
			!visited.has(curr) && //skip visited tables
			//allowed cases without rel
			//Project
			(curr !== "Project" || //base case
				path.length === 1) && //starting at Project
			//Feature
			(curr !== "Feature" || //base case
				path.length === 1) && //starting at Feature
			//TaxonomicBackbone
			(curr !== "TaxonomicBackbone" || //base case
				path.length === 1) && //starting at TaxonomicBackbone
			//TaxonomySpotlight
			(curr !== "TaxonomySpotlight" || //base case
				path.length === 1) //starting at TaxonomySpotlight
		) {
			for (const rel of [...TableMetadata[uncapitalizeTable(curr)].relations!].sort((a, b) => {
				const prio = pathPriorities[curr]?.[capsTarget] ?? pathPriorities[curr]?.default;

				if (prio) {
					const aIndex = prio.indexOf(a.table);
					const bIndex = prio.indexOf(b.table);

					//relations explicitly mentioned in the priority list come first
					if (aIndex !== -1 || bIndex !== -1) {
						if (aIndex === -1) return 1;
						if (bIndex === -1) return -1;
						if (aIndex !== bIndex) return aIndex - bIndex;
					}
				}

				let value = 0;

				//one-to-one > one-to-many/many-to-one > many-to-many
				if (a.type.startsWith("many")) value++;
				if (a.type.endsWith("many")) value++;
				if (b.type.startsWith("many")) value--;
				if (b.type.endsWith("many")) value--;

				return value;
			})) {
				if (
					//Assay
					(curr !== "Assay" || //base case
						path.length === 1 || //starting at Assay
						rel.table === "BlastQuery" || //BlastQuery to Assay
						path[0] === "BlastQuery" || //starting at BlastQuery to Assay
						path[0] === "BlastQueryResult") && //starting at BlastQueryResult to Assay
					//Analysis
					(curr !== "Analysis" || //base case
						path.length === 1 || //starting at Analysis
						rel.table === "Project" || //Analysis to Project
						rel.table === "Assay" || //Analysis to Assay
						rel.table === "Tag" || //Analysis to Tag
						rel.table === "TaxonomicBackbone" || //Analysis to TaxonomicBackbone
						path[0] === "Project" || //starting at Project to Analysis
						path[0] === "Assay" || //starting at Assay to Analysis
						path[0] === "Tag" || //starting at Tag to Analysis
						path[0] === "TaxonomicBackbone") && //starting at TaxonomicBackbone to Analysis
					//Taxonomy
					(curr !== "Taxonomy" || //base case
						path.length === 1 || //starting at Taxonomy
						rel.table === "TaxonomySpotlight" || //Taxonomy to TaxonomySpotlight
						path[0] === "TaxonomySpotlight") && //starting at TaxonomySpotlight to Taxonomy
					//TaxonomicHierarchy
					(curr !== "TaxonomicHierarchy" || //base case
						path.length === 1 || //starting at TaxonomicHierarchy
						rel.table === "Taxonomy" || //TaxonomicHierarchy to Taxonomy
						rel.table === "TaxonomicBackbone" || //TaxonomicHierarchy to TaxonomicBackbone
						path[0] === "Taxonomy" || //starting at Taxonomy to TaxonomicHierarchy
						path[0] === "TaxonomicBackbone") //starting at TaxonomicBackbone to TaxonomicHierarchy
				) {
					queue.push([rel.table, path]);
				}
			}
		}
		visited.add(curr);
	}

	throw new Error(`Could not find path from ${start} to ${target}.`);
}

for (const start of TableNames) {
	const paths = {} as RelationPaths;

	for (const target of TableNames) {
		if (start !== target) {
			const path = getRelationPath(start, target);

			if (path) {
				paths[target] = path;
			}
		}
	}

	TableMetadata[start].relationPaths = paths;
}

function toCode(value: unknown, indent: string): string {
	const childIndent = `${indent}\t`;

	if (Array.isArray(value)) {
		return `[\n${value.map((v) => `${childIndent}${toCode(v, childIndent)}`).join(",\n")}\n${indent}]`;
	}

	if (value !== null && typeof value === "object") {
		return `{\n${Object.entries(value)
			.map(([key, value]) => `${childIndent}${key}: ${toCode(value, childIndent)}`)
			.join(",\n")}\n${indent}}`;
	}

	return JSON.stringify(value);
}

function metadataToCode() {
	return TableNames.map((table) => {
		const capsTable = capitalizeTable(table);
		const indent = "\t";
		const childIndent = "\t\t";

		const entries = Object.entries(TableMetadata[table])
			.filter(([key]) => key !== "relationsSchema")
			.map(([key, value]) => {
				if (key === "schema") {
					return `${childIndent}${key}: PrismaZodTypes.${capsTable}Schema`;
				}

				if (key === "enumSchema") {
					return `${childIndent}${key}: PrismaZodTypes.${capsTable}ScalarFieldEnumSchema`;
				}

				return `${childIndent}${key}: ${toCode(value, childIndent)}`;
			});

		return `${indent}${table}: {\n${entries.join(",\n")}\n${indent}}`;
	}).join(",\n");
}

const source = `//AUTO-GENERATED - DO NOT EDIT

import * as PrismaZodTypes from "@/prisma/generated/zod";
import type { Prisma } from "@/app/generated/prisma/browser";
import type { ZodEnum, ZodObject } from "zod";
import { capitalizeTable } from "@/app/helpers/utils";
import type { Writeable } from "./globals";

export type ModelName = Prisma.ModelName;

export type RelationMetadata = Readonly<{
	field: string;
	table: ModelName;
	type: "one-to-one" | "one-to-many" | "many-to-one" | "many-to-many";
}>;

type RelationPaths = Partial<
	Record<Uncapitalize<ModelName> | ModelName, readonly [RelationMetadata, ...RelationMetadata[]]>
>;

export type TableMetadataValue = Readonly<{
	plural: string;
	description: string;
	schema: Readonly<ZodObject<Record<string, any>>>;
	enumSchema: Readonly<ZodEnum<Record<string, string>>>;
	relations: readonly RelationMetadata[];
	relationPaths: Readonly<RelationPaths>;
	titleField: string | readonly string[];
	subFields?: readonly string[];
	fieldOrder?: readonly string[];
}>;

const TableMetadata = {
${metadataToCode()}
} as Record<Uncapitalize<ModelName>, TableMetadataValue>;

export const TableNames = Object.keys(TableMetadata) as Readonly<Uncapitalize<ModelName>[]>;
export const NonDataTableNames = [${NonDataTableNames.map((t) => `"${t}"`)}] as const;
type NonDataTable = (typeof NonDataTableNames)[number];
export const DataTableNames = TableNames.filter((t) => !NonDataTableNames.includes(t as NonDataTable)) as Readonly<
	Exclude<Uncapitalize<ModelName>, NonDataTable>[]
>;

//duplicate keys with capitalized model names, mapping them to the same value as uncapitalized keys
//Ex: both project and Project map to the same value
for (const table of TableNames) {
	//duplicate path objects
	for (const [target, path] of Object.entries(TableMetadata[table].relationPaths)) {
		(TableMetadata[table].relationPaths as Writeable<RelationPaths>)[
			capitalizeTable(target as Uncapitalize<ModelName>)
		] = path;
	}

	//duplicate table entries
	(TableMetadata as Record<Uncapitalize<ModelName> | ModelName, (typeof TableMetadata)[keyof typeof TableMetadata]>)[
		capitalizeTable(table)
	] = TableMetadata[table];
}

export default TableMetadata as Readonly<Record<Uncapitalize<ModelName> | ModelName, TableMetadataValue>>;
`;

const outputPath = resolve(process.cwd(), "types/tableMetadata.ts");

writeFileSync(outputPath, source, "utf8");
