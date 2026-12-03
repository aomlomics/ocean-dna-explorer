"use client";

import { type SubmitEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import addTaxonomicBackboneAction from "@/app/actions/taxonomicBackbone/addTaxonomicBackbone";
import Modal from "../../Modal";
import { TaxonomicRanks } from "@/types/objects";
import type { TaxonomicRank } from "@/types/globals";
import { useDebouncedCallback } from "use-debounce";

const defaultRanks = TaxonomicRanks.reduce(
	(acc, rank) => ({ ...acc, [rank]: false }),
	{} as Record<TaxonomicRank, boolean>
);

export default function AddBackboneButton() {
	const router = useRouter();

	const modalRef = useRef<HTMLDialogElement>(null);
	const modalXRef = useRef<HTMLButtonElement>(null);
	const modalClickOffRef = useRef<HTMLButtonElement>(null);

	const formRef = useRef<HTMLFormElement>(null);

	const [selectedRanks, setSelectedRanks] = useState(defaultRanks);
	const [search, setSearch] = useState("");
	const handleSearch = useDebouncedCallback(setSearch, 300);

	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");

	function reset() {
		setSelectedRanks(defaultRanks);
		setSearch("");
		formRef.current?.reset();
	}

	async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
		event.preventDefault();

		modalXRef.current!.disabled = true;
		modalClickOffRef.current!.disabled = true;
		setLoading(true);

		try {
			const result = await addTaxonomicBackboneAction({
				refDb: (event.target.elements.namedItem("refDb") as HTMLInputElement).value,
				rankOrder: TaxonomicRanks.filter((rank) => selectedRanks[rank]),
				url: (event.target.elements.namedItem("url") as HTMLInputElement).value ?? null
			});

			if (result.statusMessage === "success") {
				modalRef.current?.close();
				reset();
				router.refresh();
			} else if (result.statusMessage === "error") {
				setError(result.error);
			}
		} catch (err) {
			const error = err as Error;
			setError(error.message);
		}

		modalXRef.current!.disabled = false;
		modalClickOffRef.current!.disabled = false;
		setLoading(false);
	}

	return (
		<>
			<button className="btn" onClick={() => modalRef.current?.showModal()}>
				Add Taxonomic Backbone
			</button>

			<Modal ref={modalRef} xRef={modalXRef} clickOffRef={modalClickOffRef} onClose={reset}>
				<div className="flex flex-col items-start gap-2">
					<h1>Add new Taxonomic Backbone</h1>

					<form ref={formRef} onSubmit={handleSubmit} className="flex flex-col w-full">
						<fieldset className="fieldset">
							<legend className="fieldset-legend">Reference Database</legend>
							<input className="input input-primary" name="refDb" placeholder="Reference Database" required />
						</fieldset>

						<fieldset className="fieldset">
							<legend className="fieldset-legend">External URL</legend>
							<input name="url" className="input" placeholder="External URL" />
							<p className="label">Optional</p>
						</fieldset>

						<div>Rank Order: {TaxonomicRanks.filter((rank) => selectedRanks[rank]).join(";")}</div>

						<fieldset className="fieldset">
							<legend className="fieldset-legend">Search ranks</legend>
							<input
								type="text"
								className="input"
								placeholder="Search"
								onChange={(e) => {
									handleSearch(e.target.value);
								}}
							/>
						</fieldset>

						<div className="h-75 overflow-y-scroll">
							{TaxonomicRanks.filter((rank) => rank.includes(search)).map((rank, i) => (
								<fieldset key={rank} className={`fieldset mr-2 ${i ? "border-t border-base-300" : ""}`}>
									<label className="label text-base text-base-content">
										<input
											type="checkbox"
											checked={selectedRanks[rank]}
											onChange={(e) => setSelectedRanks({ ...selectedRanks, [rank]: e.target.checked })}
											className="checkbox"
										/>
										{rank}
									</label>
								</fieldset>
							))}
						</div>

						<button className="btn btn-primary self-end" disabled={Object.values(selectedRanks).every((v) => !v)}>
							Submit
						</button>
					</form>
				</div>

				{loading && (
					<div className="absolute inset-0 flex items-center justify-center bg-black opacity-50">
						<span className="loading loading-spinner loading-xl"></span>
					</div>
				)}

				{error && (
					<div role="alert" className="alert alert-error w-[75vw] absolute bottom-0">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							className="h-6 w-6 shrink-0 stroke-current cursor-pointer"
							fill="none"
							viewBox="0 0 24 24"
							onClick={() => setError("")}
						>
							<path
								strokeLinecap="round"
								strokeLinejoin="round"
								strokeWidth="2"
								d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
							/>
						</svg>
						<span>{error}</span>
					</div>
				)}
			</Modal>
		</>
	);
}
