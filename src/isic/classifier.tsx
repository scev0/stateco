
import type { IsicItem, IsicTree } from "./types";
import { DetailView } from "./detail_view";
import type { IDetailView } from "./detail_view";
import { IsicTreeView } from "./isic_tree_view";
import type { IIsicTreeView } from "./isic_tree_view";
import { Resizer } from "./resizer";
import { BuildTree, ParseRows } from "./structure";

import isic_structure_url from "./isic_structure.dat";

export { Classifier };
export type { IClassifier };


/** ISIC Rev.5 classifier page */
interface IClassifier {
	/** Creates the page and subscribes to the events */
	Init(): void;

	/** Loads the classifier structure and shows the tree */
	Run(): Promise<void>;
}


/**
 * Interactive ISIC Rev.5 classifier: tree (section > division > group),
 * search and the card of the selected item.
 *
 * @param root_el  element to render the page into (usually document.body)
 */
function Classifier(root_el: HTMLElement): IClassifier {

	// ----- State -----

	// Loaded tree: sections > divisions > groups, with lookup by code
	let m_tree: IsicTree = {
		sections: [],
		sections_by_code: {},
		divisions_by_code: {},
		groups_by_code: {}
	};

	// ----- Elements and views -----
	let m_search_el: HTMLInputElement;
	let m_tree_view: IIsicTreeView;      // left column
	let m_detail_view: IDetailView;      // right column

	return {
		Init,
		Run
	};


	// ==========================================================
	// Interface
	// ==========================================================

	// Creates the page skeleton and subscribes to the events
	function Init(): void {
		// A click in the tree shows the card of the clicked item
		m_tree_view = IsicTreeView({
			OnSelect: (item) => m_detail_view.UpdateView(item)
		});

		// A link in the card selects the item and shows it in the tree
		m_detail_view = DetailView({
			OnGotoDivision: (division_code) => _GotoItem(m_tree.divisions_by_code[division_code]),
			OnGotoGroup: (group_code) => _GotoItem(m_tree.groups_by_code[group_code])
		});

		m_search_el = (
			<input id="search" type="search" placeholder="Поиск по коду или названию: 252, нефть, программирование…"
				oninput={() => m_tree_view.SetQuery(m_search_el.value)} />
		);

		// Splitter: drag with the mouse to change the width of the left column
		const resizer_el: HTMLElement = (
			<div className="resizer" id="resizer" aria-orientation="vertical"
				title="Потяните, чтобы изменить ширину колонки" />
		);
		resizer_el.setAttribute("role", "separator");

		const tree_panel_el: HTMLElement = m_tree_view.CreateView();
		const detail_panel_el: HTMLElement = m_detail_view.CreateView();

		const layout_el: HTMLElement = (
			<div className="layout">
				{tree_panel_el}
				{resizer_el}
				{detail_panel_el}
			</div>
		);

		const header_el: HTMLElement = (
			<header>
				<h1>ISIC Rev.5 — классификатор видов экономической деятельности</h1>
				<p>
					Интерактивная структура: раздел → подразделение (2 цифры) → группа (3 цифры).
					Нажмите на раздел, двузначное подразделение или трёхзначную группу, чтобы открыть карточку
					с описанием, примерами продукции, услуг и компаний.
				</p>
			</header>
		);

		const main_el: HTMLElement = (
			<main>
				<div className="toolbar">
					{m_search_el}
					<button className="btn" id="expand" onclick={() => m_tree_view.ExpandAll()}>Развернуть всё</button>
					<button className="btn" id="collapse" onclick={() => m_tree_view.CollapseAll()}>Свернуть всё</button>
				</div>

				<div className="stats">
					<span>22 раздела</span>
					<span>87 подразделений</span>
					<span>258 групп</span>
					<span>Показаны уровни 1–3</span>
				</div>

				{layout_el}

				<p className="note">
					Важно: ISIC классифицирует виды деятельности, а не компании целиком и не отдельные товары.
					У диверсифицированной группы разные подразделения могут относиться к разным кодам.
					Компании ниже — ориентировочные примеры, а не официальное присвоение кодов ООН.
				</p>
				<p className="note">
					Источник структуры:{" "}
					<a href="https://unstats.un.org/unsd/classifications/Econ/" target="_blank" rel="noopener">UN Statistics Division — ISIC Rev.5</a>.
					Дерево загружается из машиночитаемой копии, построенной на официальном файле ООН.
					Подборка компаний — независимый справочный материал.
				</p>
			</main>
		);

		root_el.appendChild(header_el);
		root_el.appendChild(main_el);

		Resizer(layout_el, resizer_el, tree_panel_el).Init();
	}

	// Loads the classifier structure and shows the tree
	async function Run(): Promise<void> {
		try {
			const structure_response = await fetch(isic_structure_url);

			if(!structure_response.ok) {
				throw new Error("Не удалось загрузить дерево классификатора.");
			}

			const rows = ParseRows(await structure_response.text());
			if(rows.length === 0) {
				throw new Error("Не удалось разобрать структуру.");
			}

			m_tree = BuildTree(rows);
			m_detail_view.SetTree(m_tree);
			m_tree_view.SetTree(m_tree);

		} catch(error: unknown) {
			const message = error instanceof Error ? error.message : String(error);

			m_tree_view.ShowError(message);
		}
	}


	// ==========================================================
	// Helpers
	// ==========================================================

	// Selects the item in the tree (expanding its branches) and shows its card
	function _GotoItem(item: IsicItem): void {
		m_tree_view.SelectItem(item);
		m_detail_view.UpdateView(item);
	}
}
