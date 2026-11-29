import * as fs from "node:fs/promises";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

// Машиночитаемая копия структуры ISIC Rev.5, построенная на официальном файле ООН
const STRUCTURE_URL = "https://unstats.un.org/unsd/classifications/Econ/Download/In%20Text/ISIC_Rev_5_english_structure.csv";

// Directory for the generated data files (<repository root>/data)
const DATA_DIR_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

async function FetchIsicStructure(url: string): Promise<void> {
	try {
		const structure_response = await fetch(url);

		if(!structure_response.ok) {
			throw new Error(`Не удалось загрузить дерево классификатора: ${structure_response.status}`);
		}

		const csv_text = await structure_response.text();
		const lines = csv_text.trim().split(/\r?\n/);
		// Все строки, кроме первой (заголовка)
		const data = lines.slice(1);
		// Склеиваем массив обратно в текст с переносами строк
		const content_to_save = data.join("\n");

		// Create the data directory if it does not exist yet
		await fs.mkdir(DATA_DIR_PATH, { recursive: true });

		const output_path = path.join(DATA_DIR_PATH, "isic_structure.dat");
		await fs.writeFile(output_path, content_to_save, "utf8");
		console.log(`Успешно сохранено ${data.length} строк в файл: ${output_path}`);
	} catch (error) {
		console.error("Ошибка:", error instanceof Error ? error.message : String(error));
	}
}

FetchIsicStructure(STRUCTURE_URL);
