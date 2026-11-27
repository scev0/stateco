const fs = require('fs/promises');
const path = require('path');
const AdmZip = require('adm-zip');

// World Bank indicator "GDP (current US$)", served as a zip archive with CSV files inside
const GDP_URL = 'https://api.worldbank.org/v2/en/indicator/NY.GDP.MKTP.CD?downloadformat=csv';

// Files inside the archive are looked up by name prefix (the version suffix changes over time)
const DATA_ENTRY_PREFIX = 'API_NY.GDP.MKTP.CD_DS2_en_csv_v2_';
const METADATA_ENTRY_PREFIX = 'Metadata_Country_API_NY.GDP.MKTP.CD_DS2_en_csv_v2_';

// Directory for the generated data files (<repository root>/data)
const DATA_DIR_PATH = path.join(__dirname, '..', 'data');

// First year kept in the output file
const START_YEAR = 1990;

// Values are stored in millions of US dollars
const VALUE_DIVISOR = 1000000;

// Number of leading non-year columns in the source CSV:
// Country Name, Country Code, Indicator Name, Indicator Code
const SOURCE_INFO_COLUMNS = 4;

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

// Parses CSV text into an array of records, each record is an array of fields.
// Supports quoted fields with commas, line breaks and "" escapes. Empty lines are skipped.
function parseCsv(csv_text) {
	const records = [];
	let fields = [];
	let field = '';
	let in_quotes = false;

	// Finishes the current record
	const endRecord = () => {
		fields.push(field);
		if(fields.length > 1 || fields[0] !== '') {
			records.push(fields);
		}
		fields = [];
		field = '';
	};

	for(let i = 0; i < csv_text.length; i++) {
		const ch = csv_text[i];

		if(in_quotes) {
			if(ch === '"') {
				if(csv_text[i + 1] === '"') {
					// Escaped quote inside a quoted field
					field += '"';
					i++;
				} else {
					in_quotes = false;
				}
			} else {
				field += ch;
			}
		} else if(ch === '"') {
			in_quotes = true;
		} else if(ch === ',') {
			fields.push(field);
			field = '';
		} else if(ch === '\n') {
			endRecord();
		} else if(ch !== '\r') {
			field += ch;
		}
	}

	// The last record may have no trailing line break
	endRecord();

	return records;
}

// Wraps a value in quotes only when it contains a comma, a quote or a line break
function formatCsvField(value) {
	if(/[",\r\n]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`;
	}
	return value;
}

// Converts a value in US dollars to millions, an empty value stays empty
function formatValue(value, country_code, year) {
	if(value === undefined || value === '') {
		return '';
	}

	const number = Number(value);
	if(Number.isNaN(number)) {
		throw new Error(`Invalid GDP value "${value}" for ${country_code}, ${year}`);
	}

	return String(Math.round(number / VALUE_DIVISOR));
}

// Converts the World Bank GDP CSV text to the lines of the .dat file
function convertGdpCsv(csv_text) {
	let last_updated = null;
	let header = null;
	const year_columns = [];
	const rows = [];
	const codes = [];

	for(const fields of parseCsv(csv_text)) {
		if(header === null) {
			if(fields[0] === 'Last Updated Date') {
				last_updated = fields[1];
			} else if(fields[0] === 'Country Name') {
				// The header line ends with a comma, so drop the trailing empty fields
				while(fields.length > 0 && fields[fields.length - 1] === '') {
					fields.pop();
				}
				header = fields;

				// Remember the indexes of the year columns starting from START_YEAR
				for(let i = SOURCE_INFO_COLUMNS; i < header.length; i++) {
					if(Number(header[i]) >= START_YEAR) {
						year_columns.push(i);
					}
				}
			}
			// Other lines before the header (e.g. "Data Source") are skipped
			continue;
		}

		if(fields.length < SOURCE_INFO_COLUMNS) {
			throw new Error(`Unexpected line format in the GDP file: ${fields.join(',').substring(0, 80)}`);
		}

		const country_name = fields[0];
		const country_code = fields[1];
		const values = year_columns.map(i => formatValue(fields[i], country_code, header[i]));
		rows.push([formatCsvField(country_name), formatCsvField(country_code), ...values].join(','));
		codes.push(country_code);
	}

	if(last_updated === null) {
		throw new Error('"Last Updated Date" line not found in the GDP file');
	}
	if(header === null) {
		throw new Error('Header line ("Country Name", ...) not found in the GDP file');
	}
	if(year_columns.length === 0) {
		throw new Error(`No year columns starting from ${START_YEAR} found in the GDP file`);
	}

	const output_header = ['Country Name', 'Country Code', ...year_columns.map(i => header[i])].join(',');

	return {
		lines: [`"Last Updated Date","${last_updated}"`, output_header, ...rows],
		codes: codes
	};
}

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

// Returns the text of the archive file whose name starts with the given prefix
function readArchiveText(zip, prefix) {
	const entry = zip.getEntries().find(item => path.posix.basename(item.entryName).startsWith(prefix));
	if(!entry) {
		throw new Error(`File "${prefix}*" not found in the archive`);
	}

	// Remove the UTF-8 BOM if present
	return entry.getData().toString('utf8').replace(/^\uFEFF/, '');
}

async function fetchGdp(url) {
	try {
		const response = await fetch(url);

		if(!response.ok) {
			throw new Error(`Failed to download GDP archive: ${response.status}`);
		}

		// Unpack the zip archive in memory
		const zip = new AdmZip(Buffer.from(await response.arrayBuffer()));

		// Convert both files first, so nothing is written if one of them is broken
		const gdp = convertGdpCsv(readArchiveText(zip, DATA_ENTRY_PREFIX));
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

		// Create the data directory if it does not exist yet
		await fs.mkdir(DATA_DIR_PATH, { recursive: true });

		const gdp_path = path.join(DATA_DIR_PATH, 'gdp_cur_usd.dat');
		const economies_path = path.join(DATA_DIR_PATH, 'wb_economies.dat');
		await fs.writeFile(gdp_path, gdp.lines.join('\n'), 'utf8');
		await fs.writeFile(economies_path, economies.lines.join('\n'), 'utf8');

		console.log(`Saved ${gdp.codes.length} rows to file: ${gdp_path}`);
		console.log(`Saved ${economies.codes.size} economies to file: ${economies_path}`
			+ ` (countries: ${economies.counts[TYPE_COUNTRY]},`
			+ ` territories: ${economies.counts[TYPE_TERRITORY]},`
			+ ` aggregates: ${economies.counts[TYPE_AGGREGATE]})`);
	} catch (error) {
		console.error('Error:', error.message);
		process.exitCode = 1;
	}
}

fetchGdp(GDP_URL);
