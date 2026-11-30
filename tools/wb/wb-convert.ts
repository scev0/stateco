// Conversion of the World Bank answers to the types of the database

import type { IWbCountry, IWbIndicatorItem } from "./wb-types.ts";
import type { IEconomy, IYearlyItem } from "../../src/database/db-types.ts";

export { TERRITORY_CODES, ConvertCountries, ConvertIndicatorItems };
export type { IConvertIndicatorOptions, IConvertIndicatorResult };


// Territories and other non-sovereign economies that the World Bank lists separately.
// The World Bank has no such flag, so this list is maintained by hand.
// West Bank and Gaza (PSE) and Kosovo (XKX) are intentionally treated as countries.
const TERRITORY_CODES = new Set([
	"ABW", // Aruba
	"ASM", // American Samoa
	"BMU", // Bermuda
	"CHI", // Channel Islands
	"CUW", // Curacao
	"CYM", // Cayman Islands
	"FRO", // Faroe Islands
	"GIB", // Gibraltar
	"GRL", // Greenland
	"GUM", // Guam
	"HKG", // Hong Kong SAR, China
	"IMN", // Isle of Man
	"MAC", // Macao SAR, China
	"MAF", // St. Martin (French part)
	"MNP", // Northern Mariana Islands
	"NCL", // New Caledonia
	"PRI", // Puerto Rico
	"PYF", // French Polynesia
	"SXM", // Sint Maarten (Dutch part)
	"TCA", // Turks and Caicos Islands
	"VGB", // British Virgin Islands
	"VIR"  // Virgin Islands (U.S.)
]);

// Region of the aggregates (world, regions, income groups, ...) in the list of countries
const AGGREGATES_REGION_ID = "NA";


/**
 * Converts the list of countries of the World Bank to economies. An economy with the region "Aggregates"
 * is an aggregate, territories are recognized by TERRITORY_CODES, everything else is a country.
 * Names are trimmed, the other fields (regions, capitals, coordinates, ...) are not needed.
 */
function ConvertCountries(items: IWbCountry[]): IEconomy[] {
	const economies: IEconomy[] = [];
	const codes = new Set<string>();

	for(const item of items) {
		const code = typeof item.id === "string" ? item.id.trim() : "";
		const name = typeof item.name === "string" ? item.name.trim() : "";
		if(code === "" || name === "" || !item.region) {
			throw new Error(`Wrong item in the list of countries: ${JSON.stringify(item).substring(0, 100)}`);
		}
		if(codes.has(code)) {
			throw new Error(`Duplicate economy in the list of countries: ${code}`);
		}
		codes.add(code);

		let type: IEconomy["type"];
		if(item.region.id === AGGREGATES_REGION_ID) {
			type = "aggregate";
		} else if(TERRITORY_CODES.has(code)) {
			type = "territory";
		} else {
			type = "country";
		}
		economies.push({ code, name, type });
	}
	return economies;
}


interface IConvertIndicatorOptions {
	indicator_code: string;   // code of the indicator, for example "SP.POP.TOTL"
	start_year: number;       // items of the earlier years are dropped
	value_divisor: number;    // a value is divided by it and rounded to an integer: 1000 gives thousands
}

interface IConvertIndicatorResult {
	items: IYearlyItem[];
	names_without_code: string[];   // names of the economies whose items have no code, the items are dropped
}

/**
 * Converts the items of an indicator of the World Bank to the items of the database: an economy is identified by
 * the three-letter code, a year is a number, a value is divided by |value_divisor| and rounded.
 * The fields which are not needed (name of the economy, unit, ...) are dropped.
 * An item without a value (no data) is dropped too, so the years without any value do not appear at all.
 */
function ConvertIndicatorItems(items: IWbIndicatorItem[], options: IConvertIndicatorOptions): IConvertIndicatorResult {
	const result: IConvertIndicatorResult = { items: [], names_without_code: [] };

	for(const item of items) {
		if(!item.indicator || item.indicator.id !== options.indicator_code) {
			const id = item.indicator ? item.indicator.id : "";
			throw new Error(`Unexpected indicator "${id}" in the answer, expected "${options.indicator_code}"`);
		}

		const code = typeof item.countryiso3code === "string" ? item.countryiso3code.trim() : "";
		if(code === "") {
			const name = item.country ? item.country.value : "?";
			if(!result.names_without_code.includes(name)) {
				result.names_without_code.push(name);
			}
			continue;
		}

		const year = Number(item.date);
		if(!Number.isInteger(year)) {
			throw new Error(`Wrong year "${item.date}" for ${code}`);
		}
		if(year < options.start_year || item.value === null) {
			continue;
		}
		if(typeof item.value !== "number" || !Number.isFinite(item.value)) {
			throw new Error(`Wrong value "${item.value}" for ${code}, ${year}`);
		}

		result.items.push({ economy_code: code, year, value: Math.round(item.value / options.value_divisor) });
	}
	return result;
}
