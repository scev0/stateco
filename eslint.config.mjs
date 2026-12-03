import eslint from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
	{
		ignores: [
			"webpack.config.js",
			"build/**",
			"node_modules/**",
			// "tools/**",
		],
	},
	{
		files: ["**/*.{js,mjs,cjs,jsx,ts,tsx}"],
		extends: [
			eslint.configs.recommended,
		],
		languageOptions: {
			globals: {
				...globals.browser,
				...globals.node,
			},
		},
	},
	{
		files: ["**/*.{ts,tsx}"],
		extends: [
			...tseslint.configs.recommended,
		],
		// extends: [
		// 	...tseslint.configs.recommendedTypeChecked,
		// ],
		// languageOptions: {
		// 	parserOptions: {
		// 		projectService: true,
		// 		tsconfigRootDir: import.meta.dirname,
		// 	},
		// },
		rules: {
			"no-undef": "off",
			"no-unused-vars": "off",
			"no-unused-expressions": "off",
			"@typescript-eslint/no-unused-expressions": [
				"error",
				{
					"allowShortCircuit": true, // Allow expressions like: a && b()
				},
			],
			"@typescript-eslint/no-empty-object-type": [
				"error",
				{ allowInterfaces: "with-single-extends" },
			],
			"@typescript-eslint/no-unused-vars": [
				"error",
				{
					argsIgnorePattern: "^_",
					varsIgnorePattern: "^_",
					caughtErrorsIgnorePattern: "^_",
				},
			],
			"@typescript-eslint/no-explicit-any": "error",
		},
	},
	{
		files: ["src/jsx-runtime.ts"],
		rules: {
			"@typescript-eslint/no-explicit-any": "off",
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/no-unsafe-member-access": "off",
		},
	},
);
