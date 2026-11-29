import economies_url from "../../data/wb_economies.dat";
import { ParseCsvLine } from "./csv";

export { WbEconomiesLoader };
export type { IWbEconomiesLoader, WbEconomyType };


type WbEconomyType = "country" | "territory" | "aggregate" | "unknown";

interface IWbEconomiesLoader {
	// Loads the file. The file is loaded only once, a call while loading returns the same promise,
	// after a failure the next call tries again.
	Load(): Promise<void>;
	// "unknown" if the economy is not listed in the file
	GetType(code: string): WbEconomyType;
}


/**
 * Loads data/wb_economies.dat: types of the economies (countries, territories, aggregates).
 * The file is common for all World Bank indicators.
 */
function WbEconomiesLoader(): IWbEconomiesLoader {

	let m_types: Map<string, WbEconomyType> = new Map();
	let m_load_promise: Promise<void> | null = null;


	return {
		Load,
		GetType: (code) => m_types.get(code) || "unknown",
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
		const response = await fetch(economies_url);
		if(!response.ok) {
			throw new Error(`Failed to load ${economies_url}: ${response.status}`);
		}

		m_types = _ParseTypes(await response.text());
	}

	/**
	 * Parses the file: "Country Code,Type,Region,Income Group"
	 *
	 * @returns map of economy code to its type
	 */
	function _ParseTypes(text: string): Map<string, WbEconomyType> {
		const types = new Map<string, WbEconomyType>();
		let is_header_found = false;

		for(const line of text.split(/\r?\n/)) {
			if(line.trim() === "") {
				continue;
			}

			const fields = ParseCsvLine(line);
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
}
