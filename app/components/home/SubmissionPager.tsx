"use client";

import { useState, type ReactNode } from "react";
import PagerControls from "@/app/components/home/PagerControls";

/**
 * Steps through server-rendered slides (one per project). All the data is fetched
 * once on the server, so this component only tracks which slide is showing and
 * never fetches anything itself.
 */
export default function SubmissionPager({ slides }: { slides: ReactNode[] }) {
	const [index, setIndex] = useState(0);
	const count = slides.length;

	return (
		<div className="flex w-full flex-col gap-4">
			{count > 1 ? (
				<PagerControls
					label="Latest projects"
					prevLabel="Newer project"
					nextLabel="Older project"
					canPrev={index > 0}
					canNext={index < count - 1}
					onPrev={() => setIndex((i) => i - 1)}
					onNext={() => setIndex((i) => i + 1)}
				>
					{index + 1} / {count}
				</PagerControls>
			) : null}

			{/* Only the active slide is mounted, so images for the other slides are not loaded. */}
			<div key={index}>{slides[index]}</div>
		</div>
	);
}
