const {
	parseCsv, formatCsvField, downloadArchive, readArchiveText, convertYearlyCsv, writeDataFile, run
} = require('./wb_common');

// World Bank indicator "GDP (current US$)", served as a zip archive with CSV files inside
const GDP_URL = 'https://api.worldbank.org/v2/en/indicator/NY.GDP.MKTP.CD?downloadformat=csv';

// Files inside the archive are looked up by name prefix (the version suffix changes over time)
const DATA_ENTRY_PREFIX = 'API_NY.GDP.MKTP.CD_DS2_en_csv_v2_';
const METADATA_ENTRY_PREFIX = 'Metadata_Country_API_NY.GDP.MKTP.CD_DS2_en_csv_v2_';

// Values are stored in millions of US dollars
const VALUE_DIVISOR = 1000000;

// Types of economies in the output classification file
const TYPE_COUNTRY = 'country';
const TYPE_TERRITORY = 'territory';
const TYPE_AGGREGATE = 'aggregate';

// Territories and other non-sovereign economies that the World Bank lists separately.
// The World Bank metadata has no such flag, so this list is maintained by hand.
// West Bank and Gaza (PSE) and Kosovo (XKX) are intentionally treated as countries.
const TERRITORY_CODES = new Set([
	'ABW', // Aruba
	'ASM', // American Samoa
	'BMU', // Bermuda
	'CHI', // Channel Islands
	'CUW', // Curacao
	'CYM', // Cayman Islands
	'FRO', // Faroe Islands
	'GIB', // Gibraltar
	'GRL', // Greenland
	'GUM', // Guam
	'HKG', // Hong Kong SAR, China
	'IMN', // Isle of Man
	'MAC', // Macao SAR, China
	'MAF', // St. Martin (French part)
	'MNP', // Northern Mariana Islands
	'NCL', // New Caledonia
	'PRI', // Puerto Rico
	'PYF', // French Polynesia
	'SXM', // Sint Maarten (Dutch part)
	'TCA', // Turks and Caicos Islands
	'VGB', // British Virgin Islands
	'VIR'  // Virgin Islands (U.S.)
]);

// Converts the World Bank country metadata CSV text to the lines of the economies .dat file.
// An economy without a region is an aggregate (region, income group, etc.),
// territories are recognized by TERRITORY_CODES, everything else is a country.
function convertEconomiesCsv(csv_text) {
	const records = parseCsv(csv_text);
	if(records.length === 0) {
		throw new Error('The country metadata file is empty');
	}

	const header = records[0];
	const code_index = header.indexOf('Country Code');
	const region_index = header.indexOf('Region');
	const income_index = header.indexOf('IncomeGroup');
	if(code_index === -1 || region_index === -1 || income_index === -1) {
		throw new Error(`Unexpected header in the country metadata file: ${header.join(',')}`);
	}

	const counts = {
		[TYPE_COUNTRY]: 0,
		[TYPE_TERRITORY]: 0,
		[TYPE_AGGREGATE]: 0
	};
	const codes = new Set();
	const rows = [];

	for(const fields of records.slice(1)) {
		const code = fields[code_index] || '';
		const region = fields[region_index] || '';
		const income_group = fields[income_index] || '';

		let type;
		if(region === '') {
			type = TYPE_AGGREGATE;
		} else if(TERRITORY_CODES.has(code)) {
			type = TYPE_TERRITORY;
		} else {
			type = TYPE_COUNTRY;
		}

		counts[type]++;
		codes.add(code);
		rows.push([code, type, region, income_group].map(formatCsvField).join(','));
	}

	return {
		lines: ['Country Code,Type,Region,Income Group', ...rows],
		counts: counts,
		codes: codes
	};
}

async function fetchGdp(url) {
	const zip = await downloadArchive(url, 'GDP');

	// Convert both files first, so nothing is written if one of them is broken
	const gdp = convertYearlyCsv(readArchiveText(zip, DATA_ENTRY_PREFIX), { title: 'GDP', value_divisor: VALUE_DIVISOR });
	const economies = convertEconomiesCsv(readArchiveText(zip, METADATA_ENTRY_PREFIX));

	// Consistency checks between the two files
	const unknown_codes = gdp.codes.filter(code => !economies.codes.has(code));
	if(unknown_codes.length > 0) {
		console.warn(`Warning: no metadata for GDP rows: ${unknown_codes.join(', ')}`);
	}
	const missing_territories = [...TERRITORY_CODES].filter(code => !economies.codes.has(code));
	if(missing_territories.length > 0) {
		console.warn(`Warning: territory codes not found in the metadata: ${missing_territories.join(', ')}`);
	}

	const gdp_path = await writeDataFile('wb_gdp_cur_usd.dat', gdp.lines);
	const economies_path = await writeDataFile('wb_economies.dat', economies.lines);

	console.log(`Saved ${gdp.codes.length} rows to file: ${gdp_path}`);
	console.log(`Saved ${economies.codes.size} economies to file: ${economies_path}`
		+ ` (countries: ${economies.counts[TYPE_COUNTRY]},`
		+ ` territories: ${economies.counts[TYPE_TERRITORY]},`
		+ ` aggregates: ${economies.counts[TYPE_AGGREGATE]})`);
}

run(() => fetchGdp(GDP_URL));
