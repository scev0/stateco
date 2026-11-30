import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// Settings
const BASE_URL = 'https://raw.githubusercontent.com/scev0/stateco/refs/heads/main/';

// Get __dirname equivalent for ES modules
const current_file = fileURLToPath(import.meta.url);
const current_dir = path.dirname(current_file);

// Resolve project root
const PROJECT_ROOT = path.resolve(current_dir, '..');
const GITIGNORE_PATH = path.join(PROJECT_ROOT, '.gitignore');
const OUTPUT_FILE = path.join(PROJECT_ROOT, 'github-urls.txt');

// Default exclusions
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
		if (!line || line.startsWith('#')) continue;

		const cleaned = line.replace(/^\/+|\/+$/g, '');
		if (cleaned) {
			ignored.add(cleaned);
		}
	}

	return ignored;
}

/**
 * Checks if a relative file path should be ignored based on .gitignore entries
 */
function IsIgnored(relative_path: string, ignored: Set<string>): boolean {
	if (ignored.has(relative_path)) {
		return true;
	}

	// Check if any parent directory or the filename itself is in the ignored set
	const parts = relative_path.split('/');
	for (const part of parts) {
		if (ignored.has(part)) {
			return true;
		}
	}

	return false;
}

/**
 * Runs a git command in the project root and returns trimmed stdout
 */
function RunGit(command: string): string {
	return execSync(command, { cwd: PROJECT_ROOT, encoding: 'utf-8' }).trim();
}

function main() {
	if (!fs.existsSync(OUTPUT_FILE)) {
		throw new Error(`File not found: ${OUTPUT_FILE}`);
	}

	const raw_content = fs.readFileSync(OUTPUT_FILE, 'utf-8');
	const lines = raw_content.split(/\r?\n/).filter((line) => line.trim() !== '');

	if (lines.length === 0) {
		throw new Error('filenames.txt is empty. Expected commit hash on the first line.');
	}

	const last_commit = lines[0].trim();
	const head_commit = RunGit('git rev-parse --short HEAD');

	if (last_commit === head_commit) {
		console.log('Already up to date. No new commits found.');
		return;
	}

	const ignored = LoadGitignore(GITIGNORE_PATH);

	// Map of relative_path -> current version number
	const file_versions = new Map<string, number>();

	// Parse existing URLs starting from the second line
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i].trim();
		if (!line.startsWith(BASE_URL)) continue;

		const without_base = line.slice(BASE_URL.length);
		const match = without_base.match(/^(.+)\?v=(\d+)$/);

		if (match) {
			const file_path = match[1];
			const version = parseInt(match[2], 10);
			file_versions.set(file_path, version);
		}
	}

	// Get net diff between the saved commit and current HEAD
	// -M100% treats renames as Delete + Add unless content is 100% identical (or --no-renames forces D + A always)
	const diff_output = RunGit(`git diff --name-status --no-renames ${last_commit}..HEAD`);

	if (diff_output) {
		for (const diff_line of diff_output.split(/\r?\n/)) {
			if (!diff_line.trim()) continue;

			const [status, ...path_parts] = diff_line.split('\t');
			const file_path = path_parts.join('\t').trim();

			if (IsIgnored(file_path, ignored)) {
				continue;
			}

			if (status === 'D') {
				// File was deleted
				file_versions.delete(file_path);
			} else if (status === 'A') {
				// File was added
				if (!file_versions.has(file_path)) {
					file_versions.set(file_path, 1);
				}
			} else if (status === 'M' || status === 'T') {
				// File was modified (or type changed)
				const current_version = file_versions.get(file_path) ?? 0;
				file_versions.set(file_path, current_version + 1);
			}
		}
	}

	// Build updated file content with new HEAD commit hash on the first line
	const sorted_paths = Array.from(file_versions.keys()).sort();
	const updated_urls = sorted_paths.map((file_path) => {
		const version = file_versions.get(file_path)!;
		return `${BASE_URL}${file_path}?v=${version}`;
	});

	const output_lines = [head_commit, ...updated_urls];
	fs.writeFileSync(OUTPUT_FILE, output_lines.join('\n') + '\n', 'utf-8');

	console.log(`Updated ${OUTPUT_FILE} (${last_commit} -> ${head_commit}). Total files: ${updated_urls.length}`);
}

main();
