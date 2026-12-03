// Types of the data stored in the database (the .dat files of the "data" folder). The data is read in the browser
// (db-reader.ts) and written by the scripts of the "tools" folder (tools/db-writer.ts).
// This file is used in both places, so it has no imports except types.

export type { EconomyType, IEconomy, IYearlyItem, IPopulationItem, IGdpItem, IGdpPerCapitaItem, IGdpPppItem, IGdpPerCapitaPppItem };


type EconomyType = "country" | "territory" | "aggregate";

// Country, territory or aggregate (world, region, income group, ...) of the World Bank
interface IEconomy {
	code: string;        // World Bank code, for example "USA"
	name: string;        // English name, for example "United States"
	type: EconomyType;
}

// Value of an indicator for an economy in a year. There is no item if there is no data.
interface IYearlyItem {
	economy_code: string;   // code of IEconomy
	year: number;
	value: number | null;   // the unit depends on the indicator, see the interfaces below
}

// Population, total. Thousands of people: 2456 is 2 million 456 thousand.
interface IPopulationItem extends IYearlyItem {
}

// GDP (current US$). Millions of US dollars.
interface IGdpItem extends IYearlyItem {
}

// GDP, PPP (current international $). Millions of current international dollars.
interface IGdpPppItem extends IYearlyItem {
}

// GDP per capita (current US$). US dollars, rounded to an integer.
interface IGdpPerCapitaItem extends IYearlyItem {
}

// GDP per capita, PPP (current US$). US dollars, rounded to an integer.
interface IGdpPerCapitaPppItem extends IYearlyItem {
}
