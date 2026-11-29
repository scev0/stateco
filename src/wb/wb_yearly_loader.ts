import { ParseCsvLine } from "./csv";

export { WbYearlyLoader };
export type { IWbYearlyLoader, IWbYearlyRow };


interface IWbYearlyRow {
	code: string;                  // World Bank code, for example "USA"
	name: string;                  // English name, for example "United States"
	values: (number | null)[];     // one value per year of GetYears(), null - no data
}

interface IWbYearlyLoader {
	// Loads the file. The file is loaded only once, a call while loading returns the same promise,
	// after a failure the next call tries again.
	Load(): Promise<void>;
	IsLoaded(): boolean;
	// Years of the columns of the file, in the order of IWbYearlyRow.values
	GetYears(): number[];
	// All rows of the file, including aggregates (World, regions, income groups)
	GetRows(): IWbYearlyRow[];
	GetRowByCode(code: string): IWbYearlyRow | null;
}


/**
 * Loads a World Bank indicator file of the "yearly" format: a list of years and one number per year
 * for every economy (GDP, population, ...). The files are made by the scripts of the tools folder:
 * a "Last Updated Date" line, then the header "Country Name,Country Code,1990,1991,..." and a row per economy.
 * Indicators of other formats need other loaders.
 *
 * @param data_url address of the .dat file
 */
function WbYearlyLoader(data_url: string): IWbYearlyLoader {

	let m_years: number[] = [];
	let m_rows: IWbYearlyRow[] = [];
	let m_rows_by_code: Map<string, IWbYearlyRow> = new Map();
	let m_is_loaded = false;
	let m_load_promise: Promise<void> | null = null;


	return {
		Load,
		IsLoaded: () => m_is_loaded,
		GetYears: () => m_years,
		GetRows: () => m_rows,
		GetRowByCode,
	};


	function Load(): Promise<void> {
		if(m_load_promise === null) {
			m_load_promise = _Load().catch((error: unknown) => {
				m_load_promise = null;
				throw error;
			});
		}
		return m_load_promise;
	}

	function GetRowByCode(code: string): IWbYearlyRow | null {
		return m_rows_by_code.get(code) || null;
	}

	async function _Load(): Promise<void> {
		const response = await fetch(data_url);
		if(!response.ok) {
			throw new Error(`Failed to load ${data_url}: ${response.status}`);
		}

		_Parse(await response.text());
		m_is_loaded = true;
	}

	function _Parse(text: string): void {
		const lines = text.split(/\r?\n/);

		const header_index = lines.findIndex((line) => ParseCsvLine(line)[0] === "Country Name");
		if(header_index < 0) {
			throw new Error("Yearly data: header not found.");
		}

		const years = ParseCsvLine(lines[header_index]).slice(2).map((field) => Number(field));
		if(years.length === 0 || years.some((year) => isNaN(year))) {
			throw new Error("Yearly data: wrong years in the header.");
		}

		const rows: IWbYearlyRow[] = [];
		const rows_by_code = new Map<string, IWbYearlyRow>();
		for(let i = header_index + 1; i < lines.length; i++) {
			if(lines[i].trim() === "") {
				continue;
			}

			const fields = ParseCsvLine(lines[i]);
			if(fields.length < 3) {
				continue;
			}

			const row: IWbYearlyRow = {
				code: fields[1],
				name: fields[0],
				values: years.map((_year, index) => _ParseValue(fields[index + 2])),
			};
			rows.push(row);
			rows_by_code.set(row.code, row);
		}

		m_years = years;
		m_rows = rows;
		m_rows_by_code = rows_by_code;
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
