// Declarations of the few Node.js modules and globals which the scripts use. They let tsc check the scripts
// without the @types/node package. If a script uses something else from Node, add it here.

declare module "node:fs/promises" {
	export function mkdir(path: string, options?: { recursive?: boolean }): Promise<string | undefined>;
	export function readFile(path: string, encoding: "utf8"): Promise<string>;
	export function writeFile(path: string, data: string, encoding: "utf8"): Promise<void>;
}

declare module "node:path" {
	export function join(...parts: string[]): string;
	export function dirname(path: string): string;
}

declare module "node:url" {
	export function fileURLToPath(url: string): string;
}

declare const process: {
	exitCode: number | undefined;
	argv: string[];
};
