// Formats of the answers of the World Bank API (format=json), as the API gives them.
// Every answer is an array of two elements: the description of the page and the array of the items of the page.

export type { IWbPaging, IWbReference, IWbCountry, IWbIndicatorItem };


// First element of an answer
interface IWbPaging {
	page: number;
	pages: number;                 // number of the pages with the requested size of the page
	per_page: number | string;     // a number in the answers with indicators, a string in the list of countries
	total: number;                 // number of the items on all pages
	sourceid?: string;
	lastupdated?: string;          // date of the last update of the data, for example "2026-11-11"
}

// Code and name of a reference value (a region, an income level, an indicator, ...)
interface IWbReference {
	id: string;
	iso2code?: string;
	value: string;
}

// Item of the list of countries (https://api.worldbank.org/v2/country). Aggregates are in the list too.
interface IWbCountry {
	id: string;                    // three-letter code, for example "USA"
	iso2Code: string;
	name: string;                  // can have spaces at the end
	region: IWbReference;          // the id of an aggregate is "NA" and the value is "Aggregates"
	adminregion: IWbReference;
	incomeLevel: IWbReference;
	lendingType: IWbReference;
	capitalCity: string;
	longitude: string;
	latitude: string;
}

// Item of an indicator (https://api.worldbank.org/v2/country/all/indicator/<code>): a value for an economy in a year
interface IWbIndicatorItem {
	indicator: IWbReference;
	country: {
		id: string;                // two-letter code, for example "ZH"
		value: string;             // name of the economy
	};
	countryiso3code: string;       // three-letter code, the same as IWbCountry.id
	date: string;                  // year, for example "2025"
	value: number | null;          // null - no data
	unit: string;
	obs_status: string;
	decimal: number;
}
