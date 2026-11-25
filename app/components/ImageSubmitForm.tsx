"use client";

import type { Dispatch, SetStateAction } from "react";
import type { AttributionModel, ImageModel } from "../generated/prismaImages/models";
import useSWRImmutable from "swr/immutable";
import { fetcher } from "../helpers/utils";

export default function ImageSubmitForm({
	newAttribution,
	setNewAttribution,
	currAttribution,
	setCurrAttribution,
	loading,
	required,
	disabled
}: {
	newAttribution: boolean;
	setNewAttribution: Dispatch<SetStateAction<boolean>>;
	currAttribution: AttributionModel | undefined;
	setCurrAttribution: Dispatch<SetStateAction<AttributionModel | undefined>>;
	loading?: boolean;
	required?: boolean;
	disabled?: boolean;
}) {
	const { data, error, isLoading } = useSWRImmutable("/api/attributions", fetcher);

	if (error) {
		return <>{error || data?.error}</>;
	}
	if (isLoading || !data) {
		return <></>;
	}
	if (data?.statusMessage === "error") {
		return <>{data.error}</>;
	}

	const attributions = data.result as AttributionModel[];

	return (
		<>
			<fieldset className="fieldset">
				<legend className="fieldset-legend">Image File</legend>
				<input
					name="imageFile"
					type="file"
					className="file-input"
					accept="image/*"
					disabled={loading || disabled}
					required={required}
				/>
			</fieldset>

			<div className="border border-primary rounded-sm p-2 my-2">
				<div className="grid grid-cols-2 gap-5">
					<fieldset className="fieldset">
						<legend className="fieldset-legend">Attribution</legend>
						<select
							className="select"
							disabled={loading || newAttribution || disabled}
							value={currAttribution?.attributionTitle}
							onChange={(e) =>
								setCurrAttribution(attributions.find((attr) => attr.attributionTitle === e.target.value))
							}
						>
							<option value="">No Attribution</option>
							{attributions.map((attr) => (
								<option key={attr.id}>{attr.attributionTitle}</option>
							))}
						</select>
						<span className="label">Optional</span>
					</fieldset>

					<label className={`label select-none${loading || disabled ? " cursor-not-allowed" : ""}`}>
						<input
							type="checkbox"
							className="toggle"
							disabled={loading || disabled}
							checked={newAttribution}
							onChange={(e) => setNewAttribution(e.target.checked)}
						/>
						New Attribution
					</label>
				</div>

				<fieldset className="fieldset">
					<legend className="fieldset-legend">Attribution Title</legend>

					<input
						name="attributionTitle"
						type="text"
						className={`input${newAttribution ? "" : " hidden"}`}
						placeholder="Attribution Title"
						disabled={loading || !newAttribution || disabled}
						required={newAttribution}
					/>

					<input
						type="text"
						className={`input${newAttribution ? " hidden" : ""}`}
						placeholder="Attribution Title"
						disabled
						defaultValue={currAttribution?.attributionTitle || undefined}
					/>
				</fieldset>

				{/* TODO: add names inputs with add button */}

				<fieldset className="fieldset">
					<legend className="fieldset-legend">Attribution URL</legend>

					<input
						name="attributionUrl"
						type="text"
						className={`input${newAttribution ? "" : " hidden"}`}
						placeholder="Attribution URL"
						disabled={loading || !newAttribution || disabled}
					/>

					<input
						type="text"
						className={`input${newAttribution ? " hidden" : ""}`}
						placeholder="Attribution URL"
						disabled
						defaultValue={currAttribution?.attributionUrl || undefined}
					/>

					<p className="label">Optional</p>
				</fieldset>

				<fieldset className="fieldset">
					<legend className="fieldset-legend">Attribution Institution</legend>

					<input
						name="attributionInstitution"
						type="text"
						className={`input${newAttribution ? "" : " hidden"}`}
						placeholder="Attribution Institution"
						disabled={loading || !newAttribution || disabled}
					/>

					<input
						type="text"
						className={`input${newAttribution ? " hidden" : ""}`}
						placeholder="Attribution Institution"
						disabled
						defaultValue={currAttribution?.attributionInstitution || undefined}
					/>

					<p className="label">Optional</p>
				</fieldset>
			</div>

			<fieldset className="fieldset">
				<legend className="fieldset-legend">Image Name</legend>
				<input name="imageName" type="text" className="input" placeholder="Image name" disabled={loading || disabled} />
				<p className="label">Optional</p>
			</fieldset>

			<fieldset className="fieldset">
				<legend className="fieldset-legend">Description</legend>
				<input
					type="text"
					className="input"
					placeholder="Description"
					name="imageDescription"
					disabled={loading || disabled}
				/>
				<p className="label">Optional</p>
			</fieldset>

			<fieldset className="fieldset">
				<legend className="fieldset-legend">Location</legend>
				<input
					type="text"
					className="input"
					placeholder="Location"
					name="imageLocation"
					disabled={loading || disabled}
				/>
				<p className="label">Optional</p>
			</fieldset>

			<fieldset className="fieldset">
				<legend className="fieldset-legend">Date Taken</legend>
				<input
					type="date"
					className="input"
					placeholder="Date taken"
					name="imageDateTaken"
					disabled={loading || disabled}
				/>
				<p className="label">Optional</p>
			</fieldset>

			<fieldset className="fieldset">
				<legend className="fieldset-legend">License</legend>
				<input type="text" className="input" placeholder="License" name="imageLicense" disabled={loading || disabled} />
				<p className="label">Optional</p>
			</fieldset>
		</>
	);
}

//alpha (0-255) at or below this counts as empty, so near invisible pixels dont block the trim
const TRIM_ALPHA_THRESHOLD = 10;
//skip huge images so reading every pixel cant run the browser out of memory
const TRIM_MAX_PIXELS = 50_000_000;

//crops fully transparent edges off a png, otherwise they show up as bars in the photo grid and on the card
//returns the original file if theres nothing to trim or anything goes wrong
async function trimTransparentMargins(file: File): Promise<File> {
	//png only, re-encoding jpeg / webp would lose quality
	if (file.type !== "image/png") return file;

	try {
		const bitmap = await createImageBitmap(file);
		const { width, height } = bitmap;
		if (width * height > TRIM_MAX_PIXELS) return file;

		//offscreen canvas, only used to read the pixels
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext("2d", { willReadFrequently: true })!;
		context.drawImage(bitmap, 0, 0);
		const { data } = context.getImageData(0, 0, width, height);

		//box around every pixel that isnt transparent (4 bytes per pixel: R, G, B, A)
		let left = width;
		let top = height;
		let right = -1;
		let bottom = -1;
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				if (data[(y * width + x) * 4 + 3]! > TRIM_ALPHA_THRESHOLD) {
					if (x < left) left = x;
					if (x > right) right = x;
					if (y < top) top = y;
					if (y > bottom) bottom = y;
				}
			}
		}

		//fully transparent image, or no edges to remove
		if (right < 0 || (left === 0 && top === 0 && right === width - 1 && bottom === height - 1)) return file;

		//second canvas with only the cropped part
		const trimmedWidth = right - left + 1;
		const trimmedHeight = bottom - top + 1;
		const trimmedCanvas = document.createElement("canvas");
		trimmedCanvas.width = trimmedWidth;
		trimmedCanvas.height = trimmedHeight;
		trimmedCanvas
			.getContext("2d")!
			.drawImage(canvas, left, top, trimmedWidth, trimmedHeight, 0, 0, trimmedWidth, trimmedHeight);

		const blob = await new Promise<Blob | null>((resolve) => trimmedCanvas.toBlob(resolve, "image/png"));
		return blob ? new File([blob], file.name, { type: "image/png" }) : file;
	} catch {
		//upload the original if anything goes wrong
		return file;
	}
}

export async function getImageFile(form: HTMLFormElement) {
	const file = form.imageFile.files[0] as File | undefined;
	return file && (await trimTransparentMargins(file));
}

export function getImageFromForm(
	form: HTMLFormElement,
	newAttribution: boolean,
	currAttribution: AttributionModel | undefined
) {
	return {
		attributionTitle: newAttribution ? form.attributionTitle.value : currAttribution?.attributionTitle,
		name: form.imageName.value,
		description: form.imageDescription.value || undefined,
		location: form.imageLocation.value || undefined,
		dateTaken: form.imageDateTaken.value || undefined,
		license: form.imageLicense.value || undefined
	} as Omit<ImageModel, "id" | "dateSubmitted" | "url" | "userId" | "homePage"> & {
		url?: ImageModel["url"];
		homePage?: ImageModel["homePage"];
	};
}

export function getAttributionFromForm(form: HTMLFormElement, newAttribution: boolean) {
	if (newAttribution) {
		return {
			attributionTitle: form.attributionTitle.value,
			attributionUrl: form.attributionUrl.value || undefined,
			attributionInstitution: form.attributionInstitution.value || undefined
		} as Omit<AttributionModel, "id">;
	}
}
