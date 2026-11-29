// Code which is common for the scripts that download World Bank indicators as CSV archives
// (fetch_gdp.js, fetch_pop.js, ...). The scripts are archived, see README.

const fs = require('fs/promises');
const path = require('path');
const AdmZip = require('adm-zip');

// Directory for the generated data files (<repository root>/data/csv). The files are in the old format and the site
// does not use them: the database of the site is written by the TypeScript scripts of the parent directory.
const DATA_DIR_PATH = path.join(__dirname, '..', '..', 'data', 'csv');

// File of economies which is written by fetch_gdp.js
const ECONOMIES_FILE_NAME = 'wb_economies.dat';

// First year kept in the output files
const START_YEAR = 1990;

// Number of leading non-year columns in the source CSV:
// Country Name, Country Code, Indicator Name, Indicator Code
const SOURCE_INFO_COLUMNS = 4;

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

// Downloads the zip archive of an indicator and unpacks it in memory.
// |title| is the name of the indicator for the messages.
async function downloadArchive(url, title) {
	const response = await fetch(url);

	if(!response.ok) {
		throw new Error(`Failed to download ${title} archive: ${response.status}`);
	}

	return new AdmZip(Buffer.from(await response.arrayBuffer()));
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

// Converts a source value, divided by |value_divisor| and rounded to an integer, an empty value stays empty
function formatValue(value, value_divisor, title, country_code, year) {
	if(value === undefined || value === '') {
		return '';
	}

	const number = Number(value);
	if(Number.isNaN(number)) {
		throw new Error(`Invalid ${title} value "${value}" for ${country_code}, ${year}`);
	}

	return String(Math.round(number / value_divisor));
}

/**
 * Converts the World Bank CSV text of an indicator with a value per year to the lines of the .dat file:
 * a "Last Updated Date" line, the header "Country Name,Country Code,1990,..." and a row per economy.
 * The columns of the indicator name and code and the years before START_YEAR are dropped.
 *
 * @param csv_text text of the source file
 * @param options.title name of the indicator for the messages ("GDP", "population")
 * @param options.value_divisor every value is divided by it and rounded to an integer
 * @returns lines of the output file and codes of the economies
 */
function convertYearlyCsv(csv_text, options) {
	const title = options.title;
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
			throw new Error(`Unexpected line format in the ${title} file: ${fields.join(',').substring(0, 80)}`);
		}

		const country_name = fields[0];
		const country_code = fields[1];
		const values = year_columns.map(i => formatValue(fields[i], options.value_divisor, title, country_code, header[i]));
		rows.push([formatCsvField(country_name), formatCsvField(country_code), ...values].join(','));
		codes.push(country_code);
	}

	if(last_updated === null) {
		throw new Error(`"Last Updated Date" line not found in the ${title} file`);
	}
	if(header === null) {
		throw new Error(`Header line ("Country Name", ...) not found in the ${title} file`);
	}
	if(year_columns.length === 0) {
		throw new Error(`No year columns starting from ${START_YEAR} found in the ${title} file`);
	}

	const output_header = ['Country Name', 'Country Code', ...year_columns.map(i => header[i])].join(',');

	return {
		lines: [`"Last Updated Date","${last_updated}"`, output_header, ...rows],
		codes: codes
	};
}

// Writes lines to a file of the data directory (the directory is created if needed), returns the path of the file
async function writeDataFile(file_name, lines) {
	await fs.mkdir(DATA_DIR_PATH, { recursive: true });

	const file_path = path.join(DATA_DIR_PATH, file_name);
	await fs.writeFile(file_path, lines.join('\n'), 'utf8');
	return file_path;
}

// Returns the set of codes of the economies saved by fetch_gdp.js, null if that file does not exist yet
async function readEconomyCodes() {
	let text;
	try {
		text = await fs.readFile(path.join(DATA_DIR_PATH, ECONOMIES_FILE_NAME), 'utf8');
	} catch (error) {
		if(error.code === 'ENOENT') {
			return null;
		}
		throw error;
	}

	// The first record is the header
	return new Set(parseCsv(text).slice(1).map(fields => fields[0]));
}

// Warns if the economies saved by fetch_gdp.js do not match the rows of an indicator
async function checkEconomyCodes(codes) {
	const economy_codes = await readEconomyCodes();
	if(economy_codes === null) {
		console.warn(`Warning: ${path.join(DATA_DIR_PATH, ECONOMIES_FILE_NAME)} not found, run fetch_gdp.js to create it`);
		return;
	}

	const unknown_codes = codes.filter(code => !economy_codes.has(code));
	if(unknown_codes.length > 0) {
		console.warn(`Warning: no economy in ${ECONOMIES_FILE_NAME} for rows: ${unknown_codes.join(', ')}`);
	}
}

/**
 * Downloads an indicator with a value per year and saves it to the data directory.
 *
 * @param config.url address of the zip archive
 * @param config.entry_prefix start of the name of the data file in the archive (the version suffix changes over time)
 * @param config.title name of the indicator for the messages
 * @param config.value_divisor every value is divided by it and rounded to an integer
 * @param config.output_file_name name of the output file
 */
async function fetchYearlyIndicator(config) {
	const zip = await downloadArchive(config.url, config.title);

	// Convert the file first, so nothing is written if it is broken
	const indicator = convertYearlyCsv(readArchiveText(zip, config.entry_prefix), {
		title: config.title,
		value_divisor: config.value_divisor
	});

	await checkEconomyCodes(indicator.codes);

	const file_path = await writeDataFile(config.output_file_name, indicator.lines);
	console.log(`Saved ${indicator.codes.length} rows to file: ${file_path}`);
}

// Runs the main function of a script: an error is printed and sets the exit code
async function run(main) {
	try {
		await main();
	} catch (error) {
		console.error('Error:', error.message);
		process.exitCode = 1;
	}
}

module.exports = {
	parseCsv,
	formatCsvField,
	downloadArchive,
	readArchiveText,
	convertYearlyCsv,
	writeDataFile,
	fetchYearlyIndicator,
	run
};
