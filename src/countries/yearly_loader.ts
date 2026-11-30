import type { IYearlyItem } from "../database/db_types";

export { YearlyLoader };
export type { IYearlyLoader, IYearlyRow };


interface IYearlyRow {
	code: string;                  // code of the economy
	values: (number | null)[];     // one value per year of GetYears(), null - no data
}

interface IYearlyLoader {
	// Loads the data. The data is loaded only once, a call while loading returns the same promise,
	// after a failure the next call tries again.
	Load(): Promise<void>;
	IsLoaded(): boolean;
	// Years which have data, ascending, in the order of IYearlyRow.values
	GetYears(): number[];
	// Row of an economy, null if the indicator has no data of the economy at all
	GetRowByCode(code: string): IYearlyRow | null;
}


/**
 * Loader of an indicator with a value per year (GDP, population, ...). It gets the items from the database
 * and gives them as rows: a row per economy with a value per year.
 * Indicators of other formats need other loaders.
 *
 * @param GetItems method of the database which gives the items of the indicator
 */
function YearlyLoader(GetItems: () => Promise<IYearlyItem[]>): IYearlyLoader {

	let m_years: number[] = [];
	let m_rows_by_code: Map<string, IYearlyRow> = new Map();
	let m_is_loaded = false;
	let m_load_promise: Promise<void> | null = null;


	return {
		Load,
		IsLoaded: () => m_is_loaded,
		GetYears: () => m_years,
		GetRowByCode: (code) => m_rows_by_code.get(code) || null,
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

	async function _Load(): Promise<void> {
		const items = await GetItems();

		// Years which have at least one value
		const years = Array.from(new Set(items.map((item) => item.year))).sort((a, b) => a - b);
		const year_indexes = new Map<number, number>(years.map((year, index) => [year, index]));

		const rows_by_code = new Map<string, IYearlyRow>();
		for(const item of items) {
			let row = rows_by_code.get(item.economy_code);
			if(!row) {
				row = { code: item.economy_code, values: years.map(() => null) };
				rows_by_code.set(item.economy_code, row);
			}
			row.values[year_indexes.get(item.year) as number] = item.value;
		}

		m_years = years;
		m_rows_by_code = rows_by_code;
		m_is_loaded = true;
	}
}
