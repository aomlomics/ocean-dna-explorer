"use client";

import { useEffect, useState, type SetStateAction, type TransitionStartFunction } from "react";

export default function Orderlist({
	label,
	list,
	listOrder,
	setListOrder,
	startTransition,
	className,
	buttonClassName,
	disabled
}: {
	label: string;
	list: string[];
	listOrder: string[];
	setListOrder: ((value: SetStateAction<string[]>) => void) | ((value: SetStateAction<string[] | undefined>) => void);
	startTransition?: TransitionStartFunction;
	className?: string;
	buttonClassName?: string;
	disabled?: boolean;
}) {
	//state variable to track the order regardless of if the item is disabled or not
	const [listOrderAll, setListOrderAll] = useState(list);

	useEffect(() => console.log(listOrder), [listOrder]);

	return (
		<div className={`dropdown dropdown-end ${className ?? ""}`}>
			<button tabIndex={0} className={`btn text-nowrap ${buttonClassName}`} disabled={disabled}>
				{list.filter((item) => listOrder.includes(item)).length}/{list.length} {label}
			</button>

			<div tabIndex={0} className="dropdown-content z-50 w-64 shadow-lg overflow-x-hidden">
				<div className="bg-base-100 border border-base-300 rounded-box overflow-hidden">
					<div className="sticky top-0 bg-base-200 border-b border-base-300 p-2">
						<div className="form-control flex-row items-center w-full gap-2 min-w-0">
							<label className="label cursor-pointer justify-start gap-2 m-0 p-0">
								<input
									type="checkbox"
									onChange={(e) => {
										const checked = e.target.checked;

										function func() {
											setListOrder(checked ? listOrderAll : []);
										}

										if (startTransition) {
											startTransition(func);
										} else {
											func();
										}
									}}
									checked={list.every((item) => listOrder.includes(item))}
									className="checkbox checkbox-xs"
								/>
								<span className="label-text text-sm select-none">All</span>
							</label>
						</div>
					</div>

					<ul className="bg-base-100 max-h-64 overflow-y-auto overflow-x-hidden p-2 pt-1 w-full flex flex-col gap-1">
						{listOrderAll.map((item, i) => (
							<li key={item + "_dropdown" + i} className="flex items-center gap-1">
								<button
									className="btn btn-xs aspect-square p-1"
									onMouseDown={(e) => e.preventDefault()}
									onClick={() => {
										const temp = [...listOrderAll];
										//swap current element with element before it
										[temp[i], temp[i - 1]] = [temp[i - 1]!, temp[i]!];
										setListOrderAll(temp);
										setListOrder(temp.filter((e) => listOrder.includes(e)));
									}}
									disabled={disabled || i === 0}
									type="button"
								>
									<svg
										className="w-full h-full text-primary"
										fill="currentColor"
										stroke="currentColor"
										viewBox="0 0 24 24"
										xmlns="http://www.w3.org/2000/svg"
									>
										<path d="M12 7C12.2652 7 12.5196 7.10536 12.7071 7.29289L19.7071 14.2929C20.0976 14.6834 20.0976 15.3166 19.7071 15.7071C19.3166 16.0976 18.6834 16.0976 18.2929 15.7071L12 9.41421L5.70711 15.7071C5.31658 16.0976 4.68342 16.0976 4.29289 15.7071C3.90237 15.3166 3.90237 14.6834 4.29289 14.2929L11.2929 7.29289C11.4804 7.10536 11.7348 7 12 7Z" />
									</svg>
								</button>

								<button
									className="btn btn-xs aspect-square p-1"
									onMouseDown={(e) => e.preventDefault()}
									onClick={() => {
										const temp = [...listOrderAll];
										//swap current element with element after it
										[temp[i], temp[i + 1]] = [temp[i + 1]!, temp[i]!];
										setListOrderAll(temp);
										setListOrder(temp.filter((e) => listOrder.includes(e)));
									}}
									disabled={disabled || i === listOrderAll.length - 1}
								>
									<svg
										className="w-full h-full text-primary"
										fill="currentColor"
										stroke="currentColor"
										viewBox="0 0 24 24"
										xmlns="http://www.w3.org/2000/svg"
										transform="rotate(180)"
									>
										<path d="M12 7C12.2652 7 12.5196 7.10536 12.7071 7.29289L19.7071 14.2929C20.0976 14.6834 20.0976 15.3166 19.7071 15.7071C19.3166 16.0976 18.6834 16.0976 18.2929 15.7071L12 9.41421L5.70711 15.7071C5.31658 16.0976 4.68342 16.0976 4.29289 15.7071C3.90237 15.3166 3.90237 14.6834 4.29289 14.2929L11.2929 7.29289C11.4804 7.10536 11.7348 7 12 7Z"></path>
									</svg>
								</button>

								<label className="flex items-center cursor-pointer p-2 hover:bg-base-200 rounded w-full gap-2 min-w-0">
									<input
										type="checkbox"
										checked={listOrder.includes(item)}
										onMouseDown={(e) => e.preventDefault()}
										onChange={(e) => {
											const checked = e.target.checked;

											function func() {
												setListOrder(
													listOrderAll.filter((e) =>
														checked ? listOrder.includes(e) || e === item : listOrder.includes(e) && e !== item
													)
												);
											}

											if (startTransition) {
												startTransition(func);
											} else {
												func();
											}
										}}
										className="checkbox checkbox-xs"
									/>

									<span className="text-sm pl-2 truncate max-w-full select-none">{item}</span>
								</label>
							</li>
						))}
					</ul>
				</div>
			</div>
		</div>
	);
}
