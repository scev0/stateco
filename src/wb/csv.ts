export { ParseCsvLine };


/**
 * Splits a CSV line into fields. Fields may be quoted ("Bahamas, The"),
 * a quote inside a quoted field is doubled.
 */
function ParseCsvLine(line: string): string[] {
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
