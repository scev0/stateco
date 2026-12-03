// Text format of the .dat files of the database. It is used in both places: when the files are read in the browser
// and when they are written by the scripts of the "tools" folder, so this file has no imports except types.
// Only this file knows the format. Everything else gets and gives arrays of items.
//
// Economies:  "Country Code,Country Name,Type" and a row per economy
// Indicators: "Country Code,1990,1991,..." and a row per economy, an empty cell is "no data"

import type { EconomyType, IEconomy, IYearlyItem } from "./db-types";

export {
	DATABASE_FILE_NAMES,
	SerializeEconomies, ParseEconomies,
	SerializeYearlyItems, ParseYearlyItems
};


// Names of the files in the "data" folder. The browser imports the same files with literal paths,
// see db-reader.ts: keep them equal.
const DATABASE_FILE_NAMES = {
	economies: "wb-economies.dat",
	population: "wb-pop-total.dat",
	gdp: "wb-gdp-cur-usd.dat",
	gdp_ppp: "wb-gdp-ppp-cur-intl-usd.dat",
	gdp_per_capita: "wb-gdp-pc-cur-usd.dat",
	gdp_per_capita_ppp: "wb-gdp-pc-ppp-cur-intl-usd.dat",
};

const CODE_COLUMN_TITLE = "Country Code";
const ECONOMIES_HEADER = [CODE_COLUMN_TITLE, "Country Name", "Type"];
const ECONOMY_TYPES: EconomyType[] = ["country", "territory", "aggregate"];


// ==========================================================
// Economies
// ==========================================================

// Rows are sorted by code, so the file changes only when the data changes
function SerializeEconomies(economies: IEconomy[]): string {
	const lines = [ECONOMIES_HEADER.join(",")];

	for(const economy of _SortByCode(economies, (item) => item.code)) {
		lines.push([economy.code, economy.name, economy.type].map(_FormatCsvField).join(","));
	}
	return lines.join("\n");
}

function ParseEconomies(text: string): IEconomy[] {
	const lines = _SplitLines(text);
	if(lines.length === 0 || _ParseCsvLine(lines[0]).join(",") !== ECONOMIES_HEADER.join(",")) {
		throw new Error("Economies data: unexpected header.");
	}

	return lines.slice(1).map((line, index) => {
		const fields = _ParseCsvLine(line);
		const type = fields[2] as EconomyType;
		if(fields.length !== ECONOMIES_HEADER.length || !fields[0] || !ECONOMY_TYPES.includes(type)) {
			throw new Error(`Economies data: wrong row ${index + 1}: ${line.substring(0, 80)}`);
		}
		return { code: fields[0], name: fields[1], type };
	});
}


// ==========================================================
// Indicators with a value per year
// ==========================================================

// Items are written as a table: a row per economy and a column per year. Rows and columns are sorted.
function SerializeYearlyItems(items: IYearlyItem[]): string {
	const years = new Set<number>();
	const values_by_code = new Map<string, Map<number, number | null>>();

	for(const item of items) {
		if(!Number.isInteger(item.year) || !Number.isFinite(item.value)) {
			throw new Error(`Yearly data: wrong item ${item.economy_code}, ${item.year}: ${item.value}`);
		}

		let values = values_by_code.get(item.economy_code);
		if(!values) {
			values = new Map<number, number>();
			values_by_code.set(item.economy_code, values);
		}
		if(values.has(item.year)) {
			throw new Error(`Yearly data: duplicate item ${item.economy_code}, ${item.year}`);
		}
		values.set(item.year, item.value);
		years.add(item.year);
	}

	const sorted_years = Array.from(years).sort((a, b) => a - b);
	const lines = [[CODE_COLUMN_TITLE, ...sorted_years].join(",")];

	for(const code of _SortByCode(Array.from(values_by_code.keys()), (item) => item)) {
		const values = values_by_code.get(code) as Map<number, number>;
		const cells = sorted_years.map((year) => values.has(year) ? String(values.get(year)) : "");
		lines.push([_FormatCsvField(code), ...cells].join(","));
	}
	return lines.join("\n");
}

function ParseYearlyItems(text: string): IYearlyItem[] {
	const lines = _SplitLines(text);
	const header = lines.length > 0 ? _ParseCsvLine(lines[0]) : [];
	if(header[0] !== CODE_COLUMN_TITLE) {
		throw new Error("Yearly data: unexpected header.");
	}

	const years = header.slice(1).map((field) => Number(field));
	if(years.some((year) => !Number.isInteger(year))) {
		throw new Error("Yearly data: wrong years in the header.");
	}

	const items: IYearlyItem[] = [];
	lines.slice(1).forEach((line, index) => {
		const fields = _ParseCsvLine(line);
		if(!fields[0] || fields.length > years.length + 1) {
			throw new Error(`Yearly data: wrong row ${index + 1}: ${line.substring(0, 80)}`);
		}

		years.forEach((year, year_index) => {
			const cell = fields[year_index + 1];
			if(cell === undefined || cell === "") {
				return;
			}

			const value = Number(cell);
			if(!Number.isFinite(value)) {
				throw new Error(`Yearly data: wrong value "${cell}" for ${fields[0]}, ${year}`);
			}
			items.push({ economy_code: fields[0], year, value });
		});
	});
	return items;
}


// ==========================================================
// Helpers
// ==========================================================

// Sorting by the code of an item, by the code points: the result does not depend on the locale
function _SortByCode<T>(items: T[], GetCode: (item: T) => string): T[] {
	return items.slice().sort((a, b) => {
		const code_a = GetCode(a);
		const code_b = GetCode(b);
		return code_a < code_b ? -1 : (code_a > code_b ? 1 : 0);
	});
}

function _SplitLines(text: string): string[] {
	return text.split(/\r?\n/).filter((line) => line.trim() !== "");
}

// Wraps a value in quotes only when it contains a comma or a quote
function _FormatCsvField(value: string): string {
	if(/[",\r\n]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`;
	}
	return value;
}

// Splits a line into fields. Fields may be quoted ("Bahamas, The"), a quote inside a quoted field is doubled.
function _ParseCsvLine(line: string): string[] {
	const fields: string[] = [];
	let field = "";
	let is_quoted = false;

	for(let i = 0; i < line.length; i++) {
		const char = line[i];

		if(is_quoted) {
			if(char === '"') {
				if(line[i + 1] === '"') {
					field += '"';
					i++;
				} else {
					is_quoted = false;
				}
			} else {
				field += char;
			}

		} else if(char === '"') {
			is_quoted = true;

		} else if(char === ",") {
			fields.push(field);
			field = "";

		} else {
			field += char;
		}
	}

	fields.push(field);
	return fields;
}
