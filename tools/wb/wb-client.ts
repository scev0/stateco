// Loading of the lists from the World Bank API page by page

import type { IWbPaging, IWbCountry, IWbIndicatorItem } from "./wb-types.ts";

export { WorldBankClient };
export type { IWorldBankClient, IFetchWbPagesOptions };


interface IFetchWbPagesOptions {
	per_page?: number;          // size of a page
	max_attempts?: number;      // attempts to load a page
	retry_delay_ms?: number;    // pause before the next attempt, it grows with the number of the attempt
	timeout_ms?: number;        // time to wait for the answer
}

const DEFAULT_PER_PAGE = 5000;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 1000;
const DEFAULT_TIMEOUT_MS = 30000;


const COUNTRIES_URL = "https://api.worldbank.org/v2/country";
/**
 * example: https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?
 *
 * /indicator/NY.GDP.MKTP.CD;SP.POP.TOTL?format=json - several indicators for one request
 * /country/RUS;USA;CHN/indicator/ - several countries
 *
 * Examples of query parameters:
 *     date=1990:2026 date=2010;2015;2020 date=2020
 *     per_page=1000
 *     page=2
 *     format=json
 *     downloadformat=csv // zip-archive with csv
 *     dataformat=table dataformat=list
 */
const INDICATOR_URL = "https://api.worldbank.org/v2/country/all/indicator/";


interface IWorldBankClient {
	GetCountries(): Promise<IWbCountry>;

	GetGdp(start_year: number, end_year?: number): Promise<IWbIndicatorItem>;
	GetGdpPpp(start_year: number, end_year?: number): Promise<IWbIndicatorItem>;
	GetGdpPerCapita(start_year: number, end_year?: number): Promise<IWbIndicatorItem>;
	GetGdpPerCapitaPpp(start_year: number, end_year?: number): Promise<IWbIndicatorItem>;
	GetPopulation(start_year: number, end_year?: number): Promise<IWbIndicatorItem>;

	GetGdpIndicatorCode(): string;
	GetGdpPppIndicatorCode(): string;
	GetGdpPerCapitaIndicatorCode(): string;
	GetGdpPerCapitaPppIndicatorCode(): string;
	GetPopulationIndicatorCode(): string;
}

function WorldBankClient(): void {

	const self: IWorldBankClient = {
		GetCountries: () => {
			return _FetchWbPages<IWbCountry>(COUNTRIES_URL);
		},

		GetGdp: (start_year, end_year) => {
			return _GetIndicator(self.GetGdpIndicatorCode(), start_year, end_year);
		},
		GetGdpPpp: (start_year, end_year) => {
			return _GetIndicator(self.GetGdpPppIndicatorCode(), start_year, end_year);
		},
		GetGdpPerCapita: (start_year, end_year) => {
			return _GetIndicator(self.GetGdpPerCapitaIndicatorCode(), start_year, end_year);
		},
		GetGdpPerCapitaPpp: (start_year, end_year) => {
			return _GetIndicator(self.GetGdpPerCapitaPppIndicatorCode(), start_year, end_year);
		},
		GetPopulation: (start_year, end_year) => {
			return _GetIndicator(self.GetPopulationIndicatorCode(), start_year, end_year);
		},

		GetGdpIndicatorCode: () => "NY.GDP.MKTP.CD",
		GetGdpPppIndicatorCode: () => "NY.GDP.MKTP.PP.CD",
		GetGdpPerCapitaIndicatorCode: () => "NY.GDP.PCAP.CD",
		GetGdpPerCapitaPppIndicatorCode: () => "NY.GDP.PCAP.PP.CD",
		GetPopulationIndicatorCode: () => "SP.POP.TOTL",
	};
	return self;


	async function _GetIndicator(indicator_code: string,
								 start_year: number,
								 end_year?: number
								 ): Promise<IWbIndicatorItem>
	{
		end_year = end_year || new Date().getFullYear();
		const url = `${INDICATOR_URL}${indicator_code}?date=${start_year}:${end_year}`;
		return _FetchWbPages<IWbIndicatorItem>(url);
	}
}


/**
 * Loads all pages of a list and joins their items. The pages are loaded one after another.
 * A page which cannot be loaded (network, HTTP error, wrong JSON) is requested again several times.
 * An answer with an error message of the API (it comes with HTTP status 200) or of a wrong format is an error at once.
 *
 * @param url address without "format", "per_page" and "page" (they are added), it can have other parameters
 */
async function _FetchWbPages<T>(url: string, options: IFetchWbPagesOptions = {}): Promise<T[]> {
	const per_page = options.per_page || DEFAULT_PER_PAGE;
	const items: T[] = [];

	let pages = 1;
	for(let page = 1; page <= pages; page++) {
		const page_url = _BuildPageUrl(url, page, per_page);
		const body = await _FetchJson(page_url, options);
		const page_items = _ParseBody<T>(body, page_url);

		pages = page_items.paging.pages;
		for(const item of page_items.items) {
			items.push(item);
		}
	}
	return items;
}


// The query of the address is kept as it is (for example "date=1990:2025"), the parameters of the page are added to it
function _BuildPageUrl(url: string, page: number, per_page: number): string {
	const separator = url.includes("?") ? "&" : "?";
	return `${url}${separator}format=json&per_page=${per_page}&page=${page}`;
}

async function _FetchJson(url: string, options: IFetchWbPagesOptions): Promise<unknown> {
	const max_attempts = options.max_attempts || DEFAULT_MAX_ATTEMPTS;
	const retry_delay_ms = options.retry_delay_ms === undefined ? DEFAULT_RETRY_DELAY_MS : options.retry_delay_ms;
	const timeout_ms = options.timeout_ms || DEFAULT_TIMEOUT_MS;

	let last_error: unknown = null;
	for(let attempt = 1; attempt <= max_attempts; attempt++) {
		try {
			const response = await fetch(url, { signal: AbortSignal.timeout(timeout_ms) });
			if(!response.ok) {
				throw new Error(`HTTP status ${response.status}`);
			}
			return await response.json();

		} catch(error) {
			last_error = error;
			if(attempt < max_attempts) {
				await new Promise<void>((resolve) => setTimeout(resolve, retry_delay_ms * attempt));
			}
		}
	}

	const message = last_error instanceof Error ? last_error.message : String(last_error);
	throw new Error(`Failed to load ${url}: ${message}`);
}

// Checks the answer: [ page description, array of items ]
function _ParseBody<T>(body: unknown, url: string): { paging: IWbPaging, items: T[] } {
	if(!Array.isArray(body) || body.length === 0 || typeof body[0] !== "object" || body[0] === null) {
		throw new Error(`Unexpected format of the answer of ${url}`);
	}

	const first = body[0] as { message?: unknown };
	if(first.message !== undefined) {
		throw new Error(`The World Bank API returned an error for ${url}: ${JSON.stringify(first.message)}`);
	}

	const paging = body[0] as IWbPaging;
	if(body.length !== 2 || typeof paging.pages !== "number") {
		throw new Error(`Unexpected format of the answer of ${url}`);
	}

	// A page without items has null instead of the array
	const items = body[1] === null ? [] : body[1];
	if(!Array.isArray(items)) {
		throw new Error(`Unexpected format of the answer of ${url}`);
	}
	return { paging, items: items as T[] };
}
