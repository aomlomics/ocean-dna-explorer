const CC_LICENSE_PATTERN =
	/^(?:cc|creative commons)[\s-]*(zero|0|by(?:[\s-]*nc)?(?:[\s-]*(?:sa|nd))?)(?:[\s-]*v?(\d\.\d))?/i;

const CC_DEFAULT_VERSION = "4.0";

/**
 * Official page for a license name, or undefined when it cannot be mapped confidently.
 * Accepts a URL as-is, and Creative Commons names like "CC0", "CC BY 4.0", "CC-BY-NC-SA".
 */
export function getLicenseUrl(license: string | null | undefined): string | undefined {
	const value = license?.trim();
	if (!value) return undefined;

	if (/^https?:\/\//i.test(value)) return value;

	const match = value.match(CC_LICENSE_PATTERN);
	if (!match) return undefined;

	const type = match[1]!.toLowerCase().replace(/[\s-]/g, "");
	if (type === "zero" || type === "0") return "https://creativecommons.org/publicdomain/zero/1.0/";

	const version = match[2] ?? CC_DEFAULT_VERSION;
	return `https://creativecommons.org/licenses/${type.replace(/(nc|sa|nd)/g, "-$1")}/${version}/`;
}
