import { fieldLabelClass, readEnvironment } from "@/app/components/explore/sample/sampleFacts";

export default function SampleEnvironmentCard({ sample }: { sample: object }) {
	const { groups, dead } = readEnvironment(sample);
	const hasMeasurements = groups.length > 0;
	const hasDead = dead.length > 0;

	return (
		<section className="rounded-xl bg-base-200 p-6">
			<h2 className="text-base font-semibold text-base-content/80 sm:text-lg">Environment</h2>

			{hasMeasurements ? (
				<div className="mt-5 space-y-6">
					{groups.map((group) => (
						<div key={group.title}>
							<h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/50">{group.title}</h3>
							<dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
								{group.items.map((item) => (
									<div key={item.field} className="min-w-0">
										<dd className="text-2xl font-bold leading-none tracking-tight tabular-nums text-primary">
											{item.display}
											{item.unit ? (
												<span className="ml-1 text-sm font-semibold text-base-content/70">{item.unit}</span>
											) : null}
										</dd>
										<dt className={`${fieldLabelClass} mt-1.5 break-all`}>{item.field}</dt>
										{item.method ? (
											<div className="mt-1 text-xs text-base-content/60 wrap-anywhere">
												{item.method.field}: {item.method.value}
											</div>
										) : null}
									</div>
								))}
							</dl>
						</div>
					))}
				</div>
			) : null}

			{hasDead ? (
				<div className={hasMeasurements ? "mt-7" : "mt-5"}>
					<h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/50">
						Recorded as not applicable or missing
					</h3>
					<div className="mt-3 space-y-3">
						{dead.map((group) => (
							<div key={group.phrase}>
								<p className="text-sm italic text-base-content/60">{group.phrase}</p>
								<div className="mt-1.5 flex flex-wrap gap-1.5">
									{group.fields.map((field) => (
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
				</div>
			) : null}

			{!hasMeasurements && !hasDead ? (
				<p className="mt-4 text-sm italic text-base-content/60">No environmental measurements for this sample.</p>
			) : null}
		</section>
	);
}
