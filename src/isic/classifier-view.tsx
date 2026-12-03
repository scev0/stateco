
import type { IsicItem, IsicTree } from "./isic-types";
import { DetailView } from "./detail-view";
import type { IDetailView } from "./detail-view";
import { IsicTreeView } from "./isic-tree-view";
import type { IIsicTreeView } from "./isic-tree-view";
import { IsicStructureLoader } from "./isic-structure-loader";

import { Resizer } from "../view-utils";
import type { IResizer } from "../view-utils";

export { ClassifierView };
export type { IClassifierView };


/** ISIC Rev.5 classifier page */
interface IClassifierView {
	/** Page element, built when the view is created. It is always the same element. */
	GetView(): HTMLElement;

	/**
	 * Loads the classifier structure and shows the tree. The structure is loaded only once,
	 * so it is safe to call it on each selection of the tab. If loading has failed, the next call tries again.
	 */
	Load(): Promise<void>;
}


/**
 * Interactive ISIC Rev.5 classifier: tree (section > division > group),
 * search and the card of the selected item.
 */
function ClassifierView(): IClassifierView {

	// Loaded tree: sections > divisions > groups, with lookup by code
	let m_tree: IsicTree = {
		sections: [],
		sections_by_code: {},
		divisions_by_code: {},
		groups_by_code: {}
	};

	const m_isic_structure_loader = IsicStructureLoader();
	let m_is_load_started = false;

	const MIN_LEFT_COLUMN_WIDTH = 280;
	const MIN_RIGHT_COLUMN_WIDTH = 290;

	let m_search_el: HTMLInputElement;
	let m_tree_view: IIsicTreeView;      // left column
	let m_detail_view: IDetailView;      // right column
	const m_elem = _CreateView();


	return {
		GetView: () => m_elem,
		Load
	};


	// Loads the classifier structure and shows the tree
	async function Load(): Promise<void> {
		if(m_is_load_started) {
			return;
		}
		m_is_load_started = true;

		try {
			await m_isic_structure_loader.Load();
			m_tree = m_isic_structure_loader.GetTree();
			m_tree_view.SetTree(m_tree);

		} catch(error: unknown) {
			const message = error instanceof Error ? error.message : String(error);

			m_tree_view.ShowError(message);

			// Let the next selection of the tab try again
			m_is_load_started = false;
		}
	}


	function _CreateView(): HTMLElement {
		// A click in the tree shows the card of the clicked item
		m_tree_view = IsicTreeView({
			OnSelect: (item) => m_detail_view.UpdateView(item)
		});

		// A link in the card selects the item and shows it in the tree
		m_detail_view = DetailView({
			OnGotoDivision: (division_code) => _GotoItem(m_tree.divisions_by_code[division_code]),
			OnGotoGroup: (group_code) => _GotoItem(m_tree.groups_by_code[group_code]),
			GetSectionByCode: (section_code) => m_tree.sections_by_code[section_code],
		});

		let tree_panel_el: HTMLElement;
		let resizer_cm: IResizer; // Splitter: drag with the mouse to change the width of the left column
		let layout_el: HTMLElement;

		const elem =
		<div className="classifier-view">
			<div className="toolbar">
				{ m_search_el =
					<input type="search"
						placeholder="Search by code or name: 252, oil, programming…"
						oninput={() => m_tree_view.SetQuery(m_search_el.value)} />
				}
				<button className="btn" onclick={() => m_tree_view.ExpandAll()}>Expand all</button>
				<button className="btn" onclick={() => m_tree_view.CollapseAll()}>Collapse all</button>
			</div>

			{ layout_el =
				<div className="layout">
					{ tree_panel_el =
						m_tree_view.GetView() }
					{ resizer_cm =
						<Resizer
							min_left_width={MIN_LEFT_COLUMN_WIDTH}
							min_right_width={MIN_RIGHT_COLUMN_WIDTH} />
					}
					{ m_detail_view.GetView() }
				</div>
			}

			<p className="note">
				Note: ISIC classifies economic activities, not whole companies or individual products.
				Different divisions of a diversified group may belong to different codes.
				The companies in the cards are approximate examples, not an official assignment of codes by the UN.
			</p>
			<p className="note">
				Source of the structure:{" "}
				<a href="https://unstats.un.org/unsd/classifications/Econ/" target="_blank" rel="noopener">UN Statistics Division — ISIC Rev.5</a>.
				The tree is loaded from a machine-readable copy built from the official UN file.
				The selection of companies is an independent reference material.
			</p>
		</div>;

		resizer_cm.SetLayoutAndLeftPanelElems(layout_el, tree_panel_el);

		return elem;
	}

	// Selects the item in the tree (expanding its branches) and shows its card
	function _GotoItem(item: IsicItem): void {
		m_tree_view.SelectItem(item);
		m_detail_view.UpdateView(item);
	}
}
