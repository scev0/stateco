import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// Settings
const BASE_URL = 'https://raw.githubusercontent.com/scev0/stateco/refs/heads/main/';
const QUERY_SUFFIX = '?v=6';

// Get __dirname equivalent for ES modules
const current_file = fileURLToPath(import.meta.url);
const current_dir = path.dirname(current_file);

// Resolve project root (one level up from the tools directory)
const PROJECT_ROOT = path.resolve(current_dir, '..');
const GITIGNORE_PATH = path.join(PROJECT_ROOT, '.gitignore');
const OUTPUT_FILE = path.join(PROJECT_ROOT, 'github-urls.txt');

// Default exclusions that should not be included in the output
const ALWAYS_IGNORE = new Set([
	'.git',
	'filenames.txt',
	'github-urls.txt',
	'github-urls-create.ts',
	'github-urls-update.ts',
	'package-lock.json',
	'favicon.ico',
	'favicon_128.png'
]);

/**
 * Reads a simple .gitignore and returns a Set of names/paths to ignore
 */
function LoadGitignore(file_path: string): Set<string> {
	const ignored = new Set<string>(ALWAYS_IGNORE);

	if (!fs.existsSync(file_path)) {
		return ignored;
	}

	const content = fs.readFileSync(file_path, 'utf-8');
	for (const raw_line of content.split(/\r?\n/)) {
		const line = raw_line.trim();
		// Skip empty lines and comments
		if (!line || line.startsWith('#')) continue;

		// Strip leading and trailing slashes ("/NOTES" -> "NOTES", "build/" -> "build")
		const cleaned = line.replace(/^\/+|\/+$/g, '');
		if (cleaned) {
			ignored.add(cleaned);
		}
	}

	return ignored;
}

/**
 * Recursively collects relative POSIX paths for all files
 */
function CollectFiles(target_dir: string, ignored: Set<string>, result: string[] = []): string[] {
	const entries = fs.readdirSync(target_dir, { withFileTypes: true });

	for (const entry of entries) {
		const full_path = path.join(target_dir, entry.name);
		const relative_path = path.relative(PROJECT_ROOT, full_path).split(path.sep).join('/');

		if (ignored.has(entry.name) || ignored.has(relative_path)) {
			continue;
		}

		if (entry.isDirectory()) {
			CollectFiles(full_path, ignored, result);
		} else if (entry.isFile()) {
			result.push(relative_path);
		}
	}

	return result;
}

function main() {
	const ignored = LoadGitignore(GITIGNORE_PATH);
	const files = CollectFiles(PROJECT_ROOT, ignored);

	const lines = files
		.sort()
		.map((file_path) => `${BASE_URL}${file_path}${QUERY_SUFFIX}`);

	fs.writeFileSync(OUTPUT_FILE, lines.join('\n') + '\n', 'utf-8');
	console.log(`Done! Written files: ${lines.length} -> ${OUTPUT_FILE}`);
}

main();
