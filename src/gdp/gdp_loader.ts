import gdp_url from "../../data/wb_gdp_cur_usd.dat";
import economies_url from "../../data/wb_economies.dat";

export { GdpLoader };
export type { IGdpLoader, IGdpEconomy, GdpEconomyType };


type GdpEconomyType = "country" | "territory" | "aggregate" | "unknown";

interface IGdpEconomy {
	code: string;                  // World Bank code, for example "USA"
	name: string;                  // English name, for example "United States"
	type: GdpEconomyType;          // "unknown" if the economy is not listed in wb_economies.dat
	values: (number | null)[];     // GDP, current US$ millions, one value per year of GetYears(), null - no data
}

interface IGdpLoader {
	Load(): Promise<void>;
	// Years of the columns of wb_gdp_cur_usd.dat, in the order of IGdpEconomy.values
	GetYears(): number[];
	// All rows of wb_gdp_cur_usd.dat, including aggregates (World, regions, income groups)
	GetEconomies(): IGdpEconomy[];
	GetEconomyByCode(code: string): IGdpEconomy | null;
}


/**
 * Loads data/wb_gdp_cur_usd.dat (GDP by economies and years) and data/wb_economies.dat (types of economies).
 */
function GdpLoader(): IGdpLoader {

	let m_years: number[] = [];
	let m_economies: IGdpEconomy[] = [];
	let m_economies_by_code: Map<string, IGdpEconomy> = new Map();


	return {
		Load,
		GetYears: () => m_years,
		GetEconomies: () => m_economies,
		GetEconomyByCode,
	};


	async function Load(): Promise<void> {
		const [gdp_response, economies_response] = await Promise.all([
			fetch(gdp_url),
			fetch(economies_url),
		]);
		if(!gdp_response.ok || !economies_response.ok) {
			throw new Error("Failed to load GDP data.");
		}

		const types = _ParseEconomyTypes(await economies_response.text());
		_ParseGdp(await gdp_response.text(), types);
	}

	function GetEconomyByCode(code: string): IGdpEconomy | null {
		return m_economies_by_code.get(code) || null;
	}

	/**
	 * Parses wb_economies.dat: "Country Code,Type,Region,Income Group"
	 *
	 * @returns map of economy code to its type
	 */
	function _ParseEconomyTypes(text: string): Map<string, GdpEconomyType> {
		const types = new Map<string, GdpEconomyType>();
		let is_header_found = false;

		for(const line of text.split(/\r?\n/)) {
			if(line.trim() === "") {
				continue;
			}

			const fields = _ParseCsvLine(line);
			if(!is_header_found) {
				is_header_found = fields[0] === "Country Code";
				continue;
			}

			const type = fields[1];
			if(type === "country" || type === "territory" || type === "aggregate") {
				types.set(fields[0], type);
			}
		}
		return types;
	}

	/**
	 * Parses wb_gdp_cur_usd.dat: a "Last Updated Date" line, then the header
	 * "Country Name,Country Code,1990,1991,..." and a row per economy
	 */
	function _ParseGdp(text: string, types: Map<string, GdpEconomyType>): void {
		const lines = text.split(/\r?\n/);

		const header_index = lines.findIndex((line) => _ParseCsvLine(line)[0] === "Country Name");
		if(header_index < 0) {
			throw new Error("GDP data: header not found.");
		}

		const years = _ParseCsvLine(lines[header_index]).slice(2).map((field) => Number(field));
		if(years.length === 0 || years.some((year) => isNaN(year))) {
			throw new Error("GDP data: wrong years in the header.");
		}

		const economies: IGdpEconomy[] = [];
		const economies_by_code = new Map<string, IGdpEconomy>();
		for(let i = header_index + 1; i < lines.length; i++) {
			if(lines[i].trim() === "") {
				continue;
			}

			const fields = _ParseCsvLine(lines[i]);
			if(fields.length < 3) {
				continue;
			}

			const code = fields[1];
			const economy: IGdpEconomy = {
				code,
				name: fields[0],
				type: types.get(code) || "unknown",
				values: years.map((_year, index) => _ParseValue(fields[index + 2])),
			};
			economies.push(economy);
			economies_by_code.set(code, economy);
		}

		m_years = years;
		m_economies = economies;
		m_economies_by_code = economies_by_code;
	}

}


// Empty or wrong field is "no data"
function _ParseValue(field: string | undefined): number | null {
	if(field === undefined || field.trim() === "") {
		return null;
	}
	const value = Number(field);
	return isNaN(value) ? null : value;
}

/**
 * Splits a CSV line into fields. Fields may be quoted ("Bahamas, The"),
 * a quote inside a quoted field is doubled.
 */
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
