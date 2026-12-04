export default function Loading() {
	return (
		<div className="space-y-6 pb-8">
			<div className="breadcrumbs text-base">
				<ul>
					<li>
						<div className="skeleton h-4 w-20" />
					</li>
					<li>
						<div className="skeleton h-4 w-24" />
					</li>
					<li>
						<div className="skeleton h-4 w-20" />
					</li>
					<li>
						<div className="skeleton h-4 w-36" />
					</li>
				</ul>
			</div>
			<header className="space-y-3">
				<div className="flex items-center gap-3">
					<div className="skeleton h-12 w-72" />
					<div className="skeleton h-7 w-24 rounded-full" />
				</div>
				<div className="skeleton h-5 w-1/2" />
				<div className="skeleton h-4 w-2/3" />
			</header>
			<div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
				<div className="skeleton min-h-96 rounded-xl lg:col-span-2" />
				<div className="skeleton min-h-96 rounded-xl" />
			</div>
			<div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
				<div className="skeleton h-24 rounded-lg" />
				<div className="skeleton h-24 rounded-lg" />
				<div className="skeleton h-24 rounded-lg" />
				<div className="skeleton h-24 rounded-lg" />
			</div>
			<div className="skeleton h-48 rounded-xl" />
			<div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
				<div className="space-y-3 lg:col-span-2">
					<div className="skeleton h-7 w-52" />
					<div className="skeleton h-56 w-full rounded-xl" />
				</div>
				<div className="space-y-3">
					<div className="skeleton h-7 w-56" />
					<div className="skeleton h-16 rounded-lg" />
					<div className="skeleton h-16 rounded-lg" />
				</div>
			</div>
			<div className="space-y-3">
				<div className="skeleton h-7 w-72" />
				<div className="skeleton h-72 rounded-xl" />
			</div>
		</div>
	);
}
